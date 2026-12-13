'use strict'

const crypto = require('node:crypto')
const bcrypt = require('bcryptjs')
const { ObjectId } = require('mongodb')
const { sendError } = require('../../utils/http-errors')
const { deviceProvisionResponse, deviceAdminFullView, cameraAdminListResponse, cameraAdminResponse } = require('../../schemas/device')
const { adminUserDetail, adminUserListResponse } = require('../../schemas/user')
const { buildAdminUserService, parseUserObjectId } = require('../../services/admin-user-service')
const { buildAuthService } = require('../../services/auth-service')
const { buildEmailVerificationService } = require('../../services/email-verification-service')
const { buildApiKeyService } = require('../../services/api-key-service')
const { getMaxApiKeys } = require('../../services/plan-catalog')
const { compileFixedScene } = require('../../services/scenes/compiler')

async function adminRoutes (fastify) {
  const devices = () => fastify.mongo.db.collection('devices')
  const apiKeys = () => fastify.mongo.db.collection('api_keys')
  const deviceStatus = () => fastify.mongo.db.collection('device_status')
  const users = () => fastify.mongo.db.collection('users')
  const scenes = () => fastify.mongo.db.collection('scenes')
  const adminGuard = [fastify.verifyUserJwt, fastify.requireRole('admin')]
  const authService = buildAuthService(fastify)
  const verificationService = buildEmailVerificationService(fastify, authService)
  const adminUserService = buildAdminUserService(fastify)
  const apiKeyService = buildApiKeyService(fastify)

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

  function serializeCamera (device) {
    const camera = device?.capabilities?.camera || {}
    return {
      id: String(device._id),
      slug: camera.slug || null,
      name: camera.name || device.label || 'Camera',
      mac: camera.mac || normalizeCameraMac(device.mac_address),
      status: camera.status || 'offline',
      pairingCode: camera.pairing_code || device.pairing_code || null,
      ownerId: device.owner_id ? String(device.owner_id) : null,
      claimedAt: device.claimed_at || null,
      createdAt: camera.created_at || device.created_at || null,
      updatedAt: camera.updated_at || device.last_seen_at || device.created_at || null
    }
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
    const { doc: keyDoc, plain_api_key } = await apiKeyService.createKey({
      user: null,
      label,
      deviceType: device_type,
      notes,
      createdBy: 'admin',
      ownerUserId: null,
      actorUserId: request.authUser._id,
      bypassQuota: true
    })
    const api_key = plain_api_key
    const pairing_code = generatePairingCode()
    const now = new Date()

    const doc = {
      api_key_id: keyDoc._id,
      pairing_code,
      status: 'active',
      device_type,
      key_type,
      hide_inactive_units: true,
      capabilities: {
        lighting: {
          rgbStatus: 'unknown',
          brightnessMultiplier: 1,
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

    let result
    try {
      result = await devices().insertOne(doc)
    } catch (err) {
      // Best-effort compensation so failed provisioning does not leave an orphan key.
      await fastify.mongo.db.collection('api_keys').deleteOne({ _id: keyDoc._id })
      throw err
    }

    await fastify.mongo.db.collection('api_keys').updateOne(
      { _id: keyDoc._id },
      { $set: { bound_device_id: result.insertedId } }
    )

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

    const keyRows = await apiKeys().find(
      { bound_device_id: { $in: docs.map((doc) => doc._id) } },
      { projection: { api_key: 1, bound_device_id: 1 } }
    ).toArray()
    const keyMap = new Map(keyRows.map((row) => [String(row.bound_device_id), row.api_key || null]))

    const statusRows = await deviceStatus().find(
      { device_id: { $in: docs.map((doc) => doc._id) } },
      { projection: { device_id: 1, fw_target: 1, hardware_type: 1 } }
    ).toArray()
    const statusMap = new Map(statusRows.map((row) => [String(row.device_id), row]))

    return docs.map(d => ({
      id: d._id,
      api_key: keyMap.get(String(d._id)) || null,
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
      last_seen_at: d.last_seen_at,
      fw_target: statusMap.get(String(d._id))?.fw_target || null,
      hardware_type: statusMap.get(String(d._id))?.hardware_type || null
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
                  updatedAt: { type: 'string', format: 'date-time' },
                  previewVersion: { type: 'integer', nullable: true },
                  preview: {
                    type: 'array',
                    description: 'Compiled schedule points (active version, else latest) for list previews.',
                    items: {
                      type: 'object',
                      properties: {
                        minute: { type: 'integer' },
                        order: { type: 'integer', description: 'Position of the point in the YAML schedule (1-based)' },
                        color: { type: 'string' },
                        brightness: { type: 'integer', description: '0..100' }
                      }
                    }
                  }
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

    const previews = await loadScenePreviews(docs)

    return {
      data: docs.map((doc) => ({ ...serializeScene(doc), ...previews.get(String(doc._id)) })),
      total: docs.length
    }
  })

  // Compiles the active (else latest) version of each scene into lightweight
  // schedule points so the admin list can render previews without extra requests.
  async function loadScenePreviews (sceneDocs) {
    const result = new Map()
    if (sceneDocs.length === 0) return result

    const versions = await fastify.mongo.db.collection('scene_versions')
      .find(
        { sceneId: { $in: sceneDocs.map((doc) => doc._id) } },
        { projection: { sceneId: 1, version: 1, yamlSource: 1 } }
      )
      .toArray()

    const bySceneId = new Map()
    for (const v of versions) {
      const key = String(v.sceneId)
      if (!bySceneId.has(key)) bySceneId.set(key, [])
      bySceneId.get(key).push(v)
    }

    const today = new Date().toISOString().slice(0, 10)
    for (const doc of sceneDocs) {
      const key = String(doc._id)
      const list = bySceneId.get(key) || []
      const chosen = list.find((v) => v.version === doc.activeVersion) ||
        list.reduce((best, v) => (!best || v.version > best.version ? v : best), null)
      if (!chosen?.yamlSource) {
        result.set(key, { previewVersion: null, preview: [] })
        continue
      }
      try {
        const plan = compileFixedScene({ yamlSource: chosen.yamlSource, sceneId: doc._id, sceneVersion: chosen.version, effectiveDate: today })
        result.set(key, {
          previewVersion: chosen.version,
          preview: plan.resolvedEvents.map((event) => ({
            minute: event.resolvedMinute,
            order: Number.parseInt(String(event.eventId).replace('evt_', ''), 10),
            color: event.set.color,
            brightness: Math.round((event.set.brightness * 100) / 255)
          }))
        })
      } catch {
        result.set(key, { previewVersion: chosen.version, preview: [] })
      }
    }
    return result
  }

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

    const keyRow = await apiKeys().findOne(
      { bound_device_id: d._id },
      { projection: { api_key: 1 } }
    )
    const statusRow = await deviceStatus().findOne({ device_id: d._id }, { projection: { fw_target: 1, hardware_type: 1 } })

    return {
      id: d._id,
      api_key: keyRow?.api_key || null,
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
      last_seen_at: d.last_seen_at,
      fw_target: statusRow?.fw_target || null,
      hardware_type: statusRow?.hardware_type || null
    }
  })

  // PATCH /admin/devices/:id/pairing-code
  fastify.patch('/devices/:id/pairing-code', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Reissue pairing code for a device',
      description: 'Generates and assigns a new 8-character pairing code for the selected device, e.g. when the code leaked before the hardware paired. Refused (409 DEVICE_ALREADY_PAIRED) once a MAC is bound: unbind it first.',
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

    const existing = await devices().findOne({ _id: id }, { projection: { _id: 1, mac_address: 1 } })
    if (!existing) return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found')
    // A paired device no longer needs its code: another board gets MAC_MISMATCH.
    if (existing.mac_address) {
      return sendError(reply, 409, 'DEVICE_ALREADY_PAIRED', 'The device is already paired; unbind its MAC first')
    }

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

  // PATCH /admin/devices/:id/unrevoke
  fastify.patch('/devices/:id/unrevoke', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Restore a revoked device',
      description: 'Sets device status back to `active` so it can authenticate and be claimed again.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        properties: { id: { type: 'string', description: 'MongoDB ObjectId of the device.' } }
      },
      response: {
        200: {
          description: 'Device restored to active status.',
          type: 'object',
          properties: {
            id: { type: 'string' },
            status: { type: 'string', example: 'active' }
          }
        }
      }
    }
  }, async (request, reply) => {
    const id = parseObjectId(request.params.id, reply)
    if (!id) return

    const result = await devices().findOneAndUpdate(
      { _id: id },
      { $set: { status: 'active' } },
      { returnDocument: 'after' }
    )

    if (!result) {
      return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found')
    }

    return { id: result._id, status: result.status }
  })

  // DELETE /admin/devices/:id
  fastify.delete('/devices/:id', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Delete a device permanently',
      description: 'Permanently deletes a device and related runtime/telemetry records. Device must be revoked first.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        properties: { id: { type: 'string', description: 'MongoDB ObjectId of the device.' } }
      },
      response: {
        200: {
          description: 'Device deleted permanently.',
          type: 'object',
          properties: {
            id: { type: 'string' },
            deleted: { type: 'boolean', example: true }
          }
        }
      }
    }
  }, async (request, reply) => {
    const id = parseObjectId(request.params.id, reply)
    if (!id) return

    const existing = await devices().findOne(
      { _id: id },
      { projection: { _id: 1, status: 1 } }
    )

    if (!existing) {
      return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found')
    }

    if (existing.status !== 'revoked') {
      return sendError(reply, 409, 'DEVICE_DELETE_REQUIRES_REVOKE', 'Device must be revoked before permanent deletion')
    }

    await Promise.all([
      apiKeys().deleteMany({ bound_device_id: id }),
      fastify.mongo.db.collection('device_status').deleteMany({ device_id: id }),
      fastify.mongo.db.collection('telemetry').deleteMany({ device_id: id }),
      fastify.mongo.db.collection('device_events').deleteMany({ device_id: id }),
      fastify.mongo.db.collection('command_log').deleteMany({ device_id: id }),
      fastify.mongo.db.collection('scene_runtime').deleteMany({ deviceId: id }),
      fastify.mongo.db.collection('scene_assignments').deleteMany({ deviceId: id }),
      fastify.mongo.db.collection('alerts').deleteMany({ deviceId: id }),
      fastify.mongo.db.collection('alert_rules').deleteMany({ deviceId: id })
    ])

    const deleted = await devices().deleteOne({ _id: id })
    if (!deleted.deletedCount) {
      return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found')
    }

    return { id: String(id), deleted: true }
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

  // POST /admin/cameras — provision camera capability on a device record
  fastify.post('/cameras', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Provision camera',
      description: 'Creates a camera-capable device and returns plaintext apiKey/pairingCode only once.',
      security: [{ bearerUserAuth: [] }],
      body: {
        type: 'object',
        required: ['name'],
        additionalProperties: false,
        properties: {
          name: { type: 'string', minLength: 1, maxLength: 120 }
        }
      },
      response: {
        201: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            name: { type: 'string' },
            status: { type: 'string' },
            slug: { type: ['string', 'null'] },
            mac: { type: ['string', 'null'] },
            pairingCode: { type: 'string' },
            apiKey: { type: 'string' }
          }
        }
      }
    }
  }, async (request, reply) => {
    const { name } = request.body
    const now = new Date()

    const { doc: keyDoc, plain_api_key } = await apiKeyService.createKey({
      user: null,
      label: name,
      deviceType: 'camera',
      notes: 'Camera provisioned by admin',
      createdBy: 'admin',
      ownerUserId: null,
      actorUserId: request.authUser._id,
      bypassQuota: true
    })

    const pairing_code = await generateUniquePairingCode(devices(), null)
    if (!pairing_code) {
      return sendError(reply, 500, 'PAIRING_CODE_GENERATION_FAILED', 'Unable to generate unique pairing code')
    }

    const cameraDevice = {
      pairing_code,
      status: 'active',
      device_type: 'camera',
      key_type: 'bundled',
      mac_address: null,
      bound_at: null,
      owner_id: null,
      claimed_at: null,
      label: name,
      notes: 'Camera provisioned by admin',
      hide_inactive_units: true,
      created_at: now,
      last_seen_at: null,
      biosystem_id: null,
      capabilities: {
        camera: {
          slug: null,
          mac: null,
          api_key_id: keyDoc._id,
          pairing_code,
          owner_id: null,
          claimed_at: null,
          status: 'unclaimed',
          name,
          created_at: now,
          updated_at: now
        },
        lighting: {
          rgbStatus: 'unknown',
          brightnessMultiplier: 1,
          verifiedAt: null,
          verifiedBy: null,
          verificationMethod: null,
          lastAttemptAt: null,
          lastSessionId: null
        }
      },
      api_key_id: keyDoc._id
    }

    let result
    try {
      result = await devices().insertOne(cameraDevice)
    } catch (err) {
      await fastify.mongo.db.collection('api_keys').deleteOne({ _id: keyDoc._id })
      throw err
    }

    await fastify.mongo.db.collection('api_keys').updateOne(
      { _id: keyDoc._id },
      { $set: { bound_device_id: result.insertedId } }
    )

    reply.code(201)
    return {
      id: String(result.insertedId),
      name,
      status: 'unclaimed',
      slug: null,
      mac: null,
      pairingCode: pairing_code,
      apiKey: plain_api_key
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
      devices().find({ 'capabilities.camera': { $exists: true } }).sort({ 'capabilities.camera.created_at': -1, created_at: -1 }).skip(skip).limit(limit).toArray(),
      devices().countDocuments({ 'capabilities.camera': { $exists: true } })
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
          ...cameraAdminResponse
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

    const cameraDevice = await devices().findOne({ _id: id, 'capabilities.camera': { $exists: true } })
    if (!cameraDevice) {
      return sendError(reply, 404, 'CAMERA_NOT_FOUND', 'Camera not found')
    }

    return serializeCamera(cameraDevice)
  })

  // PATCH /admin/cameras/:id — update camera metadata (name, etc.)
  fastify.patch('/cameras/:id', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Update camera metadata',
      description: 'Updates camera capability metadata (name, status, etc.) on a device. Camera is always part of its parent device; there is no separate linking in this model.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the device with camera capability.' }
        }
      },
      body: {
        type: 'object',
        additionalProperties: false,
        properties: {
          name: { type: ['string', 'null'], description: 'Camera display name.' },
          status: { type: ['string', 'null'], enum: ['unclaimed', 'offline', 'online', null], description: 'Camera status override (rare; normally automatic).' }
        }
      },
      response: {
        200: {
          description: 'Updated camera details.',
          ...cameraAdminResponse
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

    const cameraDevice = await devices().findOne({ _id: id, 'capabilities.camera': { $exists: true } })
    if (!cameraDevice) {
      return sendError(reply, 404, 'CAMERA_NOT_FOUND', 'Camera not found')
    }

    const now = new Date()
    const updateSet = { 'capabilities.camera.updated_at': now }

    if (request.body.name !== undefined) {
      updateSet['capabilities.camera.name'] = request.body.name || cameraDevice.capabilities?.camera?.name || 'Camera'
    }

    if (request.body.status !== undefined && request.body.status !== null) {
      updateSet['capabilities.camera.status'] = request.body.status
    }

    const updated = await devices().findOneAndUpdate(
      { _id: id },
      { $set: updateSet },
      { returnDocument: 'after' }
    )

    if (!updated) {
      return sendError(reply, 404, 'CAMERA_NOT_FOUND', 'Camera not found')
    }

    return serializeCamera(updated)
  })

  // DELETE /admin/cameras/:id — disable camera capability
  fastify.delete('/cameras/:id', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Disable camera capability on a device',
      description: 'Disables the camera capability on a device by clearing the camera object. The device record itself remains. To fully remove, use device unclaim endpoint.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the device with camera capability.' }
        }
      },
      response: {
        200: {
          description: 'Camera capability disabled.',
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

    const cameraDevice = await devices().findOne({ _id: id, 'capabilities.camera': { $exists: true } }, { projection: { _id: 1 } })
    if (!cameraDevice) {
      return sendError(reply, 404, 'CAMERA_NOT_FOUND', 'Camera not found')
    }

    await devices().updateOne({ _id: id }, { $unset: { 'capabilities.camera': '' } })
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

  // ---------------------------------------------------------------------------
  // /admin/api-keys — full registry: list, issue (for any user or system),
  // revoke. Plus /admin/users/:id/plan and /admin/users/:id/api-keys.
  // ---------------------------------------------------------------------------

  const adminApiKeyView = {
    type: 'object',
    properties: {
      id: { type: 'string' },
      api_key: { type: ['string', 'null'] },
      label: { type: ['string', 'null'] },
      status: { type: 'string' },
      device_type: { type: ['string', 'null'] },
      notes: { type: ['string', 'null'] },
      created_at: { type: ['string', 'null'], format: 'date-time' },
      revoked_at: { type: ['string', 'null'], format: 'date-time' },
      bound_device_id: { type: ['string', 'null'] },
      bound_device_label: { type: ['string', 'null'] },
      bound_device_status: { type: ['string', 'null'] },
      bound_device_type: { type: ['string', 'null'] },
      bound_fw_target: { type: ['string', 'null'] },
      bound_hardware_type: { type: ['string', 'null'] },
      pairing_code: { type: ['string', 'null'] },
      bound_mac_address: { type: ['string', 'null'] },
      enrolled_at: { type: ['string', 'null'], format: 'date-time' },
      last_seen_at: { type: ['string', 'null'], format: 'date-time' },
      owner_user_id: { type: ['string', 'null'] },
      owner_email: { type: ['string', 'null'] },
      created_by: { type: 'string' },
      revoked_by: { type: ['string', 'null'] }
    }
  }

  fastify.get('/api-keys', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'List all API keys',
      security: [{ bearerUserAuth: [] }],
      querystring: {
        type: 'object',
        additionalProperties: false,
        properties: {
          q: { type: 'string', minLength: 1, maxLength: 120 },
          status: { type: 'string', enum: ['active', 'revoked'] },
          owner_user_id: { type: 'string' },
          created_by: { type: 'string', enum: ['user', 'admin', 'system'] },
          limit: { type: 'integer', minimum: 1, maximum: 200, default: 25 },
          offset: { type: 'integer', minimum: 0, default: 0 }
        }
      },
      response: {
        200: {
          type: 'object',
          properties: {
            items: { type: 'array', items: adminApiKeyView },
            total: { type: 'integer' },
            limit: { type: 'integer' },
            offset: { type: 'integer' }
          }
        }
      }
    }
  }, async (request) => {
    return apiKeyService.listAdmin({
      q: request.query.q,
      status: request.query.status,
      ownerUserId: request.query.owner_user_id,
      createdBy: request.query.created_by,
      limit: request.query.limit ?? 25,
      offset: request.query.offset ?? 0
    })
  })

  fastify.post('/api-keys', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Issue a new API key (admin)',
      security: [{ bearerUserAuth: [] }],
      body: {
        type: 'object',
        required: ['label'],
        additionalProperties: false,
        properties: {
          label: { type: 'string', minLength: 1, maxLength: 120 },
          owner_user_id: { type: ['string', 'null'] },
          device_type: { type: ['string', 'null'], maxLength: 64 },
          notes: { type: ['string', 'null'], maxLength: 500 },
          bypass_quota: { type: 'boolean', default: false }
        }
      },
      response: {
        201: {
          type: 'object',
          properties: {
            api_key: { type: 'string' },
            key: adminApiKeyView
          }
        }
      }
    }
  }, async (request, reply) => {
    const ownerUserId = request.body.owner_user_id
      ? parseUserObjectId(request.body.owner_user_id)
      : null
    if (request.body.owner_user_id && !ownerUserId) {
      return sendError(reply, 400, 'INVALID_USER_ID', 'Invalid owner_user_id')
    }

    let ownerDoc = null
    if (ownerUserId) {
      ownerDoc = await users().findOne({ _id: ownerUserId })
      if (!ownerDoc) {
        return sendError(reply, 404, 'USER_NOT_FOUND', 'Owner user not found')
      }
    }

    try {
      const { doc, plain_api_key } = await apiKeyService.createKey({
        user: ownerDoc,
        label: request.body.label,
        deviceType: request.body.device_type ?? null,
        notes: request.body.notes ?? null,
        createdBy: ownerUserId ? 'admin' : 'system',
        ownerUserId,
        actorUserId: request.authUser._id,
        bypassQuota: Boolean(request.body.bypass_quota)
      })
      const withDevice = await apiKeyService.ensureDeviceForKey(doc)
      reply.code(201)
      return {
        api_key: plain_api_key,
        key: apiKeyService.toAdminView(withDevice || doc, ownerDoc)
      }
    } catch (err) {
      if (err.code === 'API_KEY_LIMIT_REACHED') {
        return reply.code(403).send({
          error: {
            code: 'API_KEY_LIMIT_REACHED',
            message: "Owner's API key limit reached",
            details: err.details
          }
        })
      }
      throw err
    }
  })

  fastify.post('/api-keys/:id/revoke', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Revoke any API key (admin)',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'string' } }
      },
      response: { 200: adminApiKeyView }
    }
  }, async (request, reply) => {
    const apiKeyDoc = await apiKeyService.getByIdAdmin(request.params.id)
    if (!apiKeyDoc) {
      return sendError(reply, 404, 'API_KEY_NOT_FOUND', 'API key not found')
    }
    const updated = await apiKeyService.revokeKey({
      apiKeyDoc,
      actorUserId: request.authUser._id
    })
    let owner = null
    if (updated.owner_user_id) {
      owner = await users().findOne({ _id: updated.owner_user_id }, { projection: { email: 1 } })
    }
    return apiKeyService.toAdminView(updated, owner)
  })

  fastify.post('/api-keys/:id/pairing-code', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Get the pairing code of any API key (admin)',
      description: 'Creates the device record of an active key if it has none yet (keys issued before pairing codes came with keys) and returns the key with its pairing code. Idempotent.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'string' } }
      },
      response: { 200: adminApiKeyView }
    }
  }, async (request, reply) => {
    const apiKeyDoc = await apiKeyService.getByIdAdmin(request.params.id)
    if (!apiKeyDoc) {
      return sendError(reply, 404, 'API_KEY_NOT_FOUND', 'API key not found')
    }
    if (apiKeyDoc.status !== 'active') {
      return sendError(reply, 409, 'API_KEY_NOT_ACTIVE', 'Revoked keys have no pairing code')
    }
    const withDevice = await apiKeyService.ensureDeviceForKey(apiKeyDoc)
    let owner = null
    if (withDevice.owner_user_id) {
      owner = await users().findOne({ _id: withDevice.owner_user_id }, { projection: { email: 1 } })
    }
    return apiKeyService.toAdminView(withDevice, owner)
  })

  fastify.delete('/api-keys/:id', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'Delete any API key (admin)',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'string' } }
      },
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' }
          }
        }
      }
    }
  }, async (request, reply) => {
    const deleted = await apiKeyService.deleteKeyByIdAdmin(request.params.id)
    if (!deleted) {
      return sendError(reply, 404, 'API_KEY_NOT_FOUND', 'API key not found')
    }
    return { success: true }
  })

  fastify.get('/users/:id/api-keys', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: 'List API keys for a specific user',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'string' } }
      },
      response: {
        200: {
          type: 'object',
          properties: {
            items: { type: 'array', items: adminApiKeyView }
          }
        }
      }
    }
  }, async (request, reply) => {
    const id = parseUserObjectId(request.params.id)
    if (!id) return sendError(reply, 400, 'INVALID_USER_ID', 'Invalid user id')
    const items = await apiKeyService.listForUserAdmin(id)
    return { items }
  })

  // Phasmida is free; the only per-user knob is the fair-use API key limit.
  fastify.patch('/users/:id/limits', {
    preHandler: adminGuard,
    schema: {
      tags: ['Admin'],
      summary: "Change a user's fair-use limits",
      description: 'Set `api_keys_quota_override` to raise or lower the active API key limit for one user; null restores the default.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'string' } }
      },
      body: {
        type: 'object',
        required: ['api_keys_quota_override'],
        additionalProperties: false,
        properties: {
          api_keys_quota_override: { type: ['integer', 'null'], minimum: 0, maximum: 1000 }
        }
      },
      response: {
        200: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            email: { type: 'string' },
            api_keys_quota_override: { type: ['integer', 'null'] },
            api_keys_limit: { type: 'integer' }
          }
        }
      }
    }
  }, async (request, reply) => {
    const id = parseUserObjectId(request.params.id)
    if (!id) return sendError(reply, 400, 'INVALID_USER_ID', 'Invalid user id')

    const result = await users().findOneAndUpdate(
      { _id: id },
      { $set: { api_keys_quota_override: request.body.api_keys_quota_override, updated_at: new Date() } },
      { returnDocument: 'after' }
    )
    const updated = (result && result.value) || result
    if (!updated) return sendError(reply, 404, 'USER_NOT_FOUND', 'User not found')

    return {
      id: String(updated._id),
      email: updated.email,
      api_keys_quota_override: updated.api_keys_quota_override ?? null,
      api_keys_limit: getMaxApiKeys(updated)
    }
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
