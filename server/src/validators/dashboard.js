const { z } = require('zod')

const MAX_CUSTOM_DAYS = 90
const MS_PER_DAY = 24 * 60 * 60 * 1000
const MS_PER_HOUR = 60 * 60 * 1000

const dateInput = z.string().trim().refine(v => !Number.isNaN(Date.parse(v)), { message: 'Invalid date' })

const rangeQuery = z.strictObject({
  range: z.enum(['24h', '7d', '30d', 'custom']).default('7d'),
  from: dateInput.optional(),
  to: dateInput.optional(),
}).superRefine((val, ctx) => {
  if (val.range === 'custom') {
    if (!val.from || !val.to) {
      ctx.addIssue({ code: 'custom', path: ['from'], message: 'Both from and to dates are required for custom range.' })
      return
    }
    const from = new Date(val.from)
    const to = new Date(val.to)
    if (from >= to) {
      ctx.addIssue({ code: 'custom', path: ['from'], message: 'Start date must be before end date.' })
      return
    }
    if (to - from > MAX_CUSTOM_DAYS * MS_PER_DAY) {
      ctx.addIssue({ code: 'custom', path: ['to'], message: `Custom date range cannot exceed ${MAX_CUSTOM_DAYS} days.` })
    }
  }
})

function resolveWindow(query, now = new Date()) {
  const end = query.range === 'custom' ? new Date(query.to) : new Date(now)
  let start
  let granularity = 'day'

  if (query.range === '24h') {
    start = new Date(end.getTime() - 24 * MS_PER_HOUR)
    granularity = 'hour'
  } else if (query.range === '7d') {
    start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate() - 6, 0, 0, 0, 0))
  } else if (query.range === '30d') {
    start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate() - 29, 0, 0, 0, 0))
  } else {
    start = new Date(query.from)
    if (end - start <= 48 * MS_PER_HOUR) granularity = 'hour'
  }

  return { range: query.range, from: start, to: end, granularity }
}

module.exports = { rangeQuery, resolveWindow, MAX_CUSTOM_DAYS }
