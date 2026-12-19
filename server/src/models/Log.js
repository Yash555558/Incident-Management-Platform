const mongoose = require('mongoose')
const levels = ['DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL']

const schema = new mongoose.Schema({
  service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true },
  severity: { type: String, enum: levels, required: true },
  message: { type: String, maxlength: 4096, required: true },
  timestamp: { type: Date, required: true },
  ingestedAt: { type: Date, default: Date.now, immutable: true },
  evaluationFailedAt: { type: Date, select: false },
  metadata: mongoose.Schema.Types.Mixed,
  requestId: { type: String, maxlength: 128 },
  source: { type: String, maxlength: 128 },
}, { versionKey: false })

schema.index({ service: 1, timestamp: -1, _id: -1 })
schema.index({ service: 1, severity: 1, timestamp: -1, _id: -1 })
schema.index({ service: 1, severity: 1, ingestedAt: -1, _id: -1 })
schema.statics.levels = levels
module.exports = mongoose.model('Log', schema)
