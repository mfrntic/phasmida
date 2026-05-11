'use strict'

const crypto = require('node:crypto')

const DEVICE_USERNAME_RE = /^[0-9a-f]{12}$/
const BACKEND_USERNAME = 'phasmida'
const PAIRING_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

async function internalRoutes (fastify) {
  const devices = () => fastify.mongo.db.collection('devices')
  const deviceApiKeys = () => fastify.mongo.db.collection('device_api_keys')

  fastify.addHook('preHandler', async (request, reply) => {
    if (!isInternalAddress(request.socket.remoteAddress)) {
      fastify.log.warn({
        route: request.routerPath,
        remoteAddress: request.socket.remoteAddress
      }, 'Rejected external access to /internal endpoint')
      return reply.code(403).send()
    }
  })

  fastify.post('/mqtt-auth/user', {
    schema: {
      hide: true,
      body: {
        type: 'object',
        required: ['username', 'password', 'clientid'],
        additionalProperties: false,
        properties: {
          username: { type: 'string', minLength: 1 },
          password: { type: 'string', minLength: 1 },
          clientid: { type: 'string', minLength: 1 }
        }
      }
    }
  }, async (request, reply) => {
    const { username, password } = request.body

    if (isBackendUsername(username)) {
      const ok = secureEqual(password, fastify.config.MQTT_BACKEND_PASSWORD)
      fastify.log.debug({ username, result: ok ? 'ok' : 'denied', reason: ok ? 'backend_password_match' : 'backend_password_mismatch' }, 'MQTT user auth')
      return reply.code(ok ? 200 : 403).send()
    }

    if (!DEVICE_USERNAME_RE.test(username)) {
      fastify.log.debug({ username, result: 'denied', reason: 'invalid_username_slug' }, 'MQTT user auth')
      return reply.code(403).send()
    }

    // Lookup by api_key (the credential), per PRD §3.4 - MAC is the binding,
    // not the lookup key. If the key is valid format but missing in DB,
    // auto-register the device on first seen.
    const device = await findOrAutoRegisterDevice({
      devices,
      deviceApiKeys,
      fastify,
      apiKey: password,
      username
    })

    if (!device) {
      fastify.log.debug({ username, result: 'denied', reason: 'api_key_not_found' }, 'MQTT user auth')
      return reply.code(403).send()
    }

    if (device.status !== 'active') {
      fastify.log.debug({ username, result: 'denied', reason: 'device_not_active' }, 'MQTT user auth')
      return reply.code(403).send()
    }

    if (device.mac_address === null || device.mac_address === undefined) {
      // First-time bind: atomically claim the MAC.
      const macToBind = slugToDisplayUpper(username)
      const firstBind = await devices().findOneAndUpdate(
        {
          api_key: password,
          $or: [{ mac_address: null }, { mac_address: { $exists: false } }]
        },
        { $set: { mac_address: macToBind, bound_at: new Date() } },
        { returnDocument: 'after' }
      )

      if (firstBind) {
        fastify.log.info({ username, device_id: device._id, mac: macToBind, result: 'ok', reason: 'mac_first_bind' }, 'MQTT user auth')
        return reply.code(200).send()
      }

      // Race: another connect bound the MAC first. Re-fetch and fall through to MAC match check.
      const refreshed = await devices().findOne({ _id: device._id })
      if (!refreshed || normalizeMacToSlug(refreshed.mac_address) !== username) {
        fastify.log.warn({ username, device_id: device._id, result: 'denied', reason: 'mac_mismatch_after_race' }, 'MQTT user auth')
        return reply.code(403).send()
      }

      fastify.log.debug({ username, device_id: device._id, result: 'ok', reason: 'mac_match_after_race' }, 'MQTT user auth')
      return reply.code(200).send()
    }

    if (normalizeMacToSlug(device.mac_address) !== username) {
      fastify.log.warn({ username, device_id: device._id, stored: device.mac_address, result: 'denied', reason: 'mac_mismatch' }, 'MQTT user auth')
      return reply.code(403).send()
    }

    fastify.log.debug({ username, device_id: device._id, result: 'ok', reason: 'mac_match' }, 'MQTT user auth')
    return reply.code(200).send()
  })

  fastify.post('/mqtt-auth/acl', {
    schema: {
      hide: true,
      body: {
        type: 'object',
        required: ['username', 'clientid', 'topic', 'acc'],
        additionalProperties: false,
        properties: {
          username: { type: 'string', minLength: 1 },
          clientid: { type: 'string', minLength: 1 },
          topic: { type: 'string', minLength: 1 },
          acc: { type: 'integer' }
        }
      }
    }
  }, async (request, reply) => {
    const { username, topic, acc } = request.body

    if (isBackendUsername(username)) {
      const allowed = isBackendTopicAllowed(topic, acc)
      fastify.log.debug({ username, result: allowed ? 'ok' : 'denied', reason: allowed ? 'backend_acl_allowed' : 'backend_acl_denied' }, 'MQTT acl auth')
      return reply.code(allowed ? 200 : 403).send()
    }

    if (!DEVICE_USERNAME_RE.test(username)) {
      fastify.log.debug({ username, result: 'denied', reason: 'invalid_username_slug' }, 'MQTT acl auth')
      return reply.code(403).send()
    }

    const allowed = isDeviceTopicAllowed(username, topic, acc)
    fastify.log.debug({ username, result: allowed ? 'ok' : 'denied', reason: allowed ? 'device_acl_allowed' : 'device_acl_denied' }, 'MQTT acl auth')
    return reply.code(allowed ? 200 : 403).send()
  })
}

async function findOrAutoRegisterDevice ({ devices, deviceApiKeys, fastify, apiKey, username }) {
  const existing = await devices().findOne({ api_key: apiKey })
  if (existing) return existing

  const keyEntry = await deviceApiKeys().findOne({ api_key: apiKey, status: 'active' })
  if (!keyEntry) {
    return null
  }

  const now = new Date()
  const macAddress = slugToDisplayUpper(username)

  // Anti-cloning: refuse to auto-register if this MAC is already bound to a different device.
  const macOwner = await devices().findOne({ mac_address: macAddress })
  if (macOwner) {
    fastify.log.warn({
      apiKeySuffix: apiKey.slice(-6),
      username,
      existingDeviceId: macOwner._id
    }, 'Auto-register denied: MAC already bound to another device')
    return null
  }

  for (let attempt = 0; attempt < 8; attempt++) {
    const pairingCode = generatePairingCode()
    try {
      const result = await devices().insertOne({
        api_key: apiKey,
        pairing_code: pairingCode,
        status: 'active',
        device_type: keyEntry.device_type || 'GAD-CLIMATE-01',
        key_type: keyEntry.key_type || 'bundled',
        mac_address: macAddress,
        bound_at: now,
        owner_id: null,
        claimed_at: null,
        label: keyEntry.label ?? null,
        notes: keyEntry.notes ?? 'Auto-registered on first MQTT auth',
        hide_inactive_units: true,
        created_at: now,
        last_seen_at: now
      })

      await deviceApiKeys().updateOne(
        { _id: keyEntry._id },
        {
          $set: {
            first_seen_at: keyEntry.first_seen_at || now,
            bound_mac_address: keyEntry.bound_mac_address || macAddress,
            last_bound_at: now,
            bound_device_id: result.insertedId
          }
        }
      )

      fastify.log.info({ apiKeySuffix: apiKey.slice(-6), username, deviceId: result.insertedId }, 'Auto-registered device on first MQTT auth')
      return await devices().findOne({ _id: result.insertedId })
    } catch (error) {
      if (error?.code !== 11000) throw error

      // If another request created this API key in parallel, reuse it.
      const raceWinner = await devices().findOne({ api_key: apiKey })
      if (raceWinner) return raceWinner
      // Otherwise retry pairing_code collision.
    }
  }

  return null
}

function generatePairingCode () {
  let value = ''
  for (let i = 0; i < 8; i++) {
    value += PAIRING_CODE_ALPHABET[crypto.randomInt(0, PAIRING_CODE_ALPHABET.length)]
  }
  return value
}

function slugToDisplayUpper (slug) {
  return slug.match(/.{1,2}/g).join(':').toUpperCase()
}

function normalizeMacToSlug (mac) {
  if (typeof mac !== 'string') return null
  return mac.replace(/:/g, '').toLowerCase()
}

function secureEqual (left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false
  const leftBuf = Buffer.from(left)
  const rightBuf = Buffer.from(right)
  if (leftBuf.length !== rightBuf.length) return false
  return crypto.timingSafeEqual(leftBuf, rightBuf)
}

function isBackendUsername (username) {
  return username === BACKEND_USERNAME
}

function isBackendTopicAllowed (topic, acc) {
  const parts = parseTopic(topic)
  if (!parts || parts.prefix !== 'phasmida') return false

  const action = Number(acc)
  if (action === 1 || action === 4) {
    // acc=1: read, acc=4: subscribe (mosquitto-go-auth v2)
    return ['telemetry', 'status', 'events', 'cmd/ack'].includes(parts.tail)
  }
  if (action === 2) {
    return ['status', 'cmd'].includes(parts.tail)
  }

  return false
}

function isDeviceTopicAllowed (username, topic, acc) {
  const parts = parseTopic(topic)
  if (!parts || parts.prefix !== 'phasmida' || parts.slug !== username) return false

  const action = Number(acc)
  if (action === 1 || action === 4) {
    // acc=1: read, acc=4: subscribe (mosquitto-go-auth v2)
    return parts.tail === 'cmd'
  }
  if (action === 2) {
    return ['telemetry', 'status', 'events', 'cmd/ack'].includes(parts.tail)
  }

  return false
}

function parseTopic (topic) {
  if (typeof topic !== 'string') return null
  const segments = topic.split('/')
  if (segments.length < 3) return null

  const prefix = segments[0]
  const slug = segments[1]
  const tail = segments.slice(2).join('/')

  if (!prefix || !slug || !tail) return null
  return { prefix, slug, tail }
}

function isInternalAddress (address) {
  if (!address || typeof address !== 'string') return false

  let value = address
  const normalized = value.toLowerCase()
  if (value.startsWith('::ffff:')) {
    value = value.slice(7)
  }

  if (value === '127.0.0.1' || value === '::1') return true

  // Allow RFC4193 ULA (fc00::/7), commonly used by container networks.
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true

  if (/^10\./.test(value)) return true
  if (/^192\.168\./.test(value)) return true

  const match172 = value.match(/^172\.(\d{1,3})\./)
  if (match172) {
    const octet = Number(match172[1])
    if (octet >= 16 && octet <= 31) return true
  }

  return false
}

module.exports = internalRoutes
