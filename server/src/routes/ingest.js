const express = require('express')
const { rateLimit } = require('express-rate-limit')
const requireApiKey = require('../middleware/apiKey')
const { ingest } = require('../controllers/logs')

const throttle = (limit, keyGenerator) => rateLimit({
  windowMs: 60000, limit, ...(keyGenerator && { keyGenerator }),
  standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'Ingestion limit reached. Try again later.' },
})

module.exports = [
  throttle(600), requireApiKey, throttle(120, req => String(req.serviceId)),
  (req, res, next) => {
    if (!req.is('application/json')) return res.status(415).json({ error: 'Send application/json.' })
    next()
  },
  express.json({ limit: '32kb', inflate: false }), ingest,
]
