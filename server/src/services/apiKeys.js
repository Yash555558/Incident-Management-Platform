const { randomBytes, createHash } = require('node:crypto')
const Service = require('../models/Service')

const digest = key => createHash('sha256').update(key).digest('hex')

exports.resolve = async key => {
  if (!/^ops_[A-Za-z0-9_-]{43}$/.test(key || '')) return null
  return Service.findOne({ keyHash: digest(key) }).select('_id').lean()
}

// Compare and replace in one write. No intermediate state with two valid keys.
exports.change = async (owner, _id, action) => {
  const filter = { owner, _id, keyHash: { $exists: action !== 'generate' } }
  const now = new Date()
  const fields = { keyActive: action !== 'revoke' }
  if (action !== 'generate') fields.keyRevokedAt = now
  let key
  if (fields.keyActive) {
    key = 'ops_' + randomBytes(32).toString('base64url')
    fields.keyHash = digest(key)
    fields.keyCreatedAt = now
  }
  const update = { $set: fields }
  if (!fields.keyActive) update.$unset = { keyHash: 1 }
  const state = await Service.findOneAndUpdate(filter, update, { returnDocument: 'after' })
    .select('keyActive keyCreatedAt keyRevokedAt -_id').lean()
  if (state) return { state, key }
  return await Service.exists({ owner, _id }) ? { conflict: true } : null
}
