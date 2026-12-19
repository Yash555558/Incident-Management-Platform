const mongoose = require('mongoose')

const schema = new mongoose.Schema({
  fullName: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, trim: true, lowercase: true, unique: true },
  passwordHash: { type: String, required: true, select: false },
}, { timestamps: true })

schema.methods.publicProfile = function () {
  return { id: this.id, fullName: this.fullName, email: this.email }
}

module.exports = mongoose.model('User', schema)
