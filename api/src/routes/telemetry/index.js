'use strict'

async function telemetryRoutes (fastify) {
  fastify.post(
    '/',
    {
      preHandler: fastify.verifyDeviceKey,
      schema: {
        body: {
          type: 'object',
          required: ['apiVersion', 'macaddress', 'sensorType', 'timestampMs', 'measurements'],
          additionalProperties: false,
          properties: {
            apiVersion: { type: 'integer', minimum: 1 },
            macaddress: { type: 'string', minLength: 1 },
            sensorType: { type: 'string', minLength: 1 },
            timestampMs: { type: 'integer', minimum: 0 },
            measurements: {
              type: 'array',
              minItems: 1,
              items: {
                type: 'object',
                required: ['metric', 'value', 'unit'],
                additionalProperties: false,
                properties: {
                  metric: { type: 'string', minLength: 1 },
                  value: { type: 'number' },
                  unit: { type: 'string', minLength: 1 }
                }
              }
            }
          }
        }
      }
    },
    async (request, reply) => {
      const collection = fastify.mongo.db.collection('telemetry')
      const { apiVersion, macaddress, sensorType, timestampMs, measurements } = request.body

      const meta = {
        device_id: request.device._id,
        device_type: request.device.device_type,
        api_version: apiVersion,
        sensor_type: sensorType,
        macaddress,
        device_timestamp_ms: timestampMs
      }

      const measurementValues = {}
      const measurementUnits = {}

      for (const item of measurements) {
        if (measurementValues[item.metric] !== undefined) {
          return reply.code(400).send({ error: `Duplicate metric: ${item.metric}` })
        }

        measurementValues[item.metric] = item.value
        measurementUnits[item.metric] = item.unit
      }

      meta.measurement_units = measurementUnits

      const doc = {
        timestamp: new Date(),
        meta,
        ...measurementValues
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
