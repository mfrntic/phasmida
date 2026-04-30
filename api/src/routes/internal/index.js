'use strict'

const crypto = require('node:crypto')

const DEVICE_USERNAME_RE = /^[0-9a-f]{12}$/
const BACKEND_USERNAME = 'phasmida'

async function internalRoutes (fastify) {
  const devices = () => fastify.mongo.db.collection('devices')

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

    const device = await devices().findOne({
      $or: [
        { mac_address: username },
        { mac_address: slugToDisplayUpper(username) },
        { mac_address: slugToDisplayLower(username) }
      ]
    })

    if (!device) {
      fastify.log.debug({ username, result: 'denied', reason: 'device_not_found' }, 'MQTT user auth')
      return reply.code(403).send()
    }

    if (device.status !== 'active') {
      fastify.log.debug({ username, result: 'denied', reason: 'device_not_active' }, 'MQTT user auth')
      return reply.code(403).send()
    }

    if (!secureEqual(password, device.api_key)) {
      fastify.log.debug({ username, result: 'denied', reason: 'api_key_mismatch' }, 'MQTT user auth')
      return reply.code(403).send()
    }

    fastify.log.debug({ username, result: 'ok', reason: 'device_active_and_key_match' }, 'MQTT user auth')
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

function slugToDisplayUpper (slug) {
  return slug.match(/.{1,2}/g).join(':').toUpperCase()
}

function slugToDisplayLower (slug) {
  return slug.match(/.{1,2}/g).join(':').toLowerCase()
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
