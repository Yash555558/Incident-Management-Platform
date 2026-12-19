const keys = require('../services/apiKeys')

module.exports = async function requireApiKey(req, res, next) {
  const service = await keys.resolve(req.get('X-API-Key'))
  if (!service) return res.status(401).json({ error: 'Invalid or missing API key.' })
  req.serviceId = service._id
  next()
}
