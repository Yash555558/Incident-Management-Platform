const mongoose = require('mongoose')
const { ObjectId } = mongoose.Schema.Types
const schema = new mongoose.Schema({
  incident: { type: ObjectId, ref: 'Incident', required: true },
  sequence: { type: Number, required: true },
  type: { type: String, required: true, enum: ['AUTOMATIC_CREATED', 'MANUAL_CREATED', 'ALERT_LINKED',
    'ACKNOWLEDGED', 'INVESTIGATING', 'COMMENT', 'SEVERITY_UPDATED', 'UPDATED', 'RESOLVED'] },
  actor: { type: ObjectId, ref: 'User' },
  actorType: { type: String, enum: ['SYSTEM', 'USER'], required: true },
  previousStatus: String, newStatus: String,
  description: { type: String, required: true },
  metadata: mongoose.Schema.Types.Mixed,
  timestamp: { type: Date, default: Date.now },
}, { versionKey: false })
schema.index({ incident: 1, sequence: 1 }, { unique: true })
schema.index({ incident: 1, timestamp: -1, sequence: -1 })
module.exports = mongoose.model('IncidentActivity', schema)
