require('dotenv').config({ quiet: true })
const { z } = require('zod')

const schema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z.string().regex(/^mongodb(?:\+srv)?:\/\/.+/),
})

module.exports = function readConfig() {
  const result = schema.safeParse(process.env)
  if (!result.success) {
    throw new Error('Check server environment variables: ' +
      result.error.issues.map(issue => issue.path.join('.')).join(', '))
  }
  return result.data
}
