'use strict'

const { sendError } = require('../../utils/http-errors')
const { getType, listTypes, validateParams, SEVERITIES } = require('../../services/alerts/catalog')
const { GLOBAL_SETTINGS_ID, DEFAULT_GLOBAL_SETTINGS } = require('../../services/alerts/rules')

const DAY_MS = 24 * 60 * 60 * 1000
const RETENTION_LIMITS = { retentionDays: [7, 730], infoRetentionDays: [1, 365] }

/**
 * Admin alert management, mounted at /admin/alerts.
 *  - types: switch a type off for everyone, set its defaults, lock it
 *  - settings: email on/off, how long alerts are kept
 *  - stats: what is noisy, what is open
 * The list of every user's alerts is GET /alerts (admins see all, with userId
 * filter and owner email).
 */
async function adminAlertRoutes (fastify) {
  const adminGuard = [fastify.verifyUserJwt, fastify.requireRole('admin')]
  const db = fastify.mongo.db
  const settingsCol = () => db.collection('alert_type_settings')
  const alertsCol = () => db.collection('alerts')

  function resolver () {
    return fastify.alertService?.rules || null
  }

  async function countsByType (now) {
    const rows = await alertsCol().aggregate([
      { $match: { at: { $gte: new Date(now.getTime() - 7 * DAY_MS) } } },
      {
        $group: {
          _id: { $ifNull: ['$alertType', '$type'] },
          last7d: { $sum: { $ifNull: ['$occurrences', 1] } },
          last24h: { $sum: { $cond: [{ $gte: ['$at', new Date(now.getTime() - DAY_MS)] }, { $ifNull: ['$occurrences', 1] }, 0] } }
        }
      }
    ]).toArray()
    const open = await alertsCol().aggregate([
      { $match: { resolvedAt: null } },
      { $group: { _id: { $ifNull: ['$alertType', '$type'] }, n: { $sum: 1 } } }
    ]).toArray()
    const counts = new Map(rows.map((r) => [r._id, { last24h: r.last24h, last7d: r.last7d, open: 0 }]))
    for (const row of open) {
      const entry = counts.get(row._id) || { last24h: 0, last7d: 0, open: 0 }
      entry.open = row.n
      counts.set(row._id, entry)
    }
    return counts
  }

  // GET /admin/alerts/types
  fastify.get('/types', {
    preHandler: adminGuard,
    schema: { tags: ['Alerts'], summary: 'Alert types with admin settings and counts', security: [{ bearerUserAuth: [] }] }
  }, async () => {
    const now = new Date()
    const [docs, counts] = await Promise.all([settingsCol().find({ _id: { $ne: GLOBAL_SETTINGS_ID } }).toArray(), countsByType(now)])
    const adminByType = new Map(docs.map((d) => [String(d._id), d]))
    return listTypes().map((type) => {
      const admin = adminByType.get(type.key) || null
      return {
        key: type.key,
        category: type.category,
        kind: type.kind,
        label: type.label,
        description: type.description,
        params: type.params || {},
        catalog: { enabled: type.defaultEnabled, severity: type.defaultSeverity },
        admin: admin
          ? {
              enabled: admin.enabled !== false,
              defaultEnabled: typeof admin.defaultEnabled === 'boolean' ? admin.defaultEnabled : null,
              severity: admin.severity || null,
              channels: admin.channels || {},
              params: admin.params || {},
              userOverridable: admin.userOverridable !== false,
              updatedAt: admin.updatedAt || null
            }
          : null,
        counts: counts.get(type.key) || { last24h: 0, last7d: 0, open: 0 }
      }
    })
  })

  // PATCH /admin/alerts/types/:type — { enabled, defaultEnabled, severity, channels, params, userOverridable }
  // null for defaultEnabled or severity goes back to the catalog value.
  fastify.patch('/types/:type', {
    preHandler: adminGuard,
    schema: { tags: ['Alerts'], summary: 'Change an alert type for everyone', security: [{ bearerUserAuth: [] }] }
  }, async (request, reply) => {
    const type = getType(request.params.type)
    if (!type || type.internal) return sendError(reply, 404, 'TYPE_NOT_FOUND', 'Unknown alert type')
    const body = request.body || {}
    const $set = { updatedAt: new Date(), updatedBy: request.authUser._id }
    const $unset = {}

    for (const key of ['enabled', 'userOverridable']) {
      if (body[key] === undefined) continue
      if (typeof body[key] !== 'boolean') return sendError(reply, 400, 'INVALID_SETTING', `${key} must be a boolean`)
      $set[key] = body[key]
    }
    if (body.defaultEnabled !== undefined) {
      if (body.defaultEnabled === null) $unset.defaultEnabled = ''
      else if (typeof body.defaultEnabled !== 'boolean') return sendError(reply, 400, 'INVALID_SETTING', 'defaultEnabled must be a boolean or null')
      else $set.defaultEnabled = body.defaultEnabled
    }
    if (body.severity !== undefined) {
      if (body.severity === null) $unset.severity = ''
      else if (!SEVERITIES.includes(body.severity)) return sendError(reply, 400, 'INVALID_SEVERITY', `severity must be one of: ${SEVERITIES.join(', ')}`)
      else $set.severity = body.severity
    }
    if (body.channels !== undefined) {
      if (!body.channels || typeof body.channels !== 'object') return sendError(reply, 400, 'INVALID_CHANNELS', 'channels must be an object { bell, email }')
      for (const key of ['bell', 'email']) {
        if (body.channels[key] === undefined) continue
        if (typeof body.channels[key] !== 'boolean') return sendError(reply, 400, 'INVALID_CHANNELS', `channels.${key} must be a boolean`)
        $set[`channels.${key}`] = body.channels[key]
      }
    }
    if (body.params !== undefined) {
      const params = validateParams(type.key, body.params)
      if (params.error) return sendError(reply, 400, 'INVALID_PARAMS', params.error)
      for (const [key, value] of Object.entries(params.params)) $set[`params.${key}`] = value
    }

    const update = { $set }
    if (Object.keys($unset).length) update.$unset = $unset
    await settingsCol().updateOne({ _id: type.key }, update, { upsert: true })
    resolver()?.invalidate()
    return settingsCol().findOne({ _id: type.key })
  })

  // DELETE /admin/alerts/types/:type — back to the catalog defaults
  fastify.delete('/types/:type', {
    preHandler: adminGuard,
    schema: { tags: ['Alerts'], summary: 'Reset an alert type to its defaults', security: [{ bearerUserAuth: [] }] }
  }, async (request, reply) => {
    const type = getType(request.params.type)
    if (!type || type.internal) return sendError(reply, 404, 'TYPE_NOT_FOUND', 'Unknown alert type')
    await settingsCol().deleteOne({ _id: type.key })
    resolver()?.invalidate()
    reply.code(204).send()
  })

  // GET /admin/alerts/settings
  fastify.get('/settings', {
    preHandler: adminGuard,
    schema: { tags: ['Alerts'], summary: 'Global alert settings', security: [{ bearerUserAuth: [] }] }
  }, async () => {
    const doc = await settingsCol().findOne({ _id: GLOBAL_SETTINGS_ID })
    const { _id: _ignored, ...stored } = doc || {}
    return { ...DEFAULT_GLOBAL_SETTINGS, ...stored, emailConfigured: Boolean(fastify.alertService?._transporter) }
  })

  // PATCH /admin/alerts/settings — { emailEnabled, retentionDays, infoRetentionDays }
  fastify.patch('/settings', {
    preHandler: adminGuard,
    schema: { tags: ['Alerts'], summary: 'Change global alert settings', security: [{ bearerUserAuth: [] }] }
  }, async (request, reply) => {
    const body = request.body || {}
    const $set = { updatedAt: new Date(), updatedBy: request.authUser._id }
    if (body.emailEnabled !== undefined) {
      if (typeof body.emailEnabled !== 'boolean') return sendError(reply, 400, 'INVALID_SETTING', 'emailEnabled must be a boolean')
      $set.emailEnabled = body.emailEnabled
    }
    for (const [key, [min, max]] of Object.entries(RETENTION_LIMITS)) {
      if (body[key] === undefined) continue
      if (!Number.isInteger(body[key]) || body[key] < min || body[key] > max) {
        return sendError(reply, 400, 'INVALID_SETTING', `${key} must be a whole number of days between ${min} and ${max}`)
      }
      $set[key] = body[key]
    }
    await settingsCol().updateOne({ _id: GLOBAL_SETTINGS_ID }, { $set }, { upsert: true })
    resolver()?.invalidate()
    const doc = await settingsCol().findOne({ _id: GLOBAL_SETTINGS_ID })
    const { _id: _ignored, ...stored } = doc || {}
    return { ...DEFAULT_GLOBAL_SETTINGS, ...stored, emailConfigured: Boolean(fastify.alertService?._transporter) }
  })

  // GET /admin/alerts/stats — open problems, volume and the noisiest devices
  fastify.get('/stats', {
    preHandler: adminGuard,
    schema: { tags: ['Alerts'], summary: 'Alert statistics', security: [{ bearerUserAuth: [] }] }
  }, async () => {
    const now = new Date()
    const since7d = new Date(now.getTime() - 7 * DAY_MS)
    const since24h = new Date(now.getTime() - DAY_MS)
    const [openRows, volume, noisy] = await Promise.all([
      alertsCol().aggregate([
        { $match: { resolvedAt: null } },
        { $group: { _id: '$severity', n: { $sum: 1 } } }
      ]).toArray(),
      alertsCol().aggregate([
        { $match: { at: { $gte: since7d } } },
        {
          $group: {
            _id: null,
            last7d: { $sum: 1 },
            last24h: { $sum: { $cond: [{ $gte: ['$at', since24h] }, 1, 0] } },
            users: { $addToSet: '$userId' }
          }
        }
      ]).toArray(),
      alertsCol().aggregate([
        { $match: { at: { $gte: since7d }, deviceId: { $ne: null }, kind: { $ne: 'event' } } },
        { $group: { _id: '$deviceId', occurrences: { $sum: { $ifNull: ['$occurrences', 1] } }, userId: { $first: '$userId' }, types: { $addToSet: { $ifNull: ['$alertType', '$type'] } } } },
        { $sort: { occurrences: -1 } },
        { $limit: 10 }
      ]).toArray()
    ])

    const open = { total: 0, critical: 0, warning: 0, info: 0 }
    for (const row of openRows) {
      open.total += row.n
      if (row._id in open) open[row._id] = row.n
    }

    const devices = noisy.length
      ? await db.collection('devices').find({ _id: { $in: noisy.map((n) => n._id) } }, { projection: { label: 1, device_type: 1 } }).toArray()
      : []
    const userIds = noisy.map((n) => n.userId).filter(Boolean)
    const users = userIds.length
      ? await db.collection('users').find({ _id: { $in: userIds } }, { projection: { email: 1 } }).toArray()
      : []
    const deviceById = new Map(devices.map((d) => [String(d._id), d]))
    const userById = new Map(users.map((u) => [String(u._id), u]))

    return {
      open,
      last24h: volume[0]?.last24h || 0,
      last7d: volume[0]?.last7d || 0,
      usersWithAlerts7d: volume[0]?.users?.length || 0,
      noisyDevices: noisy.map((n) => ({
        deviceId: String(n._id),
        label: deviceById.get(String(n._id))?.label || deviceById.get(String(n._id))?.device_type || null,
        owner: userById.get(String(n.userId))?.email || null,
        occurrences: n.occurrences,
        types: n.types.filter(Boolean)
      }))
    }
  })
}

module.exports = adminAlertRoutes
