'use strict'

const { ObjectId } = require('mongodb')
const { sendError } = require('../../utils/http-errors')
const { normalizeMetric } = require('../../services/alert-service')
const portalUpdates = require('../../services/portal-updates')

const MAX_SNOOZE_MS = 72 * 60 * 60 * 1000 // 72h
const DEFAULT_LIMIT = 50
const MAX_LIMIT = 200
const ONLINE_STALE_WINDOW_MS = 5 * 60 * 1000

const VALID_CONDITIONS = ['above', 'below', 'outside_range']
const VALID_SEVERITIES = ['warning', 'critical']

async function alertRoutes (fastify) {
  const rulesCol = () => fastify.mongo.db.collection('alert_rules')
  const alertsCol = () => fastify.mongo.db.collection('alerts')
  const devicesCol = () => fastify.mongo.db.collection('devices')
  const deviceStatusCol = () => fastify.mongo.db.collection('device_status')

  // ── Ownership helper ────────────────────────────────────────────────────────

  async function ownedDeviceIds (userId, isAdmin) {
    if (isAdmin) return null // null = no filter
    const devices = await fastify.mongo.db
      .collection('devices')
      .find({ owner_id: userId }, { projection: { _id: 1 } })
      .toArray()
    return devices.map(d => d._id)
  }

  function isAdmin (request) {
    return request.authUser.role === 'admin'
  }

  async function resolveAlertOwnership (alertId, request) {
    if (!ObjectId.isValid(alertId)) return null
    const query = { _id: new ObjectId(alertId) }
    if (!isAdmin(request)) query.userId = request.authUser._id
    return alertsCol().findOne(query)
  }

  async function resolveRuleOwnership (ruleId, request) {
    if (!ObjectId.isValid(ruleId)) return null
    const query = { _id: new ObjectId(ruleId) }
    if (!isAdmin(request)) query.userId = request.authUser._id
    return rulesCol().findOne(query)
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
  // ALERT RULES
  // ═══════════════════════════════════════════════════════════════════════════

  // GET /api/alerts/rules
  fastify.get('/rules', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Alerts'],
      summary: 'List alert rules'
    }
  }, async (request, reply) => {
    const admin = isAdmin(request)
    const query = admin ? {} : { userId: request.authUser._id }

    if (request.query.deviceId) {
      if (!ObjectId.isValid(request.query.deviceId)) {
        return sendError(reply, 400, 'INVALID_DEVICE_ID', 'Invalid deviceId')
      }
      query.deviceId = new ObjectId(request.query.deviceId)
    }

    const rules = await rulesCol().find(query).toArray()
    return rules
  })

  // POST /api/alerts/rules
  fastify.post('/rules', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Alerts'],
      summary: 'Create alert rule'
    }
  }, async (request, reply) => {
    const { deviceId, metric, condition, threshold, severity, cooldownMs, notifyEmail, enabled } = request.body || {}
    const normalizedMetric = normalizeMetric(metric)

    if (!deviceId || !ObjectId.isValid(deviceId)) {
      return sendError(reply, 400, 'INVALID_DEVICE_ID', 'deviceId is required and must be valid')
    }
    if (!normalizedMetric) {
      return sendError(reply, 400, 'INVALID_METRIC', 'metric is required')
    }
    if (!VALID_CONDITIONS.includes(condition)) {
      return sendError(reply, 400, 'INVALID_CONDITION', `condition must be one of: ${VALID_CONDITIONS.join(', ')}`)
    }
    if (!VALID_SEVERITIES.includes(severity)) {
      return sendError(reply, 400, 'INVALID_SEVERITY', `severity must be one of: ${VALID_SEVERITIES.join(', ')}`)
    }

    // Threshold validation
    if (condition === 'outside_range') {
      if (typeof threshold !== 'object' || threshold === null ||
          typeof threshold.min !== 'number' || typeof threshold.max !== 'number') {
        return sendError(reply, 400, 'INVALID_THRESHOLD', 'outside_range condition requires threshold: { min, max }')
      }
    } else {
      if (typeof threshold !== 'number') {
        return sendError(reply, 400, 'INVALID_THRESHOLD', 'threshold must be a number for above/below conditions')
      }
    }

    // Verify device ownership (non-admin)
    if (!isAdmin(request)) {
      const device = await fastify.mongo.db.collection('devices').findOne({
        _id: new ObjectId(deviceId),
        owner_id: request.authUser._id
      })
      if (!device) {
        return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found')
      }
    }

    const now = new Date()
    const rule = {
      userId: request.authUser._id,
      deviceId: new ObjectId(deviceId),
      metric: normalizedMetric,
      condition,
      threshold,
      severity,
      cooldownMs: typeof cooldownMs === 'number' ? cooldownMs : 900000,
      notifyEmail: Boolean(notifyEmail),
      enabled: enabled !== false,
      systemManaged: false,
      type: 'sensor-threshold',
      origin: 'user',
      scope: { kind: 'device', id: new ObjectId(deviceId) },
      params: { metric: normalizedMetric, condition, threshold, precision: null },
      channels: { bell: true, email: Boolean(notifyEmail) },
      createdAt: now,
      updatedAt: now
    }

    const result = await rulesCol().insertOne(rule)
    reply.code(201)
    return { ...rule, _id: result.insertedId }
  })

  // PATCH /api/alerts/rules/:id
  fastify.patch('/rules/:id', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Alerts'],
      summary: 'Update alert rule'
    }
  }, async (request, reply) => {
    const rule = await resolveRuleOwnership(request.params.id, request)
    if (!rule) return sendError(reply, 404, 'RULE_NOT_FOUND', 'Alert rule not found')

    const { metric, condition, threshold, severity, cooldownMs, notifyEmail, enabled } = request.body || {}
    const $set = { updatedAt: new Date() }

    if (metric !== undefined) {
      const normalizedMetric = normalizeMetric(metric)
      if (!normalizedMetric) {
        return sendError(reply, 400, 'INVALID_METRIC', 'metric is required')
      }
      $set.metric = normalizedMetric
    }
    if (condition !== undefined) {
      if (!VALID_CONDITIONS.includes(condition)) {
        return sendError(reply, 400, 'INVALID_CONDITION', `condition must be one of: ${VALID_CONDITIONS.join(', ')}`)
      }
      $set.condition = condition
    }
    if (threshold !== undefined) $set.threshold = threshold
    if (severity !== undefined) {
      if (!VALID_SEVERITIES.includes(severity)) {
        return sendError(reply, 400, 'INVALID_SEVERITY', `severity must be one of: ${VALID_SEVERITIES.join(', ')}`)
      }
      $set.severity = severity
    }
    if (typeof cooldownMs === 'number') $set.cooldownMs = cooldownMs
    if (notifyEmail !== undefined) $set.notifyEmail = Boolean(notifyEmail)
    if (enabled !== undefined) $set.enabled = Boolean(enabled)

    // Validate threshold/condition combination if both provided
    const effectiveCondition = $set.condition || rule.condition
    const effectiveThreshold = $set.threshold !== undefined ? $set.threshold : rule.threshold
    if (effectiveCondition === 'outside_range') {
      if (typeof effectiveThreshold !== 'object' || effectiveThreshold === null ||
          typeof effectiveThreshold.min !== 'number' || typeof effectiveThreshold.max !== 'number') {
        return sendError(reply, 400, 'INVALID_THRESHOLD', 'outside_range condition requires threshold: { min, max }')
      }
    }

    // Keep the typed view of a threshold rule in step with the legacy fields.
    if ($set.metric !== undefined) $set['params.metric'] = $set.metric
    if ($set.condition !== undefined) $set['params.condition'] = $set.condition
    if ($set.threshold !== undefined) $set['params.threshold'] = $set.threshold
    if ($set.notifyEmail !== undefined) $set['channels.email'] = $set.notifyEmail

    await rulesCol().updateOne({ _id: rule._id }, { $set })
    const updated = await rulesCol().findOne({ _id: rule._id })
    return updated || { ...rule, ...$set }
  })

  // DELETE /api/alerts/rules/:id
  fastify.delete('/rules/:id', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Alerts'],
      summary: 'Delete alert rule'
    }
  }, async (request, reply) => {
    const rule = await resolveRuleOwnership(request.params.id, request)
    if (!rule) return sendError(reply, 404, 'RULE_NOT_FOUND', 'Alert rule not found')

    await rulesCol().deleteOne({ _id: rule._id })
    reply.code(204).send()
  })

  // ═══════════════════════════════════════════════════════════════════════════
  // ALERTS
  // ═══════════════════════════════════════════════════════════════════════════

  // GET /api/alerts
  fastify.get('/', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Alerts'],
      summary: 'List alerts'
    }
  }, async (request, reply) => {
    const admin = isAdmin(request)
    const { deviceId, biosystemId, severity, resolved, from, to, before } = request.query
    let limit = parseInt(request.query.limit, 10) || DEFAULT_LIMIT
    if (limit > MAX_LIMIT) limit = MAX_LIMIT
    if (limit < 1) limit = 1

    const query = {}

    if (!admin) {
      query.userId = request.authUser._id
    }

    const parsedDeviceId = deviceId
      ? (ObjectId.isValid(deviceId) ? new ObjectId(deviceId) : null)
      : null

    if (deviceId && !parsedDeviceId) {
      return sendError(reply, 400, 'INVALID_DEVICE_ID', 'Invalid deviceId')
    }

    if (biosystemId) {
      if (!ObjectId.isValid(biosystemId)) {
        return sendError(reply, 400, 'INVALID_BIOSYSTEM_ID', 'Invalid biosystemId')
      }

      const biosystemObjectId = new ObjectId(biosystemId)
      const deviceOwnershipQuery = admin
        ? { biosystem_id: biosystemObjectId }
        : { owner_id: request.authUser._id, biosystem_id: biosystemObjectId }

      const biosystemDevices = await devicesCol()
        .find(deviceOwnershipQuery, { projection: { _id: 1 } })
        .toArray()

      const biosystemDeviceIds = biosystemDevices.map((device) => device._id)
      if (biosystemDeviceIds.length === 0) {
        return { alerts: [], nextCursor: null }
      }

      if (parsedDeviceId) {
        const containsSelectedDevice = biosystemDeviceIds.some((id) => id.equals(parsedDeviceId))
        if (!containsSelectedDevice) {
          return { alerts: [], nextCursor: null }
        }
        query.deviceId = parsedDeviceId
      } else {
        query.deviceId = { $in: biosystemDeviceIds }
      }
    } else if (parsedDeviceId) {
      query.deviceId = parsedDeviceId
    }

    if (severity) query.severity = severity

    if (resolved === 'false' || resolved === false) {
      query.resolvedAt = null
    } else if (resolved === 'true' || resolved === true) {
      query.resolvedAt = { $ne: null }
    }

    if (from || to) {
      query.at = {}
      if (from) query.at.$gte = new Date(from)
      if (to) query.at.$lte = new Date(to)
    }

    if (before) {
      if (!ObjectId.isValid(before)) {
        return sendError(reply, 400, 'INVALID_CURSOR', 'Invalid before cursor')
      }
      query._id = { $lt: new ObjectId(before) }
    }

    let alerts = await alertsCol()
      .find(query)
      .sort({ at: -1, _id: -1 })
      .limit(limit + 1)
      .toArray()

    if (resolved === 'false' || resolved === false) {
      alerts = await autoResolveStaleOfflineAlerts(alerts)
    }

    let nextCursor = null
    if (alerts.length > limit) {
      alerts.pop()
      nextCursor = alerts[alerts.length - 1]._id.toString()
    }

    return { alerts, nextCursor }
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
