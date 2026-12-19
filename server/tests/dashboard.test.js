const request = require('supertest')
const { randomBytes } = require('node:crypto')
const { MongoMemoryServer } = require('mongodb-memory-server-core')
const app = require('../src/app')
const db = require('../src/config/database')
const Service = require('../src/models/Service')
const Log = require('../src/models/Log')
const AlertRule = require('../src/models/AlertRule')
const Alert = require('../src/models/Alert')
const Incident = require('../src/models/Incident')
const Activity = require('../src/models/IncidentActivity')
const User = require('../src/models/User')

const origin = 'http://localhost:5173'
const headers = { Origin: origin, 'X-OpsPulse': '1' }

let mongo, alice, bob, aliceUser, bobUser

async function account(name) {
  const agent = request.agent(app)
  await agent.post('/api/auth/register').set(headers).send({
    fullName: name,
    email: `${name.toLowerCase()}@example.com`,
    password: 'testing-only-123',
  }).expect(201)
  const user = await User.findOne({ email: `${name.toLowerCase()}@example.com` })
  return { agent, user }
}

beforeAll(async () => {
  app.locals.config = { CLIENT_ORIGIN: origin, JWT_SECRET: randomBytes(48).toString('hex') }
  mongo = await MongoMemoryServer.create({ binary: { version: '8.0.12' } })
  await db.connect(mongo.getUri())
  const a = await account('Alice')
  const b = await account('Bob')
  alice = a.agent
  aliceUser = a.user
  bob = b.agent
  bobUser = b.user
}, 1200000)

beforeEach(async () => {
  await Promise.all([Service, Log, AlertRule, Alert, Incident, Activity].map(m => m.deleteMany({})))
})

afterAll(async () => {
  await db.disconnect()
  await mongo?.stop()
})

test('rejects unauthorized requests across all dashboard endpoints', async () => {
  const endpoints = [
    '/api/dashboard/overview',
    '/api/dashboard/incident-trends',
    '/api/dashboard/service-health',
    '/api/dashboard/alert-distribution',
    '/api/dashboard/log-distribution',
    '/api/dashboard/recent-activity',
  ]
  for (const url of endpoints) {
    await request(app).get(url).expect(401)
  }
})

test('returns zeroed metrics, N/A performance, and zero-filled trends on empty database', async () => {
  const [ov, trends, health, alerts, logs, activity] = await Promise.all([
    alice.get('/api/dashboard/overview?range=7d').expect(200),
    alice.get('/api/dashboard/incident-trends?range=7d').expect(200),
    alice.get('/api/dashboard/service-health').expect(200),
    alice.get('/api/dashboard/alert-distribution?range=7d').expect(200),
    alice.get('/api/dashboard/log-distribution?range=7d').expect(200),
    alice.get('/api/dashboard/recent-activity').expect(200),
  ])

  expect(ov.body.current).toEqual({
    totalServices: 0,
    operationalServices: 0,
    degradedServices: 0,
    downServices: 0,
    maintenanceServices: 0,
    unknownServices: 0,
    activeIncidents: 0,
    criticalIncidents: 0,
    resolvedIncidents: 0,
    activeAlerts: 0,
    criticalAlerts: 0,
  })
  expect(ov.body.performance).toEqual({
    mttaMs: null,
    mttaSampleCount: 0,
    mttrMs: null,
    mttrSampleCount: 0,
  })
  expect(trends.body.trends).toHaveLength(7)
  expect(trends.body.trends.every(t => t.created === 0 && t.resolved === 0)).toBe(true)
  expect(health.body.services).toEqual([])
  expect(alerts.body.bySeverity.every(s => s.count === 0)).toBe(true)
  expect(logs.body.trends).toHaveLength(7)
  expect(logs.body.trends.every(t => t.total === 0 && t.errors === 0)).toBe(true)
  expect(activity.body.activities).toEqual([])
})

test('validates date-range parameters and rejects invalid or excessive custom ranges', async () => {
  await alice.get('/api/dashboard/overview?range=invalid').expect(400)
  await alice.get('/api/dashboard/overview?range=custom').expect(400)
  await alice.get('/api/dashboard/overview?range=custom&from=2026-01-10T00:00:00Z&to=2026-01-01T00:00:00Z').expect(400)
  await alice.get('/api/dashboard/overview?range=custom&from=2026-01-01T00:00:00Z&to=2026-06-01T00:00:00Z').expect(400)

  const res = await alice.get('/api/dashboard/incident-trends?range=24h').expect(200)
  expect(res.body.trends.length).toBeGreaterThanOrEqual(24)
  expect(res.body.window.granularity).toBe('hour')
})

test('calculates accurate KPIs, MTTA, MTTR, distributions, and excludes invalid timestamps', async () => {
  const now = Date.now()
  const min = 60 * 1000
  const hour = 60 * min

  const [svcA, svcB] = await Service.insertMany([
    { owner: aliceUser._id, name: 'Payment API', category: 'Backend API', environment: 'Production', status: 'Degraded' },
    { owner: aliceUser._id, name: 'Auth API', category: 'Authentication', environment: 'Production', status: 'Operational' },
  ])

  const rule = await AlertRule.create({
    owner: aliceUser._id, service: svcA._id, name: 'Payment Errors', logSeverity: 'ERROR',
    threshold: 5, windowMinutes: 10, severity: 'CRITICAL', enabled: true,
  })

  await Log.insertMany([
    { service: svcA._id, severity: 'ERROR', message: 'secret-token-should-not-leak', timestamp: new Date(now - 2 * hour) },
    { service: svcA._id, severity: 'FATAL', message: 'crash', timestamp: new Date(now - 1 * hour) },
    { service: svcB._id, severity: 'INFO', message: 'ok', timestamp: new Date(now - 3 * hour) },
    { service: svcB._id, severity: 'WARN', message: 'old log', timestamp: new Date(now - 10 * 24 * hour) },
  ])

  await Alert.insertMany([
    {
      owner: aliceUser._id, rule: rule._id, service: svcA._id, serviceName: svcA.name, environment: svcA.environment,
      title: 'Payment Errors', severity: 'CRITICAL', logSeverity: 'ERROR', status: 'ACTIVE',
      matchingCount: 6, threshold: 5, windowMinutes: 10,
      firstTriggeredAt: new Date(now - 2 * hour), lastDetectedAt: new Date(now - 1 * hour),
    },
    {
      owner: aliceUser._id, rule: rule._id, service: svcA._id, serviceName: svcA.name, environment: svcA.environment,
      title: 'Payment Errors', severity: 'HIGH', logSeverity: 'ERROR', status: 'RESOLVED',
      matchingCount: 5, threshold: 5, windowMinutes: 10,
      firstTriggeredAt: new Date(now - 4 * hour), lastDetectedAt: new Date(now - 3 * hour),
      resolvedAt: new Date(now - 3 * hour),
    },
  ])

  // Incident 1: TTA = 5 min, TTR = 25 min
  // Incident 2: TTA = 3 min, TTR = 15 min
  // Incident 3: Open (unacknowledged), counted in activeIncidents & criticalIncidents
  // Incident 4: Invalid negative timestamp (acknowledgedAt < createdAt), must be excluded from MTTA/MTTR
  const inc1 = await Incident.create({
    reference: 'INC-1001', owner: aliceUser._id, service: svcA._id, serviceName: svcA.name, environment: svcA.environment,
    title: 'Timeout 1', severity: 'HIGH', source: 'AUTOMATIC', status: 'RESOLVED',
    createdAt: new Date(now - 50 * min), acknowledgedAt: new Date(now - 45 * min),
    resolvedAt: new Date(now - 25 * min), resolutionSummary: 'Restarted gateway',
  })
  await Incident.create({
    reference: 'INC-1002', owner: aliceUser._id, service: svcB._id, serviceName: svcB.name, environment: svcB.environment,
    title: 'Latency spike', severity: 'MEDIUM', source: 'MANUAL', status: 'RESOLVED',
    createdAt: new Date(now - 40 * min), acknowledgedAt: new Date(now - 37 * min),
    resolvedAt: new Date(now - 25 * min), resolutionSummary: 'Scaled replicas',
  })
  await Incident.create({
    reference: 'INC-1003', owner: aliceUser._id, service: svcA._id, serviceName: svcA.name, environment: svcA.environment,
    title: 'Active outage', severity: 'CRITICAL', source: 'AUTOMATIC', status: 'OPEN',
    createdAt: new Date(now - 10 * min),
  })
  await Incident.create({
    reference: 'INC-1004', owner: aliceUser._id, service: svcA._id, serviceName: svcA.name, environment: svcA.environment,
    title: 'Corrupted timestamps', severity: 'LOW', source: 'MANUAL', status: 'RESOLVED',
    createdAt: new Date(now - 20 * min), acknowledgedAt: new Date(now - 30 * min),
    resolvedAt: new Date(now - 35 * min), resolutionSummary: 'Clock skew test',
  })

  await Activity.create({
    incident: inc1._id, sequence: 1, type: 'AUTOMATIC_CREATED', actorType: 'SYSTEM',
    newStatus: 'OPEN', description: 'Incident automatically created', timestamp: new Date(now - 50 * min),
  })

  const [ov, incTrends, health, alertDist, logDist, recent] = await Promise.all([
    alice.get('/api/dashboard/overview?range=7d').expect(200),
    alice.get('/api/dashboard/incident-trends?range=7d').expect(200),
    alice.get('/api/dashboard/service-health').expect(200),
    alice.get('/api/dashboard/alert-distribution?range=7d').expect(200),
    alice.get('/api/dashboard/log-distribution?range=7d').expect(200),
    alice.get('/api/dashboard/recent-activity').expect(200),
  ])

  expect(ov.body.current.totalServices).toBe(2)
  expect(ov.body.current.degradedServices).toBe(1)
  expect(ov.body.current.operationalServices).toBe(1)
  expect(ov.body.current.activeIncidents).toBe(1)
  expect(ov.body.current.criticalIncidents).toBe(1)
  expect(ov.body.current.resolvedIncidents).toBe(3)
  expect(ov.body.current.activeAlerts).toBe(1)
  expect(ov.body.current.criticalAlerts).toBe(1)

  expect(ov.body.range.totalLogs).toBe(3) // excludes 10-day-old log
  expect(ov.body.range.errorLogs).toBe(2)
  expect(ov.body.range.incidentsCreated).toBe(4)

  // MTTA = (5 + 3) / 2 = 4 min = 240000 ms (invalid inc4 excluded)
  expect(ov.body.performance.mttaSampleCount).toBe(2)
  expect(ov.body.performance.mttaMs).toBe(4 * min)
  // MTTR = (25 + 15) / 2 = 20 min = 1200000 ms (invalid inc4 excluded)
  expect(ov.body.performance.mttrSampleCount).toBe(2)
  expect(ov.body.performance.mttrMs).toBe(20 * min)

  expect(incTrends.body.bySource).toEqual([
    { source: 'AUTOMATIC', count: 2 },
    { source: 'MANUAL', count: 2 },
  ])

  expect(health.body.services[0].name).toBe('Payment API')
  expect(health.body.services[0].statusSource).toBe('manual')
  expect(health.body.services[0].activeIncidents).toBe(1)
  expect(health.body.services[0].activeAlerts).toBe(1)
  expect(health.body.services[0].lastActivityAt).toBeTruthy()

  expect(alertDist.body.recentCriticalAlerts).toHaveLength(1)
  expect(alertDist.body.topRules[0].title).toBe('Payment Errors')

  expect(JSON.stringify(logDist.body)).not.toContain('secret-token-should-not-leak')
  expect(logDist.body.topServices[0].errors).toBe(2)

  expect(recent.body.activities).toHaveLength(1)
  expect(recent.body.activities[0].incidentReference).toBe('INC-1001')
})

test('strictly isolates analytics between different users', async () => {
  const bobSvc = await Service.create({
    owner: bobUser._id, name: 'Bob Private Service', category: 'Database', environment: 'Production', status: 'Down',
  })
  await Log.create({ service: bobSvc._id, severity: 'FATAL', message: 'Bob secret crash', timestamp: new Date() })
  await Incident.create({
    reference: 'INC-2001', owner: bobUser._id, service: bobSvc._id, serviceName: bobSvc.name,
    environment: bobSvc.environment, title: 'Bob Outage', severity: 'CRITICAL', source: 'MANUAL', status: 'OPEN',
  })

  const [ov, health, recent] = await Promise.all([
    alice.get('/api/dashboard/overview?range=7d').expect(200),
    alice.get('/api/dashboard/service-health').expect(200),
    alice.get('/api/dashboard/recent-activity').expect(200),
  ])

  expect(ov.body.current.totalServices).toBe(0)
  expect(ov.body.current.activeIncidents).toBe(0)
  expect(ov.body.range.totalLogs).toBe(0)
  expect(health.body.services).toEqual([])
  expect(recent.body.activities).toEqual([])
})
