'use strict'

const crypto = require('node:crypto')
const bcrypt = require('bcryptjs')
const { ObjectId } = require('mongodb')
const { sendError } = require('../../utils/http-errors')
const { deviceProvisionResponse, deviceAdminFullView } = require('../../schemas/device')
const { cameraCreateResponse, cameraAdminListResponse, cameraAdminDetailItem } = require('../../schemas/camera')
const { adminUserDetail, adminUserListResponse } = require('../../schemas/user')
const { buildAdminUserService, parseUserObjectId } = require('../../services/admin-user-service')
const { buildAuthService } = require('../../services/auth-service')
const { buildEmailVerificationService } = require('../../services/email-verification-service')

async function adminRoutes (fastify) {
  const devices = () => fastify.mongo.db.collection('devices')
  const cameras = () => fastify.mongo.db.collection('cameras')
  const users = () => fastify.mongo.db.collection('users')
  const scenes = () => fastify.mongo.db.collection('scenes')
  const adminGuard = [fastify.verifyUserJwt, fastify.requireRole('admin')]
  const authService = buildAuthService(fastify)
  const verificationService = buildEmailVerificationService(fastify, authService)
  const adminUserService = buildAdminUserService(fastify)

  function escapeRegex (value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  }

  function serializeScene (scene) {
    return {
      id: String(scene._id),
      name: scene.name,
      description: scene.description || null,
      scope: scene.scope,
      status: scene.status || 'draft',
      timezone: scene.timezone || 'UTC',
      activeVersion: scene.activeVersion || null,
      ownerId: scene.ownerId ? String(scene.ownerId) : null,
      createdAt: scene.createdAt,
      updatedAt: scene.updatedAt
    }
  }

  function normalizeCameraMac (value) {
    if (typeof value !== 'string') return null
    const normalized = value.replace(/[^a-fA-F0-9]/g, '').toLowerCase()
    return normalized.length === 12 ? normalized : null
  }

  function serializeCamera (camera) {
    return {
      id: String(camera._id),
      slug: camera.slug,
      name: camera.name,
      mac: camera.mac,
      status: camera.status,
      linkedDeviceId: camera.linkedDeviceId ? String(camera.linkedDeviceId) : null,
      ownerId: camera.ownerId ? String(camera.ownerId) : null,
      createdAt: camera.createdAt,
      updatedAt: camera.updatedAt
    }
  }

  function generateCameraSlug () {
    return `cam-${crypto.randomBytes(3).toString('hex')}`
  }

  async function generateUniqueCameraSlug (maxAttempts = 20) {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const slug = generateCameraSlug()
      const existing = await cameras().findOne({ slug }, { projection: { _id: 1 } })
      if (!existing) return slug
    }
    return null
  }

  // POST /admin/devices — issue a new API key
  fastify.post('/devices', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Provision a new device and issue an API key',
      description: 'Creates a device record, generates a cryptographically random 64-hex-character API key, and produces an 8-character pairing code for the end user to claim the device.',
      security: [{ bearerUserAuth: [] }],
      body: {
        type: 'object',
        required: ['device_type', 'key_type'],
        additionalProperties: false,
        properties: {
          device_type: { type: 'string', minLength: 1, example: 'GAD-CLIMATE-01', description: 'Hardware model identifier.' },
          key_type: { type: 'string', enum: ['bundled', 'purchased'], description: '`bundled` — shipped with hardware; `purchased` — sold separately.' },
          label: { type: 'string', nullable: true, description: 'Human-readable label for the device.' },
          notes: { type: 'string', nullable: true, description: 'Internal notes about the device.' }
        }
      },
      response: {
        201: {
          description: 'Device provisioned. The `api_key` and `pairing_code` are returned in plain text only at creation time.',
          ...deviceProvisionResponse
        }
      }
    }
  }, async (request, reply) => {
    const { device_type, key_type, label = null, notes = null } = request.body
    const api_key = crypto.randomBytes(32).toString('hex')
    const pairing_code = generatePairingCode()
    const now = new Date()

    const doc = {
      api_key,
      pairing_code,
      status: 'active',
      device_type,
      key_type,
      hide_inactive_units: true,
      capabilities: {
        lighting: {
          rgbStatus: 'unknown',
          verifiedAt: null,
          verifiedBy: null,
          verificationMethod: null,
          lastAttemptAt: null,
          lastSessionId: null
        }
      },
      mac_address: null,
      bound_at: null,
      owner_id: null,
      biosystem_id: null,
      claimed_at: null,
      label,
      notes,
      created_at: now,
      last_seen_at: null
    }

    const result = await devices().insertOne(doc)

    reply.code(201)
    return {
      id: result.insertedId,
      api_key,
      pairing_code,
      device_type,
      key_type,
      status: 'active',
      hide_inactive_units: true,
      created_at: now
    }
  })

  // GET /admin/devices — list all devices
  fastify.get('/devices', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'List all provisioned devices',
      description: 'Returns all devices in the registry, ordered by creation date descending.',
      security: [{ bearerUserAuth: [] }],
      response: {
        200: {
          description: 'Full device list.',
          type: 'array',
          items: deviceAdminFullView
        }
      }
    }
  }, async (request, reply) => {
    const docs = await devices().find({}).sort({ created_at: -1 }).toArray()
    const ownerIds = docs
      .map(d => d.owner_id)
      .filter(Boolean)
      .map(id => String(id))

    const ownerEmailsById = new Map()
    if (ownerIds.length > 0) {
      const ownerDocs = await users().find(
        { _id: { $in: ownerIds.map(id => new ObjectId(id)) } },
        { projection: { email: 1 } }
      ).toArray()

      for (const owner of ownerDocs) {
        ownerEmailsById.set(String(owner._id), owner.email)
      }
    }

    return docs.map(d => ({
      id: d._id,
      api_key: d.api_key,
      pairing_code: d.pairing_code ?? null,
      device_type: d.device_type,
      key_type: d.key_type,
      status: d.status,
      mac_address: d.mac_address,
      bound_at: d.bound_at,
      owner_id: d.owner_id,
      owner_email: d.owner_id ? ownerEmailsById.get(String(d.owner_id)) ?? null : null,
      biosystem_id: d.biosystem_id ?? null,
      claimed_at: d.claimed_at,
      label: d.label,
      notes: d.notes,
      hide_inactive_units: d.hide_inactive_units ?? true,
      created_at: d.created_at,
      last_seen_at: d.last_seen_at
    }))
  })

  // GET /admin/scenes — list all scenes
  fastify.get('/scenes', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'List all scenes',
      description: 'Returns all scenes in registry for admins, with optional filtering.',
      security: [{ bearerUserAuth: [] }],
      querystring: {
        type: 'object',
        additionalProperties: false,
        properties: {
          q: { type: 'string', minLength: 1, maxLength: 120 },
          scope: { type: 'string', enum: ['all', 'global', 'user'] },
          status: { type: 'string', enum: ['all', 'draft', 'active'] }
        }
      },
      response: {
        200: {
          description: 'Filtered scenes list for admin.',
          type: 'object',
          properties: {
            data: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  name: { type: 'string' },
                  description: { type: 'string', nullable: true },
                  scope: { type: 'string' },
                  status: { type: 'string' },
                  timezone: { type: 'string' },
                  activeVersion: { type: 'integer', nullable: true },
                  ownerId: { type: 'string', nullable: true },
                  createdAt: { type: 'string', format: 'date-time' },
                  updatedAt: { type: 'string', format: 'date-time' }
                }
              }
            },
            total: { type: 'integer', minimum: 0 }
          }
        }
      }
    }
  }, async (request) => {
    const queryText = String(request.query.q || '').trim()
    const scope = request.query.scope
    const status = request.query.status
    const filter = {}

    if (scope && scope !== 'all') {
      filter.scope = scope
    }

    if (status && status !== 'all') {
      filter.status = status
    }

    if (queryText) {
      const regex = new RegExp(escapeRegex(queryText), 'i')
      filter.$or = [
        { name: regex },
        { description: regex }
      ]
    }

    const docs = await scenes()
      .find(filter)
      .sort({ updatedAt: -1, createdAt: -1 })
      .limit(500)
      .toArray()

    return {
      data: docs.map(serializeScene),
      total: docs.length
    }
  })

  // GET /admin/devices/:id — single device
  fastify.get('/devices/:id', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Get a single device by ID',
      description: 'Returns full details for a specific device.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the device.' }
        }
      },
      response: {
        200: {
          description: 'Device details.',
          ...deviceAdminFullView
        }
      }
    }
  }, async (request, reply) => {
    const id = parseObjectId(request.params.id, reply)
    if (!id) return

    const d = await devices().findOne({ _id: id })
    if (!d) return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found')

    let ownerEmail = null
    if (d.owner_id) {
      const owner = await users().findOne(
        { _id: d.owner_id },
        { projection: { email: 1 } }
      )
      ownerEmail = owner?.email ?? null
    }

    return {
      id: d._id,
      api_key: d.api_key,
      pairing_code: d.pairing_code ?? null,
      device_type: d.device_type,
      key_type: d.key_type,
      status: d.status,
      mac_address: d.mac_address,
      bound_at: d.bound_at,
      owner_id: d.owner_id,
      owner_email: ownerEmail,
      biosystem_id: d.biosystem_id ?? null,
      claimed_at: d.claimed_at,
      label: d.label,
      notes: d.notes,
      hide_inactive_units: d.hide_inactive_units ?? true,
      created_at: d.created_at,
      last_seen_at: d.last_seen_at
    }
  })

  // PATCH /admin/devices/:id/pairing-code
  fastify.patch('/devices/:id/pairing-code', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Reissue pairing code for a device',
      description: 'Generates and assigns a new 8-character pairing code for the selected device. Useful when legacy records are missing a pairing code or when a code must be rotated.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the device.' }
        }
      },
      response: {
        200: {
          description: 'Pairing code reissued successfully.',
          type: 'object',
          properties: {
            id: { type: 'string' },
            pairing_code: { type: 'string', description: 'Newly issued 8-character pairing code.' }
          }
        }
      }
    }
  }, async (request, reply) => {
    const id = parseObjectId(request.params.id, reply)
    if (!id) return

    const existing = await devices().findOne({ _id: id }, { projection: { _id: 1 } })
    if (!existing) return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found')

    const pairing_code = await generateUniquePairingCode(devices(), id)
    if (!pairing_code) {
      return sendError(reply, 500, 'PAIRING_CODE_GENERATION_FAILED', 'Unable to generate unique pairing code')
    }

    await devices().updateOne(
      { _id: id },
      { $set: { pairing_code } }
    )

    return { id, pairing_code }
  })

  // PATCH /admin/devices/:id/revoke
  fastify.patch('/devices/:id/revoke', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Revoke a device API key',
      description: 'Sets the device status to `revoked`. Revoked devices are permanently rejected by the device authentication middleware and cannot be claimed.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        properties: { id: { type: 'string', description: 'MongoDB ObjectId of the device.' } }
      },
      response: {
        200: {
          description: 'Device revoked.',
          type: 'object',
          properties: {
            id: { type: 'string' },
            status: { type: 'string', example: 'revoked' }
          }
        }
      }
    }
  }, async (request, reply) => {
    const id = parseObjectId(request.params.id, reply)
    if (!id) return

    const result = await devices().findOneAndUpdate(
      { _id: id },
      { $set: { status: 'revoked' } },
      { returnDocument: 'after' }
    )

    if (!result) {
      return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found')
    }

    return { id: result._id, status: result.status }
  })

  // PATCH /admin/devices/:id/unbind
  fastify.patch('/devices/:id/unbind', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Unbind MAC address from a device',
      description: 'Clears the stored MAC address and bind timestamp. The next valid request from this device will re-bind to whatever MAC address it reports.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        properties: { id: { type: 'string', description: 'MongoDB ObjectId of the device.' } }
      },
      response: {
        200: {
          description: 'MAC binding cleared.',
          type: 'object',
          properties: {
            id: { type: 'string' },
            mac_address: { type: 'string', nullable: true, example: null },
            bound_at: { type: 'string', format: 'date-time', nullable: true, example: null }
          }
        }
      }
    }
  }, async (request, reply) => {
    const id = parseObjectId(request.params.id, reply)
    if (!id) return

    const result = await devices().findOneAndUpdate(
      { _id: id },
      { $set: { mac_address: null, bound_at: null } },
      { returnDocument: 'after' }
    )

    if (!result) {
      return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found')
    }

    return { id: result._id, mac_address: result.mac_address, bound_at: result.bound_at }
  })

  // PATCH /admin/devices/:id/unclaim
  fastify.patch('/devices/:id/unclaim', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Reset device ownership (admin force-unclaim)',
      description: 'Clears the `owner_id` and `claimed_at` fields, returning the device to an unclaimed state regardless of current ownership. Use this to reassign a device without user cooperation.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        properties: { id: { type: 'string', description: 'MongoDB ObjectId of the device.' } }
      },
      response: {
        200: {
          description: 'Ownership reset.',
          type: 'object',
          properties: {
            id: { type: 'string' },
            owner_id: { type: 'string', nullable: true, example: null },
            claimed_at: { type: 'string', format: 'date-time', nullable: true, example: null }
          }
        }
      }
    }
  }, async (request, reply) => {
    const id = parseObjectId(request.params.id, reply)
    if (!id) return

    const result = await devices().findOneAndUpdate(
      { _id: id },
      { $set: { owner_id: null, biosystem_id: null, claimed_at: null } },
      { returnDocument: 'after' }
    )

    if (!result) {
      return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found')
    }

    return { id: result._id, owner_id: null, claimed_at: null }
  })

  // POST /admin/cameras — create camera
  fastify.post('/cameras', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Register a camera device',
      description: 'Creates a camera record, assigns an admin owner, and returns the plaintext camera API key only once.',
      security: [{ bearerUserAuth: [] }],
      body: {
        type: 'object',
        required: ['name', 'mac'],
        additionalProperties: false,
        properties: {
          name: { type: 'string', minLength: 1, maxLength: 120 },
          mac: { type: 'string', minLength: 1, maxLength: 32 }
        }
      },
      response: {
        201: {
          description: 'Camera created successfully.',
          ...cameraCreateResponse
        }
      }
    }
  }, async (request, reply) => {
    const name = String(request.body.name || '').trim()
    if (!name) {
      return sendError(reply, 422, 'INVALID_CAMERA_NAME', 'Camera name is required')
    }

    const mac = normalizeCameraMac(request.body.mac)
    if (!mac) {
      return sendError(reply, 422, 'INVALID_CAMERA_MAC', 'Invalid camera MAC address')
    }

    const existingMac = await cameras().findOne({ mac }, { projection: { _id: 1 } })
    if (existingMac) {
      return sendError(reply, 409, 'CAMERA_EXISTS', 'Camera with this MAC address already exists')
    }

    const apiKey = crypto.randomBytes(32).toString('hex')
    const apiKeyHash = await bcrypt.hash(apiKey, 12)
    const createdAt = new Date()
    const updatedAt = createdAt
    const ownerId = request.authUser?._id ? new ObjectId(request.authUser._id) : null

    let cameraDoc = null

    for (let attempt = 0; attempt < 10; attempt++) {
      const slug = await generateUniqueCameraSlug()
      if (!slug) {
        return sendError(reply, 500, 'CAMERA_SLUG_GENERATION_FAILED', 'Unable to generate unique camera slug')
      }

      const doc = {
        slug,
        name,
        mac,
        apiKeyHash,
        status: 'offline',
        ownerId,
        createdAt,
        updatedAt
      }

      try {
        const result = await cameras().insertOne(doc)
        cameraDoc = { _id: result.insertedId, ...doc }
        break
      } catch (error) {
        if (error?.code === 11000 && error?.keyPattern?.slug) {
          continue
        }
        if (error?.code === 11000 && error?.keyPattern?.mac) {
          return sendError(reply, 409, 'CAMERA_EXISTS', 'Camera with this MAC address already exists')
        }
        throw error
      }
    }

    if (!cameraDoc) {
      return sendError(reply, 500, 'CAMERA_CREATE_FAILED', 'Unable to create camera')
    }

    reply.code(201)
    return {
      ...serializeCamera(cameraDoc),
      apiKey
    }
  })

  // GET /admin/cameras — list cameras
  fastify.get('/cameras', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'List cameras',
      description: 'Returns registered cameras with pagination.',
      security: [{ bearerUserAuth: [] }],
      querystring: {
        type: 'object',
        additionalProperties: false,
        properties: {
          page: { type: 'integer', minimum: 1, default: 1 },
          limit: { type: 'integer', minimum: 1, maximum: 100, default: 25 }
        }
      },
      response: {
        200: cameraAdminListResponse
      }
    }
  }, async (request) => {
    const page = Number.isInteger(request.query.page) ? request.query.page : 1
    const limit = Number.isInteger(request.query.limit) ? request.query.limit : 25
    const skip = (page - 1) * limit

    const [data, total] = await Promise.all([
      cameras().find({}).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
      cameras().countDocuments({})
    ])

    return {
      data: data.map(serializeCamera),
      total,
      page,
      limit
    }
  })

  // GET /admin/cameras/:id — camera detail
  fastify.get('/cameras/:id', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Get a single camera by ID',
      description: 'Returns details for one camera without exposing the plaintext API key.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the camera.' }
        }
      },
      response: {
        200: {
          description: 'Camera details.',
          ...cameraAdminDetailItem
        }
      }
    }
  }, async (request, reply) => {
    const id = parseObjectId(request.params.id, reply, {
      statusCode: 422,
      code: 'INVALID_CAMERA_ID',
      message: 'Invalid camera id'
    })
    if (!id) return

    const camera = await cameras().findOne({ _id: id })
    if (!camera) {
      return sendError(reply, 404, 'CAMERA_NOT_FOUND', 'Camera not found')
    }

    return serializeCamera(camera)
  })

  // PATCH /admin/cameras/:id — link/unlink camera
  fastify.patch('/cameras/:id', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Link or unlink a camera to a device',
      description: 'Assigns or clears the linkedDeviceId for a camera. A device can be linked to at most one camera in V1.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the camera.' }
        }
      },
      body: {
        type: 'object',
        required: ['linkedDeviceId'],
        additionalProperties: false,
        properties: {
          linkedDeviceId: { type: ['string', 'null'], description: 'Device ObjectId to link, or null to unlink.' }
        }
      },
      response: {
        200: {
          description: 'Updated camera details.',
          ...cameraAdminDetailItem
        }
      }
    }
  }, async (request, reply) => {
    const id = parseObjectId(request.params.id, reply, {
      statusCode: 422,
      code: 'INVALID_CAMERA_ID',
      message: 'Invalid camera id'
    })
    if (!id) return

    const camera = await cameras().findOne({ _id: id })
    if (!camera) {
      return sendError(reply, 404, 'CAMERA_NOT_FOUND', 'Camera not found')
    }

    let linkedDeviceId = null
    const updateDoc = {
      $set: { updatedAt: new Date() }
    }
    if (request.body.linkedDeviceId !== null) {
      linkedDeviceId = parseObjectId(request.body.linkedDeviceId, reply, {
        statusCode: 422,
        code: 'INVALID_LINKED_DEVICE_ID',
        message: 'Invalid linked device id'
      })
      if (!linkedDeviceId) return

      const linkedDevice = await devices().findOne({ _id: linkedDeviceId, status: 'active' }, { projection: { _id: 1 } })
      if (!linkedDevice) {
        return sendError(reply, 404, 'SENSOR_NOT_FOUND', 'Linked device not found')
      }

      const conflict = await cameras().findOne({ linkedDeviceId, _id: { $ne: id } }, { projection: { _id: 1 } })
      if (conflict) {
        return sendError(reply, 409, 'SENSOR_ALREADY_LINKED', 'Linked device already has a camera')
      }

      updateDoc.$set.linkedDeviceId = linkedDeviceId
    } else {
      updateDoc.$unset = { linkedDeviceId: '' }
    }

    try {
      const updated = await cameras().findOneAndUpdate(
        { _id: id },
        updateDoc,
        { returnDocument: 'after' }
      )

      if (!updated) {
        return sendError(reply, 404, 'CAMERA_NOT_FOUND', 'Camera not found')
      }

      return serializeCamera(updated)
    } catch (error) {
      if (error?.code === 11000) {
        return sendError(reply, 409, 'SENSOR_ALREADY_LINKED', 'Linked device already has a camera')
      }
      throw error
    }
  })

  // DELETE /admin/cameras/:id — delete camera
  fastify.delete('/cameras/:id', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Delete a camera',
      description: 'Deletes a camera only when it is not linked to a sensor device.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the camera.' }
        }
      },
      response: {
        200: {
          description: 'Delete operation result.',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            id: { type: 'string' }
          }
        }
      }
    }
  }, async (request, reply) => {
    const id = parseObjectId(request.params.id, reply, {
      statusCode: 422,
      code: 'INVALID_CAMERA_ID',
      message: 'Invalid camera id'
    })
    if (!id) return

    const camera = await cameras().findOne({ _id: id }, { projection: { linkedDeviceId: 1 } })
    if (!camera) {
      return sendError(reply, 404, 'CAMERA_NOT_FOUND', 'Camera not found')
    }

    if (camera.linkedDeviceId) {
      return sendError(reply, 409, 'CAMERA_LINKED', 'Camera must be unlinked before deletion')
    }

    await cameras().deleteOne({ _id: id })
    return { success: true, id: String(id) }
  })

  // GET /admin/users — list users with filters and pagination
  fastify.post('/users', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Create user',
      description: 'Creates a new user account as admin.',
      security: [{ bearerUserAuth: [] }],
      body: {
        type: 'object',
        required: ['email', 'password'],
        additionalProperties: false,
        properties: {
          email: { type: 'string', format: 'email' },
          password: { type: 'string', minLength: 8 },
          role: { type: 'string', enum: ['admin', 'user'], default: 'user' },
          status: { type: 'string', enum: ['active', 'inactive'], default: 'active' },
          email_verified: { type: 'boolean', default: false }
        }
      },
      response: {
        201: {
          description: 'Created user view.',
          ...adminUserDetail
        }
      }
    }
  }, async (request, reply) => {
    const {
      email,
      password,
      role = 'user',
      status = 'active',
      email_verified = false
    } = request.body

    try {
      const created = await authService.createUser({
        email,
        password,
        role,
        active: status === 'active',
        emailVerified: email_verified
      })

      const createdUser = await adminUserService.getUserById(created._id)
      return reply.code(201).send(createdUser)
    } catch (error) {
      if (error?.code === 11000) {
        return sendError(reply, 409, 'EMAIL_ALREADY_EXISTS', 'Email already registered')
      }
      throw error
    }
  })

  // GET /admin/users — list users with filters and pagination
  fastify.get('/users', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'List users',
      description: 'Returns users with optional search, role/status filters, and pagination.',
      security: [{ bearerUserAuth: [] }],
      querystring: {
        type: 'object',
        additionalProperties: false,
        properties: {
          q: { type: 'string', minLength: 1, description: 'Case-insensitive email substring search.' },
          role: { type: 'string', enum: ['admin', 'user'] },
          status: { type: 'string', enum: ['active', 'inactive'] },
          email_verified: { type: 'boolean' },
          limit: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
          offset: { type: 'integer', minimum: 0, default: 0 }
        }
      },
      response: {
        200: {
          description: 'Paginated user list.',
          ...adminUserListResponse
        }
      }
    }
  }, async (request) => {
    const { q, role, status, email_verified, limit = 25, offset = 0 } = request.query
    return adminUserService.listUsers({ q, role, status, email_verified, limit, offset })
  })

  // GET /admin/users/:id — single user
  fastify.get('/users/:id', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Get a single user by ID',
      description: 'Returns details for one user account.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the user.' }
        }
      },
      response: {
        200: {
          description: 'User details.',
          ...adminUserDetail
        }
      }
    }
  }, async (request, reply) => {
    const id = parseUserObjectId(request.params.id)
    if (!id) return sendError(reply, 400, 'INVALID_USER_ID', 'Invalid user id')

    const user = await adminUserService.getUserById(id)
    if (!user) return sendError(reply, 404, 'USER_NOT_FOUND', 'User not found')

    return user
  })

  // PATCH /admin/users/:id/role
  fastify.patch('/users/:id/role', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Update user role',
      description: 'Promotes/demotes a user between `user` and `admin` roles.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the user.' }
        }
      },
      body: {
        type: 'object',
        required: ['role'],
        additionalProperties: false,
        properties: {
          role: { type: 'string', enum: ['admin', 'user'] }
        }
      },
      response: {
        200: {
          description: 'Updated user view.',
          ...adminUserDetail
        }
      }
    }
  }, async (request, reply) => {
    const id = parseUserObjectId(request.params.id)
    if (!id) return sendError(reply, 400, 'INVALID_USER_ID', 'Invalid user id')

    if (String(request.authUser._id) === String(id)) {
      return sendError(reply, 400, 'CANNOT_CHANGE_OWN_ROLE', 'Admin cannot change their own role')
    }

    const updated = await adminUserService.updateRole({ id, role: request.body.role })
    if (!updated) return sendError(reply, 404, 'USER_NOT_FOUND', 'User not found')

    return updated
  })

  // PATCH /admin/users/:id/status
  fastify.patch('/users/:id', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Update user account',
      description: 'Updates email, role, status and verification state for a user.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the user.' }
        }
      },
      body: {
        type: 'object',
        additionalProperties: false,
        minProperties: 1,
        properties: {
          email: { type: 'string', format: 'email' },
          role: { type: 'string', enum: ['admin', 'user'] },
          status: { type: 'string', enum: ['active', 'inactive'] },
          email_verified: { type: 'boolean' }
        }
      },
      response: {
        200: {
          description: 'Updated user view.',
          ...adminUserDetail
        }
      }
    }
  }, async (request, reply) => {
    const id = parseUserObjectId(request.params.id)
    if (!id) return sendError(reply, 400, 'INVALID_USER_ID', 'Invalid user id')

    const isSelf = String(request.authUser._id) === String(id)
    if (isSelf && typeof request.body.role === 'string') {
      return sendError(reply, 400, 'CANNOT_CHANGE_OWN_ROLE', 'Admin cannot change their own role')
    }

    if (isSelf && request.body.status === 'inactive') {
      return sendError(reply, 400, 'CANNOT_DEACTIVATE_SELF', 'Admin cannot deactivate their own account')
    }

    try {
      const updated = await adminUserService.updateUser({ id, ...request.body })
      if (!updated) return sendError(reply, 404, 'USER_NOT_FOUND', 'User not found')

      return updated
    } catch (error) {
      if (error?.code === 11000) {
        return sendError(reply, 409, 'EMAIL_ALREADY_EXISTS', 'Email already registered')
      }
      throw error
    }
  })

  // PATCH /admin/users/:id/status
  fastify.patch('/users/:id/status', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Activate or deactivate user account',
      description: 'Sets whether a user account is active.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the user.' }
        }
      },
      body: {
        type: 'object',
        required: ['status'],
        additionalProperties: false,
        properties: {
          status: { type: 'string', enum: ['active', 'inactive'] }
        }
      },
      response: {
        200: {
          description: 'Updated user view.',
          ...adminUserDetail
        }
      }
    }
  }, async (request, reply) => {
    const id = parseUserObjectId(request.params.id)
    if (!id) return sendError(reply, 400, 'INVALID_USER_ID', 'Invalid user id')

    const isDeactivate = request.body.status === 'inactive'
    if (isDeactivate && String(request.authUser._id) === String(id)) {
      return sendError(reply, 400, 'CANNOT_DEACTIVATE_SELF', 'Admin cannot deactivate their own account')
    }

    const updated = await adminUserService.updateStatus({ id, active: request.body.status === 'active' })
    if (!updated) return sendError(reply, 404, 'USER_NOT_FOUND', 'User not found')

    return updated
  })

  // POST /admin/users/:id/resend-verification
  fastify.delete('/users/:id', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Delete user account',
      description: 'Permanently removes a user account.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the user.' }
        }
      },
      response: {
        200: {
          description: 'Delete operation result.',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            id: { type: 'string' }
          }
        }
      }
    }
  }, async (request, reply) => {
    const id = parseUserObjectId(request.params.id)
    if (!id) return sendError(reply, 400, 'INVALID_USER_ID', 'Invalid user id')

    if (String(request.authUser._id) === String(id)) {
      return sendError(reply, 400, 'CANNOT_DELETE_SELF', 'Admin cannot delete their own account')
    }

    const deleted = await adminUserService.deleteUser({ id })
    if (!deleted) return sendError(reply, 404, 'USER_NOT_FOUND', 'User not found')

    return { success: true, id: String(id) }
  })

  // POST /admin/users/:id/resend-verification
  fastify.post('/users/:id/resend-verification', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Resend verification email',
      description: 'Issues a new verification token and attempts to send a verification email.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the user.' }
        }
      },
      response: {
        200: {
          description: 'Resend operation result.',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' },
            delivery: { type: 'string' },
            verification_token: {
              type: 'string',
              description: 'Present only in non-production when AUTH_EXPOSE_VERIFICATION_TOKEN is true.'
            }
          }
        }
      }
    }
  }, async (request, reply) => {
    const id = parseUserObjectId(request.params.id)
    if (!id) return sendError(reply, 400, 'INVALID_USER_ID', 'Invalid user id')

    const user = await adminUserService.getRawUserById(id)
    if (!user) return sendError(reply, 404, 'USER_NOT_FOUND', 'User not found')

    if (user.email_verified) {
      return {
        success: true,
        message: 'User email is already verified',
        delivery: 'already_verified'
      }
    }

    const verification = await verificationService.issueToken(user)
    const response = {
      success: true,
      message: 'Verification email resend requested',
      delivery: verification.delivery
    }

    if (fastify.config.AUTH_EXPOSE_VERIFICATION_TOKEN && fastify.config.NODE_ENV !== 'production') {
      response.verification_token = verification.token
    }

    return reply.code(200).send(response)
  })
}

function parseObjectId (raw, reply, { statusCode = 400, code = 'INVALID_DEVICE_ID', message = 'Invalid device id' } = {}) {
  if (!ObjectId.isValid(raw)) {
    sendError(reply, statusCode, code, message)
    return null
  }
  return new ObjectId(raw)
}
 
const PAIRING_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function generatePairingCode () {
  let code = ''
  const bytes = crypto.randomBytes(8)
  for (let i = 0; i < 8; i++) {
    code += PAIRING_CODE_CHARS[bytes[i] % PAIRING_CODE_CHARS.length]
  }
  return code
}

async function generateUniquePairingCode (devicesCol, excludeId, maxAttempts = 20) {
  for (let i = 0; i < maxAttempts; i++) {
    const pairing_code = generatePairingCode()
    const exists = await devicesCol.findOne({
      pairing_code,
      ...(excludeId ? { _id: { $ne: excludeId } } : {})
    }, { projection: { _id: 1 } })
    if (!exists) return pairing_code
  }
  return null
}

module.exports = adminRoutes
