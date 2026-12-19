const router = require('express').Router()
const { requireUser } = require('../middleware/auth')
const controller = require('../controllers/incidents')

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')
  next()
}, requireUser)
router.route('/').post(controller.create).get(controller.list)
router.route('/:id').get(controller.detail).patch(controller.change('edit'))
router.patch('/:id/status', controller.change('status'))
router.get('/:id/timeline', controller.timeline)
router.post('/:id/comments', controller.change('comment'))
module.exports = router
