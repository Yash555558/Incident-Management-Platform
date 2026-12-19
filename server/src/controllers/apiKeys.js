const keys = require('../services/apiKeys')
const { id } = require('../validators/services')

exports.change = action => async (req, res) => {
  const result = await keys.change(req.user._id, id.parse(req.params.id), action)
  if (!result) return res.status(404).json({ error: 'Service not found.' })
  if (result.conflict) return res.status(409).json({ error: 'Key state changed. Reload the service and try again.' })
  res.status(action === 'generate' ? 201 : 200).json(result)
}
