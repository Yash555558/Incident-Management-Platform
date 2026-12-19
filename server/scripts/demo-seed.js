require('dotenv/config')
const mongoose = require('mongoose')
const { seedTemplate } = require('../src/services/demo')

function assertSafeEnvironment() {
  const env = process.env.NODE_ENV || 'development'
  if (env === 'production' && process.env.OPSPULSE_ALLOW_DEMO_SEED !== '1') {
    throw new Error('Refusing to seed in production. Set OPSPULSE_ALLOW_DEMO_SEED=1 to override explicitly.')
  }
  const uri = process.env.MONGODB_URI || ''
  const isLocal = /^mongodb(?:\+srv)?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\//i.test(uri)
  if (!uri || (!isLocal && process.env.OPSPULSE_ALLOW_DEMO_SEED !== '1')) {
    throw new Error('Refusing to seed non-local database. Set local MONGODB_URI or OPSPULSE_ALLOW_DEMO_SEED=1.')
  }
}

async function run() {
  assertSafeEnvironment()
  const reset = process.argv.includes('--reset-demo')
  await mongoose.connect(process.env.MONGODB_URI)
  const result = await seedTemplate({ reset })
  const c = result.counts
  console.log(
    `${result.created ? 'Seeded' : 'Verified existing'} OpsPulse demo template (${result.email}): ` +
    `${c.users} user, ${c.services} services, ${c.logs} logs, ${c.rules} rules, ${c.alerts} alerts, ${c.incidents} incidents, ${c.activities} timeline events.`,
  )
}

run()
  .catch(err => {
    console.error(err.message)
    process.exitCode = 1
  })
  .finally(() => mongoose.disconnect())
