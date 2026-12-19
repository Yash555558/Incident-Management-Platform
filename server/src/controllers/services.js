const services = require('../services/services')
const schema = require('../validators/services')

exports.create = async (req, res) => {
  const service = await services.create(req.user._id, schema.create.parse(req.body))
  res.status(201).json({ service })
}

exports.list = async (req, res) => {
  res.json(await services.list(req.user._id, schema.query.parse(req.query)))
}

function respond(res, service, deleted = false) {
  if (!service) return res.status(404).json({ error: 'Service not found.' })
  if (deleted) return res.status(204).end()
  res.json({ service })
}

exports.find = async (req, res) => {
  respond(res, await services.find(req.user._id, schema.id.parse(req.params.id)))
}

exports.update = async (req, res) => {
  const id = schema.id.parse(req.params.id)
  respond(res, await services.update(req.user._id, id, schema.update.parse(req.body)))
}

exports.remove = async (req, res) => {
  if (req.user.isDemoTemplate) {
    return res.status(403).json({ error: 'Shared demo template cannot be deleted. Use Launch Interactive Demo for an isolated workspace.' })
  }
  respond(res, await services.remove(req.user._id, schema.id.parse(req.params.id)), true)
}
