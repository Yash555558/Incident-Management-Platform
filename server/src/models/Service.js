const mongoose = require('mongoose')
const { categories, environments, statuses, collation } = require('../config/services')

const schema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, default: '', maxlength: 1000 },
  category: { type: String, enum: categories, required: true },
  environment: { type: String, enum: environments, required: true },
  endpoint: { type: String, default: '', maxlength: 2048 },
  status: { type: String, enum: statuses, default: 'Unknown', required: true },
  tags: [String],
  keyHash: { type: String, select: false },
  keyActive: { type: Boolean, default: false },
  keyCreatedAt: Date,
  keyRevokedAt: Date,
}, { timestamps: true, versionKey: false })

schema.index({ keyHash: 1 }, { unique: true, sparse: true })
schema.index({ owner: 1, environment: 1, name: 1 }, { unique: true, collation })
schema.index({ owner: 1, updatedAt: -1, _id: -1 })
schema.index({ owner: 1, status: 1 })
module.exports = mongoose.model('Service', schema)
