const request = require('supertest')
const { randomBytes } = require('node:crypto')
const { MongoMemoryServer } = require('mongodb-memory-server-core')
const app = require('../src/app')
const db = require('../src/config/database')
const sync = require('../src/services/incidentSync')
const Incident = require('../src/models/Incident')
const Activity = require('../src/models/IncidentActivity')
const Log = require('../src/models/Log')
const Alert = require('../src/models/Alert')
const Rule = require('../src/models/AlertRule')
const Service = require('../src/models/Service')

const origin = 'http://localhost:5173'
const headers = { Origin: origin, 'X-OpsPulse': '1' }
const rules = '/api/alert-rules'
const alerts = '/api/alerts'
let mongo, alice, bob, payment, input

async function account(name) {
  const agent = request.agent(app)
  await agent.post('/api/auth/register').set(headers).send({
    fullName: name, email: name + '@example.com', password: 'testing-only-123',
  }).expect(201)
  return agent
}
async function register(agent, name) {
  const response = await agent.post('/api/services').set(headers)
    .send({ name, category: 'Backend API', environment: 'Development' }).expect(201)
  const id = response.body.service._id
  const key = await agent.post('/api/services/' + id + '/api-key').set(headers).expect(201)
  return { id, key: key.body.key }
}
beforeAll(async () => {
  app.locals.config = { CLIENT_ORIGIN: origin, JWT_SECRET: randomBytes(48).toString('hex') }
  mongo = await MongoMemoryServer.create({ binary: { version: '8.0.12' } })
  await db.connect(mongo.getUri())
  alice = await account('Alice')
  bob = await account('Bob')
}, 1200000)
beforeEach(async () => {
  await Promise.all([Log, Alert, Rule, Service, Incident, Activity].map(model => model.deleteMany({})))
  payment = await register(alice, 'Payment API')
  input = { name: 'Payment API Failure', service: payment.id, logSeverity: 'ERROR',
    threshold: 5, windowMinutes: 10, severity: 'CRITICAL', enabled: true }
})
afterEach(() => jest.restoreAllMocks())
afterAll(async () => { await db.disconnect(); await mongo?.stop() })

async function create(changes = {}) {
  const res = await alice.post(rules).set(headers).send({ ...input, ...changes }).expect(201)
  return rules + '/' + res.body.rule._id
}
const send = (changes = {}, target = payment) => request(app).post('/api/ingest/logs')
  .set('X-API-Key', target.key).send({ severity: 'ERROR', message: 'Timeout', ...changes }).expect(201)

const base = '/api/incidents'
const patch = (url, input) => alice.patch(url).set(headers).send(input)
const manual = () => alice.post(base).set(headers).send({ service: payment.id, title: 'Gateway slow', severity: 'HIGH' })
const list = async () => (await alice.get(base).expect(200)).body
const timeline = async url => (await alice.get(url + '/timeline').expect(200)).body.timeline
const summary = 'Restored gateway connectivity and verified checkout.'
const advance = (url, status, resolutionSummary) => patch(url + '/status', { status, resolutionSummary })

test('concurrent ingestion and repeated association create one incident and one link', async () => {
  await create()
  await Promise.all(Array.from({ length: 12 }, () => send()))
  const alert = await Alert.findOne()
  await Promise.all(Array.from({ length: 5 }, () => sync.associate(alert)))
  const data = await list()
  expect(data.incidents).toHaveLength(1)
  expect(data.counts.OPEN).toBe(1)
  const url = base + '/' + data.incidents[0]._id
  const { incident } = (await alice.get(url).expect(200)).body
  expect(incident.reference).toMatch(/^INC-\d{4,}$/)
  expect(incident.links).toHaveLength(1)
  expect(incident.links[0].matchingCount).toBe(12)
  expect(incident.links[0].evidence).toHaveLength(5)
  expect((await timeline(url)).map(e => e.type)).toEqual(['AUTOMATIC_CREATED', 'ALERT_LINKED'])
})

test('new alert from same rule joins incident, different rule stays separate', async () => {
  await create({ threshold: 1 })
  await send()
  const first = await Alert.findOne()
  await patch(alerts + '/' + first.id + '/resolve', {}).expect(200)
  await create({ threshold: 1, name: 'Other rule' })
  await send()
  const rows = await Incident.find()
  expect(rows).toHaveLength(2)
  const related = rows.find(row => row.rule.equals(first.rule))
  expect(related.links).toHaveLength(2)
  expect(await Activity.countDocuments({ incident: related._id, type: 'ALERT_LINKED' })).toBe(2)
})

test('manual creation, unique references, severity history, search and pagination', async () => {
  const results = await Promise.all([manual(), manual(), manual()])
  expect(new Set(results.map(r => r.body.incident.reference)).size).toBe(3)
  const item = results[0].body.incident
  const url = base + '/' + item._id
  await patch(url, { severity: 'CRITICAL' }).expect(200)
  expect((await timeline(url)).map(e => e.type)).toEqual(['MANUAL_CREATED', 'SEVERITY_UPDATED'])
  const res = await alice.get(base).query({ service: payment.id, search: item.reference, source: 'MANUAL', severity: 'CRITICAL' })
  expect(res.body.pagination.total).toBe(1)
  expect((await alice.get(base + '?limit=2&page=2&search=slow')).body.incidents).toHaveLength(1)
  expect((await list()).counts.CRITICAL).toBe(1)
})

test('strict lifecycle, actor attribution, timing, append-only notes and linked alert resolution', async () => {
  await create({ threshold: 1 })
  await send()
  const url = base + '/' + (await list()).incidents[0]._id
  await advance(url, 'INVESTIGATING').expect(409)
  await advance(url, 'RESOLVED', summary).expect(409)
  await patch(url, { acknowledgedAt: new Date() }).expect(400)
  await advance(url, 'ACKNOWLEDGED').expect(200)
  await advance(url, 'ACKNOWLEDGED').expect(409)
  await advance(url, 'INVESTIGATING').expect(200)
  await alice.post(url + '/comments').set(headers).send({ comment: 'Checked downstream retry limits.' }).expect(201)
  await advance(url, 'RESOLVED', 'done').expect(400)
  await advance(url, 'RESOLVED').expect(400)
  await advance(url, 'RESOLVED', summary).expect(200)
  const { incident } = (await alice.get(url)).body
  expect(incident.links[0].status).toBe('RESOLVED')
  expect(incident.resolutionSummary).toBe(summary)
  expect(incident.metrics.acknowledgeMs).toBe(Date.parse(incident.acknowledgedAt) - Date.parse(incident.createdAt))
  expect(incident.metrics.resolveMs).toBe(Date.parse(incident.resolvedAt) - Date.parse(incident.createdAt))
  expect(incident.metrics.ageMs).toBe(incident.metrics.resolveMs)
  expect(incident.investigationStartedAt).toBeTruthy()
  await patch(url, { title: 'changed' }).expect(409)
  const events = await timeline(url)
  expect(events.map(e => e.type)).toEqual(['AUTOMATIC_CREATED', 'ALERT_LINKED', 'ACKNOWLEDGED', 'INVESTIGATING', 'COMMENT', 'RESOLVED'])
  expect(events[0].actorType).toBe('SYSTEM')
  expect(events[4].actor.fullName).toBe('Alice')
  await patch(url + '/timeline/' + events[0]._id, {}).expect(404)
  await alice.delete(url + '/timeline/' + events[0]._id).set(headers).expect(404)
  expect(await timeline(url)).toEqual(events)
  await send()
  expect((await list()).incidents).toHaveLength(2)
})

test('rejects cross-owner service assignment, reads and writes', async () => {
  const url = base + '/' + (await manual()).body.incident._id
  await request(app).get(base).expect(401)
  await alice.get(base + '/invalid').expect(400)
  await bob.post(base).set(headers).send({ title: 'Other', severity: 'LOW', service: payment.id }).expect(404)
  expect((await bob.get(base)).body.pagination.total).toBe(0)
  await bob.get(url).expect(404)
  await bob.get(url + '/timeline').expect(404)
  await bob.patch(url).set(headers).send({ severity: 'LOW' }).expect(404)
  await bob.patch(url + '/status').set(headers).send({ status: 'ACKNOWLEDGED' }).expect(404)
  await bob.post(url + '/comments').set(headers).send({ comment: 'unauthorized' }).expect(404)
})

test('service deletion retains incident snapshots and excludes unavailable evidence', async () => {
  await create({ threshold: 1 })
  await send()
  const url = base + '/' + (await list()).incidents[0]._id
  await alice.delete('/api/services/' + payment.id).set(headers).expect(204)
  const { incident } = (await alice.get(url)).body
  expect(incident.serviceArchived).toBe(true)
  expect(incident.serviceName).toBe('Payment API')
  expect(incident.links[0].evidence).toEqual([])
  await Alert.deleteMany({})
  expect((await alice.get(url)).body.incident.links[0].unavailable).toBe(true)
})

test('failed association preserves receipt and reconciles once', async () => {
  await create({ threshold: 1 })
  jest.spyOn(console, 'error').mockImplementation(() => {})
  jest.spyOn(sync, 'associate').mockRejectedValueOnce(new Error('temporary'))
  expect((await send()).body.warning).toBeTruthy()
  expect(await Alert.countDocuments({ incidentPending: true })).toBe(1)
  expect(await Log.countDocuments()).toBe(1)
  await sync.reconcile()
  await sync.reconcile()
  expect(await Incident.countDocuments()).toBe(1)
  expect(await Activity.countDocuments()).toBe(2)
})

test('timeline write failure leaves a recoverable event without duplicate state changes', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  jest.spyOn(Activity, 'updateOne').mockRejectedValueOnce(new Error('temporary'))
  await manual().expect(503)
  const doc = await Incident.findOne()
  expect(doc.pending).toHaveLength(1)
  expect(await timeline(base + '/' + doc.id)).toHaveLength(1)
  await sync.reconcile()
  expect(await Activity.countDocuments()).toBe(1)
})
