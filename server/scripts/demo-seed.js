require('dotenv/config')
const bcrypt = require('bcrypt')
const mongoose = require('mongoose')
const User = require('../src/models/User')
const Service = require('../src/models/Service')
const Log = require('../src/models/Log')
const AlertRule = require('../src/models/AlertRule')
const Alert = require('../src/models/Alert')
const Incident = require('../src/models/Incident')
const IncidentActivity = require('../src/models/IncidentActivity')

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

function assertSafeEnvironment() {
  if (process.env.NODE_ENV !== 'development') {
    throw new Error('demo:seed only runs when NODE_ENV=development.')
  }
  const uri = process.env.MONGODB_URI || ''
  const isLocal = /^mongodb(?:\+srv)?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\//i.test(uri)
  if (!uri || (!isLocal && process.env.OPSPULSE_ALLOW_DEMO_SEED !== '1')) {
    throw new Error('Refusing to seed non-local database. Set local MONGODB_URI or OPSPULSE_ALLOW_DEMO_SEED=1.')
  }
}

async function resetDemoUser(ownerId) {
  const serviceIds = await Service.distinct('_id', { owner: ownerId })
  const incidentIds = await Incident.distinct('_id', { owner: ownerId })
  await Promise.all([
    IncidentActivity.deleteMany({ incident: { $in: incidentIds } }),
    Incident.deleteMany({ owner: ownerId }),
    Alert.deleteMany({ owner: ownerId }),
    AlertRule.deleteMany({ owner: ownerId }),
    Log.deleteMany({ service: { $in: serviceIds } }),
    Service.deleteMany({ owner: ownerId }),
  ])
}

async function run() {
  assertSafeEnvironment()
  const email = (process.env.OPSPULSE_DEMO_EMAIL || 'demo@opspulse.local').toLowerCase()
  const password = process.env.OPSPULSE_DEMO_PASSWORD || 'OpsPulseDemo123!'
  const reset = process.argv.includes('--reset-demo')

  await mongoose.connect(process.env.MONGODB_URI)

  let user = await User.findOne({ email })
  if (!user) {
    user = await User.create({
      fullName: 'OpsPulse Demo',
      email,
      passwordHash: await bcrypt.hash(password, 10),
    })
  }

  const existingServices = await Service.countDocuments({ owner: user._id })
  if (existingServices > 0 && !reset) {
    console.log(`Demo user ${email} already has ${existingServices} services. Pass --reset-demo to recreate demo data.`)
    return
  }

  if (reset) {
    await resetDemoUser(user._id)
  }

  const now = Date.now()
  const services = await Service.insertMany([
    { owner: user._id, name: 'Payment API', category: 'Backend API', environment: 'Production', status: 'Degraded', description: 'Handles checkout and card authorizations.' },
    { owner: user._id, name: 'Authentication Service', category: 'Authentication', environment: 'Production', status: 'Operational', description: 'Issues and validates session tokens.' },
    { owner: user._id, name: 'Database Service', category: 'Database', environment: 'Production', status: 'Down', description: 'Primary ledger and replica cluster.' },
    { owner: user._id, name: 'Frontend Application', category: 'Frontend Application', environment: 'Production', status: 'Operational', description: 'Customer web portal.' },
  ])

  const [payment, auth, db, frontend] = services

  const logSpecs = [
    [payment._id, 'ERROR', '[DEMO] Payment gateway timeout on upstream provider', 2 * HOUR],
    [payment._id, 'ERROR', '[DEMO] Retry budget exceeded for checkout charge', 2 * HOUR + 5 * 60000],
    [payment._id, 'WARN', '[DEMO] Elevated p95 latency on /v1/charges', 5 * HOUR],
    [payment._id, 'INFO', '[DEMO] Webhook batch reconciled', 1 * DAY],
    [auth._id, 'INFO', '[DEMO] Token rotation completed', 6 * HOUR],
    [auth._id, 'DEBUG', '[DEMO] Session cache hit ratio 99.1%', 2 * DAY],
    [db._id, 'FATAL', '[DEMO] Primary write connection pool exhausted', 3 * HOUR],
    [db._id, 'ERROR', '[DEMO] Replica lag exceeded 5000ms threshold', 4 * HOUR],
    [db._id, 'ERROR', '[DEMO] Query deadline exceeded on ledger_entries', 3 * DAY],
    [frontend._id, 'INFO', '[DEMO] Static asset bundle deployed', 4 * DAY],
    [frontend._id, 'WARN', '[DEMO] Client retry triggered on /api/checkout', 1 * DAY],
  ]

  const logs = await Log.insertMany(
    logSpecs.map(([service, severity, message, age]) => ({
      service,
      severity,
      message,
      timestamp: new Date(now - age),
      ingestedAt: new Date(now - age),
      source: 'demo-seed',
    })),
  )

  const rules = await AlertRule.insertMany([
    { owner: user._id, service: payment._id, name: 'Payment API Failure', logSeverity: 'ERROR', threshold: 5, windowMinutes: 10, severity: 'CRITICAL', enabled: true },
    { owner: user._id, service: db._id, name: 'Database Cluster Fatal', logSeverity: 'FATAL', threshold: 1, windowMinutes: 5, severity: 'CRITICAL', enabled: true },
    { owner: user._id, service: auth._id, name: 'Auth Latency Warnings', logSeverity: 'WARN', threshold: 10, windowMinutes: 15, severity: 'MEDIUM', enabled: true },
  ])

  const paymentLogs = logs.filter(l => l.service.equals(payment._id)).map(l => l._id)
  const dbLogs = logs.filter(l => l.service.equals(db._id)).map(l => l._id)

  const alerts = await Alert.insertMany([
    {
      owner: user._id, rule: rules[0]._id, service: payment._id, serviceName: payment.name, environment: payment.environment,
      title: 'Payment API Failure', severity: 'CRITICAL', logSeverity: 'ERROR', status: 'ACTIVE',
      matchingCount: 7, threshold: 5, windowMinutes: 10,
      firstTriggeredAt: new Date(now - 2 * HOUR), lastDetectedAt: new Date(now - 30 * 60000),
      evidence: paymentLogs.slice(0, 2),
    },
    {
      owner: user._id, rule: rules[1]._id, service: db._id, serviceName: db.name, environment: db.environment,
      title: 'Database Cluster Fatal', severity: 'CRITICAL', logSeverity: 'FATAL', status: 'ACKNOWLEDGED',
      matchingCount: 3, threshold: 1, windowMinutes: 5,
      firstTriggeredAt: new Date(now - 3 * HOUR), lastDetectedAt: new Date(now - 2 * HOUR),
      acknowledgedAt: new Date(now - 2.5 * HOUR),
      evidence: dbLogs.slice(0, 2),
    },
    {
      owner: user._id, rule: rules[0]._id, service: payment._id, serviceName: payment.name, environment: payment.environment,
      title: 'Payment API Failure', severity: 'HIGH', logSeverity: 'ERROR', status: 'RESOLVED',
      matchingCount: 5, threshold: 5, windowMinutes: 10,
      firstTriggeredAt: new Date(now - 3 * DAY), lastDetectedAt: new Date(now - 3 * DAY + 10 * 60000),
      acknowledgedAt: new Date(now - 3 * DAY + 4 * 60000),
      resolvedAt: new Date(now - 3 * DAY + 24 * 60000),
      evidence: paymentLogs.slice(0, 1),
    },
  ])

  const incidents = await Incident.insertMany([
    {
      reference: await Incident.nextReference(),
      owner: user._id, service: payment._id, serviceName: payment.name, environment: payment.environment,
      rule: rules[0]._id, title: 'Payment API Gateway Timeout', severity: 'CRITICAL', source: 'AUTOMATIC', status: 'INVESTIGATING',
      description: 'Upstream payment gateway timeouts affecting checkout.',
      links: [{ alert: alerts[0]._id, title: alerts[0].title, severity: alerts[0].severity, firstTriggeredAt: alerts[0].firstTriggeredAt, matchingCount: 7 }],
      createdAt: new Date(now - 2 * HOUR), acknowledgedAt: new Date(now - 2 * HOUR + 5 * 60000), investigationStartedAt: new Date(now - 2 * HOUR + 10 * 60000),
      sequence: 3,
    },
    {
      reference: await Incident.nextReference(),
      owner: user._id, service: db._id, serviceName: db.name, environment: db.environment,
      rule: rules[1]._id, title: 'Database Connection Pool Exhaustion', severity: 'CRITICAL', source: 'AUTOMATIC', status: 'OPEN',
      description: 'Primary cluster write pool saturated.',
      links: [{ alert: alerts[1]._id, title: alerts[1].title, severity: alerts[1].severity, firstTriggeredAt: alerts[1].firstTriggeredAt, matchingCount: 3 }],
      createdAt: new Date(now - 3 * HOUR),
      sequence: 1,
    },
    {
      reference: await Incident.nextReference(),
      owner: user._id, service: payment._id, serviceName: payment.name, environment: payment.environment,
      rule: rules[0]._id, title: 'Earlier Payment Gateway Degraded State', severity: 'HIGH', source: 'AUTOMATIC', status: 'RESOLVED',
      description: 'Resolved after switching to backup processor.',
      links: [{ alert: alerts[2]._id, title: alerts[2].title, severity: alerts[2].severity, firstTriggeredAt: alerts[2].firstTriggeredAt, matchingCount: 5 }],
      createdAt: new Date(now - 3 * DAY), acknowledgedAt: new Date(now - 3 * DAY + 4 * 60000),
      investigationStartedAt: new Date(now - 3 * DAY + 8 * 60000), resolvedAt: new Date(now - 3 * DAY + 24 * 60000),
      resolutionSummary: 'Failed over payment gateway routing to secondary region.',
      sequence: 4,
    },
    {
      reference: await Incident.nextReference(),
      owner: user._id, service: auth._id, serviceName: auth.name, environment: auth.environment,
      title: 'Manual Token Refresh Latency Check', severity: 'MEDIUM', source: 'MANUAL', status: 'RESOLVED',
      description: 'Investigated brief spike in refresh latency.',
      createdAt: new Date(now - 5 * DAY), acknowledgedAt: new Date(now - 5 * DAY + 3 * 60000),
      investigationStartedAt: new Date(now - 5 * DAY + 6 * 60000), resolvedAt: new Date(now - 5 * DAY + 18 * 60000),
      resolutionSummary: 'Adjusted Redis connection pool timeout settings.',
      sequence: 4,
    },
  ])

  await IncidentActivity.insertMany([
    { incident: incidents[0]._id, sequence: 1, type: 'AUTOMATIC_CREATED', actorType: 'SYSTEM', newStatus: 'OPEN', description: 'Incident automatically created from Payment API Failure', timestamp: new Date(now - 2 * HOUR) },
    { incident: incidents[0]._id, sequence: 2, type: 'ACKNOWLEDGED', actor: user._id, actorType: 'USER', previousStatus: 'OPEN', newStatus: 'ACKNOWLEDGED', description: 'Incident acknowledged', timestamp: new Date(now - 2 * HOUR + 5 * 60000) },
    { incident: incidents[0]._id, sequence: 3, type: 'INVESTIGATING', actor: user._id, actorType: 'USER', previousStatus: 'ACKNOWLEDGED', newStatus: 'INVESTIGATING', description: 'Investigation started', timestamp: new Date(now - 2 * HOUR + 10 * 60000) },
    { incident: incidents[1]._id, sequence: 1, type: 'AUTOMATIC_CREATED', actorType: 'SYSTEM', newStatus: 'OPEN', description: 'Incident automatically created from Database Cluster Fatal', timestamp: new Date(now - 3 * HOUR) },
    { incident: incidents[2]._id, sequence: 1, type: 'AUTOMATIC_CREATED', actorType: 'SYSTEM', newStatus: 'OPEN', description: 'Incident automatically created', timestamp: new Date(now - 3 * DAY) },
    { incident: incidents[2]._id, sequence: 4, type: 'RESOLVED', actor: user._id, actorType: 'USER', previousStatus: 'INVESTIGATING', newStatus: 'RESOLVED', description: 'Incident resolved', timestamp: new Date(now - 3 * DAY + 24 * 60000) },
  ])

  console.log(`Seeded OpsPulse demo data for ${email} (${services.length} services, ${logs.length} logs, ${alerts.length} alerts, ${incidents.length} incidents).`)
}

run()
  .catch(err => {
    console.error(err.message)
    process.exitCode = 1
  })
  .finally(() => mongoose.disconnect())
