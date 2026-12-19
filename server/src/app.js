const express = require('express')
const cors = require('cors')
const cookieParser = require('cookie-parser')
const { checkOrigin } = require('./middleware/auth')
const routes = require('./routes')
const { notFound, handleError } = require('./middleware/errors')

const app = express()
app.disable('x-powered-by')
app.use(cors((req, done) => done(null, {
  origin: req.app.locals.config?.CLIENT_ORIGIN ?? false,
  credentials: true, allowedHeaders: ['Content-Type', 'X-OpsPulse'],
})))
// Only this exact POST authenticates independently of cookies and browser CSRF.
app.post('/api/ingest/logs', ...require('./routes/ingest'))
app.use('/api', checkOrigin)
app.use(cookieParser())
app.use(express.json({ limit: '1mb' }))
app.use('/api', routes)
app.use(notFound)
app.use(handleError)

module.exports = app
