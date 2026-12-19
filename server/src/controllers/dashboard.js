const dashboard = require('../services/dashboard')
const { rangeQuery, resolveWindow } = require('../validators/dashboard')

exports.overview = async (req, res) => {
  const window = resolveWindow(rangeQuery.parse(req.query))
  res.json(await dashboard.overview(req.user._id, window))
}

exports.incidentTrends = async (req, res) => {
  const window = resolveWindow(rangeQuery.parse(req.query))
  res.json(await dashboard.incidentTrends(req.user._id, window))
}

exports.serviceHealth = async (req, res) => {
  res.json(await dashboard.serviceHealth(req.user._id))
}

exports.alertDistribution = async (req, res) => {
  const window = resolveWindow(rangeQuery.parse(req.query))
  res.json(await dashboard.alertDistribution(req.user._id, window))
}

exports.logDistribution = async (req, res) => {
  const window = resolveWindow(rangeQuery.parse(req.query))
  res.json(await dashboard.logDistribution(req.user._id, window))
}

exports.recentActivity = async (req, res) => {
  res.json(await dashboard.recentActivity(req.user._id))
}
