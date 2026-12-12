'use strict'

const { getType, typeForLegacyAlert } = require('./catalog')

/**
 * Alerts v2 data migration. Idempotent: every step only touches documents that
 * still lack the new fields, so it is safe on every start-up.
 *
 *  - alert_rules: threshold rules get type/origin/scope/params/channels
 *    (old fields stay so older readers keep working)
 *  - alerts: alertType/category/kind/dedupeKey/firstAt/lastAt/biosystemId
 *  - open rgb-verification-result and factory-reset alerts are informational:
 *    they become resolved activity records
 */
async function migrateAlertsV2 (db, log) {
  const rules = db.collection('alert_rules')
  const alerts = db.collection('alerts')
  const stats = { rules: 0, alerts: 0, closedInfo: 0, biosystemLinked: 0 }

  // ── Rules ───────────────────────────────────────────────────────────────
  const ruleResult = await rules.updateMany(
    { type: { $exists: false } },
    [{
      $set: {
        type: 'sensor-threshold',
        origin: { $cond: [{ $eq: ['$systemManaged', true] }, 'biosystem-target', 'user'] },
        scope: { kind: 'device', id: '$deviceId' },
        params: {
          metric: '$metric',
          condition: '$condition',
          threshold: '$threshold',
          precision: { $ifNull: ['$precision', null] }
        },
        channels: { bell: true, email: { $eq: ['$notifyEmail', true] } }
      }
    }]
  )
  stats.rules = ruleResult.modifiedCount || 0

  // ── Alerts ──────────────────────────────────────────────────────────────
  const legacyTypes = await alerts.distinct('type', { alertType: { $exists: false } })
  for (const legacyType of legacyTypes) {
    // ota-result / heater-* depend on details; resolve those per document.
    if (legacyType === 'ota-result' || legacyType === 'heater-on' || legacyType === 'heater-off') {
      const cursor = alerts.find(
        { type: legacyType, alertType: { $exists: false } },
        { projection: { type: 1, detail: 1 } }
      )
      for await (const doc of cursor) {
        const alertType = typeForLegacyAlert(doc)
        const catalogType = getType(alertType)
        await alerts.updateOne({ _id: doc._id }, [{ $set: backfillStage(alertType, catalogType) }])
        stats.alerts += 1
      }
      continue
    }

    const alertType = typeForLegacyAlert({ type: legacyType })
    const catalogType = getType(alertType)
    const res = await alerts.updateMany(
      { type: legacyType, alertType: { $exists: false } },
      [{ $set: backfillStage(alertType, catalogType) }]
    )
    stats.alerts += res.modifiedCount || 0
  }

  const closed = await alerts.updateMany(
    { alertType: { $in: ['rgb-check-result', 'factory-reset'] }, resolvedAt: null },
    [{ $set: { resolvedAt: '$at', kind: 'event' } }]
  )
  stats.closedInfo = closed.modifiedCount || 0

  // Link alerts to the biosystem their device belongs to now.
  const unlinkedDeviceIds = await alerts.distinct('deviceId', { biosystemId: { $exists: false }, deviceId: { $ne: null } })
  if (unlinkedDeviceIds.length > 0) {
    const devices = await db.collection('devices')
      .find({ _id: { $in: unlinkedDeviceIds } }, { projection: { biosystem_id: 1 } })
      .toArray()
    const biosystemByDevice = new Map(devices.map((d) => [String(d._id), d.biosystem_id || null]))
    for (const deviceId of unlinkedDeviceIds) {
      const res = await alerts.updateMany(
        { deviceId, biosystemId: { $exists: false } },
        { $set: { biosystemId: biosystemByDevice.get(String(deviceId)) || null } }
      )
      stats.biosystemLinked += res.modifiedCount || 0
    }
  }
  await alerts.updateMany({ biosystemId: { $exists: false } }, { $set: { biosystemId: null } })

  if (stats.rules || stats.alerts || stats.closedInfo || stats.biosystemLinked) {
    log.info(stats, 'Alerts v2 migration applied')
  }
  return stats
}

function backfillStage (alertType, catalogType) {
  return {
    alertType,
    category: catalogType?.category || 'device',
    kind: catalogType?.kind || 'incident',
    firstAt: { $ifNull: ['$firstAt', '$at'] },
    lastAt: { $ifNull: ['$lastAt', '$at'] },
    occurrences: { $ifNull: ['$occurrences', 1] },
    dedupeKey: dedupeExpression(alertType)
  }
}

function dedupeExpression (alertType) {
  const id = (field) => ({ $toString: { $ifNull: [field, ''] } })
  if (alertType === 'sensor-threshold') {
    return { $concat: ['sensor-threshold:', id('$ruleId')] }
  }
  if (alertType === 'device-offline') {
    return { $concat: ['device-offline:', id('$deviceId')] }
  }
  if (alertType === 'probe-disconnected') {
    return { $concat: ['probe-disconnected:', id('$deviceId'), ':', { $ifNull: ['$probe', { $ifNull: ['$detail', ''] }] }] }
  }
  return null
}

module.exports = { migrateAlertsV2 }
