const request = require('supertest')
const app = require('../src/app')
const db = require('../src/config/database')

afterEach(() => jest.restoreAllMocks())

test.each([
  [true, 200, 'ok', 'connected'],
  [false, 503, 'unavailable', 'disconnected'],
])('health with connection %s', async (connected, code, status, database) => {
  jest.spyOn(db, 'isConnected').mockReturnValue(connected)
  await request(app).get('/api/health').expect(code, { status, database })
})

test('unknown routes return JSON', async () => {
  await request(app).get('/missing').expect(404, { error: 'Route not found' })
})

test('invalid JSON returns a safe error', async () => {
  await request(app).post('/api').type('json').send('{').expect(400, { error: 'Invalid JSON' })
})

test('unexpected errors hide details', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  jest.spyOn(db, 'isConnected').mockImplementation(() => { throw new Error('private') })
  await request(app).get('/api/health').expect(500, { error: 'Internal server error' })
})
