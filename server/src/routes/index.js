const router = require('express').Router()
const { health } = require('../controllers/health')

router.use('/auth', require('./auth'))
router.use('/services', require('./services'))
router.use('/logs', require('./logs'))
const { rules, alerts } = require('./alerts')
router.use('/alert-rules', rules)
router.use('/alerts', alerts)
router.use('/incidents', require('./incidents'))
router.use('/dashboard', require('./dashboard'))
router.get('/health', health)
module.exports = router
