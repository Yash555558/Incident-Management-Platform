const { z } = require('zod')
const { id } = require('./services')
const Alert = require('../models/Alert')
const Rule = require('../models/AlertRule')
const Log = require('../models/Log')

const severity = z.enum(Rule.severities)
const logSeverity = z.enum(Log.levels)
const fields = z.strictObject({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(1000).optional(),
  service: id, logSeverity, severity,
  threshold: z.number().int().min(1).max(10000),
  windowMinutes: z.number().int().min(1).max(1440),
  enabled: z.boolean().optional(),
})
exports.create = fields
exports.update = fields.partial().refine(value => Object.keys(value).length > 0)
const query = z.strictObject({
  service: id.optional(), severity: severity.optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
  order: z.enum(['asc', 'desc']).default('desc'),
})
exports.rules = query.extend({
  logSeverity: logSeverity.optional(),
  enabled: z.enum(['true', 'false']).transform(v => v === 'true').optional(),
})
exports.alerts = query.extend({
  status: z.enum(Alert.statuses).optional(),
  sort: z.enum(['lastDetectedAt', 'firstTriggeredAt', 'matchingCount']).default('lastDetectedAt'),
})
