const mongoose = require('mongoose')

exports.connect = uri => mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 })
exports.disconnect = () => mongoose.disconnect()
exports.isConnected = () => mongoose.connection.readyState === 1
