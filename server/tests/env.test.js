const { randomBytes } = require('node:crypto')
const readConfig = require('../src/config/env')

const config = {
  NODE_ENV: 'production',
  CLIENT_ORIGIN: 'https://ops.example.com',
  MONGODB_URI: 'mongodb://localhost/test',
  JWT_SECRET: randomBytes(48).toString('hex'),
}

test('production requires an exact HTTPS origin', () => {
  expect(readConfig(config).CLIENT_ORIGIN).toBe(config.CLIENT_ORIGIN)
  for (const origin of ['http://ops.example.com', '*', 'https://ops.example.com/login']) {
    expect(() => readConfig({ ...config, CLIENT_ORIGIN: origin })).toThrow(/CLIENT_ORIGIN/)
  }
})

test('configuration errors name missing fields without including supplied values', () => {
  expect(() => readConfig({ ...config, JWT_SECRET: 'short' }))
    .toThrow(/^Check server environment variables: JWT_SECRET$/)
})
