const request = require('supertest')
const { randomBytes } = require('node:crypto')
const { MongoMemoryServer } = require('mongodb-memory-server-core')
const app = require('../src/app')
const db = require('../src/config/database')
const engine = require('../src/services/alertEvaluation')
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
  await Promise.all([Log, Alert, Rule, Service].map(model => model.deleteMany({})))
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
const patch = (path, changes = {}) => alice.patch(path).set(headers).send(changes)
const list = async () => (await alice.get(alerts).expect(200)).body

test('rule CRUD, filters, case-insensitive uniqueness and bounds', async () => {
  const path = await create()
  await alice.get(path).expect(200)
  await alice.post(rules).set(headers).send({ ...input, name: input.name.toUpperCase() }).expect(409)
  for (const invalid of [{ threshold: 0 }, { threshold: 1.5 }, { windowMinutes: 1441 }, { owner: 'other' }])
    await patch(path, invalid).expect(400)
  await patch(path, { threshold: 3, name: 'Checkout', enabled: false }).expect(200)
  const res = await alice.get(rules).query({ search: 'check', enabled: false, severity: 'CRITICAL', service: payment.id })
  expect(res.body.rules[0].threshold).toBe(3)
  await alice.delete(path).set(headers).expect(204)
  await alice.get(path).expect(404)
})

test('sessions, ownership and invalid IDs', async () => {
  const path = await create()
  const other = await register(bob, 'Other')
  await request(app).get(rules).expect(401)
  await request(app).get(alerts).expect(401)
  await bob.post(rules).set(headers).send(input).expect(404)
  await patch(path, { service: other.id }).expect(404)
  await bob.get(path).expect(404)
  await bob.patch(path).set(headers).send({ enabled: false }).expect(404)
  await bob.delete(path).set(headers).expect(404)
  await alice.get(rules + '/bad').expect(400)
  await alice.get(alerts + '/bad').expect(400)
  await alice.get(alerts + '/' + '0'.repeat(24)).expect(404)
})

test('only matching logs count at, below and above threshold', async () => {
  await create()
  await send({ severity: 'WARN' })
  for (let i = 0; i < 4; i++) await send()
  expect((await list()).alerts).toHaveLength(0)
  await send()
  const first = (await list()).alerts[0]
  expect(first).toMatchObject({ matchingCount: 5, severity: 'CRITICAL', status: 'ACTIVE' })
  await send()
  const next = await list()
  expect(next.alerts).toHaveLength(1)
  expect(next.alerts[0]).toMatchObject({ _id: first._id, matchingCount: 6 })
  expect(next.alerts[0].evidence).toHaveLength(5)
  expect(next.alerts[0].lastDetectedAt >= first.lastDetectedAt).toBe(true)
})

test('window uses ingestion time and ignores client event age', async () => {
  await create({ threshold: 2 })
  await send()
  await Log.collection.updateOne({}, { $set: { ingestedAt: new Date(Date.now() - 610000) } })
  await send()
  expect(await Alert.countDocuments()).toBe(0)
  await send({ timestamp: '2020-01-01T00:00:00Z' })
  expect((await list()).alerts[0].matchingCount).toBe(2)
})

test('disabled rules skip evaluation until enabled', async () => {
  const path = await create({ threshold: 1, enabled: false })
  await send()
  expect(await Alert.countDocuments()).toBe(0)
  await patch(path, { enabled: true }).expect(200)
  await send()
  expect(await Alert.countDocuments()).toBe(1)
})

test('concurrent ingestion produces one open alert with the final count', async () => {
  await create()
  await Promise.all(Array.from({ length: 16 }, () => send()))
  const data = await list()
  expect(data.alerts).toHaveLength(1)
  expect(data.alerts[0].matchingCount).toBe(16)
  expect(await Log.countDocuments({ evaluationFailedAt: { $exists: true } })).toBe(0)
})

test('independent services and rules, filtering, sorting and pagination', async () => {
  const other = await register(alice, 'Cart')
  await create({ threshold: 1 })
  await create({ threshold: 1, name: 'Second', severity: 'LOW' })
  await create({ threshold: 1, service: other.id })
  await send()
  expect((await list()).alerts).toHaveLength(2)
  await send({}, other)
  const res = await alice.get(alerts).query({ service: payment.id, limit: 1, page: 2, order: 'asc' })
  expect(res.body.pagination.total).toBe(2)
  expect(res.body.alerts).toHaveLength(1)
  const filtered = await alice.get(alerts).query({ search: 'second', severity: 'LOW', status: 'ACTIVE' })
  expect(filtered.body.alerts).toHaveLength(1)
  expect(filtered.body.counts).toMatchObject({ ACTIVE: 3, CRITICAL: 2 })
})

test('acknowledged records update, resolution freezes history and permits recurrence', async () => {
  await create({ threshold: 1 })
  await send()
  const path = alerts + '/' + (await list()).alerts[0]._id
  await patch(path + '/acknowledge').expect(200)
  await patch(path + '/acknowledge').expect(409)
  await send()
  const ack = (await alice.get(path)).body.alert
  expect(ack).toMatchObject({ status: 'ACKNOWLEDGED', matchingCount: 2 })
  expect(ack.acknowledgedAt).toBeTruthy()
  await patch(path + '/resolve').expect(200)
  await patch(path + '/resolve').expect(409)
  await patch(path + '/acknowledge').expect(409)
  await send()
  expect((await list()).counts).toEqual({ ACTIVE: 1, ACKNOWLEDGED: 0, RESOLVED: 1, CRITICAL: 1 })
  expect((await alice.get(path)).body.alert.resolvedAt).toBeTruthy()
})

test('edits, disables and deletion keep alert snapshots and ownership intact', async () => {
  const path = await create({ threshold: 1 })
  await send()
  const alert = (await list()).alerts[0]
  const url = alerts + '/' + alert._id
  await bob.get(url).expect(404)
  await bob.patch(url + '/acknowledge').set(headers).expect(404)
  await bob.patch(url + '/resolve').set(headers).expect(404)
  expect((await bob.get(alerts)).body.counts.ACTIVE).toBe(0)
  await patch(path, { threshold: 10 }).expect(409)
  await patch(path, { name: 'Edited', severity: 'LOW', enabled: false }).expect(200)
  await send()
  await alice.delete(path).set(headers).expect(204)
  await alice.get(url).expect(200, { alert })
  await patch(url + '/resolve').expect(200)
})

test('failed evaluation preserves the receipt, records failure and next event recomputes', async () => {
  await create({ threshold: 2 })
  jest.spyOn(engine, 'evaluate').mockRejectedValueOnce(new Error('test failure'))
  const report = jest.spyOn(console, 'error').mockImplementation(() => {})
  const receipt = await send()
  expect((await Log.findById(receipt.body.id).select('+evaluationFailedAt')).evaluationFailedAt).toBeTruthy()
  expect(report).toHaveBeenCalled()
  await send()
  expect((await list()).alerts[0].matchingCount).toBe(2)
})
