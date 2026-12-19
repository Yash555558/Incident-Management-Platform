const auth = require('../services/auth')
const demo = require('../services/demo')
const schemas = require('../validators/auth')

function options(req) {
  return {
    httpOnly: true, secure: req.app.locals.config.NODE_ENV === 'production',
    sameSite: 'lax', path: '/api',
  }
}

async function signIn(req, res, user, status) {
  const { token, maxAge } = await auth.issue(user, req.app.locals.config.JWT_SECRET)
  res.cookie('opspulse', token, { ...options(req), maxAge })
  res.status(status).json({ user: user.publicProfile() })
}

exports.register = async (req, res) => {
  const user = await auth.register(schemas.register.parse(req.body))
  return signIn(req, res, user, 201)
}

exports.login = async (req, res) => {
  const user = await auth.login(schemas.login.parse(req.body))
  if (!user) return res.status(401).json({ error: 'Invalid email or password.' })
  return signIn(req, res, user, 200)
}

exports.me = (req, res) => res.json({ user: req.user.publicProfile() })

exports.logout = async (req, res) => {
  await auth.revoke(req.sessionId)
  res.clearCookie('opspulse', options(req)).sendStatus(204)
}

exports.demo = async (req, res) => {
  const user = await demo.launchDemoSession()
  return signIn(req, res, user, 201)
}

exports.resetDemo = async (req, res) => {
  const result = await demo.resetDemoWorkspace(req.user)
  if (result.forbidden) return res.status(403).json({ error: 'Only isolated demo workspaces can be reset.' })
  res.json({ ok: true })
}
