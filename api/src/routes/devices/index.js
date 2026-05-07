'use strict'

const { ObjectId } = require('mongodb')
const { sendError } = require('../../utils/http-errors')
const { deviceClaimResponse, deviceListItem } = require('../../schemas/device')

async function deviceRoutes (fastify) {
  const col = () => fastify.mongo.db.collection('devices')
  const alertService = fastify.alertService

  // POST /devices/claim — claim a device by pairing_code
  fastify.post('/claim', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Claim a device using a pairing code',
      description: 'Atomically assigns ownership of an unclaimed, active device to the authenticated user. The pairing code is an 8-character alphanumeric string printed on the device or included in the packaging.',
      security: [{ bearerUserAuth: [] }],
      body: {
        type: 'object',
        required: ['pairing_code'],
        additionalProperties: false,
        properties: {
          pairing_code: { type: 'string', minLength: 8, maxLength: 8, pattern: '^[A-Z2-9]{8}$', example: 'AB3DEFGH', description: '8-character uppercase alphanumeric pairing code from the device.' }
        }
      },
      response: {
        200: {
          description: 'Device successfully claimed.',
          ...deviceClaimResponse
        }
      }
    }
  }, async (request, reply) => {
    const { pairing_code } = request.body
    const now = new Date()
    const owner_id = request.authUser._id

    // Atomic claim: only succeeds if device is active and unclaimed
    const claimed = await col().findOneAndUpdate(
      { pairing_code, owner_id: null, status: 'active' },
      { $set: { owner_id, claimed_at: now } },
      { returnDocument: 'after' }
    )

    if (claimed) {
      return {
        id: claimed._id,
        device_type: claimed.device_type,
        key_type: claimed.key_type,
        label: claimed.label,
        hide_inactive_units: claimed.hide_inactive_units ?? false,
        claimed_at: now
      }
    }

    // Determine why the claim failed
    const existing = await col().findOne({ pairing_code })
    if (!existing) {
      return sendError(reply, 404, 'PAIRING_CODE_NOT_FOUND', 'Pairing code not found')
    }
    if (existing.status !== 'active') {
      return sendError(reply, 400, 'DEVICE_REVOKED', 'Device is revoked and cannot be claimed')
    }

    // Idempotent claim for the same account to avoid false 409 responses.
    if (existing.owner_id && existing.owner_id.toString() === owner_id.toString()) {
      let owned = existing
      if (!owned.claimed_at) {
        const refreshed = await col().findOneAndUpdate(
          { _id: existing._id, owner_id },
          { $set: { claimed_at: now } },
          { returnDocument: 'after' }
        )
        if (refreshed) owned = refreshed
      }

      return {
        id: owned._id,
        device_type: owned.device_type,
        key_type: owned.key_type,
        label: owned.label,
        hide_inactive_units: owned.hide_inactive_units ?? false,
        claimed_at: owned.claimed_at ?? now
      }
    }

    return sendError(reply, 409, 'DEVICE_ALREADY_CLAIMED', 'Device is already claimed by another account')
  })

  // GET /devices — list all devices owned by the authenticated user
  fastify.get('/', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'List your claimed devices',
      description: 'Returns all devices currently owned by the authenticated user, ordered by claim date descending. The full API key is included so the user can configure their device firmware.',
      security: [{ bearerUserAuth: [] }],
      response: {
        200: {
          description: 'List of claimed devices.',
          type: 'array',
          items: deviceListItem
        }
      }
    }
  }, async (request, reply) => {
    const owner_id = request.authUser._id

    const docs = await col().find({ owner_id }).sort({ claimed_at: -1 }).toArray()

    return docs.map(d => ({
      id: d._id,
      api_key: d.api_key,
      pairing_code: d.pairing_code,
      device_type: d.device_type,
      key_type: d.key_type,
      status: d.status,
      mac_address: d.mac_address,
      bound_at: d.bound_at,
      biosystem_id: d.biosystem_id ?? null,
      label: d.label,
      notes: d.notes,
      hide_inactive_units: d.hide_inactive_units ?? false,
      claimed_at: d.claimed_at,
      last_seen_at: d.last_seen_at,
      created_at: d.created_at
    }))
  })

  // PATCH /devices/:id — update owner device UI settings
  fastify.patch('/:id', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Update device settings',
      description: 'Updates owner-controlled device settings for the authenticated user. Only the owner of the device can update these settings.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the device.' }
        }
      },
      body: {
        type: 'object',
        minProperties: 1,
        anyOf: [
          { required: ['hide_inactive_units'] },
          { required: ['label'] }
        ],
        additionalProperties: false,
        properties: {
          hide_inactive_units: { type: 'boolean', description: 'Hide inactive probe units in UI for this device.' },
          label: {
            type: ['string', 'null'],
            maxLength: 120,
            description: 'Optional device label shown in portal UI. Send null to clear.'
          }
        }
      },
      response: {
        200: {
          description: 'Updated device settings.',
          type: 'object',
          properties: {
            id: { type: 'string' },
            hide_inactive_units: { type: 'boolean' },
            label: { type: 'string', nullable: true }
          }
        }
      }
    }
  }, async (request, reply) => {
    const raw = request.params.id
    if (!ObjectId.isValid(raw)) {
      return sendError(reply, 400, 'INVALID_DEVICE_ID', 'Invalid device id')
    }

    const _id = new ObjectId(raw)
    const owner_id = request.authUser._id
    const updates = {}
    if (Object.prototype.hasOwnProperty.call(request.body, 'hide_inactive_units')) {
      updates.hide_inactive_units = request.body.hide_inactive_units === true
    }
    if (Object.prototype.hasOwnProperty.call(request.body, 'label')) {
      const rawLabel = request.body.label
      if (typeof rawLabel === 'string') {
        const trimmed = rawLabel.trim()
        updates.label = trimmed.length > 0 ? trimmed : null
      } else {
        updates.label = null
      }
    }

    const result = await col().findOneAndUpdate(
      { _id, owner_id },
      { $set: updates },
      { returnDocument: 'after' }
    )

    if (!result) {
      return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found or not owned by you')
    }

    return {
      id: result._id,
      hide_inactive_units: result.hide_inactive_units ?? false,
      label: result.label ?? null
    }
  })

  // DELETE /devices/:id — unclaim a device (owner only)
  fastify.delete('/:id', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Release ownership of a device',
      description: 'Removes the authenticated user\'s ownership from the specified device. The device returns to an unclaimed state and can be claimed by another user. Only the current owner can perform this action.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the device.' }
        }
      },
      response: {
        204: { description: 'Device ownership released. No content returned.' }
      }
    }
  }, async (request, reply) => {
    const raw = request.params.id
    if (!ObjectId.isValid(raw)) {
      return sendError(reply, 400, 'INVALID_DEVICE_ID', 'Invalid device id')
    }
    const _id = new ObjectId(raw)
    const owner_id = request.authUser._id

    const result = await col().findOneAndUpdate(
      { _id, owner_id },
      { $set: { owner_id: null, biosystem_id: null, claimed_at: null } },
      { returnDocument: 'after' }
    )

    if (!result) {
      return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found or not owned by you')
    }

    if (alertService) {
      await alertService.removeManagedTargetRulesForDevice(_id, owner_id)
    }

    reply.code(204).send()
  })

  // DELETE /devices/:id/mac — unbind device (owner clears MAC + bound_at)
  fastify.delete('/:id/mac', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Unbind device hardware',
      description: 'Clears the MAC address and hardware binding for the specified device. The device will need to re-bind on next firmware connection. Only the current owner can perform this action.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the device.' }
        }
      },
      response: {
        204: { description: 'Device hardware binding cleared. No content returned.' }
      }
    }
  }, async (request, reply) => {
    const raw = request.params.id
    if (!ObjectId.isValid(raw)) {
      return sendError(reply, 400, 'INVALID_DEVICE_ID', 'Invalid device id')
    }
    const _id = new ObjectId(raw)
    const owner_id = request.authUser._id

    const result = await col().findOneAndUpdate(
      { _id, owner_id },
      { $set: { mac_address: null, bound_at: null } },
      { returnDocument: 'after' }
    )

    if (!result) {
      return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found or not owned by you')
    }

    reply.code(204).send()
  })

  // Register telemetry routes as sub-plugin under /:id/telemetry/*
  await fastify.register(require('./telemetry'), { prefix: '/:id/telemetry' })
}

module.exports = deviceRoutes
