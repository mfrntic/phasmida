'use strict'

// Fields extracted from device payload into the time-series meta object.
// Everything else is treated as a sensor measurement.
const META_FIELDS = new Set(['macaddress', 'device_id', 'firmware_version', 'ssid'])

async function testRoutes (fastify) {
  // Diagnostics route stays intentionally public for local/dev health checks.
  fastify.get('/', {
    schema: {
      tags: ['Testing/Dev'],
      summary: 'Service health check',
      description: 'Returns basic service metadata and uptime. Public endpoint, no authentication required.'
    }
  }, async (request, reply) => {
    return {
      service: fastify.config.SERVICE_NAME,
      version: fastify.config.VERSION,
      environment: fastify.config.NODE_ENV,
      uptime_seconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString()
    }
  })

  fastify.post(
    '/',
    {
      schema: {
        tags: ['Testing/Dev'],
        summary: 'Store a test entry',
        description: 'Accepts any arbitrary JSON body and stores it in the `test_entries` collection. Useful for verifying MongoDB connectivity and payload parsing during development.',
        body: {
          type: 'object',
          minProperties: 1,
          additionalProperties: true
        }
      }
    },
    async (request, reply) => {
      const collection = fastify.mongo.db.collection('test_entries')

      const meta = {}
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

module.exports = testRoutes
