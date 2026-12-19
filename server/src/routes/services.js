const router = require('express').Router()
const { requireUser } = require('../middleware/auth')
const controller = require('../controllers/services')

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')
  next()
}, requireUser)
router.route('/').get(controller.list).post(controller.create)
router.route('/:id').get(controller.find).patch(controller.update).delete(controller.remove)
module.exports = router
