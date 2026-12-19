const Alert = require('../models/Alert')
const Rule = require('../models/AlertRule')
const Service = require('../models/Service')

exports.saveRule = async (owner, _id, input) => {
  if (input.service && !await Service.exists({ _id: input.service, owner })) return null
  if (!_id) {
    await Rule.init()
    return Rule.create({ ...input, owner })
  }
  const existing = await Rule.findOne({ _id, owner })
  if (!existing) return null
  const changed = ['service', 'logSeverity', 'threshold', 'windowMinutes'].some(field =>
    field in input && String(existing[field]) !== String(input[field]))
  if (changed && await Alert.exists({ owner, rule: _id, status: { $in: Alert.openStatuses } }))
    return { conflict: true }
  return Rule.findOneAndUpdate({ _id, owner }, { $set: input }, { returnDocument: 'after', runValidators: true })
}

exports.find = (rules, owner, _id) => (rules ? Rule : Alert).findOne({ owner, _id })
exports.remove = (owner, _id) => Rule.findOneAndDelete({ owner, _id })

exports.transition = async (owner, _id, resolve) => {
  const status = resolve ? { $in: Alert.openStatuses } : 'ACTIVE'
  const changes = resolve ? { status: 'RESOLVED', resolvedAt: new Date() }
    : { status: 'ACKNOWLEDGED', acknowledgedAt: new Date() }
  const alert = await Alert.findOneAndUpdate({ owner, _id, status }, { $set: changes }, { returnDocument: 'after' })
  if (alert) return alert
  return await Alert.exists({ owner, _id }) ? { conflict: true } : null
}

async function summary(owner) {
  const counts = { ACTIVE: 0, ACKNOWLEDGED: 0, RESOLVED: 0, CRITICAL: 0 }
  const groups = await Alert.aggregate([
    { $match: { owner } },
    { $group: { _id: { status: '$status', severity: '$severity' }, count: { $sum: 1 } } },
  ])
  for (const { _id, count } of groups) {
    counts[_id.status] += count
    if (_id.severity === 'CRITICAL' && _id.status !== 'RESOLVED') counts.CRITICAL += count
  }
  return counts
}

exports.list = async (rules, owner, { page, limit, order, sort, search, ...filters }) => {
  const Model = rules ? Rule : Alert
  const match = { ...filters, owner }
  if (search) {
    const literal = new RegExp(search.replace(/[.*+?^$()|[\]\\]/g, '\\$&'), 'i')
    const fields = rules ? ['name', 'description'] : ['title', 'description', 'serviceName']
    match.$or = fields.map(field => ({ [field]: literal }))
  }
  const direction = order === 'asc' ? 1 : -1
  const [items, total, services, counts] = await Promise.all([
    Model.find(match).sort({ [sort || 'updatedAt']: direction, _id: direction })
      .skip((page - 1) * limit).limit(limit).lean(),
    Model.countDocuments(match),
    Service.find({ owner }).select('name environment').sort({ name: 1 }).lean(),
    rules ? undefined : summary(owner),
  ])
  return { [rules ? 'rules' : 'alerts']: items, services, counts,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) } }
}
