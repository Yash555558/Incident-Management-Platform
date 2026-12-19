const { randomBytes } = require('node:crypto')
const { promisify } = require('node:util')
const execFile = promisify(require('node:child_process').execFile)
const request = require('supertest')
const { MongoMemoryServer } = require('mongodb-memory-server-core')
const app = require('../src/app')
const db = require('../src/config/database')
const Service = require('../src/models/Service')
const Log = require('../src/models/Log')

const origin = 'http://localhost:5173'
const headers = { Origin: origin, 'X-OpsPulse': '1' }
const event = { severity: 'INFO', message: 'Checkout completed' }
const ingest = '/api/ingest/logs'
let mongo, alice, bob, path, keyPath, key

async function register(name) {
  const agent = request.agent(app)
  await agent.post('/api/auth/register').set(headers).send({
    fullName: name, email: name + '@example.com', password: 'testing-only-123',
  }).expect(201)
  return agent
}

async function service(name) {
  const { body } = await alice.post('/api/services').set(headers)
    .send({ name, category: 'Database', environment: 'Development' }).expect(201)
  return '/api/services/' + body.service._id
}

beforeAll(async () => {
  app.locals.config = { CLIENT_ORIGIN: origin, JWT_SECRET: randomBytes(48).toString('hex') }
  mongo = await MongoMemoryServer.create({ binary: { version: '8.0.12' } })
  await db.connect(mongo.getUri())
  alice = await register('Alice')
  bob = await register('Bob')
}, 1200000)

beforeEach(async () => {
  await Promise.all([Service.deleteMany({}), Log.deleteMany({})])
  path = await service('Checkout')
  keyPath = path + '/api-key'
  const response = await alice.post(keyPath).set(headers).expect(201)
  key = response.body.key
})

afterAll(async () => {
  await db.disconnect()
  await mongo?.stop()
})

const send = (body = event, token = key) => request(app).post(ingest).set('X-API-Key', token).send(body)

test('key is disclosed once and only its digest is stored', async () => {
  expect(key).toMatch(/^ops_[\w-]{43}$/)
  const record = await Service.collection.findOne({})
  expect(record.keyHash).toHaveLength(64)
  expect(JSON.stringify(record)).not.toContain(key)
  await alice.post(keyPath).set(headers).expect(409)
  const updated = await alice.patch(path).set(headers).send({ name: 'Updated' }).expect(200)
  for (const response of [updated, await alice.get(path), await alice.get('/api/services')]) {
    expect(response.text).not.toContain(key)
    expect(response.text).not.toContain(record.keyHash)
    expect(response.text).not.toContain('keyHash')
  }
  await alice.patch(path).set(headers).send({ keyHash: 'invalid' }).expect(400)
})

test('rotation and revocation invalidate previous keys', async () => {
  const { body } = await alice.post(keyPath + '/rotate').set(headers).expect(200)
  expect(body.key).not.toBe(key)
  expect(body.state.keyRevokedAt).toBeTruthy()
  expect(body.state.keyCreatedAt).toBeTruthy()
  await send().expect(401)
  await send(event, body.key).expect(201)
  const revoked = await alice.delete(keyPath).set(headers).expect(200)
  expect(revoked.body.state.keyActive).toBe(false)
  expect(revoked.body.key).toBeUndefined()
  await send(event, body.key).expect(401)
  await alice.post(keyPath + '/rotate').set(headers).expect(409)
  await alice.post(keyPath).set(headers).expect(201)
})

test('session and key credentials cannot substitute for one another', async () => {
  await alice.post(ingest).send(event).expect(401)
  await send(event, 'invalid').expect(401)
  await send(event, 'ops_' + 'a'.repeat(43)).expect(401)
  await request(app).get('/api/logs').set('X-API-Key', key).expect(401)
  await request(app).get(path + '/logs').expect(401)
  await request(app).post(keyPath).set(headers).expect(401)
  await alice.delete(keyPath).expect(403)
})

test('malformed, oversized, unsafe and spoofed inputs are rejected', async () => {
  for (const change of [{ severity: 'PANIC' }, { message: ' ' }, { message: 'a'.repeat(4097) },
    { service: 'other' }, { serviceId: 'other' }, { timestamp: 'bad' }, { timestamp: '2099-01-01T00:00:00Z' },
    { metadata: { $where: 'bad' } }, { metadata: { value: 'x'.repeat(8192) } },
    { metadata: [] }, { ingestedAt: new Date() }]) {
    await send({ ...event, ...change }).expect(400)
  }
  await send('{').expect(415)
  await request(app).post(ingest).set('X-API-Key', key).type('json').send('{').expect(400)
  await send({ ...event, message: 'a'.repeat(33000) }).expect(413)
  expect(await Log.countDocuments()).toBe(0)
})

test('nested secrets are removed before persistence and metadata is detail-only', async () => {
  const response = await send({ ...event, message: 'key ' + key, metadata: {
    nested: [{ password: 'secret-value', Authorization: 'secret-value', api_key: 'secret-value',
      accessToken: 'secret-value', other: 'Bearer secret-value', clientSecret: 'secret-value' }],
    latency: 123,
  } }).expect(201)
  expect(Object.keys(response.body).sort()).toEqual(['id', 'ingestedAt'])
  const record = await Log.collection.findOne({})
  expect(JSON.stringify(record)).not.toContain('secret-value')
  expect(JSON.stringify(record)).not.toContain(key)
  expect(record.metadata.latency).toBe(123)
  expect(record.service.toString()).toBe(path.split('/').pop())
  const list = await alice.get('/api/logs').expect(200)
  expect(list.body.logs[0].metadata).toBeUndefined()
  const { body } = await alice.get('/api/logs/' + response.body.id).expect(200)
  expect(body.log.metadata.nested[0].password).toBe('[REDACTED]')
})

test('cross-owner access to keys, logs and counts is denied', async () => {
  const { body } = await send().expect(201)
  await bob.post(keyPath).set(headers).expect(404)
  await bob.post(keyPath + '/rotate').set(headers).expect(404)
  await bob.delete(keyPath).set(headers).expect(404)
  await bob.get(path + '/logs').expect(404)
  await bob.get('/api/logs/' + body.id).expect(404)
  await bob.get('/api/logs').query({ service: path.split('/').pop() }).expect(404)
  const list = await bob.get('/api/logs').expect(200)
  expect(list.body.pagination.total).toBe(0)
  expect(list.body.services).toEqual([])
  await send().expect(201)
})

test('literal search, service, dates, severity, ordering and stable pagination', async () => {
  const other = await service('Worker')
  const second = await alice.post(other + '/api-key').set(headers).expect(201)
  await send(event, second.body.key).expect(201)
  for (const day of [1, 2, 3]) {
    await send({ ...event, message: 'test [db] ' + day, requestId: 'trace' + day, source: 'sandbox',
      severity: day === 3 ? 'ERROR' : 'WARN', timestamp: '2025-01-0' + day + 'T00:00:00Z' }).expect(201)
  }
  const result = await alice.get('/api/logs').query({
    service: path.split('/').pop(), search: '[DB]', order: 'asc', limit: 1, page: 2,
  }).expect(200)
  expect(result.body.pagination.total).toBe(3)
  expect(result.body.logs[0].requestId).toBe('trace2')
  expect(result.body.counts.WARN).toBe(2)
  const scoped = await alice.get(path + '/logs').query({
    severity: 'WARN', from: '2025-01-02T00:00:00Z', to: '2025-01-03T00:00:00Z',
  }).expect(200)
  expect(scoped.body.pagination.total).toBe(1)
  expect((await alice.get('/api/logs?search=trace3')).body.pagination.total).toBe(1)
  expect((await alice.get('/api/logs?search=sandbox')).body.logs[0].requestId).toBe('trace3')
  for (const query of ['severity[$ne]=DEBUG', 'order=$gt', 'limit=101', 'service=bad', 'from=bad'])
    await alice.get('/api/logs?' + query).expect(400)
  await alice.get('/api/logs/bad').expect(400)
})

test('deleting the service invalidates keys and removes its events', async () => {
  await send().expect(201)
  await alice.delete(path).set(headers).expect(204)
  await send().expect(401)
  expect(await Log.countDocuments()).toBe(0)
})

test('demo script uses the real ingestion route and refuses production', async () => {
  const server = app.listen(0, '127.0.0.1')
  try {
    await new Promise(resolve => server.once('listening', resolve))
    const env = { ...process.env, NODE_ENV: 'development', PORT: String(server.address().port), OPSPULSE_DEMO_KEY: key }
    await execFile(process.execPath, ['scripts/demo-logs.js'], { env })
    expect(await Log.countDocuments({ 'metadata.demo': true })).toBe(4)
    await expect(execFile(process.execPath, ['scripts/demo-logs.js'], {
      env: { ...env, NODE_ENV: 'production' },
    })).rejects.toMatchObject({ code: 1 })
  } finally { server.close() }
})

test('per-service ingestion limit is enforced', async () => {
  for (let i = 0; i < 120; i++) await send({}).expect(400)
  await send().expect(429)
}, 20000)
