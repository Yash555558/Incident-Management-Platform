const express = require('express')
const routes = require('./routes')
const { notFound, handleError } = require('./middleware/errors')

const app = express()
app.disable('x-powered-by')
app.use(express.json({ limit: '1mb' }))
app.use('/api', routes)
app.use(notFound)
app.use(handleError)

module.exports = app
