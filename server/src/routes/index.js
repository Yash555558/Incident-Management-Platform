const router = require('express').Router()
const { health } = require('../controllers/health')

router.use('/auth', require('./auth'))
router.use('/services', require('./services'))
router.use('/logs', require('./logs'))
router.get('/health', health)
module.exports = router
