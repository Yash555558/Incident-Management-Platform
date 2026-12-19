const service = require('../services/alerts')
const schema = require('../validators/alerts')
const { id } = require('../validators/services')

function respond(res, record, rules, status = 200) {
  if (!record) return res.status(404).json({ error: 'Resource not found.' })
  if (record.conflict) return res.status(409).json({ error: rules
    ? 'Resolve the open alert before changing its service or trigger conditions.'
    : 'This transition is no longer available. Refresh the alert.' })
  if (status === 204) return res.status(status).end()
  res.status(status).json({ [rules ? 'rule' : 'alert']: record })
}

exports.list = rules => async (req, res) => {
  const query = (rules ? schema.rules : schema.alerts).parse(req.query)
  res.json(await service.list(rules, req.user._id, query))
}
exports.find = rules => async (req, res) => {
  respond(res, await service.find(rules, req.user._id, id.parse(req.params.id)), rules)
}
exports.save = async (req, res) => {
  const ruleId = req.params.id ? id.parse(req.params.id) : null
  const input = (ruleId ? schema.update : schema.create).parse(req.body)
  respond(res, await service.saveRule(req.user._id, ruleId, input), true, ruleId ? 200 : 201)
}
exports.remove = async (req, res) => {
  if (req.user.isDemoTemplate) {
    return res.status(403).json({ error: 'Shared demo template cannot be deleted. Use Launch Interactive Demo for an isolated workspace.' })
  }
  respond(res, await service.remove(req.user._id, id.parse(req.params.id)), true, 204)
}
exports.transition = resolve => async (req, res) => {
  respond(res, await service.transition(req.user._id, id.parse(req.params.id), resolve), false)
}
