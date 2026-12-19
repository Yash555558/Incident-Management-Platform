const Service = require('../models/Service')
const Log = require('../models/Log')
const Alert = require('../models/Alert')
const Rule = require('../models/AlertRule')
const Incident = require('../models/Incident')
const Activity = require('../models/IncidentActivity')
const { statuses: serviceStatuses } = require('../config/services')

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function bucketFormat(granularity) {
  return granularity === 'hour' ? '%Y-%m-%dT%H:00:00Z' : '%Y-%m-%d'
}

function buildBuckets({ from, to, granularity }) {
  const buckets = []
  const cursor = new Date(from)
  if (granularity === 'hour') {
    cursor.setUTCMinutes(0, 0, 0)
    const end = new Date(to)
    end.setUTCMinutes(0, 0, 0)
    const multiDay = end - cursor > 24 * 60 * 60 * 1000
    while (cursor <= end) {
      const iso = cursor.toISOString().slice(0, 13) + ':00:00Z'
      const hh = String(cursor.getUTCHours()).padStart(2, '0') + ':00'
      const label = multiDay ? `${MONTHS[cursor.getUTCMonth()]} ${cursor.getUTCDate()} ${hh}` : hh
      buckets.push({ bucket: iso, label })
      cursor.setUTCHours(cursor.getUTCHours() + 1)
    }
  } else {
    cursor.setUTCHours(0, 0, 0, 0)
    const end = new Date(to)
    end.setUTCHours(0, 0, 0, 0)
    while (cursor <= end) {
      const iso = cursor.toISOString().slice(0, 10)
      const label = `${MONTHS[cursor.getUTCMonth()]} ${cursor.getUTCDate()}`
      buckets.push({ bucket: iso, label })
      cursor.setUTCDate(cursor.getUTCDate() + 1)
    }
  }
  return buckets
}

function toCountMap(rows) {
  const map = new Map()
  for (const row of rows || []) map.set(row._id, row.count)
  return map
}

exports.overview = async (owner, window) => {
  const { from, to } = window
  const serviceIds = await Service.distinct('_id', { owner })

  const [serviceGroups, incidentFacet, alertFacet, logGroups] = await Promise.all([
    Service.aggregate([
      { $match: { owner } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Incident.aggregate([
      { $match: { owner } },
      {
        $facet: {
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          criticalOpen: [
            { $match: { severity: 'CRITICAL', status: { $in: Incident.open } } },
            { $count: 'count' },
          ],
          rangeCreated: [
            { $match: { createdAt: { $gte: from, $lte: to } } },
            { $count: 'count' },
          ],
          rangeResolved: [
            { $match: { status: 'RESOLVED', resolvedAt: { $gte: from, $lte: to } } },
            { $count: 'count' },
          ],
          mtta: [
            {
              $match: {
                createdAt: { $gte: from, $lte: to },
                acknowledgedAt: { $ne: null },
                $expr: { $gte: ['$acknowledgedAt', '$createdAt'] },
              },
            },
            { $project: { diff: { $subtract: ['$acknowledgedAt', '$createdAt'] } } },
            { $group: { _id: null, avgMs: { $avg: '$diff' }, count: { $sum: 1 } } },
          ],
          mttr: [
            {
              $match: {
                status: 'RESOLVED',
                resolvedAt: { $gte: from, $lte: to },
                $expr: { $gte: ['$resolvedAt', '$createdAt'] },
              },
            },
            { $project: { diff: { $subtract: ['$resolvedAt', '$createdAt'] } } },
            { $group: { _id: null, avgMs: { $avg: '$diff' }, count: { $sum: 1 } } },
          ],
        },
      },
    ]),
    Alert.aggregate([
      { $match: { owner } },
      {
        $facet: {
          openBySeverity: [
            { $match: { status: { $in: Alert.openStatuses } } },
            { $group: { _id: '$severity', count: { $sum: 1 } } },
          ],
          rangeTriggered: [
            { $match: { firstTriggeredAt: { $gte: from, $lte: to } } },
            { $count: 'count' },
          ],
        },
      },
    ]),
    serviceIds.length
      ? Log.aggregate([
          { $match: { service: { $in: serviceIds }, timestamp: { $gte: from, $lte: to } } },
          { $group: { _id: '$severity', count: { $sum: 1 } } },
        ])
      : [],
  ])

  const svcMap = toCountMap(serviceGroups)
  const totalServices = serviceStatuses.reduce((sum, s) => sum + (svcMap.get(s) || 0), 0)

  const inc = incidentFacet[0] || {}
  const incStatusMap = toCountMap(inc.byStatus)
  const activeIncidents = Incident.open.reduce((sum, s) => sum + (incStatusMap.get(s) || 0), 0)

  const alrt = alertFacet[0] || {}
  const openAlertMap = toCountMap(alrt.openBySeverity)
  const activeAlerts = Rule.severities.reduce((sum, s) => sum + (openAlertMap.get(s) || 0), 0)

  const logMap = toCountMap(logGroups)
  const totalLogs = Log.levels.reduce((sum, l) => sum + (logMap.get(l) || 0), 0)
  const errorLogs = (logMap.get('ERROR') || 0) + (logMap.get('FATAL') || 0)

  const mtta = inc.mtta?.[0]
  const mttr = inc.mttr?.[0]

  return {
    window: { range: window.range, from: from.toISOString(), to: to.toISOString(), granularity: window.granularity },
    current: {
      totalServices,
      operationalServices: svcMap.get('Operational') || 0,
      degradedServices: svcMap.get('Degraded') || 0,
      downServices: svcMap.get('Down') || 0,
      maintenanceServices: svcMap.get('Maintenance') || 0,
      unknownServices: svcMap.get('Unknown') || 0,
      activeIncidents,
      criticalIncidents: inc.criticalOpen?.[0]?.count || 0,
      resolvedIncidents: incStatusMap.get('RESOLVED') || 0,
      activeAlerts,
      criticalAlerts: openAlertMap.get('CRITICAL') || 0,
    },
    range: {
      incidentsCreated: inc.rangeCreated?.[0]?.count || 0,
      incidentsResolved: inc.rangeResolved?.[0]?.count || 0,
      alertsTriggered: alrt.rangeTriggered?.[0]?.count || 0,
      totalLogs,
      errorLogs,
    },
    performance: {
      mttaMs: mtta ? Math.round(mtta.avgMs) : null,
      mttaSampleCount: mtta ? mtta.count : 0,
      mttrMs: mttr ? Math.round(mttr.avgMs) : null,
      mttrSampleCount: mttr ? mttr.count : 0,
    },
  }
}

exports.incidentTrends = async (owner, window) => {
  const { from, to, granularity } = window
  const format = bucketFormat(granularity)

  const [facet] = await Incident.aggregate([
    { $match: { owner } },
    {
      $facet: {
        createdSeries: [
          { $match: { createdAt: { $gte: from, $lte: to } } },
          { $group: { _id: { $dateToString: { format, date: '$createdAt', timezone: 'UTC' } }, count: { $sum: 1 } } },
        ],
        resolvedSeries: [
          { $match: { status: 'RESOLVED', resolvedAt: { $gte: from, $lte: to } } },
          { $group: { _id: { $dateToString: { format, date: '$resolvedAt', timezone: 'UTC' } }, count: { $sum: 1 } } },
        ],
        bySeverity: [
          { $match: { createdAt: { $gte: from, $lte: to } } },
          { $group: { _id: '$severity', count: { $sum: 1 } } },
        ],
        byStatus: [
          { $match: { createdAt: { $gte: from, $lte: to } } },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ],
        bySource: [
          { $match: { createdAt: { $gte: from, $lte: to } } },
          { $group: { _id: '$source', count: { $sum: 1 } } },
        ],
        byService: [
          { $match: { createdAt: { $gte: from, $lte: to } } },
          { $group: { _id: { service: '$service', serviceName: '$serviceName', environment: '$environment' }, count: { $sum: 1 } } },
          { $sort: { count: -1 } },
          { $limit: 10 },
        ],
      },
    },
  ])

  const createdMap = toCountMap(facet?.createdSeries)
  const resolvedMap = toCountMap(facet?.resolvedSeries)
  const trends = buildBuckets(window).map(({ bucket, label }) => ({
    bucket,
    label,
    created: createdMap.get(bucket) || 0,
    resolved: resolvedMap.get(bucket) || 0,
  }))

  const sevMap = toCountMap(facet?.bySeverity)
  const statMap = toCountMap(facet?.byStatus)
  const srcMap = toCountMap(facet?.bySource)

  return {
    window: { range: window.range, from: from.toISOString(), to: to.toISOString(), granularity },
    trends,
    bySeverity: Rule.severities.map(severity => ({ severity, count: sevMap.get(severity) || 0 })),
    byStatus: Incident.statuses.map(status => ({ status, count: statMap.get(status) || 0 })),
    bySource: ['AUTOMATIC', 'MANUAL'].map(source => ({ source, count: srcMap.get(source) || 0 })),
    byService: (facet?.byService || []).map(row => ({
      serviceId: row._id.service,
      serviceName: row._id.serviceName || 'Unknown service',
      environment: row._id.environment || '',
      count: row.count,
    })),
  }
}

const STATUS_PRIORITY = { Down: 0, Degraded: 1, Maintenance: 2, Unknown: 3, Operational: 4 }

exports.serviceHealth = async (owner) => {
  const services = await Service.find({ owner })
    .select('name environment category status updatedAt')
    .lean()
  if (!services.length) return { services: [] }

  const serviceIds = services.map(s => s._id)
  const [incGroups, alertGroups, logGroups] = await Promise.all([
    Incident.aggregate([
      { $match: { owner, status: { $in: Incident.open } } },
      { $group: { _id: '$service', count: { $sum: 1 } } },
    ]),
    Alert.aggregate([
      { $match: { owner, status: { $in: Alert.openStatuses } } },
      { $group: { _id: '$service', count: { $sum: 1 } } },
    ]),
    Log.aggregate([
      { $match: { service: { $in: serviceIds } } },
      { $group: { _id: '$service', lastLogAt: { $max: '$timestamp' } } },
    ]),
  ])

  const incMap = toCountMap(incGroups)
  const alertMap = toCountMap(alertGroups)
  const logMap = new Map(logGroups.map(r => [String(r._id), r.lastLogAt]))

  const rows = services.map(s => ({
    _id: s._id,
    name: s.name,
    environment: s.environment,
    category: s.category,
    status: s.status,
    statusSource: 'manual',
    activeIncidents: incMap.get(s._id) || incGroups.find(g => String(g._id) === String(s._id))?.count || 0,
    activeAlerts: alertGroups.find(g => String(g._id) === String(s._id))?.count || 0,
    lastActivityAt: logMap.get(String(s._id)) || null,
    updatedAt: s.updatedAt,
  }))

  rows.sort((a, b) =>
    (STATUS_PRIORITY[a.status] ?? 9) - (STATUS_PRIORITY[b.status] ?? 9) ||
    b.activeIncidents - a.activeIncidents ||
    b.activeAlerts - a.activeAlerts ||
    a.name.localeCompare(b.name),
  )

  return { services: rows }
}

exports.alertDistribution = async (owner, window) => {
  const { from, to } = window
  const [facet] = await Alert.aggregate([
    { $match: { owner } },
    {
      $facet: {
        bySeverity: [
          { $match: { lastDetectedAt: { $gte: from, $lte: to } } },
          { $group: { _id: '$severity', count: { $sum: 1 } } },
        ],
        byStatus: [
          { $match: { lastDetectedAt: { $gte: from, $lte: to } } },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ],
        topRules: [
          { $match: { lastDetectedAt: { $gte: from, $lte: to } } },
          {
            $group: {
              _id: { rule: '$rule', title: '$title', serviceName: '$serviceName', severity: '$severity' },
              count: { $sum: 1 },
              matchingCount: { $sum: '$matchingCount' },
            },
          },
          { $sort: { count: -1, matchingCount: -1 } },
          { $limit: 5 },
        ],
        topServices: [
          { $match: { lastDetectedAt: { $gte: from, $lte: to } } },
          { $group: { _id: { service: '$service', serviceName: '$serviceName', environment: '$environment' }, count: { $sum: 1 } } },
          { $sort: { count: -1 } },
          { $limit: 5 },
        ],
        recentCritical: [
          { $match: { status: { $in: Alert.openStatuses }, severity: { $in: ['CRITICAL', 'HIGH'] } } },
          { $sort: { lastDetectedAt: -1 } },
          { $limit: 5 },
          {
            $project: {
              title: 1, severity: 1, status: 1, service: 1, serviceName: 1,
              environment: 1, matchingCount: 1, lastDetectedAt: 1,
            },
          },
        ],
      },
    },
  ])

  const sevMap = toCountMap(facet?.bySeverity)
  const statMap = toCountMap(facet?.byStatus)

  return {
    window: { range: window.range, from: from.toISOString(), to: to.toISOString() },
    bySeverity: Rule.severities.map(severity => ({ severity, count: sevMap.get(severity) || 0 })),
    byStatus: Alert.statuses.map(status => ({ status, count: statMap.get(status) || 0 })),
    topRules: (facet?.topRules || []).map(r => ({
      ruleId: r._id.rule,
      title: r._id.title,
      serviceName: r._id.serviceName || 'Unknown service',
      severity: r._id.severity,
      count: r.count,
      matchingCount: r.matchingCount,
    })),
    topServices: (facet?.topServices || []).map(s => ({
      serviceId: s._id.service,
      serviceName: s._id.serviceName || 'Unknown service',
      environment: s._id.environment || '',
      count: s.count,
    })),
    recentCriticalAlerts: facet?.recentCritical || [],
  }
}

exports.logDistribution = async (owner, window) => {
  const { from, to, granularity } = window
  const format = bucketFormat(granularity)
  const services = await Service.find({ owner }).select('name environment').lean()
  const buckets = buildBuckets(window)

  if (!services.length) {
    return {
      window: { range: window.range, from: from.toISOString(), to: to.toISOString(), granularity },
      trends: buckets.map(({ bucket, label }) => ({ bucket, label, total: 0, errors: 0 })),
      bySeverity: Log.levels.map(severity => ({ severity, count: 0 })),
      topServices: [],
    }
  }

  const serviceIds = services.map(s => s._id)
  const svcMap = new Map(services.map(s => [String(s._id), s]))

  const [facet] = await Log.aggregate([
    { $match: { service: { $in: serviceIds }, timestamp: { $gte: from, $lte: to } } },
    {
      $facet: {
        trends: [
          {
            $group: {
              _id: { $dateToString: { format, date: '$timestamp', timezone: 'UTC' } },
              total: { $sum: 1 },
              errors: { $sum: { $cond: [{ $in: ['$severity', ['ERROR', 'FATAL']] }, 1, 0] } },
            },
          },
        ],
        bySeverity: [{ $group: { _id: '$severity', count: { $sum: 1 } } }],
        topServices: [
          {
            $group: {
              _id: '$service',
              total: { $sum: 1 },
              errors: { $sum: { $cond: [{ $in: ['$severity', ['ERROR', 'FATAL']] }, 1, 0] } },
            },
          },
          { $sort: { errors: -1, total: -1 } },
          { $limit: 5 },
        ],
      },
    },
  ])

  const trendMap = new Map((facet?.trends || []).map(r => [r._id, r]))
  const sevMap = toCountMap(facet?.bySeverity)

  return {
    window: { range: window.range, from: from.toISOString(), to: to.toISOString(), granularity },
    trends: buckets.map(({ bucket, label }) => {
      const row = trendMap.get(bucket)
      return { bucket, label, total: row?.total || 0, errors: row?.errors || 0 }
    }),
    bySeverity: Log.levels.map(severity => ({ severity, count: sevMap.get(severity) || 0 })),
    topServices: (facet?.topServices || []).map(row => {
      const svc = svcMap.get(String(row._id))
      return {
        serviceId: row._id,
        serviceName: svc?.name || 'Unknown service',
        environment: svc?.environment || '',
        total: row.total,
        errors: row.errors,
      }
    }),
  }
}

exports.recentActivity = async (owner) => {
  const incidents = await Incident.find({ owner })
    .sort({ updatedAt: -1 })
    .limit(100)
    .select('_id reference title severity status serviceName environment')
    .lean()

  if (!incidents.length) return { activities: [] }

  const incMap = new Map(incidents.map(i => [String(i._id), i]))
  const rows = await Activity.find({ incident: { $in: incidents.map(i => i._id) } })
    .sort({ timestamp: -1, sequence: -1 })
    .limit(12)
    .populate('actor', 'fullName -_id')
    .lean()

  return {
    activities: rows.map(row => {
      const inc = incMap.get(String(row.incident))
      return {
        _id: row._id,
        incidentId: row.incident,
        incidentReference: inc?.reference || '',
        incidentTitle: inc?.title || '',
        incidentSeverity: inc?.severity || 'MEDIUM',
        incidentStatus: inc?.status || 'OPEN',
        serviceName: inc?.serviceName || '',
        type: row.type,
        actorType: row.actorType,
        actorName: row.actor?.fullName || (row.actorType === 'SYSTEM' ? 'System' : 'Developer'),
        previousStatus: row.previousStatus || null,
        newStatus: row.newStatus || null,
        description: row.description,
        timestamp: row.timestamp,
      }
    }),
  }
}
