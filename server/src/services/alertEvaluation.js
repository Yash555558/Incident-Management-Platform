const sync = require('./incidentSync')
const Alert = require('../models/Alert')
const Rule = require('../models/AlertRule')
const Log = require('../models/Log')
const Service = require('../models/Service')

async function evaluateRule(rule, service, log) {
  // Ingestion time, never the client-supplied event timestamp.
  const now = new Date()
  const since = new Date(now.getTime() - rule.windowMinutes * 60000)
  const [result] = await Log.aggregate([
    { $match: { service: service._id, severity: log.severity, ingestedAt: { $gte: since, $lte: now } } },
    { $sort: { ingestedAt: -1, _id: -1 } },
    { $group: { _id: null, matchingCount: { $sum: 1 }, evidence: { $firstN: { input: '$_id', n: 5 } } } },
  ])
  if (!result || result.matchingCount < rule.threshold) return
  if (!await Rule.exists({ _id: rule._id, enabled: true, updatedAt: rule.updatedAt })) return

  const open = { rule: rule._id, owner: rule.owner, service: service._id, status: { $in: Alert.openStatuses } }
  const detection = { lastDetectedAt: now, matchingCount: result.matchingCount, evidence: result.evidence }
  // An older in-flight evaluation must not overwrite a more recent detection.
  const fresh = { ...open, $or: [
    { lastDetectedAt: { $lt: now } },
    { lastDetectedAt: now, matchingCount: { $lte: result.matchingCount } },
  ] }
  const snapshot = {
    incidentPending: true, title: rule.name, description: rule.description, severity: rule.severity,
    logSeverity: rule.logSeverity, threshold: rule.threshold, windowMinutes: rule.windowMinutes,
    serviceName: service.name, environment: service.environment, firstTriggeredAt: now, status: 'ACTIVE',
  }
  try {
    await Alert.updateOne(fresh, { $set: detection, $setOnInsert: snapshot }, { upsert: true })
  } catch (error) {
    // A competing insert or a stale evaluation hit the partial unique index.
    if (error.code !== 11000 || !error.keyPattern?.rule) throw error
    await Alert.updateOne(fresh, { $set: detection })
  }
  await sync.reconcile(rule.owner, rule._id)
}

exports.evaluate = async log => {
  const rules = await Rule.find({ service: log.service, logSeverity: log.severity, enabled: true }).lean()
  if (!rules.length) return
  await Alert.init()
  const service = await Service.findById(log.service).select('owner name environment').lean()
  if (!service) return
  const failures = []
  for (const rule of rules) {
    if (!service.owner.equals(rule.owner)) continue
    try {
      await evaluateRule(rule, service, log)
    } catch (error) {
      console.error('Rule evaluation or incident association failed', rule.id || rule._id, error.name, error.code)
      failures.push(rule._id)
    }
  }
  if (failures.length) throw new Error('Rule evaluation failed', { cause: failures })
}
