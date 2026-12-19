const { randomUUID } = require('node:crypto')
const bcrypt = require('bcrypt')
const User = require('../models/User')
const Session = require('../models/Session')
const Service = require('../models/Service')
const Log = require('../models/Log')
const AlertRule = require('../models/AlertRule')
const Alert = require('../models/Alert')
const Incident = require('../models/Incident')
const IncidentActivity = require('../models/IncidentActivity')
const logsService = require('./logs')

const DEMO_EMAIL = 'demo@opspulse.com'
const DEMO_PASSWORD = process.env.OPSPULSE_DEMO_PASSWORD || 'OpsPulseDemo2026!'
const DEMO_TTL_MS = 8 * 60 * 60 * 1000
const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const SERVICE_SPECS = [
  ['Payment Gateway API', 'Backend API', 'Production', 'Degraded', ['payments', 'checkout', 'demo'], 'Processes card authorizations and settlement webhooks (Demo).'],
  ['Authentication Service', 'Authentication', 'Production', 'Operational', ['auth', 'jwt', 'demo'], 'Issues and validates user sessions and OAuth tokens (Demo).'],
  ['User Management API', 'Microservice', 'Production', 'Operational', ['users', 'profiles', 'demo'], 'Manages account profiles and workspace permissions (Demo).'],
  ['Notification Service', 'Microservice', 'Production', 'Degraded', ['email', 'webhooks', 'demo'], 'Dispatches alert emails and push notifications (Demo).'],
  ['Order Processing Service', 'Backend API', 'Production', 'Operational', ['orders', 'queue', 'demo'], 'Coordinates cart fulfillment and inventory reservations (Demo).'],
  ['MongoDB Database Cluster', 'Database', 'Production', 'Down', ['mongodb', 'primary', 'demo'], 'Primary transactional replica set and analytics store (Demo).'],
  ['Frontend Web Application', 'Frontend Application', 'Production', 'Operational', ['react', 'web', 'demo'], 'Customer-facing web portal and operations UI (Demo).'],
  ['File Storage Service', 'Infrastructure', 'Staging', 'Maintenance', ['storage', 'assets', 'demo'], 'Handles encrypted document and media uploads (Demo).'],
]

const LOG_TEMPLATES = {
  DEBUG: [
    'Cache lookup completed in 4ms',
    'Connection pool health probe passed',
    'Background worker heartbeat acknowledged',
  ],
  INFO: [
    'User authentication completed successfully',
    'Application initialized successfully',
    'Order processing retry initiated',
    'Webhook delivery confirmed by downstream endpoint',
  ],
  WARN: [
    'API response latency exceeded threshold',
    'Retry queue depth approaching soft limit',
    'TLS certificate renewal scheduled in 14 days',
  ],
  ERROR: [
    'Payment gateway connection timeout',
    'Notification delivery failed',
    'Upstream dependency returned HTTP 503',
    'Order fulfillment worker failed to acquire lock',
  ],
  FATAL: [
    'Database connection pool exhausted',
    'Primary worker exited after exhausting retry budget',
  ],
}

async function clearOwnerData(ownerId) {
  const serviceIds = await Service.distinct('_id', { owner: ownerId })
  const incidentIds = await Incident.distinct('_id', { owner: ownerId })
  await Promise.all([
    IncidentActivity.deleteMany({ incident: { $in: incidentIds } }),
    Incident.deleteMany({ owner: ownerId }),
    Alert.deleteMany({ owner: ownerId }),
    AlertRule.deleteMany({ owner: ownerId }),
    Log.deleteMany({ service: { $in: serviceIds } }),
    Service.deleteMany({ owner: ownerId }),
  ])
}

async function purgeExpiredDemos() {
  const expired = await User.find({
    isDemo: true,
    isDemoTemplate: false,
    demoExpiresAt: { $lt: new Date() },
  }).select('_id').limit(10).lean()

  for (const u of expired) {
    await clearOwnerData(u._id)
    await Session.deleteMany({ user: u._id })
    await User.deleteOne({ _id: u._id })
  }
}

async function buildDatasetForOwner(ownerId) {
  const now = Date.now()
  const services = await Service.insertMany(
    SERVICE_SPECS.map(([name, category, environment, status, tags, description]) => ({
      owner: ownerId,
      name,
      category,
      environment,
      status,
      tags,
      description,
      endpoint: `https://demo-internal.opspulse.local/${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    })),
  )

  const [payment, auth, users, notify, orders, mongoCluster, frontend, storage] = services

  // 360 logs distributed across all 8 services and the last 30 days (including 24h & 7d)
  const logDocs = []
  const severities = ['DEBUG', 'INFO', 'INFO', 'INFO', 'WARN', 'ERROR', 'ERROR', 'FATAL']
  for (let i = 0; i < 360; i++) {
    const svc = services[i % services.length]
    const severity = severities[i % severities.length]
    const messages = LOG_TEMPLATES[severity]
    const message = messages[i % messages.length]
    // Spread 90 logs in last 24h, 130 in 1-7d, 140 in 7-30d
    let ageMs
    if (i < 90) ageMs = ((i + 1) / 90) * 23 * HOUR
    else if (i < 220) ageMs = DAY + ((i - 89) / 130) * 6 * DAY
    else ageMs = 7 * DAY + ((i - 219) / 140) * 22 * DAY

    const ts = new Date(now - ageMs)
    logDocs.push({
      service: svc._id,
      severity,
      message,
      timestamp: ts,
      ingestedAt: ts,
      source: svc.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      requestId: `demo-req-${String(i + 1).padStart(4, '0')}`,
      metadata: { demo: true, region: 'us-east-demo', attempt: (i % 3) + 1 },
    })
  }
  const logs = await Log.insertMany(logDocs)

  const logsByService = new Map()
  for (const log of logs) {
    const k = String(log.service)
    if (!logsByService.has(k)) logsByService.set(k, [])
    logsByService.get(k).push(log._id)
  }

  // 10 alert rules
  const ruleSpecs = [
    [payment, 'Payment API error threshold', 'ERROR', 5, 10, 'CRITICAL', true],
    [mongoCluster, 'Database connection failure detection', 'FATAL', 2, 5, 'CRITICAL', true],
    [auth, 'Authentication service error monitoring', 'ERROR', 4, 15, 'HIGH', true],
    [notify, 'Notification delivery failure detection', 'ERROR', 5, 10, 'HIGH', true],
    [orders, 'Order processing retry spike', 'WARN', 8, 15, 'MEDIUM', true],
    [users, 'User API latency warning', 'WARN', 10, 30, 'LOW', true],
    [frontend, 'Frontend fatal runtime exception', 'FATAL', 1, 5, 'CRITICAL', true],
    [storage, 'Storage upload error threshold', 'ERROR', 6, 20, 'MEDIUM', false],
    [payment, 'Payment API fatal crash detection', 'FATAL', 1, 5, 'CRITICAL', true],
    [orders, 'Order service critical errors', 'ERROR', 5, 10, 'HIGH', false],
  ]
  const rules = await AlertRule.insertMany(
    ruleSpecs.map(([svc, name, logSeverity, threshold, windowMinutes, severity, enabled]) => ({
      owner: ownerId,
      service: svc._id,
      name,
      description: `Automated detection rule for ${svc.name} (Demo).`,
      logSeverity,
      threshold,
      windowMinutes,
      severity,
      enabled,
    })),
  )

  // 18 alerts (mix of ACTIVE, ACKNOWLEDGED, RESOLVED across severities & 30d window)
  const alertSpecs = [
    [rules[0], payment, 'CRITICAL', 'ERROR', 'ACTIVE', 14, 5, 10, 2 * HOUR, null, null],
    [rules[1], mongoCluster, 'CRITICAL', 'FATAL', 'ACKNOWLEDGED', 6, 2, 5, 3 * HOUR, 2.5 * HOUR, null],
    [rules[3], notify, 'HIGH', 'ERROR', 'ACTIVE', 9, 5, 10, 4 * HOUR, null, null],
    [rules[2], auth, 'HIGH', 'ERROR', 'ACKNOWLEDGED', 7, 4, 15, 6 * HOUR, 5.5 * HOUR, null],
    [rules[4], orders, 'MEDIUM', 'WARN', 'ACTIVE', 11, 8, 15, 8 * HOUR, null, null],
    [rules[5], users, 'LOW', 'WARN', 'RESOLVED', 12, 10, 30, 12 * HOUR, 11.8 * HOUR, 11.2 * HOUR],
    [rules[0], payment, 'CRITICAL', 'ERROR', 'RESOLVED', 8, 5, 10, 2 * DAY, 2 * DAY - 4 * MINUTE, 2 * DAY - 22 * MINUTE],
    [rules[1], mongoCluster, 'CRITICAL', 'FATAL', 'RESOLVED', 4, 2, 5, 3 * DAY, 3 * DAY - 3 * MINUTE, 3 * DAY - 28 * MINUTE],
    [rules[2], auth, 'HIGH', 'ERROR', 'RESOLVED', 6, 4, 15, 4 * DAY, 4 * DAY - 5 * MINUTE, 4 * DAY - 19 * MINUTE],
    [rules[3], notify, 'HIGH', 'ERROR', 'RESOLVED', 7, 5, 10, 5 * DAY, 5 * DAY - 6 * MINUTE, 5 * DAY - 25 * MINUTE],
    [rules[4], orders, 'MEDIUM', 'WARN', 'RESOLVED', 10, 8, 15, 6 * DAY, 6 * DAY - 4 * MINUTE, 6 * DAY - 18 * MINUTE],
    [rules[6], frontend, 'CRITICAL', 'FATAL', 'RESOLVED', 2, 1, 5, 8 * DAY, 8 * DAY - 2 * MINUTE, 8 * DAY - 15 * MINUTE],
    [rules[0], payment, 'CRITICAL', 'ERROR', 'RESOLVED', 9, 5, 10, 11 * DAY, 11 * DAY - 5 * MINUTE, 11 * DAY - 31 * MINUTE],
    [rules[2], auth, 'MEDIUM', 'ERROR', 'RESOLVED', 5, 4, 15, 14 * DAY, 14 * DAY - 7 * MINUTE, 14 * DAY - 20 * MINUTE],
    [rules[3], notify, 'HIGH', 'ERROR', 'RESOLVED', 6, 5, 10, 17 * DAY, 17 * DAY - 4 * MINUTE, 17 * DAY - 24 * MINUTE],
    [rules[5], users, 'LOW', 'WARN', 'RESOLVED', 13, 10, 30, 20 * DAY, 20 * DAY - 8 * MINUTE, 20 * DAY - 35 * MINUTE],
    [rules[8], payment, 'CRITICAL', 'FATAL', 'RESOLVED', 2, 1, 5, 24 * DAY, 24 * DAY - 3 * MINUTE, 24 * DAY - 17 * MINUTE],
    [rules[1], mongoCluster, 'CRITICAL', 'FATAL', 'RESOLVED', 3, 2, 5, 27 * DAY, 27 * DAY - 5 * MINUTE, 27 * DAY - 29 * MINUTE],
  ]

  const alerts = await Alert.insertMany(
    alertSpecs.map(([rule, svc, severity, logSeverity, status, matchingCount, threshold, windowMinutes, startAge, ackAge, resAge]) => ({
      owner: ownerId,
      rule: rule._id,
      service: svc._id,
      serviceName: svc.name,
      environment: svc.environment,
      title: rule.name,
      description: `${matchingCount} ${logSeverity} events exceeded threshold of ${threshold} in ${windowMinutes}m`,
      severity,
      logSeverity,
      status,
      matchingCount,
      threshold,
      windowMinutes,
      firstTriggeredAt: new Date(now - startAge),
      lastDetectedAt: new Date(now - startAge + 2 * MINUTE),
      ...(ackAge != null && { acknowledgedAt: new Date(now - ackAge) }),
      ...(resAge != null && { resolvedAt: new Date(now - resAge) }),
      evidence: (logsByService.get(String(svc._id)) || []).slice(0, 3),
    })),
  )

  // 12 incidents (AUTOMATIC & MANUAL across all lifecycle states and 30 days)
  const incidentSpecs = [
    {
      svc: payment, rule: rules[0], alert: alerts[0], title: 'Payment gateway timeout affecting transactions',
      severity: 'CRITICAL', source: 'AUTOMATIC', status: 'INVESTIGATING',
      createdAge: 2 * HOUR, ackAge: 2 * HOUR - 4 * MINUTE, invAge: 2 * HOUR - 8 * MINUTE,
      notes: ['Checking upstream Stripe gateway latency and connection pool metrics.'],
    },
    {
      svc: mongoCluster, rule: rules[1], alert: alerts[1], title: 'Database connection pool exhaustion',
      severity: 'CRITICAL', source: 'AUTOMATIC', status: 'OPEN',
      createdAge: 3 * HOUR,
      notes: [],
    },
    {
      svc: notify, rule: rules[3], alert: alerts[2], title: 'Notification delivery degradation',
      severity: 'HIGH', source: 'AUTOMATIC', status: 'ACKNOWLEDGED',
      createdAge: 4 * HOUR, ackAge: 4 * HOUR - 5 * MINUTE,
      notes: [],
    },
    {
      svc: auth, rule: rules[2], alert: alerts[3], title: 'Authentication API failure',
      severity: 'HIGH', source: 'AUTOMATIC', status: 'INVESTIGATING',
      createdAge: 6 * HOUR, ackAge: 6 * HOUR - 3 * MINUTE, invAge: 6 * HOUR - 7 * MINUTE,
      notes: ['Reviewing token signing worker logs and Redis session latency.'],
    },
    {
      svc: orders, rule: null, alert: null, title: 'Order processing service interruption',
      severity: 'MEDIUM', source: 'MANUAL', status: 'OPEN',
      createdAge: 9 * HOUR,
      notes: [],
    },
    {
      svc: users, rule: rules[5], alert: alerts[5], title: 'User profile query latency spike',
      severity: 'LOW', source: 'AUTOMATIC', status: 'RESOLVED',
      createdAge: 12 * HOUR, ackAge: 12 * HOUR - 4 * MINUTE, invAge: 12 * HOUR - 8 * MINUTE, resAge: 12 * HOUR - 22 * MINUTE,
      summary: 'Added compound index on user workspace lookups and cleared query backlog.',
      notes: ['Identified unindexed sort on profile queries.'],
    },
    {
      svc: payment, rule: rules[0], alert: alerts[6], title: 'Checkout webhook timeout burst',
      severity: 'CRITICAL', source: 'AUTOMATIC', status: 'RESOLVED',
      createdAge: 2 * DAY, ackAge: 2 * DAY - 4 * MINUTE, invAge: 2 * DAY - 7 * MINUTE, resAge: 2 * DAY - 22 * MINUTE,
      summary: 'Failed over payment webhook egress to secondary region.',
      notes: ['Packet loss observed on primary NAT gateway.'],
    },
    {
      svc: mongoCluster, rule: rules[1], alert: alerts[7], title: 'Replica set election delay',
      severity: 'CRITICAL', source: 'AUTOMATIC', status: 'RESOLVED',
      createdAge: 3 * DAY, ackAge: 3 * DAY - 3 * MINUTE, invAge: 3 * DAY - 6 * MINUTE, resAge: 3 * DAY - 28 * MINUTE,
      summary: 'Stabilized primary election and increased read preference timeout.',
      notes: ['Replica member 2 fell behind oplog window.'],
    },
    {
      svc: auth, rule: rules[2], alert: alerts[8], title: 'OAuth callback 502 responses',
      severity: 'HIGH', source: 'AUTOMATIC', status: 'RESOLVED',
      createdAge: 4 * DAY, ackAge: 4 * DAY - 5 * MINUTE, invAge: 4 * DAY - 9 * MINUTE, resAge: 4 * DAY - 19 * MINUTE,
      summary: 'Rolled back misconfigured upstream TLS cipher policy.',
      notes: ['Handshake errors traced to ingress deployment #412.'],
    },
    {
      svc: notify, rule: rules[3], alert: alerts[9], title: 'SMTP relay throttling alerts',
      severity: 'HIGH', source: 'AUTOMATIC', status: 'RESOLVED',
      createdAge: 5 * DAY, ackAge: 5 * DAY - 6 * MINUTE, invAge: 5 * DAY - 11 * MINUTE, resAge: 5 * DAY - 25 * MINUTE,
      summary: 'Enabled exponential backoff and switched to backup SMTP relay.',
      notes: ['Rate limit 421 responses confirmed from relay logs.'],
    },
    {
      svc: frontend, rule: rules[6], alert: alerts[11], title: 'Client bundle chunk load failure',
      severity: 'CRITICAL', source: 'AUTOMATIC', status: 'RESOLVED',
      createdAge: 8 * DAY, ackAge: 8 * DAY - 2 * MINUTE, invAge: 8 * DAY - 5 * MINUTE, resAge: 8 * DAY - 15 * MINUTE,
      summary: 'Purged stale CDN edge cache and re-verified asset manifests.',
      notes: ['404s reported on hashed JS chunk after deploy.'],
    },
    {
      svc: storage, rule: null, alert: null, title: 'Scheduled storage bucket maintenance',
      severity: 'LOW', source: 'MANUAL', status: 'RESOLVED',
      createdAge: 14 * DAY, ackAge: 14 * DAY - 5 * MINUTE, invAge: 14 * DAY - 8 * MINUTE, resAge: 14 * DAY - 20 * MINUTE,
      summary: 'Completed object lifecycle compaction without data loss.',
      notes: ['Verified checksums post-compaction.'],
    },
  ]

  const incidents = []
  const activities = []

  for (const spec of incidentSpecs) {
    const reference = await Incident.nextReference()
    const createdAt = new Date(now - spec.createdAge)
    const acknowledgedAt = spec.ackAge != null ? new Date(now - spec.ackAge) : undefined
    const investigationStartedAt = spec.invAge != null ? new Date(now - spec.invAge) : undefined
    const resolvedAt = spec.resAge != null ? new Date(now - spec.resAge) : undefined

    const events = []
    let seq = 1
    const pushEvent = (type, actorType, description, ts, extra = {}) => {
      events.push({
        sequence: seq++,
        type,
        actor: actorType === 'USER' ? ownerId : undefined,
        actorType,
        description,
        timestamp: ts,
        ...extra,
      })
    }

    pushEvent(
      spec.source === 'AUTOMATIC' ? 'AUTOMATIC_CREATED' : 'MANUAL_CREATED',
      spec.source === 'AUTOMATIC' ? 'SYSTEM' : 'USER',
      spec.source === 'AUTOMATIC' ? `Incident automatically created from ${spec.rule.name}` : 'Incident created manually',
      createdAt,
      { newStatus: 'OPEN' },
    )
    if (spec.alert) {
      pushEvent('ALERT_LINKED', 'SYSTEM', `${spec.alert.title} alert linked (${spec.alert.matchingCount} matching events)`, new Date(createdAt.getTime() + 1000))
    }
    if (acknowledgedAt) {
      pushEvent('ACKNOWLEDGED', 'USER', 'Incident acknowledged', acknowledgedAt, { previousStatus: 'OPEN', newStatus: 'ACKNOWLEDGED' })
    }
    if (investigationStartedAt) {
      pushEvent('INVESTIGATING', 'USER', 'Investigation started', investigationStartedAt, { previousStatus: 'ACKNOWLEDGED', newStatus: 'INVESTIGATING' })
    }
    for (let n = 0; n < spec.notes.length; n++) {
      const noteTs = new Date((investigationStartedAt || createdAt).getTime() + (n + 1) * 2 * MINUTE)
      pushEvent('COMMENT', 'USER', spec.notes[n], noteTs)
    }
    if (resolvedAt) {
      pushEvent('RESOLVED', 'USER', 'Incident resolved', resolvedAt, { previousStatus: 'INVESTIGATING', newStatus: 'RESOLVED' })
    }

    const inc = await Incident.create({
      reference,
      owner: ownerId,
      service: spec.svc._id,
      serviceName: spec.svc.name,
      environment: spec.svc.environment,
      ...(spec.rule && { rule: spec.rule._id }),
      links: spec.alert ? [{
        alert: spec.alert._id,
        title: spec.alert.title,
        severity: spec.alert.severity,
        firstTriggeredAt: spec.alert.firstTriggeredAt,
        matchingCount: spec.alert.matchingCount,
      }] : [],
      title: spec.title,
      description: `Demonstration incident for ${spec.svc.name} (${spec.svc.environment}).`,
      severity: spec.severity,
      source: spec.source,
      status: spec.status,
      createdAt,
      updatedAt: resolvedAt || investigationStartedAt || acknowledgedAt || createdAt,
      acknowledgedAt,
      investigationStartedAt,
      resolvedAt,
      resolutionSummary: spec.summary,
      sequence: seq - 1,
    })

    incidents.push(inc)
    for (const ev of events) {
      activities.push({ incident: inc._id, ...ev })
    }
  }

  await IncidentActivity.insertMany(activities)

  return {
    services: services.length,
    logs: logs.length,
    rules: rules.length,
    alerts: alerts.length,
    incidents: incidents.length,
    activities: activities.length,
  }
}

async function dropStaleIndexes() {
  await Incident.collection.dropIndex('pending.incident_1_pending.sequence_1').catch(() => {})
}

async function seedTemplate({ reset = false } = {}) {
  await User.init()
  await dropStaleIndexes()
  let template = await User.findOne({ email: DEMO_EMAIL })
  if (!template) {
    template = await User.create({
      fullName: 'OpsPulse Demo',
      email: DEMO_EMAIL,
      passwordHash: await bcrypt.hash(DEMO_PASSWORD, 12),
      isDemo: true,
      isDemoTemplate: true,
    })
  } else if (!template.isDemo || !template.isDemoTemplate) {
    template.isDemo = true
    template.isDemoTemplate = true
    await template.save()
  }

  const existingServices = await Service.countDocuments({ owner: template._id })
  if (existingServices > 0 && !reset) {
    const [logs, rules, alerts, incidents, incIds] = await Promise.all([
      Log.countDocuments({ service: { $in: await Service.distinct('_id', { owner: template._id }) } }),
      AlertRule.countDocuments({ owner: template._id }),
      Alert.countDocuments({ owner: template._id }),
      Incident.countDocuments({ owner: template._id }),
      Incident.distinct('_id', { owner: template._id }),
    ])
    const activities = await IncidentActivity.countDocuments({ incident: { $in: incIds } })
    return {
      created: false,
      email: DEMO_EMAIL,
      counts: { users: 1, services: existingServices, logs, rules, alerts, incidents, activities },
    }
  }

  if (reset) await clearOwnerData(template._id)
  const counts = await buildDatasetForOwner(template._id)
  return { created: true, email: DEMO_EMAIL, counts: { users: 1, ...counts } }
}

async function cloneTemplateToOwner(templateId, targetOwnerId) {
  const [tplServices, tplRules, tplAlerts, tplIncidents] = await Promise.all([
    Service.find({ owner: templateId }).lean(),
    AlertRule.find({ owner: templateId }).lean(),
    Alert.find({ owner: templateId }).lean(),
    Incident.find({ owner: templateId }).lean(),
  ])

  const svcIdMap = new Map()
  const newServices = await Service.insertMany(
    tplServices.map(({ _id, owner, keyHash, keyActive, keyCreatedAt, keyRevokedAt, ...rest }) => {
      const next = new Service({ ...rest, owner: targetOwnerId })
      svcIdMap.set(String(_id), next._id)
      return next
    }),
  )

  const tplLogs = await Log.find({ service: { $in: tplServices.map(s => s._id) } }).lean()
  const logIdMap = new Map()
  if (tplLogs.length) {
    await Log.insertMany(
      tplLogs.map(({ _id, service, ...rest }) => {
        const next = new Log({ ...rest, service: svcIdMap.get(String(service)) })
        logIdMap.set(String(_id), next._id)
        return next
      }),
    )
  }

  const ruleIdMap = new Map()
  if (tplRules.length) {
    await AlertRule.insertMany(
      tplRules.map(({ _id, owner, service, ...rest }) => {
        const next = new AlertRule({ ...rest, owner: targetOwnerId, service: svcIdMap.get(String(service)) })
        ruleIdMap.set(String(_id), next._id)
        return next
      }),
    )
  }

  const alertIdMap = new Map()
  if (tplAlerts.length) {
    await Alert.insertMany(
      tplAlerts.map(({ _id, owner, rule, service, evidence, ...rest }) => {
        const next = new Alert({
          ...rest,
          owner: targetOwnerId,
          rule: ruleIdMap.get(String(rule)),
          service: svcIdMap.get(String(service)),
          evidence: (evidence || []).map(id => logIdMap.get(String(id))).filter(Boolean),
        })
        alertIdMap.set(String(_id), next._id)
        return next
      }),
    )
  }

  const incIdMap = new Map()
  for (const { _id, owner, service, rule, links, reference, ...rest } of tplIncidents) {
    const nextRef = await Incident.nextReference()
    const created = await Incident.create({
      ...rest,
      reference: nextRef,
      owner: targetOwnerId,
      service: svcIdMap.get(String(service)),
      ...(rule && { rule: ruleIdMap.get(String(rule)) }),
      links: (links || []).map(l => ({ ...l, alert: alertIdMap.get(String(l.alert)) })),
    })
    incIdMap.set(String(_id), created._id)
  }

  const tplActivities = await IncidentActivity.find({ incident: { $in: tplIncidents.map(i => i._id) } }).lean()
  if (tplActivities.length) {
    await IncidentActivity.insertMany(
      tplActivities.map(({ _id, incident, actor, ...rest }) => ({
        ...rest,
        incident: incIdMap.get(String(incident)),
        ...(actor && { actor: targetOwnerId }),
      })),
    )
  }

  return newServices.length
}

async function ensureTemplate() {
  await dropStaleIndexes()
  let template = await User.findOne({ email: DEMO_EMAIL })
  const hasServices = template ? await Service.countDocuments({ owner: template._id }) > 0 : false
  const hasIncidents = template ? await Incident.countDocuments({ owner: template._id }) > 0 : false
  if (!template || !hasServices || !hasIncidents) {
    await seedTemplate({ reset: Boolean(template) })
    template = await User.findOne({ email: DEMO_EMAIL })
  }
  return template
}

exports.launchDemoSession = async () => {
  await purgeExpiredDemos()
  const template = await ensureTemplate()
  const slug = randomUUID().slice(0, 8)
  const demoUser = await User.create({
    fullName: 'OpsPulse Demo Visitor',
    email: `demo-${slug}@demo.opspulse.local`,
    passwordHash: await bcrypt.hash(randomUUID(), 8),
    isDemo: true,
    isDemoTemplate: false,
    demoExpiresAt: new Date(Date.now() + DEMO_TTL_MS),
  })
  try {
    await cloneTemplateToOwner(template._id, demoUser._id)
  } catch (err) {
    await clearOwnerData(demoUser._id).catch(() => {})
    await User.deleteOne({ _id: demoUser._id }).catch(() => {})
    throw err
  }
  return demoUser
}

exports.resetDemoWorkspace = async (user) => {
  if (!user.isDemo || user.isDemoTemplate) {
    return { forbidden: true }
  }
  const template = await ensureTemplate()
  await clearOwnerData(user._id)
  await cloneTemplateToOwner(template._id, user._id)
  return { ok: true }
}

exports.simulateIncident = async (user, serviceId) => {
  if (!user.isDemo) return { forbidden: true }
  const service = serviceId
    ? await Service.findOne({ _id: serviceId, owner: user._id })
    : await Service.findOne({ owner: user._id }).sort({ createdAt: 1 })
  if (!service) return { notFound: true }

  let rule = await AlertRule.findOne({ owner: user._id, service: service._id, logSeverity: 'ERROR', enabled: true })
  if (!rule) {
    rule = await AlertRule.create({
      owner: user._id,
      service: service._id,
      name: `${service.name} simulated error spike`,
      description: 'Auto-created rule for interactive demo simulation.',
      logSeverity: 'ERROR',
      threshold: 5,
      windowMinutes: 10,
      severity: 'CRITICAL',
      enabled: true,
    })
  }

  const count = Math.min(rule.threshold, 10)
  const receipts = []
  for (let i = 1; i <= count; i++) {
    const receipt = await logsService.ingest(service._id, {
      severity: 'ERROR',
      message: `[SIMULATED] ${service.name} upstream timeout event #${i}`,
      source: 'demo-simulator',
      requestId: `sim-${randomUUID().slice(0, 8)}`,
      metadata: { simulated: true, sequence: i },
    })
    receipts.push(receipt)
  }

  return { serviceName: service.name, logsIngested: receipts.length, ruleName: rule.name }
}

exports.seedTemplate = seedTemplate
exports.DEMO_EMAIL = DEMO_EMAIL
exports.DEMO_PASSWORD = DEMO_PASSWORD
