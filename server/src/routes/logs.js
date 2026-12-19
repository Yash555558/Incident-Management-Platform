const router = require('express').Router()
const { requireUser } = require('../middleware/auth')
const logs = require('../controllers/logs')

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')
  next()
}, requireUser)
router.get('/', logs.list)
router.get('/:id', logs.find)
module.exports = router
