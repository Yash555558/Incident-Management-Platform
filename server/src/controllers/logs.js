const logs = require('../services/logs')
const schema = require('../validators/logs')
const { id } = require('../validators/services')

exports.ingest = async (req, res) => {
  const event = schema.event.parse(req.body)
  res.status(201).json(await logs.ingest(req.serviceId, event))
}

exports.list = async (req, res) => {
  const query = schema.query.parse(req.query)
  if (req.params.id) query.service = id.parse(req.params.id)
  const result = await logs.list(req.user._id, query)
  if (!result) return res.status(404).json({ error: 'Service not found.' })
  res.json(result)
}

exports.find = async (req, res) => {
  const log = await logs.find(req.user._id, id.parse(req.params.id))
  if (!log?.service) return res.status(404).json({ error: 'Log not found.' })
  res.json({ log })
}
