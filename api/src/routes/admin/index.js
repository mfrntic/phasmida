'use strict'

const crypto = require('node:crypto')
const { ObjectId } = require('mongodb')

async function adminRoutes (fastify) {
  const devices = () => fastify.mongo.db.collection('devices')

  // POST /admin/devices — issue a new API key
  fastify.post('/devices', {
    schema: {
      body: {
        type: 'object',
        required: ['device_type', 'key_type'],
        additionalProperties: false,
        properties: {
          device_type: { type: 'string', minLength: 1 },
          key_type: { type: 'string', enum: ['bundled', 'purchased'] }
        }
      }
    }
  }, async (request, reply) => {
    const { device_type, key_type } = request.body
    const api_key = crypto.randomBytes(32).toString('hex')
    const now = new Date()

    const doc = {
      api_key,
      status: 'active',
      device_type,
      key_type,
      mac_address: null,
      bound_at: null,
      label: null,
      created_at: now,
      last_seen_at: null
    }

    const result = await devices().insertOne(doc)

    reply.code(201)
    return {
      id: result.insertedId,
      api_key,
      device_type,
      key_type,
      status: 'active',
      created_at: now
    }
  })

  // GET /admin/devices — list all devices
  fastify.get('/devices', async (request, reply) => {
    const docs = await devices().find({}).sort({ created_at: -1 }).toArray()

    return docs.map(d => ({
      id: d._id,
      api_key: d.api_key,
      device_type: d.device_type,
      key_type: d.key_type,
      status: d.status,
      mac_address: d.mac_address,
      bound_at: d.bound_at,
      label: d.label,
      created_at: d.created_at,
      last_seen_at: d.last_seen_at
    }))
  })

  // GET /admin/devices/:id — single device
  fastify.get('/devices/:id', async (request, reply) => {
    const id = parseObjectId(request.params.id, reply)
    if (!id) return

    const d = await devices().findOne({ _id: id })
    if (!d) return reply.code(404).send({ error: 'Device not found' })

    return {
      id: d._id,
      api_key: d.api_key,
      device_type: d.device_type,
      key_type: d.key_type,
      status: d.status,
      mac_address: d.mac_address,
      bound_at: d.bound_at,
      label: d.label,
      created_at: d.created_at,
      last_seen_at: d.last_seen_at
    }
  })

  // PATCH /admin/devices/:id/revoke
  fastify.patch('/devices/:id/revoke', async (request, reply) => {
    const id = parseObjectId(request.params.id, reply)
    if (!id) return

    const result = await devices().findOneAndUpdate(
      { _id: id },
      { $set: { status: 'revoked' } },
      { returnDocument: 'after' }
    )

    if (!result) {
      return reply.code(404).send({ error: 'Device not found' })
    }

    return { id: result._id, status: result.status }
  })

  // PATCH /admin/devices/:id/unbind
  fastify.patch('/devices/:id/unbind', async (request, reply) => {
    const id = parseObjectId(request.params.id, reply)
    if (!id) return

    const result = await devices().findOneAndUpdate(
      { _id: id },
      { $set: { mac_address: null, bound_at: null } },
      { returnDocument: 'after' }
    )

    if (!result) {
      return reply.code(404).send({ error: 'Device not found' })
    }

    return { id: result._id, mac_address: result.mac_address, bound_at: result.bound_at }
  })
}

function parseObjectId (raw, reply) {
  if (!ObjectId.isValid(raw)) {
    reply.code(400).send({ error: 'Invalid device id' })
    return null
  }
  return new ObjectId(raw)
}

module.exports = adminRoutes
