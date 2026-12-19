require('dotenv').config({ quiet: true })
const { z } = require('zod')

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  JWT_SECRET: z.string().trim().min(32),
  CLIENT_ORIGIN: z.url().refine(value => {
    try {
      const url = new URL(value)
      return url.origin === value && ['http:', 'https:'].includes(url.protocol)
    } catch { return false }
  }),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z.string().regex(/^mongodb(?:\+srv)?:\/\/.+/),
})

module.exports = function readConfig(env = process.env) {
  const result = schema.safeParse(env)
  if (!result.success) {
    throw new Error('Check server environment variables: ' +
      result.error.issues.map(issue => issue.path.join('.')).join(', '))
  }
  if (result.data.NODE_ENV === 'production' && !result.data.CLIENT_ORIGIN.startsWith('https://')) {
    throw new Error('Production CLIENT_ORIGIN requires HTTPS')
  }
  return result.data
}
