'use strict'

const { ObjectId } = require('mongodb')
const { sendError } = require('../../utils/http-errors')
const { biosystemListItem, biosystemDetail, biosystemMutationResponse } = require('../../schemas/biosystem')
const portalUpdates = require('../../services/portal-updates')
const crypto = require('node:crypto')
const { createClimateReadService, PERIODS, DEFAULT_DAY_WINDOW } = require('../../services/climate-read-service')

async function biosystemRoutes (fastify) {
  const systems = () => fastify.mongo.db.collection('bioactive_systems')
  const devices = () => fastify.mongo.db.collection('devices')
  const alerts = () => fastify.mongo.db.collection('alerts')
  const alertService = fastify.alertService
  const climateService = createClimateReadService(fastify.mongo.db)
  const {
    deleteBlobIfExists,
    getContainerName,
    uploadBlobBuffer
  } = require('../../utils/azure-blob')

  const HERO_IMAGE_MAX_BYTES = 4 * 1024 * 1024
  const HERO_IMAGE_FILE_NAME_RE = /^[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp)$/

  const HERO_IMAGE_MIME_TO_EXT = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/webp': 'webp'
  }

  function parseHeroImageDataUrl (value) {
    const raw = String(value || '').trim()
    const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([a-zA-Z0-9+/=\r\n]+)$/.exec(raw)
    if (!match) {
      return { ok: false, message: 'Hero image must be a valid base64 image data URL (png, jpeg, or webp)' }
    }

    const base64 = match[2].replace(/\s+/g, '')
    let buffer
    try {
      buffer = Buffer.from(base64, 'base64')
    } catch {
      return { ok: false, message: 'Hero image encoding is invalid' }
    }

    if (!buffer || buffer.length === 0) {
      return { ok: false, message: 'Hero image is empty' }
    }

    if (buffer.length > HERO_IMAGE_MAX_BYTES) {
      return { ok: false, message: 'Hero image is too large (max 4MB)' }
    }

    return { ok: true, mimeType: match[1].toLowerCase(), buffer }
  }

  function resolveStoredHeroBlobNameFromUrl (heroImageUrl, containerName, biosystemId) {
    if (!heroImageUrl || !biosystemId) return null

    const pathname = String(heroImageUrl)
    if (/^https?:\/\//.test(pathname)) {
      try {
        const parsed = new URL(pathname)
        const cleanPath = parsed.pathname.replace(/^\/+/, '')
        const firstSlash = cleanPath.indexOf('/')
        if (firstSlash < 0) return null
        const urlContainer = cleanPath.slice(0, firstSlash)
        if (urlContainer !== containerName) return null

        const blobName = decodeURIComponent(cleanPath.slice(firstSlash + 1))
        const prefix = `biosystems/${biosystemId}/hero-`
        if (!blobName.startsWith(prefix)) return null

        const fileName = blobName.slice(prefix.length)
        if (!HERO_IMAGE_FILE_NAME_RE.test(fileName)) return null

        return blobName
      } catch {
        return null
      }
    }

    return null
  }

  function broadcastBiosystemUpdate (ownerId, biosystemId, patch = {}) {
    if (!ownerId || !biosystemId) return
    portalUpdates.notifyBiosystemUpdated(String(ownerId), String(biosystemId), {
      id: String(biosystemId),
      ...patch
    })
  }

  function broadcastDeviceUpdate (ownerId, deviceId, patch = {}) {
    if (!ownerId || !deviceId) return
    portalUpdates.notifyDeviceUpdated(String(ownerId), String(deviceId), {
      id: String(deviceId),
      ...patch
    })
  }

  function normalizeOrderIndex (value) {
    return Number.isInteger(value) && value >= 0 ? value : null
  }

  function toTimestamp (value) {
    const ts = value ? new Date(value).getTime() : Number.NaN
    return Number.isFinite(ts) ? ts : 0
  }

  function compareBiosystemOrder (a, b) {
    const ai = normalizeOrderIndex(a.order_index)
    const bi = normalizeOrderIndex(b.order_index)

    if (ai != null && bi != null) {
      if (ai !== bi) return ai - bi
      return toTimestamp(a.created_at) - toTimestamp(b.created_at)
    }
    if (ai != null) return -1
    if (bi != null) return 1
    return toTimestamp(a.created_at) - toTimestamp(b.created_at)
  }

  async function getNextOrderIndex (owner_id, parent_id = null) {
    const top = await systems()
      .find({ owner_id, parent_id, order_index: { $type: 'number' } }, { projection: { order_index: 1 } })
      .sort({ order_index: -1 })
      .limit(1)
      .next()

    const currentMax = normalizeOrderIndex(top?.order_index)
    return currentMax == null ? 0 : currentMax + 1
  }

  async function resolveParentIdForCreate (owner_id, rawParentId, reply) {
    if (rawParentId === null || rawParentId === undefined) return null
    if (!ObjectId.isValid(rawParentId)) {
      sendError(reply, 400, 'INVALID_PARENT_ID', 'Invalid parent biosystem id')
      return undefined
    }

    const parentId = new ObjectId(rawParentId)
    const parent = await systems().findOne({ _id: parentId, owner_id }, { projection: { _id: 1 } })
    if (!parent) {
      sendError(reply, 404, 'PARENT_BIOSYSTEM_NOT_FOUND', 'Parent biosystem not found')
      return undefined
    }

    return parentId
  }

  async function resolveParentIdForUpdate (owner_id, biosystemId, rawParentId, reply) {
    if (rawParentId === null) return null
    if (!ObjectId.isValid(rawParentId)) {
      sendError(reply, 400, 'INVALID_PARENT_ID', 'Invalid parent biosystem id')
      return undefined
    }

    const parentId = new ObjectId(rawParentId)
    if (parentId.equals(biosystemId)) {
      sendError(reply, 400, 'INVALID_PARENT_ID', 'Biosystem cannot be its own parent')
      return undefined
    }

    const parent = await systems().findOne({ _id: parentId, owner_id }, { projection: { _id: 1, parent_id: 1 } })
    if (!parent) {
      sendError(reply, 404, 'PARENT_BIOSYSTEM_NOT_FOUND', 'Parent biosystem not found')
      return undefined
    }

    let cursor = parent
    while (cursor?.parent_id) {
      if (cursor.parent_id.equals(biosystemId)) {
        sendError(reply, 409, 'LINEAGE_CYCLE', 'Parent assignment would create a lineage cycle')
        return undefined
      }
      cursor = await systems().findOne(
        { _id: cursor.parent_id, owner_id },
        { projection: { _id: 1, parent_id: 1 } }
      )
    }

    return parentId
  }

  async function childCountsByParentId (owner_id) {
    const grouped = await systems().aggregate([
      { $match: { owner_id, parent_id: { $type: 'objectId' } } },
      { $group: { _id: '$parent_id', count: { $sum: 1 } } }
    ]).toArray()

    const counts = new Map()
    for (const row of grouped) {
      counts.set(String(row._id), row.count)
    }
    return counts
  }

  function toBiosystemListNode (doc, deviceCount, childCount) {
    return {
      id: doc._id,
      label: doc.label ?? doc.name,
      name: doc.label ?? doc.name,
      parent_id: doc.parent_id ?? null,
      derived_at: doc.derived_at ?? null,
      derivation_note: doc.derivation_note ?? null,
      child_count: childCount,
      species: doc.species ?? null,
      targets: doc.targets ?? null,
      biosystem_type: doc.biosystem_type ?? null,
      description: doc.description ?? null,
      hero_image_url: doc.hero_image_url ?? null,
      climate_day_window: doc.climate_day_window ?? null,
      order_index: normalizeOrderIndex(doc.order_index),
      device_count: deviceCount,
      created_at: doc.created_at,
      updated_at: doc.updated_at
    }
  }

  function buildLineageTree (docs, deviceCounts, childCounts, parentId = null) {
    const nodes = docs
      .filter((doc) => {
        if (parentId == null) return doc.parent_id == null
        return doc.parent_id?.equals(parentId)
      })
      .sort(compareBiosystemOrder)
      .map((doc) => {
        const node = toBiosystemListNode(
          doc,
          deviceCounts.get(String(doc._id)) ?? 0,
          childCounts.get(String(doc._id)) ?? 0
        )
        const children = buildLineageTree(docs, deviceCounts, childCounts, doc._id)
        return {
          ...node,
          children
        }
      })

    return nodes
  }

  /**
   * GET /biosystem/:id/climate
   * Climatology from the hourly rollups: day/night means, daily extremes, time
   * in target, months and a typical day, plus the previous period for comparison.
   */
  fastify.get('/:id/climate', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Biosystem'],
      summary: 'Climate statistics for a biosystem',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the biosystem.' }
        }
      },
      querystring: {
        type: 'object',
        properties: {
          period: { type: 'string', enum: Object.keys(PERIODS), default: '30d' },
          timezone: { type: 'string', description: 'IANA timezone for local days. Default UTC.' },
          probes: { type: 'string', description: 'Optional comma-separated deviceId:probe pairs (probe __legacy for unnamed). Default: all probes of the biosystem devices.' },
          metrics: { type: 'string', description: 'Optional comma-separated metrics. Default: target metrics plus temperature and humidity.' }
        }
      }
    }
  }, async (request, reply) => {
    const biosystemId = parseBiosystemId(request.params.id, reply)
    if (!biosystemId) return

    const owner_id = request.authUser._id
    const biosystem = await systems().findOne(
      { _id: biosystemId, owner_id },
      { projection: { targets: 1, climate_day_window: 1 } }
    )
    if (!biosystem) {
      return sendError(reply, 404, 'BIOSYSTEM_NOT_FOUND', 'Biosystem not found')
    }

    const timezone = typeof request.query.timezone === 'string' && request.query.timezone ? request.query.timezone : 'UTC'
    try {
      Intl.DateTimeFormat('en-US', { timeZone: timezone })
    } catch {
      return sendError(reply, 400, 'INVALID_TIMEZONE', 'Unknown timezone')
    }

    const biosystemDevices = await devices()
      .find({ owner_id, biosystem_id: biosystemId }, { projection: { _id: 1 } })
      .toArray()
    const deviceIds = biosystemDevices.map((d) => d._id)
    const deviceIdSet = new Set(deviceIds.map(String))

    let probes = null
    if (typeof request.query.probes === 'string' && request.query.probes.trim()) {
      probes = request.query.probes.split(',').map((pair) => {
        const idx = pair.indexOf(':')
        const deviceId = idx > 0 ? pair.slice(0, idx) : ''
        const probe = idx > 0 ? pair.slice(idx + 1) : ''
        if (!deviceIdSet.has(deviceId)) return null
        return { deviceId: new ObjectId(deviceId), probe: probe === '' || probe === '__legacy' ? null : probe }
      }).filter(Boolean)
    }

    const targets = {}
    for (const t of Array.isArray(biosystem.targets) ? biosystem.targets : []) {
      if (t?.metric && Number.isFinite(t.min) && Number.isFinite(t.max) && !(t.min === 0 && t.max === 0)) {
        targets[String(t.metric).toLowerCase()] = { min: t.min, max: t.max }
      }
    }

    let metrics = typeof request.query.metrics === 'string'
      ? request.query.metrics.split(',').map((m) => m.trim()).filter((m) => /^[A-Za-z0-9_]+$/.test(m))
      : []
    if (metrics.length === 0) {
      metrics = [...new Set([...Object.keys(targets), 'temperature', 'humidity'])]
    }
    metrics = metrics.slice(0, 8)

    if (deviceIds.length === 0) {
      return { periodDays: PERIODS[request.query.period || '30d'], metrics, summary: {}, previous: {}, daily: [], months: [], profile: [], dayWindow: biosystem.climate_day_window || DEFAULT_DAY_WINDOW, timezone, dataFrom: null }
    }

    // Is the one-off history backfill still walking back through this period?
    const backfill = await fastify.mongo.db.collection('climate_rollup_state').findOne({ _id: 'backfill' })
    const history = {
      complete: backfill?.done === true,
      processedFrom: backfill?.cursor ? new Date(backfill.cursor).toISOString() : null
    }

    const climate = await climateService.getClimate({
      deviceIds,
      probes,
      period: request.query.period || '30d',
      timezone,
      dayWindow: biosystem.climate_day_window || DEFAULT_DAY_WINDOW,
      targets,
      metrics
    })
    return { ...climate, history }
  })

  fastify.get('/:id/alerts', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Biosystem'],
      summary: 'List alerts for a biosystem',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the biosystem.' }
        }
      }
    }
  }, async (request, reply) => {
    const biosystemId = parseBiosystemId(request.params.id, reply)
    if (!biosystemId) return

    const owner_id = request.authUser._id
    const biosystem = await systems().findOne({ _id: biosystemId, owner_id }, { projection: { _id: 1 } })
    if (!biosystem) {
      return sendError(reply, 404, 'BIOSYSTEM_NOT_FOUND', 'Biosystem not found')
    }

    const { resolved, severity, before, from, to } = request.query || {}
    let limit = parseInt(request.query?.limit, 10) || 50
    if (limit > 200) limit = 200
    if (limit < 1) limit = 1

    const biosystemDevices = await devices()
      .find({ owner_id, biosystem_id: biosystemId }, { projection: { _id: 1 } })
      .toArray()

    if (biosystemDevices.length === 0) {
      return { alerts: [], nextCursor: null }
    }

    const query = {
      userId: owner_id,
      deviceId: { $in: biosystemDevices.map((device) => device._id) }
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

    const biosystemAlerts = await alerts()
      .find(query)
      .sort({ at: -1, _id: -1 })
      .limit(limit + 1)
      .toArray()

    let nextCursor = null
    if (biosystemAlerts.length > limit) {
      biosystemAlerts.pop()
      nextCursor = biosystemAlerts[biosystemAlerts.length - 1]._id.toString()
    }

    return { alerts: biosystemAlerts, nextCursor }
  })

  fastify.post('/', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Biosystem'],
      summary: 'Create a new biosystem',
      security: [{ bearerUserAuth: [] }],
      body: {
        type: 'object',
        required: ['label'],
        additionalProperties: false,
        properties: {
          label: { type: 'string', minLength: 1, maxLength: 120 },
          name: { type: 'string', minLength: 1, maxLength: 120, nullable: true, description: 'Deprecated alias for label.' },
          species: { type: 'string', minLength: 1, maxLength: 180, nullable: true },
          targets: {
            type: 'array',
            nullable: true,
            items: {
              type: 'object',
              required: ['metric', 'min', 'max'],
              properties: {
                metric: { type: 'string', minLength: 1, maxLength: 80 },
                min: { type: 'number' },
                max: { type: 'number' },
                unit: { type: 'string', nullable: true, maxLength: 20 },
                unitFactor: { type: 'number', nullable: true },
                precision: { type: 'integer', nullable: true, minimum: 0, maximum: 10 }
              }
            }
          },
          biosystem_type: { type: 'string', minLength: 1, maxLength: 80, nullable: true },
          description: { type: 'string', minLength: 1, maxLength: 500, nullable: true },
          parent_id: { type: 'string', nullable: true },
          derived_at: { type: 'string', format: 'date-time', nullable: true },
          derivation_note: { type: 'string', minLength: 1, maxLength: 500, nullable: true }
        }
      },
      response: {
        201: {
          description: 'Biosystem created.',
          ...biosystemMutationResponse
        }
      }
    }
  }, async (request, reply) => {
    const now = new Date()
    const owner_id = request.authUser._id
    const {
      label,
      name = null,
      species = null,
      targets = null,
      biosystem_type = null,
      description = null,
      parent_id: rawParentId = null,
      derived_at: rawDerivedAt = null,
      derivation_note = null
    } = request.body

    const resolvedLabel = label ?? name
    const parent_id = await resolveParentIdForCreate(owner_id, rawParentId, reply)
    if (parent_id === undefined) return
    const derived_at = parent_id ? (rawDerivedAt ? new Date(rawDerivedAt) : now) : null
    if (rawDerivedAt && Number.isNaN(derived_at.getTime())) {
      return sendError(reply, 400, 'INVALID_DERIVED_AT', 'Invalid derived_at date')
    }

    const nextOrderIndex = await getNextOrderIndex(owner_id, parent_id)

    const doc = {
      owner_id,
      label: resolvedLabel,
      parent_id,
      derived_at,
      derivation_note,
      species,
      targets,
      biosystem_type,
      description,
      order_index: nextOrderIndex,
      created_at: now,
      updated_at: now
    }

    const result = await systems().insertOne(doc)

    if (alertService && Array.isArray(targets) && targets.length > 0) {
      await syncManagedRulesForBiosystemDevices(alertService, devices(), result.insertedId, owner_id, targets)
    }

    broadcastBiosystemUpdate(owner_id, result.insertedId, {
      label: resolvedLabel,
      order_index: nextOrderIndex,
      updated_at: now
    })

    reply.code(201)
    return {
      id: result.insertedId,
      label: resolvedLabel,
      name: resolvedLabel,
      parent_id,
      derived_at,
      derivation_note,
      child_count: 0,
      species,
      targets,
      biosystem_type,
      description,
      hero_image_url: null,
      order_index: nextOrderIndex,
      created_at: now,
      updated_at: now
    }
  })

  fastify.get('/', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Biosystem'],
      summary: 'List your biosystems',
      security: [{ bearerUserAuth: [] }],
      response: {
        200: {
          description: 'Owned biosystems.',
          type: 'array',
          items: biosystemListItem
        }
      }
    }
  }, async (request, reply) => {
    const owner_id = request.authUser._id

    const docs = await systems().find({ owner_id }).sort({ created_at: 1 }).toArray()
    docs.sort(compareBiosystemOrder)
    const biosystemIds = docs.map(d => d._id)
    const counts = await deviceCountsByBiosystem(devices(), owner_id, biosystemIds)
    const childCounts = await childCountsByParentId(owner_id)

    return docs.map(d => toBiosystemListNode(d, counts.get(String(d._id)) ?? 0, childCounts.get(String(d._id)) ?? 0))
  })

  fastify.post('/reorder', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Biosystem'],
      summary: 'Reorder biosystems',
      security: [{ bearerUserAuth: [] }],
      body: {
        type: 'object',
        additionalProperties: false,
        required: ['items'],
        properties: {
          parent_id: { type: 'string', nullable: true },
          items: {
            type: 'array',
            minItems: 1,
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['id', 'order_index'],
              properties: {
                id: { type: 'string' },
                order_index: { type: 'integer', minimum: 0 }
              }
            }
          }
        }
      },
      response: {
        200: {
          description: 'Biosystem order updated.',
          type: 'object',
          properties: {
            updated: { type: 'integer', minimum: 0 },
            updated_at: { type: 'string', format: 'date-time' }
          }
        }
      }
    }
  }, async (request, reply) => {
    const owner_id = request.authUser._id
    const items = Array.isArray(request.body?.items) ? request.body.items : []
    const rawParentId = request.body?.parent_id ?? null
    let parent_id = null
    if (rawParentId != null) {
      if (!ObjectId.isValid(rawParentId)) {
        return sendError(reply, 400, 'INVALID_PARENT_ID', 'Invalid parent biosystem id')
      }
      parent_id = new ObjectId(rawParentId)
    }

    if (items.length === 0) {
      return sendError(reply, 400, 'EMPTY_UPDATE', 'Provide at least one biosystem to reorder')
    }

    const seen = new Set()
    const normalizedItems = []
    for (const item of items) {
      if (!ObjectId.isValid(item.id)) {
        return sendError(reply, 400, 'INVALID_BIOSYSTEM_ID', 'Invalid biosystem id')
      }
      const key = String(item.id)
      if (seen.has(key)) {
        return sendError(reply, 400, 'DUPLICATE_BIOSYSTEM_ID', 'Duplicate biosystem id in reorder payload')
      }
      seen.add(key)
      normalizedItems.push({ _id: new ObjectId(key), id: key, order_index: normalizeOrderIndex(item.order_index) })
    }

    const existingCount = await systems().countDocuments({
      owner_id,
      parent_id,
      _id: { $in: normalizedItems.map((item) => item._id) }
    })
    if (existingCount !== normalizedItems.length) {
      return sendError(reply, 404, 'BIOSYSTEM_NOT_FOUND', 'One or more biosystems were not found')
    }

    const now = new Date()
    await systems().bulkWrite(
      normalizedItems.map((item) => ({
        updateOne: {
          filter: { _id: item._id, owner_id },
          update: {
            $set: {
              order_index: item.order_index,
              updated_at: now
            }
          }
        }
      })),
      { ordered: false }
    )

    normalizedItems.forEach((item) => {
      broadcastBiosystemUpdate(owner_id, item.id, {
        order_index: item.order_index,
        updated_at: now
      })
    })

    return {
      updated: normalizedItems.length,
      updated_at: now
    }
  })

  fastify.get('/tree', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Biosystem'],
      summary: 'Get full biosystem lineage tree for current user',
      security: [{ bearerUserAuth: [] }],
      response: {
        200: {
          description: 'Biosystem lineage tree (forest).',
          type: 'array',
          items: {
            type: 'object'
          }
        }
      }
    }
  }, async (request) => {
    const owner_id = request.authUser._id
    const docs = await systems().find({ owner_id }).sort({ created_at: 1 }).toArray()
    const biosystemIds = docs.map((doc) => doc._id)
    const deviceCounts = await deviceCountsByBiosystem(devices(), owner_id, biosystemIds)
    const childCounts = await childCountsByParentId(owner_id)

    return buildLineageTree(docs, deviceCounts, childCounts, null)
  })

  fastify.get('/:id/lineage', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Biosystem'],
      summary: 'Get lineage for one biosystem',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the biosystem.' }
        }
      },
      response: {
        200: {
          description: 'Lineage details for one biosystem.',
          type: 'object',
          properties: {
            ancestors: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  label: { type: 'string' }
                }
              }
            },
            node: {
              type: 'object'
            },
            descendants: {
              type: 'array',
              items: {
                type: 'object'
              }
            }
          }
        }
      }
    }
  }, async (request, reply) => {
    const biosystemId = parseBiosystemId(request.params.id, reply)
    if (!biosystemId) return

    const owner_id = request.authUser._id
    const docs = await systems().find({ owner_id }).sort({ created_at: 1 }).toArray()
    const byId = new Map(docs.map((doc) => [String(doc._id), doc]))
    const current = byId.get(String(biosystemId))
    if (!current) {
      return sendError(reply, 404, 'BIOSYSTEM_NOT_FOUND', 'Biosystem not found')
    }

    const biosystemIds = docs.map((doc) => doc._id)
    const deviceCounts = await deviceCountsByBiosystem(devices(), owner_id, biosystemIds)
    const childCounts = await childCountsByParentId(owner_id)

    const ancestors = []
    let cursorId = current.parent_id ?? null
    while (cursorId) {
      const ancestor = byId.get(String(cursorId))
      if (!ancestor) break
      ancestors.unshift({
        id: ancestor._id,
        label: ancestor.label ?? ancestor.name
      })
      cursorId = ancestor.parent_id ?? null
    }

    return {
      ancestors,
      node: toBiosystemListNode(
        current,
        deviceCounts.get(String(current._id)) ?? 0,
        childCounts.get(String(current._id)) ?? 0
      ),
      descendants: buildLineageTree(docs, deviceCounts, childCounts, biosystemId)
    }
  })

  fastify.get('/:id', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Biosystem'],
      summary: 'Get one biosystem',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the biosystem.' }
        }
      },
      response: {
        200: {
          description: 'Biosystem detail.',
          ...biosystemDetail
        }
      }
    }
  }, async (request, reply) => {
    const biosystemId = parseBiosystemId(request.params.id, reply)
    if (!biosystemId) return

    const owner_id = request.authUser._id
    const biosystem = await systems().findOne({ _id: biosystemId, owner_id })
    if (!biosystem) {
      return sendError(reply, 404, 'BIOSYSTEM_NOT_FOUND', 'Biosystem not found')
    }

    const device_count = await devices().countDocuments({ owner_id, biosystem_id: biosystemId, status: { $ne: 'revoked' } })
    const child_count = await systems().countDocuments({ owner_id, parent_id: biosystemId })

    const ancestors = []
    let cursorId = biosystem.parent_id ?? null
    while (cursorId) {
      const ancestor = await systems().findOne(
        { _id: cursorId, owner_id },
        { projection: { _id: 1, label: 1, name: 1, parent_id: 1 } }
      )
      if (!ancestor) break
      ancestors.unshift({
        id: ancestor._id,
        label: ancestor.label ?? ancestor.name
      })
      cursorId = ancestor.parent_id ?? null
    }

    const directChildren = await systems().find({ owner_id, parent_id: biosystemId }).sort({ created_at: 1 }).toArray()
    directChildren.sort(compareBiosystemOrder)
    const childIds = directChildren.map((child) => child._id)
    const childDeviceCounts = await deviceCountsByBiosystem(devices(), owner_id, childIds)
    const nestedChildCounts = await childCountsByParentId(owner_id)
    const children = directChildren.map((child) => ({
      id: child._id,
      label: child.label ?? child.name,
      name: child.label ?? child.name,
      parent_id: child.parent_id ?? null,
      child_count: nestedChildCounts.get(String(child._id)) ?? 0,
      device_count: childDeviceCounts.get(String(child._id)) ?? 0,
      order_index: normalizeOrderIndex(child.order_index),
      updated_at: child.updated_at
    }))

    return {
      id: biosystem._id,
      owner_id: biosystem.owner_id,
      label: biosystem.label ?? biosystem.name,
      name: biosystem.label ?? biosystem.name,
      parent_id: biosystem.parent_id ?? null,
      derived_at: biosystem.derived_at ?? null,
      derivation_note: biosystem.derivation_note ?? null,
      child_count,
      species: biosystem.species ?? null,
      targets: biosystem.targets ?? null,
      biosystem_type: biosystem.biosystem_type ?? null,
      description: biosystem.description ?? null,
      hero_image_url: biosystem.hero_image_url ?? null,
      climate_day_window: biosystem.climate_day_window ?? null,
      order_index: normalizeOrderIndex(biosystem.order_index),
      device_count,
      ancestors,
      children,
      created_at: biosystem.created_at,
      updated_at: biosystem.updated_at
    }
  })

  fastify.patch('/:id', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Biosystem'],
      summary: 'Update a biosystem',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the biosystem.' }
        }
      },
      body: {
        type: 'object',
        additionalProperties: false,
        properties: {
          label: { type: 'string', minLength: 1, maxLength: 120 },
          name: { type: 'string', minLength: 1, maxLength: 120, nullable: true, description: 'Deprecated alias for label.' },
          species: { type: 'string', minLength: 1, maxLength: 180, nullable: true },
          targets: {
            type: 'array',
            nullable: true,
            items: {
              type: 'object',
              required: ['metric', 'min', 'max'],
              properties: {
                metric: { type: 'string', minLength: 1, maxLength: 80 },
                min: { type: 'number' },
                max: { type: 'number' },
                unit: { type: 'string', nullable: true, maxLength: 20 },
                unitFactor: { type: 'number', nullable: true },
                precision: { type: 'integer', nullable: true, minimum: 0, maximum: 10 }
              }
            }
          },
          biosystem_type: { type: 'string', minLength: 1, maxLength: 80, nullable: true },
          description: { type: 'string', minLength: 1, maxLength: 500, nullable: true },
          order_index: { type: 'integer', nullable: true, minimum: 0 },
          parent_id: { type: 'string', nullable: true },
          derived_at: { type: 'string', format: 'date-time', nullable: true },
          derivation_note: { type: 'string', minLength: 1, maxLength: 500, nullable: true },
          climate_day_window: {
            type: 'object',
            nullable: true,
            additionalProperties: false,
            required: ['start', 'end'],
            properties: {
              start: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' },
              end: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' }
            }
          }
        }
      },
      response: {
        200: {
          description: 'Biosystem updated.',
          ...biosystemMutationResponse
        }
      }
    }
  }, async (request, reply) => {
    const biosystemId = parseBiosystemId(request.params.id, reply)
    if (!biosystemId) return

    const owner_id = request.authUser._id
    const current = await systems().findOne({ _id: biosystemId, owner_id }, { projection: { _id: 1, parent_id: 1 } })
    if (!current) {
      return sendError(reply, 404, 'BIOSYSTEM_NOT_FOUND', 'Biosystem not found')
    }

    const updates = {}
    let parentChanged = false
    let resolvedParentId = current.parent_id ?? null

    if (Object.prototype.hasOwnProperty.call(request.body, 'label')) {
      updates.label = request.body.label
    }
    if (Object.prototype.hasOwnProperty.call(request.body, 'name')) {
      updates.label = request.body.name
    }
    if (Object.prototype.hasOwnProperty.call(request.body, 'species')) {
      updates.species = request.body.species
    }
    if (Object.prototype.hasOwnProperty.call(request.body, 'targets')) {
      updates.targets = request.body.targets
    }
    if (Object.prototype.hasOwnProperty.call(request.body, 'biosystem_type')) {
      updates.biosystem_type = request.body.biosystem_type
    }
    if (Object.prototype.hasOwnProperty.call(request.body, 'description')) {
      updates.description = request.body.description
    }
    if (Object.prototype.hasOwnProperty.call(request.body, 'order_index')) {
      updates.order_index = normalizeOrderIndex(request.body.order_index)
    }
    if (Object.prototype.hasOwnProperty.call(request.body, 'parent_id')) {
      const parsedParentId = await resolveParentIdForUpdate(owner_id, biosystemId, request.body.parent_id, reply)
      if (parsedParentId === undefined) return
      resolvedParentId = parsedParentId
      updates.parent_id = parsedParentId
      parentChanged = String(parsedParentId) !== String(current.parent_id)
    }
    if (Object.prototype.hasOwnProperty.call(request.body, 'derived_at')) {
      if (request.body.derived_at == null) {
        updates.derived_at = null
      } else {
        const parsedDerivedAt = new Date(request.body.derived_at)
        if (Number.isNaN(parsedDerivedAt.getTime())) {
          return sendError(reply, 400, 'INVALID_DERIVED_AT', 'Invalid derived_at date')
        }
        updates.derived_at = parsedDerivedAt
      }
    }
    if (Object.prototype.hasOwnProperty.call(request.body, 'derivation_note')) {
      updates.derivation_note = request.body.derivation_note
    }
    if (Object.prototype.hasOwnProperty.call(request.body, 'climate_day_window')) {
      const window = request.body.climate_day_window
      if (window && window.start === window.end) {
        return sendError(reply, 400, 'INVALID_DAY_WINDOW', 'Day start and end must differ')
      }
      updates.climate_day_window = window ? { start: window.start, end: window.end } : null
    }

    if (parentChanged && !Object.prototype.hasOwnProperty.call(request.body, 'order_index')) {
      updates.order_index = await getNextOrderIndex(owner_id, resolvedParentId)
    }

    if (Object.keys(updates).length === 0) {
      return sendError(reply, 400, 'EMPTY_UPDATE', 'Provide at least one field to update')
    }

    updates.updated_at = new Date()

    const result = await systems().findOneAndUpdate(
      { _id: biosystemId, owner_id },
      { $set: updates },
      { returnDocument: 'after' }
    )

    if (!result) {
      return sendError(reply, 404, 'BIOSYSTEM_NOT_FOUND', 'Biosystem not found')
    }

    if (alertService && Object.prototype.hasOwnProperty.call(request.body, 'targets')) {
      await syncManagedRulesForBiosystemDevices(alertService, devices(), biosystemId, owner_id, result.targets)
    }

    const child_count = await systems().countDocuments({ owner_id, parent_id: result._id })

    broadcastBiosystemUpdate(owner_id, result._id, {
      label: result.label ?? result.name,
      order_index: normalizeOrderIndex(result.order_index),
      parent_id: result.parent_id ?? null,
      updated_at: result.updated_at
    })

    return {
      id: result._id,
      label: result.label ?? result.name,
      name: result.label ?? result.name,
      parent_id: result.parent_id ?? null,
      derived_at: result.derived_at ?? null,
      derivation_note: result.derivation_note ?? null,
      child_count,
      species: result.species ?? null,
      targets: result.targets ?? null,
      biosystem_type: result.biosystem_type ?? null,
      description: result.description ?? null,
      hero_image_url: result.hero_image_url ?? null,
      climate_day_window: result.climate_day_window ?? null,
      order_index: normalizeOrderIndex(result.order_index),
      created_at: result.created_at,
      updated_at: result.updated_at
    }
  })

  fastify.delete('/:id', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Biosystem'],
      summary: 'Delete biosystem (blocked when derived biosystems exist)',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the biosystem.' }
        }
      },
      response: {
        204: { description: 'Biosystem deleted and devices unassigned.' }
      }
    }
  }, async (request, reply) => {
    const biosystemId = parseBiosystemId(request.params.id, reply)
    if (!biosystemId) return

    const owner_id = request.authUser._id

    const biosystem = await systems().findOne({ _id: biosystemId, owner_id }, { projection: { _id: 1 } })
    if (!biosystem) {
      return sendError(reply, 404, 'BIOSYSTEM_NOT_FOUND', 'Biosystem not found')
    }

    const descendantsExist = await systems().countDocuments({ owner_id, parent_id: biosystemId }, { limit: 1 })
    if (descendantsExist > 0) {
      return sendError(reply, 409, 'HAS_DERIVED_BIOSYSTEMS', 'Cannot delete biosystem while derived biosystems exist')
    }

    const assignedDevices = await devices()
      .find({ owner_id, biosystem_id: biosystemId }, { projection: { _id: 1 } })
      .toArray()

    await devices().updateMany(
      { owner_id, biosystem_id: biosystemId },
      { $set: { biosystem_id: null } }
    )

    if (alertService) {
      await Promise.all(assignedDevices.map(device => alertService.removeManagedTargetRulesForDevice(device._id, owner_id)))
    }

    assignedDevices.forEach((device) => {
      broadcastDeviceUpdate(owner_id, device._id, { biosystem_id: null })
    })

    broadcastBiosystemUpdate(owner_id, biosystemId, { deleted: true })

    await systems().deleteOne({ _id: biosystemId, owner_id })

    reply.code(204).send()
  })

  fastify.post('/:id/devices', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Biosystem'],
      summary: 'Assign a device to a biosystem',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the biosystem.' }
        }
      },
      body: {
        type: 'object',
        additionalProperties: false,
        required: ['device_id'],
        properties: {
          device_id: { type: 'string', description: 'MongoDB ObjectId of the device to assign.' }
        }
      },
      response: {
        200: {
          description: 'Device assigned to biosystem.',
          type: 'object',
          properties: {
            id: { type: 'string' },
            biosystem_id: { type: 'string', nullable: true }
          }
        }
      }
    }
  }, async (request, reply) => {
    const biosystemId = parseBiosystemId(request.params.id, reply)
    if (!biosystemId) return

    const owner_id = request.authUser._id
    const deviceId = parseDeviceId(request.body.device_id, reply)
    if (!deviceId) return

    const biosystem = await systems().findOne({ _id: biosystemId, owner_id })
    if (!biosystem) {
      return sendError(reply, 404, 'BIOSYSTEM_NOT_FOUND', 'Biosystem not found')
    }

    const result = await devices().findOneAndUpdate(
      { _id: deviceId, owner_id, status: 'active' },
      { $set: { biosystem_id: biosystemId } },
      { returnDocument: 'after' }
    )

    if (!result) {
      const existing = await devices().findOne({ _id: deviceId })
      if (!existing || !existing.owner_id || String(existing.owner_id) !== String(owner_id)) {
        return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found')
      }
      if (existing.status !== 'active') {
        return sendError(reply, 400, 'DEVICE_REVOKED', 'Device is revoked and cannot be assigned')
      }
      return sendError(reply, 409, 'DEVICE_ASSIGNMENT_FAILED', 'Unable to assign device to biosystem')
    }

    if (alertService) {
      await alertService.upsertManagedTargetRulesForDevice(deviceId, owner_id, biosystem.targets)
    }

    broadcastDeviceUpdate(owner_id, result._id, { biosystem_id: result.biosystem_id })
    broadcastBiosystemUpdate(owner_id, biosystemId, { updated_at: new Date() })

    return { id: result._id, biosystem_id: result.biosystem_id }
  })

  fastify.delete('/:id/devices/:deviceId', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Biosystem'],
      summary: 'Unassign a device from a biosystem',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'deviceId'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the biosystem.' },
          deviceId: { type: 'string', description: 'MongoDB ObjectId of the device.' }
        }
      },
      response: {
        204: {
          description: 'Device unassigned from biosystem.'
        }
      }
    }
  }, async (request, reply) => {
    const biosystemId = parseBiosystemId(request.params.id, reply)
    if (!biosystemId) return

    const deviceId = parseDeviceId(request.params.deviceId, reply)
    if (!deviceId) return

    const owner_id = request.authUser._id

    const result = await devices().findOneAndUpdate(
      { _id: deviceId, owner_id, biosystem_id: biosystemId },
      { $set: { biosystem_id: null } },
      { returnDocument: 'after' }
    )

    if (!result) {
      return sendError(reply, 404, 'DEVICE_NOT_ASSIGNED_TO_BIOSYSTEM', 'Device is not assigned to this biosystem')
    }

    if (alertService) {
      await alertService.removeManagedTargetRulesForDevice(deviceId, owner_id)
    }

    broadcastDeviceUpdate(owner_id, result._id, { biosystem_id: null })
    broadcastBiosystemUpdate(owner_id, biosystemId, { updated_at: new Date() })

    reply.code(204).send()
  })

  fastify.post('/:id/hero-image', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Biosystem'],
      summary: 'Upload hero banner image',
      description: 'Uploads a hero banner image for the biosystem from a base64 data URL and stores it in Azure Blob Storage.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the biosystem.' }
        }
      },
      body: {
        type: 'object',
        required: ['image_data_url'],
        additionalProperties: false,
        properties: {
          image_data_url: { type: 'string', minLength: 32, maxLength: 6000000 }
        }
      },
      response: {
        200: {
          description: 'Hero image uploaded',
          type: 'object',
          properties: {
            hero_image_url: { type: ['string', 'null'] }
          }
        }
      }
    }
  }, async (request, reply) => {
    const biosystemId = parseBiosystemId(request.params.id, reply)
    if (!biosystemId) return

    const owner_id = request.authUser._id

    const biosystem = await systems().findOne({ _id: biosystemId, owner_id })
    if (!biosystem) {
      return sendError(reply, 404, 'BIOSYSTEM_NOT_FOUND', 'Biosystem not found')
    }

    const parsed = parseHeroImageDataUrl(request.body.image_data_url)
    if (!parsed.ok) {
      return sendError(reply, 400, 'INVALID_HERO_IMAGE', parsed.message)
    }

    const extension = HERO_IMAGE_MIME_TO_EXT[parsed.mimeType]
    if (!extension) {
      return sendError(reply, 400, 'INVALID_HERO_IMAGE', 'Hero image type is not supported')
    }

    const fileName = `hero-${Date.now()}-${crypto.randomUUID()}.${extension}`
    const blobName = `biosystems/${biosystemId}/hero-${fileName}`
    const upload = await uploadBlobBuffer({
      config: fastify.config,
      blobName,
      buffer: parsed.buffer,
      contentType: parsed.mimeType
    })

    const heroImageUrl = upload.url

    const updated = await systems().findOneAndUpdate(
      { _id: biosystemId, owner_id },
      {
        $set: {
          hero_image_url: heroImageUrl,
          updated_at: new Date()
        }
      },
      { returnDocument: 'after' }
    )

    if (!updated) {
      await deleteBlobIfExists({ config: fastify.config, blobName })
      return sendError(reply, 404, 'BIOSYSTEM_NOT_FOUND', 'Biosystem not found')
    }

    const containerName = getContainerName(fastify.config)
    const previousHeroBlobName = resolveStoredHeroBlobNameFromUrl(biosystem.hero_image_url, containerName, biosystemId)
    if (previousHeroBlobName && previousHeroBlobName !== blobName) {
      await deleteBlobIfExists({ config: fastify.config, blobName: previousHeroBlobName })
    }

    broadcastBiosystemUpdate(owner_id, biosystemId, {
      hero_image_url: heroImageUrl,
      updated_at: updated.updated_at
    })

    return {
      hero_image_url: updated.hero_image_url ?? null
    }
  })

  fastify.delete('/:id/hero-image', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Biosystem'],
      summary: 'Delete hero banner image',
      description: 'Removes the hero banner image for the biosystem from Azure Blob Storage.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the biosystem.' }
        }
      },
      response: {
        200: {
          description: 'Hero image removed',
          type: 'object',
          properties: {
            hero_image_url: { type: ['string', 'null'] }
          }
        }
      }
    }
  }, async (request, reply) => {
    const biosystemId = parseBiosystemId(request.params.id, reply)
    if (!biosystemId) return

    const owner_id = request.authUser._id

    const biosystem = await systems().findOne({ _id: biosystemId, owner_id })
    if (!biosystem) {
      return sendError(reply, 404, 'BIOSYSTEM_NOT_FOUND', 'Biosystem not found')
    }

    if (biosystem.hero_image_url) {
      const containerName = getContainerName(fastify.config)
      const heroBlobName = resolveStoredHeroBlobNameFromUrl(biosystem.hero_image_url, containerName, biosystemId)
      if (heroBlobName) {
        await deleteBlobIfExists({ config: fastify.config, blobName: heroBlobName })
      }
    }

    const updated = await systems().findOneAndUpdate(
      { _id: biosystemId, owner_id },
      {
        $set: {
          hero_image_url: null,
          updated_at: new Date()
        }
      },
      { returnDocument: 'after' }
    )

    if (!updated) {
      return sendError(reply, 404, 'BIOSYSTEM_NOT_FOUND', 'Biosystem not found')
    }

    broadcastBiosystemUpdate(owner_id, biosystemId, {
      hero_image_url: null,
      updated_at: updated.updated_at
    })

    return {
      hero_image_url: null
    }
  })

  fastify.register(require('./care-log'), { prefix: '/:id/care-log' })
}

function parseBiosystemId (raw, reply) {
  if (!ObjectId.isValid(raw)) {
    sendError(reply, 400, 'INVALID_BIOSYSTEM_ID', 'Invalid biosystem id')
    return null
  }
  return new ObjectId(raw)
}

function parseDeviceId (raw, reply) {
  if (!ObjectId.isValid(raw)) {
    sendError(reply, 400, 'INVALID_DEVICE_ID', 'Invalid device id')
    return null
  }
  return new ObjectId(raw)
}

async function deviceCountsByBiosystem (devicesCollection, owner_id, biosystemIds) {
  if (biosystemIds.length === 0) {
    return new Map()
  }

  const grouped = await devicesCollection.aggregate([
    { $match: { owner_id, biosystem_id: { $in: biosystemIds }, status: { $ne: 'revoked' } } },
    { $group: { _id: '$biosystem_id', count: { $sum: 1 } } }
  ]).toArray()

  const counts = new Map()
  for (const row of grouped) {
    counts.set(String(row._id), row.count)
  }

  return counts
}

async function syncManagedRulesForBiosystemDevices (alertService, devicesCollection, biosystemId, owner_id, targets) {
  const boundDevices = await devicesCollection
    .find({ owner_id, biosystem_id: biosystemId }, { projection: { _id: 1 } })
    .toArray()

  await Promise.all(boundDevices.map(device => alertService.upsertManagedTargetRulesForDevice(device._id, owner_id, targets)))
}

module.exports = biosystemRoutes

