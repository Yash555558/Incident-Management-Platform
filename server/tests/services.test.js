const request = require('supertest')
const { randomBytes } = require('node:crypto')
const { MongoMemoryServer } = require('mongodb-memory-server-core')
const app = require('../src/app')
const db = require('../src/config/database')
const Service = require('../src/models/Service')

const origin = 'http://localhost:5173'
const path = '/api/services'
const input = { name: 'Billing', category: 'Backend API', environment: 'Production' }
const headers = { Origin: origin, 'X-OpsPulse': '1' }
let mongo, alice, bob

async function register(name) {
  const agent = request.agent(app)
  await agent.post('/api/auth/register').set(headers).send({
    fullName: name, email: name + '@example.com', password: 'testing-only-123',
  }).expect(201)
  return agent
}

beforeAll(async () => {
  app.locals.config = { CLIENT_ORIGIN: origin, JWT_SECRET: randomBytes(48).toString('hex') }
  mongo = await MongoMemoryServer.create({ binary: { version: '8.0.12' } })
  await db.connect(mongo.getUri())
  alice = await register('Alice')
  bob = await register('Bob')
}, 1200000)

beforeEach(async () => { await Service.deleteMany({}) })
afterAll(async () => {
  await db.disconnect()
  await mongo?.stop()
})

async function create(agent = alice, changes = {}) {
  const response = await agent.post(path).set(headers).send({ ...input, ...changes }).expect(201)
  return response.body.service
}

test('new services are unknown and have timestamps, tags and an endpoint', async () => {
  const service = await create(alice, { tags: [' payments ', 'payments'], endpoint: 'https://example.com' })
  expect(service).toMatchObject({ ...input, status: 'Unknown', tags: ['payments'],
    endpoint: 'https://example.com', createdAt: expect.any(String), updatedAt: expect.any(String) })
  await alice.get(path + '/' + service._id).expect(200, { service })
})

test('invalid fields, owner overrides and status on creation are rejected', async () => {
  for (const change of [{ name: ' ' }, { category: 'invalid' }, { environment: 'Test' },
    { tags: [''] }, { endpoint: 'javascript:alert(1)' }, { endpoint: 'https://user:pass@example.com' },
    { owner: 'another' }, { status: 'Operational' }]) {
    await alice.post(path).set(headers).send({ ...input, ...change }).expect(400)
  }
  const service = await create()
  for (const change of [{}, { owner: service.owner }, { createdAt: new Date() },
    { $set: { name: 'Bad' } }, { status: 'Invalid' }]) {
    await alice.patch(path + '/' + service._id).set(headers).send(change).expect(400)
  }
})

test('unique names are scoped to owner and environment including on edit', async () => {
  await create()
  await alice.post(path).set(headers).send({ ...input, name: ' billing ' }).expect(409)
  await create(bob)
  const stage = await create(alice, { environment: 'Staging' })
  await alice.patch(path + '/' + stage._id).set(headers).send({ environment: 'Production' }).expect(409)
})

test('other owners cannot list, inspect, modify or delete services', async () => {
  const item = await create()
  const url = path + '/' + item._id
  const list = await bob.get(path).expect(200)
  expect(list.body.services).toEqual([])
  expect(list.body.summary.total).toBe(0)
  await bob.get(url).expect(404)
  await bob.patch(url).set(headers).send({ name: 'Hijacked' }).expect(404)
  await bob.delete(url).set(headers).expect(404)
  await alice.get(url).expect(200, { service: item })
})

test('explicit updates persist and deletion removes the service', async () => {
  const url = path + '/' + (await create())._id
  const changes = { status: 'Degraded', name: 'Invoices', description: 'API' }
  const updated = await alice.patch(url).set(headers).send(changes).expect(200)
  expect(updated.body.service).toMatchObject(changes)
  await alice.get(url).expect(200, updated.body)
  await alice.delete(url).set(headers).expect(204)
  await alice.get(url).expect(404)
})

test('literal search, combined filters and owner summary', async () => {
  const item = await create(alice, { description: 'Public [v2]' })
  await alice.patch(path + '/' + item._id).set(headers).send({ status: 'Down' }).expect(200)
  await create(alice, { name: 'Cache', category: 'Database', environment: 'Staging' })
  await create(bob)
  const result = await alice.get(path).query({ search: '[V2]', environment: 'Production',
    category: 'Backend API', status: 'Down' }).expect(200)
  expect(result.body.services.map(s => s.name)).toEqual(['Billing'])
  expect(result.body.summary).toMatchObject({ total: 2, counts: { Down: 1, Unknown: 1, Operational: 0 } })
  expect((await alice.get(path).query({ search: 'bill' })).body.pagination.total).toBe(1)
  for (const filter of [{ environment: 'Development' }, { category: 'Other' }, { status: 'Operational' }]) {
    expect((await alice.get(path).query(filter)).body.pagination.total).toBe(0)
  }
})

test('sorting, pagination and query limits', async () => {
  await create()
  await create(alice, { name: 'Accounts' })
  const result = await alice.get(path).query({ page: 2, limit: 1, sort: 'name', order: 'asc' }).expect(200)
  expect(result.body.services.map(s => s.name)).toEqual(['Billing'])
  expect(result.body.pagination).toEqual({ page: 2, limit: 1, total: 2, pages: 2 })
  for (const query of [{ page: 0 }, { limit: 101 }, { sort: 'owner' }, { owner: 'untrusted' }])
    await alice.get(path).query(query).expect(400)
})

test('malformed IDs return 400 and absent records return 404', async () => {
  for (const [id, code] of [['bad', 400], ['0'.repeat(24), 404]]) {
    const url = path + '/' + id
    await alice.get(url).expect(code)
    await alice.patch(url).set(headers).send(input).expect(code)
    await alice.delete(url).set(headers).expect(code)
  }
})

test('all endpoints require a session and writes require CSRF headers', async () => {
  for (const [method, suffix] of [['get', ''], ['post', ''], ['get', '/id'], ['patch', '/id'], ['delete', '/id']])
    await request(app)[method](path + suffix).set(headers).expect(401)
  await alice.post(path).send(input).expect(403)
})
