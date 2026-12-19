const Incident = require('../models/Incident')
const Activity = require('../models/IncidentActivity')
const Alert = require('../models/Alert')

exports.record = (incident, type, description, actor, details = {}) => {
  incident.pending.push({
    incident: incident._id, sequence: ++incident.sequence, type, description,
    actor, actorType: actor ? 'USER' : 'SYSTEM', ...details,
  })
}

// State and pending effects are saved in one document. Each effect can be replayed.
exports.flush = async incident => {
  for (const event of incident.pending) {
    if (event.type === 'RESOLVED') {
      await Alert.updateMany({ owner: incident.owner, service: incident.service,
        _id: { $in: incident.links.map(link => link.alert) }, status: { $in: Alert.openStatuses } },
      { $set: { status: 'RESOLVED', resolvedAt: incident.resolvedAt } })
    }
    await Activity.updateOne({ _id: event._id }, { $setOnInsert: event.toObject() }, { upsert: true })
    await Incident.updateOne({ _id: incident._id }, { $pull: { pending: { _id: event._id } } }, { timestamps: false })
  }
}

exports.associate = async alert => {
  await Incident.init()
  const scope = { owner: alert.owner, service: alert.service, rule: alert.rule }
  for (let attempt = 0; attempt < 6; attempt++) {
    let incident = await Incident.findOne({ ...scope, 'links.alert': alert._id })
    if (!incident) {
      incident = await Incident.findOne({ ...scope, source: 'AUTOMATIC', status: { $in: Incident.open } })
      if (!incident) {
        incident = new Incident({ ...scope, reference: await Incident.nextReference(), source: 'AUTOMATIC',
          serviceName: alert.serviceName, environment: alert.environment, severity: alert.severity,
          title: alert.title, description: alert.description || alert.logSeverity + ' threshold reached on ' + alert.serviceName })
        exports.record(incident, 'AUTOMATIC_CREATED', 'Incident automatically created', null, { newStatus: 'OPEN' })
      }
      if (incident.links.some(link => link.alert.equals(alert._id))) continue
      incident.links.push({ alert: alert._id, title: alert.title, severity: alert.severity,
        firstTriggeredAt: alert.firstTriggeredAt, matchingCount: alert.matchingCount })
      exports.record(incident, 'ALERT_LINKED', 'Alert linked: ' + alert.title, null, { metadata: { alert: alert._id } })
      try {
        await incident.save()
      } catch (error) {
        if (error.code === 11000 || error.name === 'VersionError') continue
        throw error
      }
    }
    await exports.flush(incident)
    await Alert.updateOne({ _id: alert._id }, { $unset: { incidentPending: 1 } }, { timestamps: false })
    return incident._id
  }
  throw new Error('Incident association contention')
}

exports.reconcile = async (owner, rule) => {
  const scope = owner ? { owner, rule } : {}
  for await (const alert of Alert.find({ ...scope, incidentPending: true }).sort({ firstTriggeredAt: 1 })) {
    await exports.associate(alert)
  }
  if (!owner) {
    for await (const incident of Incident.find({ 'pending.0': { $exists: true } })) await exports.flush(incident)
  }
}
