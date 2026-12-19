const router = require('express').Router()
const { requireUser } = require('../middleware/auth')
const keys = require('../controllers/apiKeys')
const controller = require('../controllers/services')

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')
  next()
}, requireUser)
router.route('/:id/api-key').post(keys.change('generate')).delete(keys.change('revoke'))
router.post('/:id/api-key/rotate', keys.change('rotate'))
router.get('/:id/logs', require('../controllers/logs').list)
router.route('/').get(controller.list).post(controller.create)
router.route('/:id').get(controller.find).patch(controller.update).delete(controller.remove)
module.exports = router
