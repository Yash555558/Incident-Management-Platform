const auth = require('../services/auth')

exports.requireUser = async (req, res, next) => {
  const session = await auth.lookup(req.cookies.opspulse, req.app.locals.config.JWT_SECRET)
  if (!session?.user) return res.status(401).json({ error: 'Please sign in again.' })
  req.user = session.user
  req.sessionId = session.id
  next()
}

exports.checkOrigin = (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
  if (!req.get('Origin') || req.get('Origin') !== req.app.locals.config?.CLIENT_ORIGIN ||
      req.get('X-OpsPulse') !== '1') {
    return res.status(403).json({ error: 'Request origin or CSRF header rejected.' })
  }
  next()
}
