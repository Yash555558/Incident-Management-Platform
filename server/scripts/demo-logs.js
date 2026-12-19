// Explicit opt-in, loopback only. Never read a key from a command-line argument.
async function run() {
  const { NODE_ENV, OPSPULSE_DEMO_KEY, PORT = '5000' } = process.env
  if (NODE_ENV !== 'development' || !OPSPULSE_DEMO_KEY || !/^\d{1,5}$/.test(PORT)) {
    throw new Error('Set NODE_ENV=development and OPSPULSE_DEMO_KEY for a local service.')
  }
  const events = [
    ['INFO', 'Checkout completed for fictional order DEMO-1042'],
    ['WARN', 'Inventory lookup exceeded the 500 ms latency budget'],
    ['ERROR', 'Payment sandbox returned a gateway timeout'],
    ['FATAL', 'Demo worker stopped after exhausting its retry budget'],
  ]
  const count = process.argv[2]
  if (count && !/^(?:[1-9]|[1-4][0-9]|50)$/.test(count)) throw new Error('Use 1 to 50 ERROR events.')
  const batch = count ? Array(Number(count)).fill(events.find(([level]) => level === 'ERROR')) : events
  for (const [severity, message] of batch) {
    const response = await fetch('http://127.0.0.1:' + PORT + '/api/ingest/logs', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': 'application/json', 'X-API-Key': OPSPULSE_DEMO_KEY },
      body: JSON.stringify({ severity, message: '[DEMO] ' + message, source: 'opspulse-demo',
        requestId: 'demo-' + crypto.randomUUID(), metadata: { demo: true, component: 'checkout' } }),
    })
    if (!response.ok) throw new Error('Demo ingestion failed with HTTP ' + response.status)
    console.log('Submitted demo ' + severity)
  }
}

run().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
