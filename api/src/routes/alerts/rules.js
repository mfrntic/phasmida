'use strict'

const { ObjectId } = require('mongodb')
const { sendError } = require('../../utils/http-errors')
const { normalizeMetric } = require('../../services/alert-service')
const { getType, validateParams, SEVERITIES, SCOPE_KINDS } = require('../../services/alerts/catalog')

const VALID_CONDITIONS = ['above', 'below', 'outside_range']
const MAX_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000

/**
 * Alert rules.
 *
 * Two shapes share the collection:
 *  - threshold rules (type 'sensor-threshold'): per device, metric/condition/
 *    threshold; created from biosystem targets (origin 'biosystem-target') or
 *    by the user. The legacy body { deviceId, metric, condition, threshold }
 *    keeps working.
 *  - typed rules (every other type): { type, scope: { kind, id }, enabled,
 *    severity, channels, params }; at most one per user, type and scope.
 */
async function alertRuleRoutes (fastify) {
  const db = fastify.mongo.db
  const rulesCol = () => db.collection('alert_rules')
  const devicesCol = () => db.collection('devices')
  const biosystemsCol = () => db.collection('bioactive_systems')

  const isAdmin = (request) => request.authUser.role === 'admin'

  async function resolveRuleOwnership (ruleId, request) {
    if (!ObjectId.isValid(ruleId)) return null
    const query = { _id: new ObjectId(ruleId) }
    if (!isAdmin(request)) query.userId = request.authUser._id
    return rulesCol().findOne(query)
  }

  function isThresholdRule (rule) {
    return !rule.type || rule.type === 'sensor-threshold'
  }

  function serialize (rule) {
    return { ...rule, type: rule.type || 'sensor-threshold' }
  }

  function validateChannels (channels) {
    if (channels === undefined) return { value: undefined }
    if (!channels || typeof channels !== 'object' || Array.isArray(channels)) return { error: 'channels must be an object { bell, email }' }
    const out = {}
    for (const key of ['bell', 'email']) {
      if (channels[key] === undefined) continue
      if (typeof channels[key] !== 'boolean') return { error: `channels.${key} must be a boolean` }
      out[key] = channels[key]
    }
    return { value: out }
  }

  function validateCooldown (cooldownMs) {
    if (cooldownMs === undefined) return { value: undefined }
    if (!Number.isInteger(cooldownMs) || cooldownMs < 0 || cooldownMs > MAX_COOLDOWN_MS) {
      return { error: `cooldownMs must be an integer between 0 and ${MAX_COOLDOWN_MS}` }
    }
    return { value: cooldownMs }
  }

  /** Check the scope target belongs to the user. Returns { scope } or { status, code, message }. */
  async function validateScope (rawScope, request) {
    const kind = rawScope?.kind
    if (!SCOPE_KINDS.includes(kind)) {
      return { status: 400, code: 'INVALID_SCOPE', message: `scope.kind must be one of: ${SCOPE_KINDS.join(', ')}` }
    }
    if (kind === 'all') return { scope: { kind, id: null } }
    if (!ObjectId.isValid(rawScope.id)) return { status: 400, code: 'INVALID_SCOPE', message: 'scope.id must be a valid id' }
    const id = new ObjectId(rawScope.id)
    const ownerFilter = isAdmin(request) ? {} : { owner_id: request.authUser._id }
    const target = kind === 'device'
      ? await devicesCol().findOne({ _id: id, ...ownerFilter }, { projection: { _id: 1 } })
      : await biosystemsCol().findOne({ _id: id, ...ownerFilter }, { projection: { _id: 1 } })
    if (!target) return { status: 404, code: kind === 'device' ? 'DEVICE_NOT_FOUND' : 'BIOSYSTEM_NOT_FOUND', message: `${kind} not found` }
    return { scope: { kind, id } }
  }

  async function assertOverridable (type, reply) {
    const defaults = await fastify.alertService?.rules.typeDefaults(type)
    if (defaults && !defaults.userOverridable) {
      sendError(reply, 403, 'RULE_LOCKED', 'This alert type is managed by the administrator')
      return false
    }
    return true
  }

  // GET /alerts/rules
  fastify.get('/rules', {
    preHandler: fastify.verifyUserJwt,
    schema: { tags: ['Alerts'], summary: 'List alert rules' }
  }, async (request, reply) => {
    // Admins see every user's rules unless they ask for their own (mine=true).
    const mine = request.query.mine === 'true' || request.query.mine === true
    const query = isAdmin(request) && !mine ? {} : { userId: request.authUser._id }
    if (request.query.deviceId) {
      if (!ObjectId.isValid(request.query.deviceId)) {
        return sendError(reply, 400, 'INVALID_DEVICE_ID', 'Invalid deviceId')
      }
      query.deviceId = new ObjectId(request.query.deviceId)
    }
    if (request.query.type) {
      query.$or = request.query.type === 'sensor-threshold'
        ? [{ type: 'sensor-threshold' }, { type: { $exists: false } }]
        : [{ type: String(request.query.type) }]
    }
    const rules = await rulesCol().find(query).toArray()
    return rules.map(serialize)
  })

  // POST /alerts/rules
  fastify.post('/rules', {
    preHandler: fastify.verifyUserJwt,
    schema: { tags: ['Alerts'], summary: 'Create alert rule' }
  }, async (request, reply) => {
    const body = request.body || {}
    if (!body.type || body.type === 'sensor-threshold') return createThresholdRule(request, reply, body)

    const type = getType(body.type)
    if (!type || type.internal) return sendError(reply, 400, 'INVALID_TYPE', `Unknown alert type: ${body.type}`)
    if (!(await assertOverridable(body.type, reply))) return reply

    const scopeResult = await validateScope(body.scope, request)
    if (!scopeResult.scope) return sendError(reply, scopeResult.status, scopeResult.code, scopeResult.message)

    if (body.severity !== undefined && !SEVERITIES.includes(body.severity)) {
      return sendError(reply, 400, 'INVALID_SEVERITY', `severity must be one of: ${SEVERITIES.join(', ')}`)
    }
    const channels = validateChannels(body.channels)
    if (channels.error) return sendError(reply, 400, 'INVALID_CHANNELS', channels.error)
    const params = validateParams(body.type, body.params)
    if (params.error) return sendError(reply, 400, 'INVALID_PARAMS', params.error)
    const cooldown = validateCooldown(body.cooldownMs)
    if (cooldown.error) return sendError(reply, 400, 'INVALID_COOLDOWN', cooldown.error)

    const existing = await rulesCol().findOne({
      userId: request.authUser._id,
      type: body.type,
      origin: 'user',
      'scope.kind': scopeResult.scope.kind,
      'scope.id': scopeResult.scope.id
    }, { projection: { _id: 1 } })
    if (existing) {
      return reply.code(409).send({
        error: { code: 'RULE_EXISTS', message: 'A rule for this alert type and scope already exists', ruleId: String(existing._id) }
      })
    }

    const now = new Date()
    const rule = {
      userId: request.authUser._id,
      type: body.type,
      origin: 'user',
      scope: scopeResult.scope,
      deviceId: scopeResult.scope.kind === 'device' ? scopeResult.scope.id : null,
      enabled: body.enabled !== false,
      ...(body.severity ? { severity: body.severity } : {}),
      channels: channels.value || {},
      params: params.params,
      ...(cooldown.value !== undefined ? { cooldownMs: cooldown.value } : {}),
      createdAt: now,
      updatedAt: now
    }
    const result = await rulesCol().insertOne(rule)
    reply.code(201)
    return serialize({ ...rule, _id: result.insertedId })
  })

  async function createThresholdRule (request, reply, body) {
    const { deviceId, metric, condition, threshold, severity, cooldownMs, notifyEmail, enabled } = body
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
    if (!SEVERITIES.includes(severity)) {
      return sendError(reply, 400, 'INVALID_SEVERITY', `severity must be one of: ${SEVERITIES.join(', ')}`)
    }
    const thresholdError = validateThreshold(condition, threshold)
    if (thresholdError) return sendError(reply, 400, 'INVALID_THRESHOLD', thresholdError)
    const channels = validateChannels(body.channels)
    if (channels.error) return sendError(reply, 400, 'INVALID_CHANNELS', channels.error)
    const params = validateParams('sensor-threshold', body.params)
    if (params.error) return sendError(reply, 400, 'INVALID_PARAMS', params.error)
    if (!(await assertOverridable('sensor-threshold', reply))) return reply

    if (!isAdmin(request)) {
      const device = await devicesCol().findOne({ _id: new ObjectId(deviceId), owner_id: request.authUser._id })
      if (!device) return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found')
    }

    const now = new Date()
    const wantsEmail = channels.value?.email !== undefined ? channels.value.email : Boolean(notifyEmail)
    const rule = {
      userId: request.authUser._id,
      deviceId: new ObjectId(deviceId),
      metric: normalizedMetric,
      condition,
      threshold,
      severity,
      cooldownMs: typeof cooldownMs === 'number' ? cooldownMs : 900000,
      notifyEmail: wantsEmail,
      enabled: enabled !== false,
      systemManaged: false,
      type: 'sensor-threshold',
      origin: 'user',
      scope: { kind: 'device', id: new ObjectId(deviceId) },
      params: { metric: normalizedMetric, condition, threshold, precision: null, ...params.params },
      channels: { bell: channels.value?.bell !== false, email: wantsEmail },
      createdAt: now,
      updatedAt: now
    }

    const result = await rulesCol().insertOne(rule)
    reply.code(201)
    return serialize({ ...rule, _id: result.insertedId })
  }

  function validateThreshold (condition, threshold) {
    if (condition === 'outside_range') {
      if (typeof threshold !== 'object' || threshold === null ||
          typeof threshold.min !== 'number' || typeof threshold.max !== 'number') {
        return 'outside_range condition requires threshold: { min, max }'
      }
      if (threshold.min > threshold.max) return 'threshold.min must not be above threshold.max'
      return null
    }
    if (typeof threshold !== 'number') return 'threshold must be a number for above/below conditions'
    return null
  }

  // PATCH /alerts/rules/:id
  fastify.patch('/rules/:id', {
    preHandler: fastify.verifyUserJwt,
    schema: { tags: ['Alerts'], summary: 'Update alert rule' }
  }, async (request, reply) => {
    const rule = await resolveRuleOwnership(request.params.id, request)
    if (!rule) return sendError(reply, 404, 'RULE_NOT_FOUND', 'Alert rule not found')

    const body = request.body || {}
    const $set = { updatedAt: new Date() }
    const threshold = isThresholdRule(rule)
    if (!(await assertOverridable(rule.type || 'sensor-threshold', reply))) return reply

    if (body.enabled !== undefined) $set.enabled = Boolean(body.enabled)
    if (body.severity !== undefined) {
      if (!SEVERITIES.includes(body.severity)) {
        return sendError(reply, 400, 'INVALID_SEVERITY', `severity must be one of: ${SEVERITIES.join(', ')}`)
      }
      $set.severity = body.severity
    }
    const channels = validateChannels(body.channels)
    if (channels.error) return sendError(reply, 400, 'INVALID_CHANNELS', channels.error)
    for (const [key, value] of Object.entries(channels.value || {})) $set[`channels.${key}`] = value
    if (body.notifyEmail !== undefined) {
      $set.notifyEmail = Boolean(body.notifyEmail)
      $set['channels.email'] = Boolean(body.notifyEmail)
    }
    if (channels.value?.email !== undefined && threshold) $set.notifyEmail = channels.value.email
    if (typeof body.cooldownMs === 'number') {
      const cooldown = validateCooldown(body.cooldownMs)
      if (cooldown.error) return sendError(reply, 400, 'INVALID_COOLDOWN', cooldown.error)
      $set.cooldownMs = cooldown.value
    }
    if (body.params !== undefined) {
      const params = validateParams(rule.type || 'sensor-threshold', body.params)
      if (params.error) return sendError(reply, 400, 'INVALID_PARAMS', params.error)
      for (const [key, value] of Object.entries(params.params)) $set[`params.${key}`] = value
    }

    if (threshold) {
      const touchesRange = body.metric !== undefined || body.condition !== undefined || body.threshold !== undefined
      if (touchesRange && rule.origin === 'biosystem-target') {
        return sendError(reply, 409, 'MANAGED_BY_BIOSYSTEM', 'This range comes from the biosystem targets; change it on the biosystem')
      }
      if (body.metric !== undefined) {
        const normalizedMetric = normalizeMetric(body.metric)
        if (!normalizedMetric) return sendError(reply, 400, 'INVALID_METRIC', 'metric is required')
        $set.metric = normalizedMetric
        $set['params.metric'] = normalizedMetric
      }
      if (body.condition !== undefined) {
        if (!VALID_CONDITIONS.includes(body.condition)) {
          return sendError(reply, 400, 'INVALID_CONDITION', `condition must be one of: ${VALID_CONDITIONS.join(', ')}`)
        }
        $set.condition = body.condition
        $set['params.condition'] = body.condition
      }
      if (body.threshold !== undefined) {
        $set.threshold = body.threshold
        $set['params.threshold'] = body.threshold
      }
      if (touchesRange) {
        const error = validateThreshold($set.condition || rule.condition, $set.threshold !== undefined ? $set.threshold : rule.threshold)
        if (error) return sendError(reply, 400, 'INVALID_THRESHOLD', error)
      }
    }

    await rulesCol().updateOne({ _id: rule._id }, { $set })
    return serialize(await rulesCol().findOne({ _id: rule._id }))
  })

  // DELETE /alerts/rules/:id
  fastify.delete('/rules/:id', {
    preHandler: fastify.verifyUserJwt,
    schema: { tags: ['Alerts'], summary: 'Delete alert rule' }
  }, async (request, reply) => {
    const rule = await resolveRuleOwnership(request.params.id, request)
    if (!rule) return sendError(reply, 404, 'RULE_NOT_FOUND', 'Alert rule not found')
    if (rule.origin === 'biosystem-target' || rule.systemManaged === true) {
      return sendError(reply, 409, 'MANAGED_BY_BIOSYSTEM', 'This rule follows the biosystem targets; switch it off instead')
    }
    await rulesCol().deleteOne({ _id: rule._id })
    reply.code(204).send()
  })
}

module.exports = alertRuleRoutes
