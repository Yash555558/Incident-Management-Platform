const mongoose = require('mongoose')
const Activity = require('./IncidentActivity')
const Rule = require('./AlertRule')
const { ObjectId } = mongoose.Schema.Types
// The timeline uniqueness constraint belongs to the activity collection only.
const pendingSchema = Activity.schema.clone()
pendingSchema.clearIndexes()
const open = ['OPEN', 'ACKNOWLEDGED', 'INVESTIGATING']
const statuses = [...open, 'RESOLVED']

const schema = new mongoose.Schema({
  reference: { type: String, required: true, unique: true, immutable: true },
  owner: { type: ObjectId, ref: 'User', required: true, immutable: true },
  service: { type: ObjectId, ref: 'Service', required: true, immutable: true },
  serviceName: String, environment: String,
  rule: { type: ObjectId, ref: 'AlertRule' },
  links: [{ _id: false, alert: { type: ObjectId, ref: 'Alert', required: true },
    title: String, severity: String, firstTriggeredAt: Date, matchingCount: Number }],
  title: { type: String, required: true, maxlength: 160 },
  description: { type: String, maxlength: 4000, default: '' },
  severity: { type: String, enum: Rule.severities, required: true },
  source: { type: String, enum: ['AUTOMATIC', 'MANUAL'], required: true },
  status: { type: String, enum: statuses, default: 'OPEN' },
  acknowledgedAt: Date, investigationStartedAt: Date, resolvedAt: Date, resolutionSummary: String,
  sequence: { type: Number, default: 0 },
  pending: [pendingSchema],
}, { timestamps: true, optimisticConcurrency: true })

schema.index({ owner: 1, service: 1, rule: 1 }, { unique: true,
  partialFilterExpression: { source: 'AUTOMATIC', status: { $in: open } } })
schema.index({ 'links.alert': 1 }, { unique: true, partialFilterExpression: { 'links.alert': { $exists: true } } })
schema.index({ owner: 1, status: 1, severity: 1 })
schema.index({ owner: 1, createdAt: -1, _id: -1 })
schema.index({ owner: 1, resolvedAt: -1 }, { sparse: true })
schema.index({ owner: 1, service: 1, updatedAt: -1 })
schema.statics.statuses = statuses
schema.statics.open = open

const Counter = mongoose.model('IncidentCounter', new mongoose.Schema({ _id: String, value: Number }))
schema.statics.nextReference = async () => {
  const counter = await Counter.findOneAndUpdate({ _id: 'incidents' }, { $inc: { value: 1 } },
    { upsert: true, returnDocument: 'after' })
  return 'INC-' + String(counter.value).padStart(4, '0')
}
module.exports = mongoose.model('Incident', schema)
