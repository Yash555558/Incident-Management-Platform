const router = require('express').Router()
const { rateLimit } = require('express-rate-limit')
const { requireUser } = require('../middleware/auth')
const controller = require('../controllers/auth')
const db = require('../config/database')

const limit = count => rateLimit({
  windowMs: 15 * 60 * 1000, limit: count, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'Too many requests. Please try again later.' },
})
const credentials = limit(15)

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')
  if (!db.isConnected()) return res.status(503).json({ error: 'Authentication temporarily unavailable.' })
  next()
})
router.use(limit(300))
router.post('/register', credentials, controller.register)
router.post('/login', credentials, controller.login)
router.post('/demo', limit(10), controller.demo)
router.post('/demo/reset', requireUser, controller.resetDemo)
router.get('/me', requireUser, controller.me)
router.post('/logout', requireUser, controller.logout)
module.exports = router
