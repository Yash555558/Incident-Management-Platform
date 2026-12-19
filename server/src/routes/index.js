const router = require('express').Router()
const { health } = require('../controllers/health')
const db = require('../config/database')

router.get('/health', health)
router.use((req, res, next) => {
  if (!db.isConnected()) return res.status(503).json({ error: 'Database temporarily unavailable.' })
  next()
})
router.use('/auth', require('./auth'))
router.use('/services', require('./services'))
router.use('/logs', require('./logs'))
const { rules, alerts } = require('./alerts')
router.use('/alert-rules', rules)
router.use('/alerts', alerts)
router.use('/incidents', require('./incidents'))
router.use('/dashboard', require('./dashboard'))
module.exports = router
