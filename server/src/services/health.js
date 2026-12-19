const database = require('../config/database')

exports.getHealth = () => database.isConnected()
  ? { status: 'ok', database: 'connected' }
  : { status: 'unavailable', database: 'disconnected' }
