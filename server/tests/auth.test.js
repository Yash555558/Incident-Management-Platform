const { randomBytes } = require('node:crypto')
const request = require('supertest')
const { MongoMemoryServer } = require('mongodb-memory-server-core')
const bcrypt = require('bcrypt')
const app = require('../src/app')
const db = require('../src/config/database')
const User = require('../src/models/User')

const origin = 'http://localhost:5173'
const profile = { fullName: 'Alex Morgan', email: 'alex@example.com' }
const credentials = { email: profile.email, password: 'testing-only-123' }
const registration = { ...profile, ...credentials }
const post = action => request(app).post('/api/auth/' + action)
  .set('Origin', origin).set('X-OpsPulse', '1')
const me = cookie => request(app).get('/api/auth/me').set('Cookie', cookie)
let mongo

beforeAll(async () => {
  app.locals.config = { CLIENT_ORIGIN: origin, JWT_SECRET: randomBytes(48).toString('hex') }
  mongo = await MongoMemoryServer.create({ binary: { version: '8.0.12' } })
  await db.connect(mongo.getUri())
  await User.init()
  await User.create({ ...profile, passwordHash: await bcrypt.hash(credentials.password, 4) })
}, 1200000)

afterAll(async () => {
  await db.disconnect()
  await mongo?.stop()
})

test('registration hashes passwords and returns only public fields', async () => {
  const fresh = { ...registration, email: 'new@example.com' }
  const res = await post('register').send(fresh).expect(201)
  expect(res.body).toEqual({ user: { ...profile, email: fresh.email, id: expect.any(String) } })
  const stored = await User.findOne({ email: fresh.email }).select('+passwordHash')
  expect(await bcrypt.compare(credentials.password, stored.passwordHash)).toBe(true)
  expect(stored.createdAt).toBeInstanceOf(Date)
  expect(stored.updatedAt).toBeInstanceOf(Date)
  expect((await User.findOne()).passwordHash).toBeUndefined()
  const cookie = res.headers['set-cookie'][0]
  expect(cookie).toMatch(/HttpOnly/)
  expect(cookie).toMatch(/SameSite=Lax/)
  await me(cookie.split(';')[0]).expect(200, res.body)
})

test('duplicate emails are case insensitive', async () => {
  await post('register').send({ ...registration, email: profile.email.toUpperCase() }).expect(409)
})

test('invalid inputs and credentials are rejected', async () => {
  await post('register').send({ ...registration, password: 'short' }).expect(400)
  await post('register').send({ ...registration, password: 'x'.repeat(73) }).expect(400)
  const wrong = await post('login').send({ ...credentials, password: 'incorrect' }).expect(401)
  await post('login').send({ ...credentials, email: 'other@example.com' }).expect(401, wrong.body)
})

test('missing and tampered cookies cannot access protected endpoints', async () => {
  await request(app).get('/api/auth/me').expect(401)
  await me('opspulse=invalid').expect(401)
  await post('logout').expect(401)
})

test('login survives fresh requests and logout revokes the original cookie', async () => {
  const res = await post('login').send(credentials).expect(200)
  const cookie = res.headers['set-cookie'][0].split(';')[0]
  await me(cookie).expect(200, res.body)
  await me(cookie).expect(200, res.body)
  const logout = await post('logout').set('Cookie', cookie).expect(204)
  expect(logout.headers['set-cookie'][0]).toMatch(/Expires=.*1970/)
  await me(cookie).expect(401)
})

test('expired sessions fail before the database TTL cleanup runs', async () => {
  const res = await post('login').send(credentials).expect(200)
  const cookie = res.headers['set-cookie'][0].split(';')[0]
  const Session = require('../src/models/Session')
  await Session.updateMany({}, { expiresAt: new Date(0) })
  await me(cookie).expect(401)
})

test('CSRF checks require both an allowed origin and custom header', async () => {
  await post('login').set('Origin', 'https://other.example').send(credentials).expect(403)
  await request(app).post('/api/auth/logout').set('Origin', origin).expect(403)
  await request(app).options('/api/auth/login').set('Origin', origin)
    .expect('Access-Control-Allow-Origin', origin).expect('Access-Control-Allow-Credentials', 'true')
})

test('production sets secure cookies', async () => {
  app.locals.config.NODE_ENV = 'production'
  const res = await post('login').send(credentials).expect(200)
  expect(res.headers['set-cookie'][0]).toMatch(/; Secure/)
})

test('credential requests are throttled', async () => {
  for (let i = 0; i < 15; i++) await post('login').send({})
  await post('register').send({}).expect(429)
})
