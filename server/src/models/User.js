const mongoose = require('mongoose')

const schema = new mongoose.Schema({
  fullName: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, trim: true, lowercase: true, unique: true },
  passwordHash: { type: String, required: true, select: false },
  isDemo: { type: Boolean, default: false },
  isDemoTemplate: { type: Boolean, default: false },
  demoExpiresAt: Date,
}, { timestamps: true })

schema.index({ isDemo: 1, demoExpiresAt: 1 }, { sparse: true })

schema.methods.publicProfile = function () {
  return {
    id: this.id,
    fullName: this.fullName,
    email: this.email,
    ...(this.isDemo && { isDemo: true, isDemoTemplate: Boolean(this.isDemoTemplate) }),
  }
}

module.exports = mongoose.model('User', schema)
