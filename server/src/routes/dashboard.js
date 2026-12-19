const router = require('express').Router()
const { requireUser } = require('../middleware/auth')
const dashboard = require('../controllers/dashboard')

router.use(requireUser)
router.get('/overview', dashboard.overview)
router.get('/incident-trends', dashboard.incidentTrends)
router.get('/service-health', dashboard.serviceHealth)
router.get('/alert-distribution', dashboard.alertDistribution)
router.get('/log-distribution', dashboard.logDistribution)
router.get('/recent-activity', dashboard.recentActivity)

module.exports = router
