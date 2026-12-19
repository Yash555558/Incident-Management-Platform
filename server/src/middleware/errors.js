const { ZodError } = require('zod')

exports.notFound = (req, res) => res.status(404).json({ error: 'Route not found' })

exports.handleError = (err, req, res, next) => {
  if (res.headersSent) return next(err)
  if (err.incidentStatus) return res.status(err.incidentStatus).json({ error: err.message })
  if (err.code === 11000 && err.keyPattern?.service && err.keyPattern?.name) {
    return res.status(409).json({ error: 'This service already has a rule with that name.' })
  }
  if (err.code === 11000 && err.keyPattern?.owner && err.keyPattern?.name) {
    return res.status(409).json({ error: 'A service with this name already exists in this environment.' })
  }
  if (err.code === 11000 && err.keyPattern?.email) {
    return res.status(409).json({ error: 'This email is already registered.' })
  }
  if (err instanceof ZodError) {
    return res.status(400).json({ error: 'Invalid input', fields: err.issues.map(i => i.path.join('.')) })
  }
  if (err.status === 415) return res.status(415).json({ error: 'Unsupported request encoding' })
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' })
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Payload too large' })
  console.error('Unhandled request error', req.method, err.name)
  res.status(500).json({ error: 'Internal server error' })
}
