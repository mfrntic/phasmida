'use strict'

/**
 * JSON Schema definitions for telemetry read endpoints.
 * Exported as reusable schema fragments for all three endpoints.
 */

const sensorMetaSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    unit: { type: 'string' },
    accuracy: { type: 'number' },
    source: { type: 'string' }
  }
}

const probeListItem = {
  type: 'object',
  additionalProperties: false,
  properties: {
    probe: { type: ['string', 'null'] },
    sensorType: { type: 'string' },
    sensors: {
      type: 'object',
      additionalProperties: sensorMetaSchema
    },
    last_seen_at: { type: 'string', format: 'date-time' },
    is_active: { type: 'boolean' }
  }
}

const compactMeasurement = {}
// additionalProperties allows any metric: value pairs
const expandedMeasurementValue = {
  type: 'object',
  additionalProperties: false,
  properties: {
    value: { type: ['number', 'boolean', 'string'] },
    unit: { type: 'string' },
    accuracy: { type: 'number' }
  }
}

const latestPerProbeItemCompact = {
  type: 'object',
  additionalProperties: false,
  properties: {
    probe: { type: ['string', 'null'] },
    sensorType: { type: 'string' },
    timestamp: { type: 'string', format: 'date-time' },
    received_at: { type: 'string', format: 'date-time' },
    is_active: { type: 'boolean' },
    measurements: {
      type: 'object',
      additionalProperties: { type: ['number', 'boolean', 'string'] }
    }
  },
  required: ['probe', 'sensorType', 'timestamp', 'received_at', 'is_active', 'measurements']
}

const latestPerProbeItemExpanded = {
  type: 'object',
  additionalProperties: false,
  properties: {
    probe: { type: ['string', 'null'] },
    sensorType: { type: 'string' },
    timestamp: { type: 'string', format: 'date-time' },
    received_at: { type: 'string', format: 'date-time' },
    is_active: { type: 'boolean' },
    measurements: {
      type: 'object',
      additionalProperties: expandedMeasurementValue
    }
  },
  required: ['probe', 'sensorType', 'timestamp', 'received_at', 'is_active', 'measurements']
}

const telemetryRecordMetadata = {
  type: 'object',
  additionalProperties: false,
  properties: {
    device_id: { type: 'string' },
    probe: { type: ['string', 'null'] },
    sensorType: { type: 'string' },
    received_at: { type: 'string', format: 'date-time' }
  },
  required: ['device_id', 'probe', 'sensorType', 'received_at']
}

const telemetryRecordCompact = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'string' },
    timestamp: { type: 'string', format: 'date-time' },
    meta: telemetryRecordMetadata,
    measurements: {
      type: 'object',
      additionalProperties: { type: ['number', 'boolean', 'string'] }
    }
  },
  required: ['id', 'timestamp', 'meta', 'measurements']
}

const telemetryRecordExpanded = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'string' },
    timestamp: { type: 'string', format: 'date-time' },
    meta: telemetryRecordMetadata,
    measurements: {
      type: 'object',
      additionalProperties: expandedMeasurementValue
    }
  },
  required: ['id', 'timestamp', 'meta', 'measurements']
}

const rangeResponseCompact = {
  type: 'object',
  additionalProperties: false,
  properties: {
    data: {
      type: 'array',
      items: telemetryRecordCompact
    },
    nextCursor: { type: ['string', 'null'] }
  },
  required: ['data', 'nextCursor']
}

const rangeResponseExpanded = {
  type: 'object',
  additionalProperties: false,
  properties: {
    data: {
      type: 'array',
      items: telemetryRecordExpanded
    },
    nextCursor: { type: ['string', 'null'] }
  },
  required: ['data', 'nextCursor']
}

const aggregatedTelemetryRecord = {
  type: 'object',
  additionalProperties: false,
  properties: {
    timestamp: { type: 'string', format: 'date-time' },
    probe: { type: ['string', 'null'] },
    measurements: {
      type: 'object',
      additionalProperties: { type: 'number' }
    },
    measurementsMin: {
      type: 'object',
      additionalProperties: { type: 'number' }
    },
    measurementsMax: {
      type: 'object',
      additionalProperties: { type: 'number' }
    }
  },
  required: ['timestamp', 'probe', 'measurements']
}

const metricSummary = {
  type: 'object',
  additionalProperties: false,
  properties: {
    count: { type: 'integer' },
    sum: { type: 'number' },
    sumSq: { type: 'number' },
    min: { type: 'number' },
    max: { type: 'number' },
    inTarget: { type: 'integer' },
    belowTarget: { type: 'integer' }
  },
  required: ['count', 'sum', 'sumSq', 'min', 'max']
}

const summaryResponse = {
  type: 'object',
  additionalProperties: false,
  properties: {
    from: { type: 'string', format: 'date-time' },
    to: { type: 'string', format: 'date-time' },
    timezone: { type: 'string' },
    metrics: { type: 'object', additionalProperties: metricSummary },
    hourly: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          hour: { type: 'integer' },
          metrics: {
            type: 'object',
            additionalProperties: {
              type: 'object',
              additionalProperties: false,
              properties: { count: { type: 'integer' }, sum: { type: 'number' } },
              required: ['count', 'sum']
            }
          }
        },
        required: ['hour', 'metrics']
      }
    }
  },
  required: ['from', 'to', 'timezone', 'metrics', 'hourly']
}

const aggregatedRangeResponse = {
  type: 'object',
  additionalProperties: false,
  properties: {
    data: {
      type: 'array',
      items: aggregatedTelemetryRecord
    },
    bucketMs: { type: 'integer' },
    from: { type: 'string', format: 'date-time' },
    to: { type: 'string', format: 'date-time' },
    targetPoints: { type: 'integer' }
  },
  required: ['data', 'bucketMs', 'from', 'to', 'targetPoints']
}

const errorResponse = {
  type: 'object',
  additionalProperties: false,
  properties: {
    error: {
      type: 'object',
      additionalProperties: false,
      properties: {
        code: { type: 'string' },
        message: { type: 'string' }
      },
      required: ['code', 'message']
    }
  },
  required: ['error']
}

module.exports = {
  sensorMetaSchema,
  probeListItem,
  latestPerProbeItemCompact,
  latestPerProbeItemExpanded,
  telemetryRecordMetadata,
  telemetryRecordCompact,
  telemetryRecordExpanded,
  rangeResponseCompact,
  rangeResponseExpanded,
  aggregatedTelemetryRecord,
  aggregatedRangeResponse,
  summaryResponse,
  errorResponse
}
