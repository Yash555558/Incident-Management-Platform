const { z } = require('zod')

const login = z.object({
  email: z.string().trim().toLowerCase().max(254).email(),
  password: z.string().min(8).refine(value => Buffer.byteLength(value) <= 72 && !!value.trim()),
}).strict()

exports.login = login
exports.register = login.extend({ fullName: z.string().trim().min(1).max(100) })
