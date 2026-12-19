const app = require('./app')
const readConfig = require('./config/env')
const db = require('./config/database')

async function start() {
  let config
  try {
    config = readConfig()
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
    return
  }
  app.locals.config = config
  if (config.NODE_ENV === 'production') app.set('trust proxy', 1)
  const server = app.listen(config.PORT, error => {
    if (error) {
      console.error('Could not listen on port', config.PORT)
      process.exitCode = 1
      return
    }
    console.log('OpsPulse API listening on port', config.PORT)
    db.connect(config.MONGODB_URI).catch(() => {
      console.error('MongoDB connection failed. Check MONGODB_URI and restart the API.')
    })
  })
  function shutdown() {
    server.close(() => db.disconnect())
  }
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
}

start()
