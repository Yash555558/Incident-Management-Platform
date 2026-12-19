const { z } = require('zod')
const { categories, environments, statuses } = require('../config/services')

const category = z.enum(categories)
const environment = z.enum(environments)
const status = z.enum(statuses)
const endpoint = z.string().trim().max(2048).refine(value => {
  if (!value) return true
  try {
    const url = new URL(value)
    return /^https?:\/\//i.test(value) && !url.username && !url.password
  } catch { return false }
})

const create = z.strictObject({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(1000).optional(),
  category, environment,
  endpoint: endpoint.optional(),
  tags: z.array(z.string().trim().min(1).max(32).regex(/^[^,]+$/)).max(12)
    .transform(tags => [...new Set(tags)]).optional(),
})

exports.create = create
exports.update = create.extend({ status }).partial().refine(data => Object.keys(data).length > 0)
exports.id = z.string().regex(/^[0-9a-f]{24}$/i)
exports.query = z.strictObject({
  search: z.string().trim().max(100).optional(),
  environment: environment.optional(),
  category: category.optional(),
  status: status.optional(),
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
  sort: z.enum(['updatedAt', 'createdAt', 'name', 'status']).default('updatedAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
})
