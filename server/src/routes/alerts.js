const { Router } = require('express')
const { requireUser } = require('../middleware/auth')
const controller = require('../controllers/alerts')

function protectedRouter(rules) {
  const router = Router()
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  }, requireUser)
  router.get('/', controller.list(rules))
  router.get('/:id', controller.find(rules))
  return router
}

const rules = protectedRouter(true)
rules.post('/', controller.save)
rules.patch('/:id', controller.save)
rules.delete('/:id', controller.remove)

const alerts = protectedRouter(false)
alerts.patch('/:id/acknowledge', controller.transition(false))
alerts.patch('/:id/resolve', controller.transition(true))
module.exports = { rules, alerts }
