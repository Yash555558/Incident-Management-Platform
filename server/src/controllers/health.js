const { getHealth } = require('../services/health')

exports.health = (req, res) => {
  const health = getHealth()
  res.set('Cache-Control', 'no-store').status(health.status === 'ok' ? 200 : 503).json(health)
}
