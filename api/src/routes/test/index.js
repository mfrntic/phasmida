'use strict'

async function testRoutes (fastify) {
  fastify.get('/', async (request, reply) => {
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
        body: {
          type: 'object',
          additionalProperties: true
        }
      }
    },
    async (request, reply) => {
      const collection = fastify.mongo.db.collection('test_entries')

      const doc = {
        ...request.body,
        _inserted_at: new Date()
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
