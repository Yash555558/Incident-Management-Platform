const { z } = require('zod')
const { id } = require('./services')
const Log = require('../models/Log')

const severity = z.enum(Log.levels)
const date = z.iso.datetime({ offset: true }).pipe(z.coerce.date())
const sensitive = /password|passwd|passphrase|secret|authorization|cookie|token|apikey|privatekey|credential|sessionid|accesskey|connectionstring|^pwd$|^auth$/i
const unsafe = /^(?:__proto__|constructor|prototype)$|[.$\0]|ops_[\w-]{43}/i

function scrub(text) {
  return text.replace(/(?:password|passwd|api[_-]?key|access[_-]?token|secret)\s*[:=]\s*[^&,\s]+/gi, '[REDACTED]')
    .replace(/ops_[\w-]{43}|(?:Bearer|Basic)\s+\S+|eyJ[\w-]+\.[\w-]+\.[\w-]+/gi, '[REDACTED]')
}

function clean(value, depth = 0) {
  if (depth > 8) throw new Error()
  if (typeof value === 'string') return scrub(value)
  if (Array.isArray(value)) return value.map(child => clean(child, depth + 1))
  if (value && typeof value === 'object') {
    const result = {}
    for (const [key, child] of Object.entries(value)) {
      if (unsafe.test(key)) throw new Error()
      result[key] = sensitive.test(key.replace(/[^a-z0-9]/gi, ''))
        ? '[REDACTED]' : clean(child, depth + 1)
    }
    return result
  }
  if (typeof value === 'number' && !Number.isFinite(value)) throw new Error()
  return value
}

const metadata = z.unknown().transform((value, ctx) => {
  try {
    if (value && typeof value === 'object' && !Array.isArray(value) &&
        Buffer.byteLength(JSON.stringify(value)) <= 8192) return clean(value)
  } catch { /* Reject unsafe keys, excessive nesting and unrepresentable JSON. */ }
  ctx.addIssue({ code: 'custom', message: 'Invalid metadata' })
  return z.NEVER
})
const short = z.string().trim().min(1).max(128).transform(scrub).pipe(z.string().max(128)).optional()

exports.event = z.strictObject({
  severity, message: z.string().trim().min(1).max(4096).transform(scrub).pipe(z.string().max(4096)),
  timestamp: date.refine(time => time.getTime() <= Date.now() + 300000).optional(),
  metadata: metadata.optional(), requestId: short, source: short,
})

exports.query = z.strictObject({
  service: id.optional(), severity: severity.optional(),
  search: z.string().trim().max(100).optional(),
  from: date.optional(), to: date.optional(),
  order: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
}).refine(q => !q.from || !q.to || q.from <= q.to, { path: ['to'] })
