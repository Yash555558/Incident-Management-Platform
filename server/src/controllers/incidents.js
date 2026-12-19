const incidents = require('../services/incidents')
const schema = require('../validators/incidents')
const { id } = require('../validators/services')

exports.create = async (req, res) => {
  const incident = await incidents.create(req.user._id, schema.create.parse(req.body))
  res.status(201).json({ incident })
}
exports.list = async (req, res) => res.json(await incidents.list(req.user._id, schema.query.parse(req.query)))
exports.detail = async (req, res) => res.json({
  incident: await incidents.detail(req.user._id, id.parse(req.params.id)),
})
exports.timeline = async (req, res) => res.json({
  timeline: await incidents.timeline(req.user._id, id.parse(req.params.id)),
})
exports.change = action => async (req, res) => {
  const incident = await incidents.change(req.user._id, id.parse(req.params.id), action, schema[action].parse(req.body))
  res.status(action === 'comment' ? 201 : 200).json({ incident })
}
