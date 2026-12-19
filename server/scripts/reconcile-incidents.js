const db = require('../src/config/database')
const readConfig = require('../src/config/env')
const sync = require('../src/services/incidentSync')

async function run() {
  await db.connect(readConfig().MONGODB_URI)
  await sync.reconcile()
  console.log('Pending incident associations and timeline effects processed.')
}
run().catch(error => {
  console.error('Incident reconciliation failed', error.name)
  process.exitCode = 1
}).finally(() => db.disconnect())
