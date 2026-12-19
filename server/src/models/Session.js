const mongoose = require('mongoose')

// Removing a session invalidates its JWT even before the cookie expires.
module.exports = mongoose.model('Session', new mongoose.Schema({
  _id: String,
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
}))
