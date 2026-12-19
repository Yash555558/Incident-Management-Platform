const Incident = require('../models/Incident')
const Activity = require('../models/IncidentActivity')
const Service = require('../models/Service')
const Alert = require('../models/Alert')
const Log = require('../models/Log')
const sync = require('./incidentSync')

function fail(status, message) {
  throw Object.assign(new Error(message), { incidentStatus: status })
}

function present(doc) {
  const { pending, sequence, owner, __v, rule, ...incident } = doc.toObject()
  const elapsed = date => date ? Math.max(0, date - doc.createdAt) : null
  return { ...incident, metrics: { ageMs: elapsed(doc.resolvedAt || new Date()),
    acknowledgeMs: elapsed(doc.acknowledgedAt), resolveMs: elapsed(doc.resolvedAt) } }
}

async function flush(doc) {
  try { await sync.flush(doc) } catch (error) {
    console.error('Incident synchronization pending', doc.id, error.name)
    fail(503, 'Incident saved. History or alert synchronization pending. Refresh before retrying.')
  }
}

async function load(owner, _id) {
  const doc = await Incident.findOne({ owner, _id })
  if (!doc) fail(404, 'Incident not found.')
  if (doc.pending.length) {
    await flush(doc)
    return Incident.findOne({ owner, _id })
  }
  return doc
}

exports.create = async (owner, input) => {
  const service = await Service.findOne({ owner, _id: input.service })
  if (!service) fail(404, 'Service not found.')
  await Incident.init()
  const doc = new Incident({ ...input, owner, reference: await Incident.nextReference(), source: 'MANUAL',
    serviceName: service.name, environment: service.environment })
  sync.record(doc, 'MANUAL_CREATED', 'Incident created manually', owner, { newStatus: 'OPEN' })
  await doc.save()
  await flush(doc)
  return present(doc)
}

const stages = {
  ACKNOWLEDGED: ['OPEN', 'acknowledgedAt', 'Incident acknowledged'],
  INVESTIGATING: ['ACKNOWLEDGED', 'investigationStartedAt', 'Investigation started'],
  RESOLVED: ['INVESTIGATING', 'resolvedAt', 'Incident resolved'],
}
exports.change = async (owner, id, action, input) => {
  const doc = await load(owner, id)
  if (doc.status === 'RESOLVED') fail(409, 'Resolved incidents cannot be modified.')
  if (action === 'status') {
    const [previousStatus, field, text] = stages[input.status]
    if (doc.status !== previousStatus) fail(409, 'Invalid incident status transition.')
    doc[field] = new Date()
    doc.status = input.status
    if (input.resolutionSummary) doc.resolutionSummary = input.resolutionSummary
    sync.record(doc, doc.status, text, owner, { previousStatus, newStatus: doc.status })
  } else if (action === 'comment') {
    if (doc.status !== 'INVESTIGATING') fail(409, 'Start investigation before adding notes.')
    sync.record(doc, 'COMMENT', input.comment, owner)
  } else {
    if (input.severity && input.severity !== doc.severity) {
      sync.record(doc, 'SEVERITY_UPDATED', 'Severity changed from ' + doc.severity + ' to ' + input.severity,
        owner, { metadata: { from: doc.severity, to: input.severity } })
    }
    if (['title', 'description'].some(key => key in input && input[key] !== doc[key]))
      sync.record(doc, 'UPDATED', 'Incident details updated', owner)
    doc.set(input)
  }
  try { await doc.save() } catch (error) {
    if (error.name === 'VersionError') fail(409, 'Incident changed. Refresh before retrying.')
    throw error
  }
  await flush(doc)
  return present(doc)
}

exports.timeline = async (owner, id) => {
  const doc = await load(owner, id)
  return Activity.find({ incident: doc._id }).sort({ sequence: 1 })
    .select('-incident').populate('actor', 'fullName -_id').lean()
}

exports.detail = async (owner, id) => {
  const doc = await load(owner, id)
  const incident = present(doc)
  const scope = { owner, service: doc.service }
  const alerts = await Alert.find({ ...scope, _id: { $in: doc.links.map(link => link.alert) } })
    .select('title severity status matchingCount logSeverity firstTriggeredAt evidence threshold windowMinutes').lean()
  const exists = await Service.exists({ _id: doc.service, owner })
  const logs = exists ? await Log.find({ service: doc.service, _id: { $in: alerts.flatMap(a => a.evidence) } })
    .select('severity message ingestedAt').lean() : []
  const byId = new Map(logs.map(log => [String(log._id), log]))
  const byAlert = new Map(alerts.map(alert => [String(alert._id), alert]))
  incident.links = doc.links.map(link => {
    const alert = byAlert.get(String(link.alert))
    if (!alert) return { ...link.toObject(), unavailable: true }
    return { ...alert, evidence: alert.evidence.map(id => byId.get(String(id))).filter(Boolean) }
  })
  incident.serviceArchived = !exists
  return incident
}

exports.list = async (owner, { page, limit, order, sort, search, ...filters }) => {
  const match = { owner, ...filters }
  if (search) {
    const literal = new RegExp(search.replace(/[.*+?^$()|[\]\\]/g, '\\$&'), 'i')
    match.$or = [{ reference: literal }, { title: literal }]
  }
  const direction = order === 'desc' ? -1 : 1
  const [rows, total, services, groups] = await Promise.all([
    Incident.find(match).select('-pending -links -description -resolutionSummary')
      .sort({ [sort]: direction, _id: direction }).skip((page - 1) * limit).limit(limit),
    Incident.countDocuments(match),
    Service.find({ owner }).select('name environment').sort({ name: 1 }).lean(),
    Incident.aggregate([{ $match: { owner } }, { $group: {
      _id: { status: '$status', severity: '$severity' }, count: { $sum: 1 },
    } }]),
  ])
  const counts = { OPEN: 0, ACKNOWLEDGED: 0, INVESTIGATING: 0, RESOLVED: 0, CRITICAL: 0 }
  for (const { _id, count } of groups) {
    counts[_id.status] += count
    if (_id.severity === 'CRITICAL' && _id.status !== 'RESOLVED') counts.CRITICAL += count
  }
  return { incidents: rows.map(present), services, counts, pagination: { page, limit, total, pages: Math.ceil(total / limit) } }
}
