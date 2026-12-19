const mongoose = require('mongoose')
const Log = require('./Log')
const severities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']
const schema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true },
  name: { type: String, trim: true, required: true, maxlength: 100 },
  description: { type: String, default: '', maxlength: 1000 },
  logSeverity: { type: String, enum: Log.levels, required: true },
  threshold: { type: Number, min: 1, max: 10000, validate: Number.isInteger, required: true },
  windowMinutes: { type: Number, min: 1, max: 1440, validate: Number.isInteger, required: true },
  severity: { type: String, enum: severities, required: true },
  enabled: { type: Boolean, default: true },
}, { timestamps: true, versionKey: false })

schema.index({ owner: 1, service: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } })
schema.index({ service: 1, enabled: 1, logSeverity: 1 })
schema.index({ owner: 1, updatedAt: -1 })
schema.statics.severities = severities
module.exports = mongoose.model('AlertRule', schema)
