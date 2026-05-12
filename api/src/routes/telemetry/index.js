'use strict'

const portalUpdates = require('../../services/portal-updates')

async function telemetryRoutes (fastify) {
  fastify.post(
    '/',
    {
      preHandler: fastify.verifyDeviceKey,
      schema: {
        tags: ['Telemetry'],
        summary: 'Ingest sensor readings',
        description: 'Accepts a Universal Payload Standard v1 document from an authenticated IoT device. Each call inserts a single time-series document into MongoDB. Duplicate metric names within one request are rejected.',
        security: [{ bearerDeviceKey: [] }],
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
        },
        response: {
          201: {
            description: 'Telemetry record stored.',
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              insertedId: { type: 'string', description: 'MongoDB ObjectId of the inserted document.' }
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

      if (fastify.alertService && request.device.owner_id) {
        void fastify.alertService.evaluateTelemetry(request.device._id, request.device.owner_id, measurementValues)
      }

      // Broadcast telemetry update in real-time via WebSocket
      if (request.device.owner_id) {
        const nowIso = doc.timestamp.toISOString()
        const wsReading = {
          probe: null,
          sensorType: sensorType,
          timestamp: nowIso,
          received_at: nowIso,
          is_active: true,
          measurements: measurementValues
        }

        portalUpdates.notifyTelemetryUpdate(
          request.device.owner_id.toString(),
          request.device._id.toString(),
          {
            reading: wsReading,
            readings: [wsReading],
            replace: false
          }
        )
      }

      reply.code(201)
      return {
        success: true,
        insertedId: result.insertedId
      }
    }
  )
}

module.exports = telemetryRoutes
