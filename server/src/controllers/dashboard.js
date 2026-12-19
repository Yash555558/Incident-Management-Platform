const { z } = require('zod')
const dashboard = require('../services/dashboard')
const demo = require('../services/demo')
const { rangeQuery, resolveWindow } = require('../validators/dashboard')
const { id } = require('../validators/services')

const simulateSchema = z.strictObject({ serviceId: id.optional() })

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

exports.simulateIncident = async (req, res) => {
  const { serviceId } = simulateSchema.parse(req.body || {})
  const result = await demo.simulateIncident(req.user, serviceId)
  if (result.forbidden) return res.status(403).json({ error: 'Simulation is only available in demo workspaces.' })
  if (result.notFound) return res.status(404).json({ error: 'Service not found.' })
  res.status(201).json(result)
}
