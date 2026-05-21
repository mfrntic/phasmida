'use strict'

const { ObjectId } = require('mongodb')
const { sendError } = require('../../utils/http-errors')
const {
  biosystemListItem,
  biosystemDetail,
  biosystemMutationResponse,
  biosystemPublicListItem,
  biosystemPublicDetail
} = require('../../schemas/biosystem')
const portalUpdates = require('../../services/portal-updates')
const crypto = require('node:crypto')

async function biosystemRoutes (fastify) {
  const systems = () => fastify.mongo.db.collection('bioactive_systems')
  const devices = () => fastify.mongo.db.collection('devices')
  const users = () => fastify.mongo.db.collection('users')
  const alertService = fastify.alertService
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
          description: { type: 'string', minLength: 1, maxLength: 500, nullable: true }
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
      description = null
    } = request.body

    const resolvedLabel = label ?? name

    const doc = {
      owner_id,
      label: resolvedLabel,
      species,
      targets,
      biosystem_type,
      description,
      is_public: false,
      public_slug: null,
      public_author_name: null,
      shared_at: null,
      created_at: now,
      updated_at: now
    }

    const result = await systems().insertOne(doc)

    if (alertService && Array.isArray(targets) && targets.length > 0) {
      await syncManagedRulesForBiosystemDevices(alertService, devices(), result.insertedId, owner_id, targets)
    }

    broadcastBiosystemUpdate(owner_id, result.insertedId, {
      label: resolvedLabel,
      updated_at: now
    })

    reply.code(201)
    return {
      id: result.insertedId,
      label: resolvedLabel,
      name: resolvedLabel,
      species,
      targets,
      biosystem_type,
      description,
      hero_image_url: null,
      is_public: false,
      public_slug: null,
      public_author_name: null,
      shared_at: null,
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

    const docs = await systems().find({ owner_id }).sort({ updated_at: -1 }).toArray()
    const biosystemIds = docs.map(d => d._id)
    const counts = await deviceCountsByBiosystem(devices(), owner_id, biosystemIds)

    return docs.map(d => ({
      id: d._id,
      label: d.label ?? d.name,
      name: d.label ?? d.name,
      species: d.species ?? null,
      targets: d.targets ?? null,
      biosystem_type: d.biosystem_type ?? null,
      description: d.description ?? null,
      hero_image_url: d.hero_image_url ?? null,
      is_public: d.is_public === true,
      public_slug: d.public_slug ?? null,
      public_author_name: d.public_author_name ?? null,
      shared_at: d.shared_at ?? null,
      device_count: counts.get(String(d._id)) ?? 0,
      created_at: d.created_at,
      updated_at: d.updated_at
    }))
  })

  fastify.get('/gallery', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Biosystem'],
      summary: 'List public biosystems for portal gallery',
      security: [{ bearerUserAuth: [] }],
      querystring: {
        type: 'object',
        additionalProperties: false,
        properties: {
          limit: { type: 'integer', minimum: 1, maximum: 50, default: 24 },
          offset: { type: 'integer', minimum: 0, default: 0 }
        }
      },
      response: {
        200: {
          type: 'object',
          properties: {
            items: {
              type: 'array',
              items: biosystemPublicListItem
            },
            total: { type: 'integer', minimum: 0 },
            limit: { type: 'integer', minimum: 1 },
            offset: { type: 'integer', minimum: 0 }
          }
        }
      }
    }
  }, async (request) => {
    const limit = Number.isFinite(request.query.limit) ? request.query.limit : 24
    const offset = Number.isFinite(request.query.offset) ? request.query.offset : 0

    const filter = { is_public: true, public_slug: { $type: 'string' } }

    const [docs, total] = await Promise.all([
      systems().find(filter).sort({ updated_at: -1 }).skip(offset).limit(limit).toArray(),
      systems().countDocuments(filter)
    ])

    const biosystemIds = docs.map(d => d._id)
    const counts = await deviceCountsByBiosystemAnyOwner(devices(), biosystemIds)

    const ownerIds = [...new Set(docs.map(d => String(d.owner_id)))]
    const ownerDocs = ownerIds.length > 0
      ? await users().find({ _id: { $in: ownerIds.map(id => new ObjectId(id)) } }, { projection: { _id: 1, email: 1 } }).toArray()
      : []
    const ownerEmailById = new Map(ownerDocs.map(user => [String(user._id), user.email]))

    const items = docs.map(d => ({
      id: d._id,
      public_slug: d.public_slug,
      label: d.label ?? d.name,
      name: d.label ?? d.name,
      species: d.species ?? null,
      targets: d.targets ?? null,
      biosystem_type: d.biosystem_type ?? null,
      description: d.description ?? null,
      hero_image_url: d.hero_image_url ?? null,
      public_author_name: d.public_author_name ?? ownerDisplayNameFromEmail(ownerEmailById.get(String(d.owner_id))),
      shared_at: d.shared_at ?? null,
      device_count: counts.get(String(d._id)) ?? 0,
      created_at: d.created_at,
      updated_at: d.updated_at
    }))

    return {
      items,
      total,
      limit,
      offset
    }
  })

  fastify.get('/gallery/:slug', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Biosystem'],
      summary: 'Get one public biosystem by slug for portal gallery',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        additionalProperties: false,
        required: ['slug'],
        properties: {
          slug: { type: 'string', minLength: 1, maxLength: 140 }
        }
      },
      response: {
        200: {
          description: 'Public biosystem detail.',
          ...biosystemPublicDetail
        }
      }
    }
  }, async (request, reply) => {
    const slug = String(request.params.slug || '').trim().toLowerCase()
    const biosystem = await systems().findOne({ public_slug: slug, is_public: true })
    if (!biosystem) {
      return sendError(reply, 404, 'BIOSYSTEM_NOT_FOUND', 'Biosystem not found')
    }

    const [device_count, owner] = await Promise.all([
      devices().countDocuments({ biosystem_id: biosystem._id }),
      users().findOne({ _id: biosystem.owner_id }, { projection: { email: 1 } })
    ])

    return {
      id: biosystem._id,
      public_slug: biosystem.public_slug,
      label: biosystem.label ?? biosystem.name,
      name: biosystem.label ?? biosystem.name,
      species: biosystem.species ?? null,
      targets: biosystem.targets ?? null,
      biosystem_type: biosystem.biosystem_type ?? null,
      description: biosystem.description ?? null,
      hero_image_url: biosystem.hero_image_url ?? null,
      public_author_name: biosystem.public_author_name ?? ownerDisplayNameFromEmail(owner?.email),
      shared_at: biosystem.shared_at ?? null,
      device_count,
      created_at: biosystem.created_at,
      updated_at: biosystem.updated_at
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

    const device_count = await devices().countDocuments({ owner_id, biosystem_id: biosystemId })

    return {
      id: biosystem._id,
      owner_id: biosystem.owner_id,
      label: biosystem.label ?? biosystem.name,
      name: biosystem.label ?? biosystem.name,
      species: biosystem.species ?? null,
      targets: biosystem.targets ?? null,
      biosystem_type: biosystem.biosystem_type ?? null,
      description: biosystem.description ?? null,
      hero_image_url: biosystem.hero_image_url ?? null,
      is_public: biosystem.is_public === true,
      public_slug: biosystem.public_slug ?? null,
      public_author_name: biosystem.public_author_name ?? null,
      shared_at: biosystem.shared_at ?? null,
      device_count,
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
          is_public: { type: 'boolean' },
          public_author_name: { type: 'string', minLength: 1, maxLength: 120, nullable: true }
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
    const updates = {}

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
    if (Object.prototype.hasOwnProperty.call(request.body, 'public_author_name')) {
      updates.public_author_name = request.body.public_author_name
    }
    if (Object.prototype.hasOwnProperty.call(request.body, 'is_public')) {
      updates.is_public = request.body.is_public === true
    }

    if (Object.keys(updates).length === 0) {
      return sendError(reply, 400, 'EMPTY_UPDATE', 'Provide at least one field to update')
    }

    if (updates.is_public === true) {
      const existing = await systems().findOne(
        { _id: biosystemId, owner_id },
        { projection: { _id: 1, public_slug: 1, label: 1 } }
      )
      if (!existing) {
        return sendError(reply, 404, 'BIOSYSTEM_NOT_FOUND', 'Biosystem not found')
      }
      updates.public_slug = existing.public_slug || await createUniquePublicSlug(systems(), existing.label)
      updates.shared_at = new Date()
    }

    if (updates.is_public === false) {
      updates.shared_at = null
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

    broadcastBiosystemUpdate(owner_id, result._id, {
      label: result.label ?? result.name,
      updated_at: result.updated_at
    })

    return {
      id: result._id,
      label: result.label ?? result.name,
      name: result.label ?? result.name,
      species: result.species ?? null,
      targets: result.targets ?? null,
      biosystem_type: result.biosystem_type ?? null,
      description: result.description ?? null,
      hero_image_url: result.hero_image_url ?? null,
      is_public: result.is_public === true,
      public_slug: result.public_slug ?? null,
      public_author_name: result.public_author_name ?? null,
      shared_at: result.shared_at ?? null,
      created_at: result.created_at,
      updated_at: result.updated_at
    }
  })

  fastify.delete('/:id', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Biosystem'],
      summary: 'Delete biosystem (cascade unassign devices)',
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
    { $match: { owner_id, biosystem_id: { $in: biosystemIds } } },
    { $group: { _id: '$biosystem_id', count: { $sum: 1 } } }
  ]).toArray()

  const counts = new Map()
  for (const row of grouped) {
    counts.set(String(row._id), row.count)
  }

  return counts
}

async function deviceCountsByBiosystemAnyOwner (devicesCollection, biosystemIds) {
  if (biosystemIds.length === 0) {
    return new Map()
  }

  const grouped = await devicesCollection.aggregate([
    { $match: { biosystem_id: { $in: biosystemIds } } },
    { $group: { _id: '$biosystem_id', count: { $sum: 1 } } }
  ]).toArray()

  const counts = new Map()
  for (const row of grouped) {
    counts.set(String(row._id), row.count)
  }

  return counts
}

function slugifyLabel (value) {
  const slug = String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96)
  return slug || 'biosystem'
}

async function createUniquePublicSlug (systemsCollection, label) {
  const base = slugifyLabel(label)
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const suffix = attempt === 0 ? '' : `-${crypto.randomBytes(2).toString('hex')}`
    const candidate = `${base}${suffix}`
    const exists = await systemsCollection.findOne({ public_slug: candidate }, { projection: { _id: 1 } })
    if (!exists) return candidate
  }
  return `${base}-${crypto.randomBytes(4).toString('hex')}`
}

function ownerDisplayNameFromEmail (email) {
  const localPart = String(email || '').split('@')[0].trim()
  if (!localPart) return 'Community Member'
  return localPart.slice(0, 64)
}

async function syncManagedRulesForBiosystemDevices (alertService, devicesCollection, biosystemId, owner_id, targets) {
  const boundDevices = await devicesCollection
    .find({ owner_id, biosystem_id: biosystemId }, { projection: { _id: 1 } })
    .toArray()

  await Promise.all(boundDevices.map(device => alertService.upsertManagedTargetRulesForDevice(device._id, owner_id, targets)))
}

module.exports = biosystemRoutes

