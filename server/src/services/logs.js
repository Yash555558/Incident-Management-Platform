const engine = require('./alertEvaluation')
const Service = require('../models/Service')
const Log = require('../models/Log')

exports.ingest = async (service, event) => {
  const log = await Log.create({ ...event, service, timestamp: event.timestamp ?? new Date() })
  const receipt = { id: log.id, ingestedAt: log.ingestedAt }
  try {
    await engine.evaluate(log)
  } catch (error) {
    receipt.warning = 'Alert evaluation or incident association incomplete. Do not resubmit.'
    console.error('Alert evaluation failed', log.id, error.name, Array.isArray(error.cause) ? error.cause : [])
    await Log.updateOne({ _id: log._id }, { $set: { evaluationFailedAt: new Date() } })
      .catch(() => console.error('Could not mark failed evaluation', log.id))
  }
  return receipt
}

exports.find = async (owner, _id) => {
  const services = await Service.distinct('_id', { owner })
  return Log.findOne({ _id, service: { $in: services } })
    .populate('service', 'name environment').lean()
}

exports.list = async (owner, { service, severity, search, from, to, order, page, limit }) => {
  const services = await Service.find({ owner }).select('name environment').sort({ name: 1 }).lean()
  const ids = services.map(item => item._id)
  const match = { service: { $in: ids } }
  if (service) {
    match.service = ids.find(id => id.equals(service))
    if (!match.service) return null
  }
  if (severity) match.severity = severity
  if (from || to) {
    match.timestamp = {}
    if (from) match.timestamp.$gte = from
    if (to) match.timestamp.$lte = to
  }
  if (search) {
    const pattern = new RegExp(search.replace(/[.*+?^$()|[\]\\]/g, '\\$&'), 'i')
    match.$or = ['message', 'source', 'requestId'].map(field => ({ [field]: pattern }))
  }
  const direction = order === 'asc' ? 1 : -1
  const [logs, groups] = await Promise.all([
    Log.find(match).select('-metadata').sort({ timestamp: direction, _id: direction })
      .skip((page - 1) * limit).limit(limit).lean(),
    Log.aggregate([{ $match: match }, { $group: { _id: '$severity', count: { $sum: 1 } } }]),
  ])
  const counts = Object.fromEntries(Log.levels.map(level => [level, 0]))
  for (const group of groups) counts[group._id] = group.count
  const total = groups.reduce((sum, group) => sum + group.count, 0)
  return { logs, services, counts, pagination: { total, page, limit, pages: Math.ceil(total / limit) } }
}
