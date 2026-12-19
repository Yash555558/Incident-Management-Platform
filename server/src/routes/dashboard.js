const router = require('express').Router()
const { rateLimit } = require('express-rate-limit')
const { requireUser } = require('../middleware/auth')
const dashboard = require('../controllers/dashboard')

const simLimit = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false,
  keyGenerator: req => String(req.user._id),
  message: { error: 'Simulation limit reached. Please wait a moment.' },
})

router.use(requireUser)
router.get('/overview', dashboard.overview)
router.get('/incident-trends', dashboard.incidentTrends)
router.get('/service-health', dashboard.serviceHealth)
router.get('/alert-distribution', dashboard.alertDistribution)
router.get('/log-distribution', dashboard.logDistribution)
router.get('/recent-activity', dashboard.recentActivity)
router.post('/simulate-incident', simLimit, dashboard.simulateIncident)

module.exports = router
