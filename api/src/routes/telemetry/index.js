'use strict'

// Fields extracted from device payload into the meta object.
// Everything else is treated as a sensor measurement.
const META_FIELDS = new Set(['macaddress', 'firmware_version', 'ssid'])

async function telemetryRoutes (fastify) {
  fastify.post(
    '/',
    {
      preHandler: fastify.verifyDeviceKey,
      schema: {
        body: {
          type: 'object',
          required: ['macaddress'],
          properties: {
            macaddress: { type: 'string' }
          },
          additionalProperties: true
        }
      }
    },
    async (request, reply) => {
      const collection = fastify.mongo.db.collection('telemetry')

      const meta = {
        device_id: request.device._id,
        device_type: request.device.device_type
      }
      const measurements = {}

      for (const [key, value] of Object.entries(request.body)) {
        if (META_FIELDS.has(key)) {
          meta[key] = value
        } else {
          measurements[key] = value
        }
      }

      const doc = {
        timestamp: new Date(),
        meta,
        ...measurements
      }

      const result = await collection.insertOne(doc)

      reply.code(201)
      return {
        success: true,
        insertedId: result.insertedId
      }
    }
  )
}

module.exports = telemetryRoutes
