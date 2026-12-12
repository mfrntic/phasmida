'use strict'

const { sendError } = require('../../utils/http-errors')
const { slugToDisplayUpper } = require('../../services/device-bootstrap')

const PAIRING_CODE_RE = /^[A-Z2-9]{8}$/

function normalizeMacToSlug (value) {
  if (typeof value !== 'string') return null
  const hex = value.replace(/[^a-fA-F0-9]/g, '').toLowerCase()
  return hex.length === 12 ? hex : null
}

/**
 * Device enrollment: the firmware gets its API key at runtime instead of
 * having it compiled in, so one image per fwTarget fits every device (OTA).
 *
 * The user types the device's pairing code into the Wi-Fi captive portal; the
 * device calls this endpoint over HTTPS with its MAC and stores the returned
 * key in NVS. The MAC is bound on first enrollment (same rule as the first
 * MQTT connect), so afterwards the code only works for that same MAC — which
 * is what a factory reset needs. An admin can reissue the pairing code to
 * invalidate a leaked one.
 */
async function deviceEnrollRoutes (fastify) {
  const db = fastify.mongo.db
  const devices = () => db.collection('devices')
  const apiKeys = () => db.collection('api_keys')

  fastify.post('/enroll', {
    config: {
      rateLimit: {
        max: fastify.config.DEVICE_ENROLL_RATE_LIMIT_MAX,
        timeWindow: fastify.config.DEVICE_ENROLL_RATE_LIMIT_WINDOW_MS
      }
    },
    schema: {
      tags: ['Devices'],
      summary: 'Enroll a device with its pairing code',
      description: 'Called by the firmware, not by users. Exchanges the device pairing code (typed into the Wi-Fi setup portal) plus the device MAC for the device API key, which the firmware keeps in NVS and uses as MQTT password. Binds the MAC on first use; afterwards only the same MAC can enroll with this code (re-enroll after factory reset returns the same key). Rate-limited per IP.',
      body: {
        type: 'object',
        required: ['mac', 'pairingCode'],
        additionalProperties: false,
        properties: {
          mac: { type: 'string', minLength: 12, maxLength: 17, description: 'Device MAC, `aabbccddeeff` or `AA:BB:CC:DD:EE:FF`.' },
          pairingCode: { type: 'string', minLength: 8, maxLength: 8, description: '8-character pairing code of the device.' },
          fwTarget: { type: 'string', maxLength: 32, description: 'Firmware target, informational.' },
          fwVersion: { type: 'string', maxLength: 32, description: 'Firmware version, informational.' }
        }
      },
      response: {
        200: {
          type: 'object',
          properties: {
            deviceId: { type: 'string' },
            apiKey: { type: 'string', description: 'Device API key; use as MQTT password with the MAC slug as username.' },
            mqttUsername: { type: 'string' },
            boundNow: { type: 'boolean', description: 'True when this call bound the MAC.' }
          }
        }
      }
    }
  }, async (request, reply) => {
    const slug = normalizeMacToSlug(request.body.mac)
    if (!slug) return sendError(reply, 400, 'INVALID_MAC', 'mac must be 12 hex digits')
    const pairingCode = String(request.body.pairingCode).trim().toUpperCase()
    if (!PAIRING_CODE_RE.test(pairingCode)) {
      return sendError(reply, 400, 'INVALID_PAIRING_CODE', 'pairingCode must be 8 characters (A-Z without I and O, 2-9)')
    }

    const device = await devices().findOne({
      $or: [{ pairing_code: pairingCode }, { 'capabilities.camera.pairing_code': pairingCode }]
    })
    if (!device) {
      request.log.info({ slug, reason: 'pairing_code_not_found' }, 'device enroll denied')
      return sendError(reply, 404, 'PAIRING_CODE_NOT_FOUND', 'Pairing code not found')
    }
    if (device.status !== 'active') {
      return sendError(reply, 403, 'DEVICE_NOT_ACTIVE', 'This device key is revoked')
    }

    const apiKeyId = device.api_key_id || device.capabilities?.camera?.api_key_id || null
    const keyDoc = apiKeyId ? await apiKeys().findOne({ _id: apiKeyId, status: 'active' }) : null
    if (!keyDoc?.api_key) {
      return sendError(reply, 409, 'NO_ACTIVE_API_KEY', 'The device has no active API key')
    }

    const boundSlug = normalizeMacToSlug(device.mac_address)
    let boundNow = false
    if (boundSlug && boundSlug !== slug) {
      request.log.warn({ slug, device_id: device._id, reason: 'mac_mismatch' }, 'device enroll denied')
      if (fastify.alertService && device.owner_id) {
        await fastify.alertService.raise('pairing-rejected', {
          userId: device.owner_id,
          deviceId: device._id,
          dedupeKey: `pairing-rejected:${device._id}`
        })
      }
      return sendError(reply, 409, 'MAC_MISMATCH', 'This pairing code belongs to another device. If the hardware was replaced, reset the hardware binding in the portal first.')
    }
    if (!boundSlug) {
      const other = await devices().findOne({ mac_address: slugToDisplayUpper(slug), _id: { $ne: device._id } }, { projection: { _id: 1 } })
      if (other) {
        return sendError(reply, 409, 'MAC_IN_USE', 'This hardware is already bound to another device record')
      }
      try {
        const res = await devices().updateOne(
          { _id: device._id, $or: [{ mac_address: null }, { mac_address: { $exists: false } }] },
          { $set: { mac_address: slugToDisplayUpper(slug), bound_at: new Date() } }
        )
        boundNow = res.modifiedCount === 1
      } catch (err) {
        if (err?.code === 11000) return sendError(reply, 409, 'MAC_IN_USE', 'This hardware is already bound to another device record')
        throw err
      }
      if (!boundNow) {
        // Lost a race with another bind (e.g. the first MQTT connect): re-check.
        const fresh = await devices().findOne({ _id: device._id }, { projection: { mac_address: 1 } })
        if (normalizeMacToSlug(fresh?.mac_address) !== slug) {
          return sendError(reply, 409, 'MAC_MISMATCH', 'This pairing code belongs to another device')
        }
      }
    }

    const now = new Date()
    const fwTarget = typeof request.body.fwTarget === 'string' ? request.body.fwTarget.slice(0, 32) : null
    const fwVersion = typeof request.body.fwVersion === 'string' ? request.body.fwVersion.slice(0, 32) : null
    await devices().updateOne(
      { _id: device._id },
      { $set: { enrolled_at: now, last_enroll: { at: now, ip: request.ip, fw_target: fwTarget, fw_version: fwVersion } }, $inc: { enroll_count: 1 } }
    )
    await db.collection('api_key_audit_log').insertOne({
      api_key_id: keyDoc._id,
      action: 'enrolled',
      device_id: device._id,
      mac_slug: slug,
      ip: request.ip,
      at: now,
      actor_user_id: null
    })
    request.log.info({ device_id: device._id, slug, boundNow }, 'device enrolled')
    if (boundNow && fastify.alertService && device.owner_id) {
      await fastify.alertService.raise('device-paired', { userId: device.owner_id, deviceId: device._id, now })
    }

    return { deviceId: String(device._id), apiKey: keyDoc.api_key, mqttUsername: slug, boundNow }
  })
}

module.exports = deviceEnrollRoutes
