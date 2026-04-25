'use strict'

const crypto = require('node:crypto')
const fp = require('fastify-plugin')

const MAC_RE = /^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/

async function deviceAuthPlugin (fastify) {
  fastify.decorate('verifyDeviceKey', async function (request, reply) {
    const authHeader = request.headers['authorization']

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return reply.code(401).send({ error: 'Missing or invalid Authorization header' })
    }

    const apiKey = authHeader.slice(7)

    if (!apiKey) {
      return reply.code(401).send({ error: 'Missing or invalid Authorization header' })
    }

    const device = await fastify.mongo.db.collection('devices').findOne({ api_key: apiKey })

    if (!device) {
      return reply.code(401).send({ error: 'Unknown device' })
    }

    if (device.status !== 'active') {
      return reply.code(403).send({ error: 'Device not active' })
    }

    const incomingMac = request.body && request.body.macaddress

    if (incomingMac && !MAC_RE.test(incomingMac)) {
      return reply.code(400).send({ error: 'Invalid MAC address format' })
    }

    if (device.mac_address === null || device.mac_address === undefined) {
      if (incomingMac) {
        try {
          await fastify.mongo.db.collection('devices').updateOne(
            { _id: device._id },
            { $set: { mac_address: incomingMac, bound_at: new Date() } }
          )
        } catch (err) {
          fastify.log.error({ err }, 'Failed to bind MAC address')
        }
      }
    } else if (incomingMac) {
      const storedBuf = Buffer.from(device.mac_address)
      const incomingBuf = Buffer.from(incomingMac)
      if (storedBuf.length !== incomingBuf.length || !crypto.timingSafeEqual(storedBuf, incomingBuf)) {
        return reply.code(403).send({ error: 'Device conflict' })
      }
    }

    try {
      await fastify.mongo.db.collection('devices').updateOne(
        { _id: device._id },
        { $set: { last_seen_at: new Date() } }
      )
    } catch (err) {
      fastify.log.error({ err }, 'Failed to update last_seen_at')
    }

    request.device = {
      _id: device._id,
      device_type: device.device_type,
      key_type: device.key_type,
      status: device.status
    }
  })
}

module.exports = fp(deviceAuthPlugin, {
  name: 'phasmida-device-auth',
  dependencies: ['phasmida-mongodb']
})
