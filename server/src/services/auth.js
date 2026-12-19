const { randomUUID } = require('node:crypto')
const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')
const User = require('../models/User')
const Session = require('../models/Session')

const lifetime = 8 * 60 * 60
const dummyHash = bcrypt.hash(randomUUID(), 12)

exports.register = async ({ fullName, email, password }) => {
  await User.init()
  const passwordHash = await bcrypt.hash(password, 12)
  return User.create({ fullName, email, passwordHash })
}

exports.login = async ({ email, password }) => {
  const user = await User.findOne({ email }).select('+passwordHash')
  const valid = await bcrypt.compare(password, user?.passwordHash ?? await dummyHash)
  return valid ? user : null
}

exports.issue = async (user, secret) => {
  const id = randomUUID()
  const token = jwt.sign({}, secret, {
    algorithm: 'HS256', subject: user.id, jwtid: id, expiresIn: lifetime,
  })
  const maxAge = lifetime * 1000
  await Session.create({ _id: id, user: user.id, expiresAt: new Date(Date.now() + maxAge) })
  return { token, maxAge }
}

exports.lookup = async (token, secret) => {
  if (typeof token !== 'string') return null
  let claims
  try {
    claims = jwt.verify(token, secret, { algorithms: ['HS256'] })
  } catch {
    return null
  }
  return Session.findOne({
    _id: claims.jti, user: claims.sub, expiresAt: { $gt: new Date() },
  }).populate('user')
}

exports.revoke = id => Session.deleteOne({ _id: id })
