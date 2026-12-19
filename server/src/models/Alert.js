const mongoose = require('mongoose')
const Rule = require('./AlertRule')
const Log = require('./Log')
const open = ['ACTIVE', 'ACKNOWLEDGED']
const statuses = [...open, 'RESOLVED']
const ref = model => ({ type: mongoose.Schema.Types.ObjectId, ref: model, required: true })

const schema = new mongoose.Schema({
  incidentPending: { type: Boolean, select: false },
  rule: ref('AlertRule'), service: ref('Service'), owner: ref('User'),
  serviceName: String, environment: String,
  title: { type: String, required: true },
  description: String,
  severity: { type: String, enum: Rule.severities, required: true },
  logSeverity: { type: String, enum: Log.levels, required: true },
  status: { type: String, enum: statuses, default: 'ACTIVE' },
  matchingCount: { type: Number, required: true },
  threshold: { type: Number, required: true },
  windowMinutes: { type: Number, required: true },
  firstTriggeredAt: { type: Date, required: true },
  lastDetectedAt: { type: Date, required: true },
  acknowledgedAt: Date, resolvedAt: Date,
  evidence: [ref('Log')],
}, { timestamps: true, versionKey: false })

schema.index({ incidentPending: 1 }, { sparse: true })
schema.index({ rule: 1 }, { unique: true, partialFilterExpression: { status: { $in: open } } })
schema.index({ owner: 1, lastDetectedAt: -1, _id: -1 })
schema.index({ owner: 1, status: 1, severity: 1 })
schema.index({ owner: 1, service: 1, lastDetectedAt: -1 })
schema.statics.openStatuses = open
schema.statics.statuses = statuses
module.exports = mongoose.model('Alert', schema)
