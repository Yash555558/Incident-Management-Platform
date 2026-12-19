const Rule = require('../models/AlertRule')
const Log = require('../models/Log')
const Service = require('../models/Service')
const { statuses, collation } = require('../config/services')

exports.create = async (owner, input) => {
  await Service.init()
  return Service.create({ ...input, owner })
}

exports.find = (owner, _id) => Service.findOne({ owner, _id })
exports.remove = async (owner, _id) => {
  const service = await Service.findOneAndDelete({ owner, _id })
  if (service) await Promise.all([
    Rule.deleteMany({ owner, service: service._id }), Log.deleteMany({ service: service._id }),
  ])
  return service
}
exports.update = (owner, _id, changes) => Service.findOneAndUpdate(
  { owner, _id }, { $set: changes }, { returnDocument: 'after', runValidators: true }
)

exports.list = async (owner, { search, sort, order, page, limit, ...filters }) => {
  const match = { ...filters, owner }
  if (search) {
    const literal = new RegExp(search.replace(/[.*+?^$()|[\]\\]/g, '\\$&'), 'i')
    match.$or = [{ name: literal }, { description: literal }]
  }
  const direction = order === 'asc' ? 1 : -1
  const query = Service.find(match).sort({ [sort]: direction, _id: direction })
    .skip((page - 1) * limit).limit(limit).lean()
  if (sort === 'name') query.collation(collation)

  // Summary covers the whole workspace, independently of filters and pagination.
  const [services, total, groups] = await Promise.all([
    query, Service.countDocuments(match),
    Service.aggregate([{ $match: { owner } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
  ])
  const counts = Object.fromEntries(statuses.map(status => [status, 0]))
  for (const group of groups) counts[group._id] = group.count
  return {
    services, pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    summary: { total: groups.reduce((sum, group) => sum + group.count, 0), counts },
  }
}
