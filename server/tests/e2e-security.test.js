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
const Session = require('../src/models/Session')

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

afterEach(() => jest.restoreAllMocks())
afterAll(async () => {
  await db.disconnect()
  await mongo?.stop()
})

test('sets strict security headers and omits X-Powered-By', async () => {
  const res = await request(app).get('/api/health').expect(200)
  expect(res.headers['x-powered-by']).toBeUndefined()
  expect(res.headers['x-content-type-options']).toBe('nosniff')
  expect(res.headers['x-frame-options']).toBe('DENY')
  expect(res.headers['referrer-policy']).toBe('no-referrer')
  expect(res.headers['permissions-policy']).toBe('camera=(), microphone=(), geolocation=()')
  expect(res.headers['cross-origin-resource-policy']).toBe('same-site')
})

test('returns 503 across protected and ingestion routes when database is unavailable', async () => {
  jest.spyOn(db, 'isConnected').mockReturnValue(false)
  await request(app).get('/api/services').expect(503, { error: 'Database temporarily unavailable.' })
  await request(app).get('/api/dashboard/overview').expect(503, { error: 'Database temporarily unavailable.' })
  await request(app).post('/api/ingest/logs').send({ severity: 'ERROR', message: 'db down' })
    .expect(503, { error: 'Ingestion temporarily unavailable.' })
})

test('executes complete end-to-end incident management and analytics workflow', async () => {
  const agent = request.agent(app)

  // 1-2. Register and login
  await agent.post('/api/auth/register').set(headers).send({
    fullName: 'QA Engineer',
    email: 'qa@opspulse.local',
    password: 'secure-qa-password-123',
  }).expect(201)
  await agent.post('/api/auth/logout').set(headers).expect(204)
  await agent.post('/api/auth/login').set(headers).send({
    email: 'qa@opspulse.local',
    password: 'secure-qa-password-123',
  }).expect(200)

  // 3-4. Register Payment API service and generate API key
  const svcRes = await agent.post('/api/services').set(headers).send({
    name: 'Payment API',
    category: 'Backend API',
    environment: 'Production',
  }).expect(201)
  const serviceId = svcRes.body.service._id

  const keyRes = await agent.post(`/api/services/${serviceId}/api-key`).set(headers).expect(201)
  const apiKey = keyRes.body.key
  expect(apiKey).toMatch(/^ops_[A-Za-z0-9_-]{43}$/)

  // 5. Configure enabled CRITICAL alert rule (threshold 5 in 10 minutes)
  await agent.post('/api/alert-rules').set(headers).send({
    name: 'Payment API Failure',
    service: serviceId,
    logSeverity: 'ERROR',
    threshold: 5,
    windowMinutes: 10,
    severity: 'CRITICAL',
    enabled: true,
  }).expect(201)

  // 6-7. Submit 4 logs -> below threshold
  for (let i = 1; i <= 4; i++) {
    await request(app).post('/api/ingest/logs').set('X-API-Key', apiKey)
      .send({ severity: 'ERROR', message: `Gateway timeout #${i}` }).expect(201)
  }
  let alertsRes = await agent.get('/api/alerts').expect(200)
  expect(alertsRes.body.alerts).toHaveLength(0)

  // 8-9. 5th log triggers CRITICAL alert and automatic incident
  await request(app).post('/api/ingest/logs').set('X-API-Key', apiKey)
    .send({ severity: 'ERROR', message: 'Gateway timeout #5' }).expect(201)

  alertsRes = await agent.get('/api/alerts').expect(200)
  expect(alertsRes.body.alerts).toHaveLength(1)
  expect(alertsRes.body.alerts[0].severity).toBe('CRITICAL')

  const incList = await agent.get('/api/incidents').expect(200)
  expect(incList.body.incidents).toHaveLength(1)
  const incidentId = incList.body.incidents[0]._id
  expect(incList.body.incidents[0].status).toBe('OPEN')

  // 10-13. Acknowledge, start investigation, add comment, resolve
  await agent.patch(`/api/incidents/${incidentId}/status`).set(headers).send({ status: 'ACKNOWLEDGED' }).expect(200)
  await agent.patch(`/api/incidents/${incidentId}/status`).set(headers).send({ status: 'INVESTIGATING' }).expect(200)
  await agent.post(`/api/incidents/${incidentId}/comments`).set(headers)
    .send({ comment: 'Identified upstream payment gateway timeout' }).expect(201)
  await agent.patch(`/api/incidents/${incidentId}/status`).set(headers).send({
    status: 'RESOLVED',
    resolutionSummary: 'Switched payment routing to healthy secondary gateway.',
  }).expect(200)

  // 14. Verify activity timeline order
  const timelineRes = await agent.get(`/api/incidents/${incidentId}/timeline`).expect(200)
  expect(timelineRes.body.timeline.map(e => e.type)).toEqual([
    'AUTOMATIC_CREATED', 'ALERT_LINKED', 'ACKNOWLEDGED', 'INVESTIGATING', 'COMMENT', 'RESOLVED',
  ])

  // 15. Verify dashboard metrics and timing
  const ov = await agent.get('/api/dashboard/overview?range=7d').expect(200)
  expect(ov.body.current.totalServices).toBe(1)
  expect(ov.body.current.resolvedIncidents).toBe(1)
  expect(ov.body.current.activeIncidents).toBe(0)
  expect(ov.body.range.totalLogs).toBe(5)
  expect(ov.body.range.errorLogs).toBe(5)
  expect(ov.body.performance.mttaSampleCount).toBe(1)
  expect(ov.body.performance.mttrSampleCount).toBe(1)

  // 16-17. Logout and verify protected route restriction
  await agent.post('/api/auth/logout').set(headers).expect(204)
  await agent.get('/api/incidents').expect(401)
  await agent.get('/api/dashboard/overview').expect(401)
})
