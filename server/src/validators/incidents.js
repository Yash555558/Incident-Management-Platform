const { z } = require('zod')
const { id } = require('./services')
const Incident = require('../models/Incident')
const severity = z.enum(require('../models/AlertRule').severities)
const fields = z.strictObject({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(4000).optional(), severity,
})
exports.create = fields.extend({ service: id })
exports.edit = fields.partial().refine(value => Object.keys(value).length > 0)
exports.comment = z.strictObject({ comment: z.string().trim().min(1).max(2000) })
exports.status = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('ACKNOWLEDGED') }),
  z.strictObject({ status: z.literal('INVESTIGATING') }),
  z.strictObject({ status: z.literal('RESOLVED'), resolutionSummary: z.string().trim()
    .min(12).max(2000).regex(/[\p{L}\p{N}].*\s+.*[\p{L}\p{N}]/su) }),
])
exports.query = z.strictObject({
  service: id.optional(), severity: severity.optional(),
  source: z.enum(['AUTOMATIC', 'MANUAL']).optional(), status: z.enum(Incident.statuses).optional(),
  search: z.string().trim().max(100).optional(),
  sort: z.enum(['createdAt', 'updatedAt', 'reference']).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
})
