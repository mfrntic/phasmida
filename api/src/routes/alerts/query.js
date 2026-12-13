'use strict'

const { ObjectId } = require('mongodb')
const { CATEGORIES, KINDS, SEVERITIES } = require('../../services/alerts/catalog')

const STATES = ['open', 'acknowledged', 'resolved', 'all']
const SEVERITY_RANK = { critical: 3, warning: 2, info: 1 }

class QueryError extends Error {
  constructor (code, message) {
    super(message)
    this.code = code
  }
}

function listParam (value) {
  if (value == null || value === '') return []
  const raw = Array.isArray(value) ? value : String(value).split(',')
  return raw.map((v) => String(v).trim()).filter(Boolean)
}

function objectIdParam (value, code) {
  if (value == null || value === '') return null
  if (!ObjectId.isValid(value)) throw new QueryError(code, `Invalid ${code.replace('INVALID_', '').toLowerCase()}`)
  return new ObjectId(value)
}

function escapeRegex (text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Build the Mongo query for the alert list from request query params.
 * `scopeUserId` limits to one user (null = no limit, admins).
 * Device/biosystem ownership is checked against `devicesCol`/`biosystemsCol`.
 *
 * Supported params: state (open|acknowledged|resolved|all), resolved (legacy
 * true/false), severity, category, type (alert type), kind (comma lists),
 * deviceId, biosystemId, q (text), from, to, before (legacy _id cursor).
 */
async function buildAlertQuery (params, { scopeUserId, devicesCol }) {
  const query = {}
  if (scopeUserId) query.userId = scopeUserId

  const state = params.state
  if (state !== undefined && !STATES.includes(state)) {
    throw new QueryError('INVALID_STATE', `state must be one of: ${STATES.join(', ')}`)
  }
  if (state === 'open') query.resolvedAt = null
  else if (state === 'acknowledged') {
    query.resolvedAt = null
    query.acknowledgedAt = { $ne: null }
  } else if (state === 'resolved') query.resolvedAt = { $ne: null }
  else if (state === undefined) {
    if (params.resolved === 'false' || params.resolved === false) query.resolvedAt = null
    else if (params.resolved === 'true' || params.resolved === true) query.resolvedAt = { $ne: null }
  }

  const severities = listParam(params.severity)
  if (severities.some((s) => !SEVERITIES.includes(s))) {
    throw new QueryError('INVALID_SEVERITY', `severity must be any of: ${SEVERITIES.join(', ')}`)
  }
  if (severities.length) query.severity = { $in: severities }

  const categories = listParam(params.category)
  if (categories.some((c) => !CATEGORIES.includes(c))) {
    throw new QueryError('INVALID_CATEGORY', `category must be any of: ${CATEGORIES.join(', ')}`)
  }
  if (categories.length) query.category = { $in: categories }

  const kinds = listParam(params.kind)
  if (kinds.some((k) => !KINDS.includes(k))) {
    throw new QueryError('INVALID_KIND', `kind must be any of: ${KINDS.join(', ')}`)
  }
  if (kinds.length) query.kind = { $in: kinds }

  // Admins (no scopeUserId) can narrow to one user.
  if (!scopeUserId && params.userId) query.userId = objectIdParam(params.userId, 'INVALID_USER_ID')

  const types = listParam(params.type)
  if (types.length) query.alertType = { $in: types }

  const deviceId = objectIdParam(params.deviceId, 'INVALID_DEVICE_ID')
  const biosystemId = objectIdParam(params.biosystemId, 'INVALID_BIOSYSTEM_ID')

  if (biosystemId) {
    // Devices now in the biosystem, plus alerts recorded against it.
    const ownership = scopeUserId ? { owner_id: scopeUserId, biosystem_id: biosystemId } : { biosystem_id: biosystemId }
    const devices = await devicesCol.find(ownership, { projection: { _id: 1 } }).toArray()
    const deviceIds = devices.map((d) => d._id)
    if (deviceId && !deviceIds.some((id) => id.equals(deviceId))) return { empty: true, query }
    query.$or = [
      { biosystemId },
      { deviceId: deviceId || { $in: deviceIds } }
    ]
    if (deviceId) query.deviceId = deviceId
  } else if (deviceId) {
    query.deviceId = deviceId
  }

  const q = typeof params.q === 'string' ? params.q.trim().slice(0, 80) : ''
  if (q) {
    const regex = { $regex: escapeRegex(q), $options: 'i' }
    const text = [{ title: regex }, { message: regex }, { detail: regex }]
    if (query.$or) query.$and = [{ $or: query.$or }, { $or: text }]
    else query.$or = text
    if (query.$and) delete query.$or
  }

  if (params.from || params.to) {
    const from = params.from ? new Date(params.from) : null
    const to = params.to ? new Date(params.to) : null
    if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime()))) {
      throw new QueryError('INVALID_DATE', 'from/to must be ISO dates')
    }
    query.at = {}
    if (from) query.at.$gte = from
    if (to) query.at.$lte = to
  }

  if (params.before) {
    if (!ObjectId.isValid(params.before)) throw new QueryError('INVALID_CURSOR', 'Invalid before cursor')
    query._id = { $lt: new ObjectId(params.before) }
  }

  return { empty: false, query }
}

/**
 * Group alerts by dedupeKey (one row per ongoing/recurring problem). Alerts
 * without a key (events, older incidents) are their own group.
 */
async function groupAlerts (alertsCol, query, { offset = 0, limit = 50 }) {
  const rows = await alertsCol.aggregate([
    { $match: query },
    { $addFields: { _lastAt: { $ifNull: ['$lastAt', '$at'] }, _firstAt: { $ifNull: ['$firstAt', '$at'] } } },
    { $sort: { _lastAt: -1, _id: -1 } },
    {
      $group: {
        _id: { $ifNull: ['$dedupeKey', { $toString: '$_id' }] },
        latest: { $first: '$$ROOT' },
        alertIds: { $push: '$_id' },
        count: { $sum: 1 },
        occurrences: { $sum: { $ifNull: ['$occurrences', 1] } },
        openCount: { $sum: { $cond: [{ $eq: ['$resolvedAt', null] }, 1, 0] } },
        firstAt: { $min: '$_firstAt' },
        lastAt: { $max: '$_lastAt' },
        severities: { $addToSet: '$severity' }
      }
    },
    { $sort: { lastAt: -1, _id: -1 } },
    {
      $facet: {
        total: [{ $count: 'n' }],
        groups: [{ $skip: offset }, { $limit: limit }]
      }
    }
  ]).toArray()

  const facet = rows[0] || { total: [], groups: [] }
  const total = facet.total[0]?.n || 0
  const groups = facet.groups.map((g) => {
    const { _lastAt: _l, _firstAt: _f, ...latest } = g.latest
    const severity = g.severities.reduce((best, s) => (SEVERITY_RANK[s] || 0) > (SEVERITY_RANK[best] || 0) ? s : best, latest.severity)
    return {
      key: g._id,
      latest,
      alertIds: g.alertIds,
      count: g.count,
      occurrences: g.occurrences,
      open: g.openCount > 0,
      openCount: g.openCount,
      severity,
      firstAt: g.firstAt,
      lastAt: g.lastAt
    }
  })
  return { groups, total, nextOffset: offset + groups.length < total ? offset + groups.length : null }
}

/** Attach { device: {id,label,type}, biosystem: {id,label} } to each item. */
async function enrich (items, { devicesCol, biosystemsCol, pick = (item) => item }) {
  const deviceIds = new Map()
  for (const item of items) {
    const alert = pick(item)
    if (alert?.deviceId) deviceIds.set(String(alert.deviceId), alert.deviceId)
  }
  const devices = deviceIds.size
    ? await devicesCol.find({ _id: { $in: [...deviceIds.values()] } }, { projection: { label: 1, device_type: 1, biosystem_id: 1 } }).toArray()
    : []
  const deviceById = new Map(devices.map((d) => [String(d._id), d]))

  const biosystemIds = new Map()
  for (const item of items) {
    const alert = pick(item)
    const id = alert?.biosystemId || deviceById.get(String(alert?.deviceId))?.biosystem_id
    if (id) biosystemIds.set(String(id), id)
  }
  const biosystems = biosystemIds.size
    ? await biosystemsCol.find({ _id: { $in: [...biosystemIds.values()] } }, { projection: { label: 1 } }).toArray()
    : []
  const biosystemById = new Map(biosystems.map((b) => [String(b._id), b]))

  return items.map((item) => {
    const alert = pick(item)
    const device = deviceById.get(String(alert?.deviceId))
    const biosystemId = alert?.biosystemId || device?.biosystem_id
    const biosystem = biosystemId ? biosystemById.get(String(biosystemId)) : null
    return {
      ...item,
      device: device ? { id: String(device._id), label: device.label || null, type: device.device_type || null } : null,
      biosystem: biosystem ? { id: String(biosystem._id), label: biosystem.label || null } : null
    }
  })
}

/** Admin views: attach { user: { id, email } } to each item. */
async function enrichUsers (items, { usersCol, pick = (item) => item }) {
  const ids = new Map()
  for (const item of items) {
    const userId = pick(item)?.userId
    if (userId) ids.set(String(userId), userId)
  }
  const users = ids.size
    ? await usersCol.find({ _id: { $in: [...ids.values()] } }, { projection: { email: 1 } }).toArray()
    : []
  const byId = new Map(users.map((u) => [String(u._id), u]))
  return items.map((item) => {
    const user = byId.get(String(pick(item)?.userId))
    return { ...item, user: user ? { id: String(user._id), email: user.email || null } : null }
  })
}

module.exports = { enrichUsers, QueryError, STATES, buildAlertQuery, groupAlerts, enrich, listParam }
