'use strict'

const { ObjectId } = require('mongodb')
const { sendError } = require('../../utils/http-errors')
const portalUpdates = require('../../services/portal-updates')
const { CATEGORIES, SEVERITIES, listTypes } = require('../../services/alerts/catalog')
const { QueryError, buildAlertQuery, groupAlerts, enrich, enrichUsers } = require('./query')
const alertRuleRoutes = require('./rules')

const MAX_SNOOZE_MS = 72 * 60 * 60 * 1000 // 72h
const DEFAULT_LIMIT = 50
const MAX_LIMIT = 200
const MAX_BULK = 1000
const BULK_ACTIONS = ['acknowledge', 'resolve', 'delete', 'snooze']
const ONLINE_STALE_WINDOW_MS = 5 * 60 * 1000

async function alertRoutes (fastify) {
  const alertsCol = () => fastify.mongo.db.collection('alerts')
  const biosystemsCol = () => fastify.mongo.db.collection('bioactive_systems')
  const usersCol = () => fastify.mongo.db.collection('users')
  const devicesCol = () => fastify.mongo.db.collection('devices')
  const deviceStatusCol = () => fastify.mongo.db.collection('device_status')

  function isAdmin (request) {
    return request.authUser.role === 'admin'
  }

  async function resolveAlertOwnership (alertId, request) {
    if (!ObjectId.isValid(alertId)) return null
    const query = { _id: new ObjectId(alertId) }
    if (!isAdmin(request)) query.userId = request.authUser._id
    return alertsCol().findOne(query)
  }

  function isLikelyOnline ({ device, status, nowMs }) {
    if (status && status.online === true) return true

    const cameraStatus = device?.capabilities?.camera?.status
    if (cameraStatus === 'online') return true

    // The broker explicitly reported the device offline: a recent last_seen_at
    // does not override that.
    if (status && status.online === false) return false

    const lastSeenAt = device?.last_seen_at
    if (!lastSeenAt) return false

    const lastSeenMs = new Date(lastSeenAt).getTime()
    if (Number.isNaN(lastSeenMs)) return false
    return nowMs - lastSeenMs < ONLINE_STALE_WINDOW_MS
  }

  async function autoResolveStaleOfflineAlerts (alerts) {
    if (!Array.isArray(alerts) || alerts.length === 0) return alerts

    const candidates = alerts.filter((a) => a && a.type === 'device-offline' && a.resolvedAt === null && a.deviceId)
    if (candidates.length === 0) return alerts

    const deviceIdStrings = [...new Set(candidates.map(a => String(a.deviceId)))]
    const deviceObjectIds = deviceIdStrings
      .filter(id => ObjectId.isValid(id))
      .map(id => new ObjectId(id))

    if (deviceObjectIds.length === 0) return alerts

    const [devices, statuses] = await Promise.all([
      devicesCol().find(
        { _id: { $in: deviceObjectIds } },
        { projection: { _id: 1, last_seen_at: 1, 'capabilities.camera.status': 1 } }
      ).toArray(),
      deviceStatusCol().find(
        { device_id: { $in: deviceObjectIds } },
        { projection: { _id: 0, device_id: 1, online: 1 } }
      ).toArray()
    ])

    const deviceById = new Map(devices.map(d => [String(d._id), d]))
    const statusByDeviceId = new Map(statuses.map(s => [String(s.device_id), s]))
    const nowMs = Date.now()

    const toResolve = candidates.filter((alert) => {
      const deviceId = String(alert.deviceId)
      return isLikelyOnline({
        device: deviceById.get(deviceId),
        status: statusByDeviceId.get(deviceId),
        nowMs
      })
    })

    if (toResolve.length === 0) return alerts

    const alertIds = toResolve
      .map(a => String(a._id))
      .filter(id => ObjectId.isValid(id))
      .map(id => new ObjectId(id))

    if (alertIds.length > 0) {
      await alertsCol().updateMany(
        { _id: { $in: alertIds }, resolvedAt: null },
        { $set: { resolvedAt: new Date() } }
      )
    }

    for (const alert of toResolve) {
      if (!alert.userId) continue
      portalUpdates.notifyAlertResolved(String(alert.userId), {
        deviceId: String(alert.deviceId),
        type: 'device-offline'
      })
    }

    const resolvedAlertIdSet = new Set(toResolve.map(a => String(a._id)))
    return alerts.filter(a => !resolvedAlertIdSet.has(String(a._id)))
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ALERT RULES (rules.js)
  // ═══════════════════════════════════════════════════════════════════════════

  await fastify.register(alertRuleRoutes)

  // ═══════════════════════════════════════════════════════════════════════════
  // ALERTS
  // ═══════════════════════════════════════════════════════════════════════════

  function scopeUserId (request) {
    return isAdmin(request) ? null : request.authUser._id
  }

  // GET /alerts
  //   state=open|acknowledged|resolved|all (or legacy resolved=true|false),
  //   severity, category, type, kind (comma lists), deviceId, biosystemId, q,
  //   from, to, limit, before (cursor) — or group=true with offset/limit:
  //   one row per recurring problem (dedupeKey) with counts.
  //   Every alert / group carries { device, biosystem } for links.
  fastify.get('/', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Alerts'],
      summary: 'List alerts'
    }
  }, async (request, reply) => {
    let limit = parseInt(request.query.limit, 10) || DEFAULT_LIMIT
    if (limit > MAX_LIMIT) limit = MAX_LIMIT
    if (limit < 1) limit = 1

    let built
    try {
      built = await buildAlertQuery(request.query, { scopeUserId: scopeUserId(request), devicesCol: devicesCol() })
    } catch (err) {
      if (err instanceof QueryError) return sendError(reply, 400, err.code, err.message)
      throw err
    }

    const grouped = request.query.group === 'true' || request.query.group === true
    if (built.empty) return grouped ? { groups: [], total: 0, nextOffset: null } : { alerts: [], nextCursor: null }
    const openOnly = built.query.resolvedAt === null

    if (grouped) {
      const offset = Math.max(0, parseInt(request.query.offset, 10) || 0)
      if (openOnly) await autoResolveStaleOfflineAlerts(await alertsCol().find({ ...built.query, type: 'device-offline' }).limit(MAX_LIMIT).toArray())
      const result = await groupAlerts(alertsCol(), built.query, { offset, limit })
      let groups = await enrich(result.groups, { devicesCol: devicesCol(), biosystemsCol: biosystemsCol(), pick: (g) => g.latest })
      if (isAdmin(request)) groups = await enrichUsers(groups, { usersCol: usersCol(), pick: (g) => g.latest })
      return { groups, total: result.total, nextOffset: result.nextOffset }
    }

    let alerts = await alertsCol()
      .find(built.query)
      .sort({ at: -1, _id: -1 })
      .limit(limit + 1)
      .toArray()

    if (openOnly) {
      alerts = await autoResolveStaleOfflineAlerts(alerts)
    }

    let nextCursor = null
    if (alerts.length > limit) {
      alerts.pop()
      nextCursor = alerts[alerts.length - 1]._id.toString()
    }

    alerts = await enrich(alerts, { devicesCol: devicesCol(), biosystemsCol: biosystemsCol() })
    if (isAdmin(request)) alerts = await enrichUsers(alerts, { usersCol: usersCol() })
    return { alerts, nextCursor }
  })

  // GET /alerts/summary — open counts for the bell and the page header.
  fastify.get('/summary', {
    preHandler: fastify.verifyUserJwt,
    schema: { tags: ['Alerts'], summary: 'Open alert counts by severity and category' }
  }, async (request) => {
    const match = { resolvedAt: null }
    const userId = scopeUserId(request)
    if (userId) match.userId = userId
    const now = new Date()
    const rows = await alertsCol().aggregate([
      { $match: match },
      {
        $group: {
          _id: { severity: '$severity', category: { $ifNull: ['$category', 'device'] } },
          n: { $sum: 1 },
          snoozed: { $sum: { $cond: [{ $gt: ['$snoozedUntil', now] }, 1, 0] } },
          acknowledged: { $sum: { $cond: [{ $ne: [{ $ifNull: ['$acknowledgedAt', null] }, null] }, 1, 0] } },
          latestAt: { $max: { $ifNull: ['$lastAt', '$at'] } }
        }
      }
    ]).toArray()

    const bySeverity = { critical: 0, warning: 0, info: 0 }
    const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, 0]))
    let total = 0
    let snoozed = 0
    let acknowledged = 0
    let latestAt = null
    for (const row of rows) {
      total += row.n
      snoozed += row.snoozed
      acknowledged += row.acknowledged
      if (row._id.severity in bySeverity) bySeverity[row._id.severity] += row.n
      if (row._id.category in byCategory) byCategory[row._id.category] += row.n
      if (row.latestAt && (!latestAt || row.latestAt > latestAt)) latestAt = row.latestAt
    }
    return { open: { total, ...bySeverity }, byCategory, snoozed, acknowledged, latestAt }
  })

  // GET /alerts/catalog — alert types with their effective defaults, for the rules screen.
  fastify.get('/catalog', {
    preHandler: fastify.verifyUserJwt,
    schema: { tags: ['Alerts'], summary: 'Alert types and their defaults' }
  }, async () => {
    const resolver = fastify.alertService?.rules
    const global = resolver ? await resolver.globalSettings() : { emailEnabled: false }
    const types = []
    for (const type of listTypes()) {
      const defaults = resolver ? await resolver.typeDefaults(type.key) : null
      types.push({
        key: type.key,
        category: type.category,
        kind: type.kind,
        label: type.label,
        description: type.description,
        params: type.params || {},
        defaults: defaults
          ? { enabled: defaults.enabled, severity: defaults.severity, channels: defaults.channels, params: defaults.params }
          : null,
        adminEnabled: defaults ? defaults.adminEnabled : true,
        userOverridable: defaults ? defaults.userOverridable : true
      })
    }
    return { categories: CATEGORIES, severities: SEVERITIES, emailAvailable: Boolean(global.emailEnabled), types }
  })

  // POST /alerts/bulk — { action, ids? | filter?, durationMs? }
  //   action: acknowledge | resolve | delete | snooze. With `filter` (same
  //   params as GET /alerts) every matching alert is changed (max 1000).
  fastify.post('/bulk', {
    preHandler: fastify.verifyUserJwt,
    schema: { tags: ['Alerts'], summary: 'Acknowledge, resolve, snooze or delete many alerts' }
  }, async (request, reply) => {
    const { action, ids, filter, durationMs } = request.body || {}
    if (!BULK_ACTIONS.includes(action)) {
      return sendError(reply, 400, 'INVALID_ACTION', `action must be one of: ${BULK_ACTIONS.join(', ')}`)
    }
    if (action === 'snooze' && (typeof durationMs !== 'number' || durationMs <= 0 || durationMs > MAX_SNOOZE_MS)) {
      return sendError(reply, 400, 'INVALID_DURATION', `durationMs must be a positive number up to ${MAX_SNOOZE_MS}`)
    }

    let query
    if (Array.isArray(ids)) {
      if (ids.length === 0) return { matched: 0, modified: 0 }
      if (ids.length > MAX_BULK || ids.some((id) => !ObjectId.isValid(id))) {
        return sendError(reply, 400, 'INVALID_IDS', `ids must be up to ${MAX_BULK} valid ids`)
      }
      query = { _id: { $in: ids.map((id) => new ObjectId(id)) } }
      const userId = scopeUserId(request)
      if (userId) query.userId = userId
    } else if (filter && typeof filter === 'object') {
      try {
        const built = await buildAlertQuery(filter, { scopeUserId: scopeUserId(request), devicesCol: devicesCol() })
        if (built.empty) return { matched: 0, modified: 0 }
        query = built.query
      } catch (err) {
        if (err instanceof QueryError) return sendError(reply, 400, err.code, err.message)
        throw err
      }
    } else {
      return sendError(reply, 400, 'INVALID_SELECTION', 'Give ids or filter')
    }

    const targets = await alertsCol().find(query, { projection: { _id: 1, userId: 1, type: 1, deviceId: 1, detail: 1 } }).limit(MAX_BULK).toArray()
    if (targets.length === 0) return { matched: 0, modified: 0 }
    const targetIds = targets.map((a) => a._id)
    const now = new Date()

    let modified = 0
    if (action === 'delete') {
      const res = await alertsCol().deleteMany({ _id: { $in: targetIds } })
      modified = res.deletedCount || 0
      for (const alert of targets) {
        if (alert.type === 'probe-disconnected' && fastify.alertService) await fastify.alertService.muteProbeAlerts(alert)
        if (alert.userId) portalUpdates.notifyAlertDismissed(String(alert.userId), String(alert._id))
      }
    } else {
      const $set = action === 'acknowledge'
        ? { acknowledgedAt: now }
        : action === 'resolve'
          ? { resolvedAt: now }
          : { snoozedUntil: new Date(now.getTime() + durationMs) }
      const filterOpen = action === 'acknowledge' ? { acknowledgedAt: null } : action === 'resolve' ? { resolvedAt: null } : {}
      const res = await alertsCol().updateMany({ _id: { $in: targetIds }, ...filterOpen }, { $set })
      modified = res.modifiedCount || 0
      if (action === 'resolve') {
        for (const alert of targets) {
          if (alert.userId) portalUpdates.notifyAlertResolved(String(alert.userId), { alertId: String(alert._id) })
        }
      }
    }
    return { matched: targets.length, modified }
  })

  // POST /alerts/test — send yourself a test alert (stored + live update only).
  fastify.post('/test', {
    preHandler: fastify.verifyUserJwt,
    schema: { tags: ['Alerts'], summary: 'Send yourself a test alert' }
  }, async (request, reply) => {
    if (!fastify.alertService) return sendError(reply, 503, 'ALERTS_UNAVAILABLE', 'Alert service is not available')
    const result = await fastify.alertService.raise('test', {
      userId: request.authUser._id,
      deviceId: null,
      biosystemId: null,
      config: { enabled: true, severity: 'info', channels: { bell: true, email: false }, ruleId: null }
    })
    reply.code(201)
    return result.alert
  })

  // PATCH /api/alerts/:id/acknowledge
  fastify.patch('/:id/acknowledge', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Alerts'],
      summary: 'Acknowledge alert'
    }
  }, async (request, reply) => {
    const alert = await resolveAlertOwnership(request.params.id, request)
    if (!alert) return sendError(reply, 404, 'ALERT_NOT_FOUND', 'Alert not found')

    const $set = { acknowledgedAt: new Date() }
    await alertsCol().updateOne({ _id: alert._id }, { $set })
    return { ...alert, ...$set }
  })

  // PATCH /api/alerts/:id/snooze
  fastify.patch('/:id/snooze', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Alerts'],
      summary: 'Snooze alert'
    }
  }, async (request, reply) => {
    const alert = await resolveAlertOwnership(request.params.id, request)
    if (!alert) return sendError(reply, 404, 'ALERT_NOT_FOUND', 'Alert not found')

    const { durationMs } = request.body || {}
    if (typeof durationMs !== 'number' || durationMs <= 0 || durationMs > MAX_SNOOZE_MS) {
      return sendError(reply, 400, 'INVALID_DURATION', `durationMs must be a positive number up to ${MAX_SNOOZE_MS}`)
    }

    const $set = { snoozedUntil: new Date(Date.now() + durationMs) }
    await alertsCol().updateOne({ _id: alert._id }, { $set })
    return { ...alert, ...$set }
  })

  // DELETE /api/alerts/:id
  fastify.delete('/:id', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Alerts'],
      summary: 'Delete alert'
    }
  }, async (request, reply) => {
    const alert = await resolveAlertOwnership(request.params.id, request)
    if (!alert) return sendError(reply, 404, 'ALERT_NOT_FOUND', 'Alert not found')

    await alertsCol().deleteOne({ _id: alert._id })
    // Dismissing a flapping/broken probe's alert silences that probe for a while.
    if (alert.type === 'probe-disconnected' && fastify.alertService) {
      await fastify.alertService.muteProbeAlerts(alert)
    }

    // Notify portal clients via WebSocket
    const userId = request.authUser._id.toString()
    portalUpdates.notifyAlertDismissed(userId, alert._id.toString())

    reply.code(204).send()
  })
}

module.exports = alertRoutes
