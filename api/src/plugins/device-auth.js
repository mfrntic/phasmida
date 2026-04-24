'use strict'

const fp = require('fastify-plugin')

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

    if (device.status === 'revoked') {
      return reply.code(403).send({ error: 'Device revoked' })
    }

    const incomingMac = request.body && request.body.macaddress

    if (device.mac_address === null || device.mac_address === undefined) {
      if (incomingMac) {
        fastify.mongo.db.collection('devices').updateOne(
          { _id: device._id },
          { $set: { mac_address: incomingMac, bound_at: new Date() } }
        ).catch(err => fastify.log.error({ err }, 'Failed to bind MAC address'))
      }
    } else if (incomingMac && device.mac_address !== incomingMac) {
      return reply.code(403).send({ error: 'Device conflict' })
    }

    fastify.mongo.db.collection('devices').updateOne(
      { _id: device._id },
      { $set: { last_seen_at: new Date() } }
    ).catch(err => fastify.log.error({ err }, 'Failed to update last_seen_at'))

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
