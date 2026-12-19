const request = require('supertest')
const { randomBytes } = require('node:crypto')
const { MongoMemoryServer } = require('mongodb-memory-server-core')
const app = require('../src/app')
const db = require('../src/config/database')
const demo = require('../src/services/demo')
const User = require('../src/models/User')
const Session = require('../src/models/Session')
const Service = require('../src/models/Service')
const Log = require('../src/models/Log')
const AlertRule = require('../src/models/AlertRule')
const Alert = require('../src/models/Alert')
const Incident = require('../src/models/Incident')
const Activity = require('../src/models/IncidentActivity')

const origin = 'http://localhost:5173'
const headers = { Origin: origin, 'X-OpsPulse': '1' }

let mongo

beforeAll(async () => {
  app.locals.config = { CLIENT_ORIGIN: origin, JWT_SECRET: randomBytes(48).toString('hex') }
  mongo = await MongoMemoryServer.create({ binary: { version: '8.0.12' } })
  await db.connect(mongo.getUri())
}, 1200000)

beforeEach(async () => {
  await Promise.all([User, Session, Service, Log, AlertRule, Alert, Incident, Activity].map(m => m.deleteMany({})))
})

afterAll(async () => {
  await db.disconnect()
  await mongo?.stop()
})

test('seedTemplate populates complete dataset idempotently', async () => {
  const first = await demo.seedTemplate()
  expect(first.created).toBe(true)
  expect(first.counts).toEqual({
    users: 1, services: 8, logs: 360, rules: 10, alerts: 18, incidents: 12, activities: 57,
  })

  const second = await demo.seedTemplate()
  expect(second.created).toBe(false)
  expect(second.counts).toEqual(first.counts)
})

test('demo credentials authenticate and protect shared template from deletion', async () => {
  await demo.seedTemplate()
  const agent = request.agent(app)
  const loginRes = await agent.post('/api/auth/login').set(headers).send({
    email: demo.DEMO_EMAIL,
    password: demo.DEMO_PASSWORD,
  }).expect(200)
  expect(loginRes.body.user.isDemo).toBe(true)
  expect(loginRes.body.user.isDemoTemplate).toBe(true)

  const svcs = await agent.get('/api/services').expect(200)
  expect(svcs.body.services).toHaveLength(8)

  await agent.delete(`/api/services/${svcs.body.services[0]._id}`).set(headers).expect(403)
  await agent.post('/api/auth/demo/reset').set(headers).expect(403)
})

test('one-click demo launches isolated workspace, supports simulation, reset, and tenant isolation', async () => {
  // Real user with private service
  const realUser = request.agent(app)
  await realUser.post('/api/auth/register').set(headers).send({
    fullName: 'Real User', email: 'real@example.com', password: 'real-password-123',
  }).expect(201)
  const realSvc = await realUser.post('/api/services').set(headers).send({
    name: 'Private Vault', category: 'Database', environment: 'Production',
  }).expect(201)

  // Non-demo user cannot simulate or reset
  await realUser.post('/api/dashboard/simulate-incident').set(headers).send({}).expect(403)
  await realUser.post('/api/auth/demo/reset').set(headers).expect(403)

  // Launch isolated demo
  const demoAgent = request.agent(app)
  const launch = await demoAgent.post('/api/auth/demo').set(headers).send({}).expect(201)
  expect(launch.body.user.isDemo).toBe(true)
  expect(launch.body.user.isDemoTemplate).toBe(false)

  // Dashboard, services, logs, alerts, incidents all populated
  const [ov, svcs, logs, alerts, incs] = await Promise.all([
    demoAgent.get('/api/dashboard/overview?range=30d').expect(200),
    demoAgent.get('/api/services').expect(200),
    demoAgent.get('/api/logs').expect(200),
    demoAgent.get('/api/alerts').expect(200),
    demoAgent.get('/api/incidents').expect(200),
  ])
  expect(ov.body.current.totalServices).toBe(8)
  expect(ov.body.range.totalLogs).toBe(360)
  expect(ov.body.performance.mttaSampleCount).toBeGreaterThan(0)
  expect(ov.body.performance.mttrSampleCount).toBeGreaterThan(0)
  expect(svcs.body.services).toHaveLength(8)
  expect(logs.body.pagination.total).toBe(360)
  expect(alerts.body.pagination.total).toBe(18)
  expect(incs.body.pagination.total).toBe(12)

  // Isolated demo cannot access real user's service
  await demoAgent.get(`/api/services/${realSvc.body.service._id}`).expect(404)

  // Simulate incident through real ingestion pipeline
  const sim = await demoAgent.post('/api/dashboard/simulate-incident').set(headers).send({}).expect(201)
  expect(sim.body.logsIngested).toBe(5)

  const afterSimLogs = await demoAgent.get('/api/logs').expect(200)
  expect(afterSimLogs.body.pagination.total).toBe(365)

  // Reset isolated demo workspace back to template counts
  await demoAgent.post('/api/auth/demo/reset').set(headers).send({}).expect(200)
  const afterResetLogs = await demoAgent.get('/api/logs').expect(200)
  expect(afterResetLogs.body.pagination.total).toBe(360)
})
