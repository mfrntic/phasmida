'use strict'

const { ObjectId } = require('mongodb')
const { sendError } = require('../../utils/http-errors')
const { createTelemetryReadService } = require('../../services/telemetry-read-service')
const {
  probeListItem,
  latestPerProbeItemCompact,
  latestPerProbeItemExpanded,
  rangeResponseCompact,
  rangeResponseExpanded,
  aggregatedRangeResponse,
  summaryResponse,
  errorResponse
} = require('../../schemas/telemetry')

const ONE_DAY_MS = 24 * 60 * 60 * 1000
const DEFAULT_RANGE_MS = 6 * ONE_DAY_MS
const MAX_RANGE_MS = 30 * ONE_DAY_MS
// Bucketed/summary queries stay small however long the range, so they allow a year.
const MAX_AGGREGATED_RANGE_MS = 366 * ONE_DAY_MS
const DEFAULT_LIMIT = 500
const MAX_LIMIT = 5000
const DEFAULT_TARGET_POINTS = 1000
const MIN_TARGET_POINTS = 50
const MAX_TARGET_POINTS = 5000

async function telemetryRoutes (fastify) {
  const col = () => fastify.mongo.db.collection('devices')
  const service = createTelemetryReadService(fastify.mongo.db, {
    probeInactiveMinutes: fastify.config.PROBE_INACTIVE_MINUTES
  })

  /**
   * Verify device ownership and status.
   * Non-admin users cannot read foreign or revoked devices (always 404).
   * Admin users can read any device including revoked.
   * Returns { device, allowed } or responds with error.
   */
  async function verifyDeviceAccess (deviceIdStr, authUser) {
    if (!ObjectId.isValid(deviceIdStr)) {
      throw new Error('INVALID_DEVICE_ID')
    }

    const deviceId = new ObjectId(deviceIdStr)
    const device = await col().findOne({ _id: deviceId })

    if (!device) {
      throw new Error('DEVICE_NOT_FOUND')
    }

    const isAdmin = authUser.role === 'admin'
    const isOwner = device.owner_id && device.owner_id.equals(authUser._id)

    // Non-admin users cannot access foreign or revoked devices
    if (!isAdmin && (!isOwner || device.status === 'revoked')) {
      throw new Error('DEVICE_NOT_FOUND')
    }

    return { device, allowed: true }
  }

  /**
   * GET /devices/:id/telemetry/probes
   * Returns distinct probes for a device with sensor metadata.
   */
  fastify.get('/probes', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Telemetry'],
      summary: 'List probe streams for a device',
      description: 'Returns all distinct probe streams and their sensor metadata for an owned device. Requires device ownership or admin role.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Device MongoDB ObjectId' }
        }
      },
      response: {
        200: {
          description: 'Array of probe descriptors',
          type: 'array',
          items: probeListItem
        },
        400: { description: 'Invalid device ID', ...errorResponse },
        401: { description: 'Unauthorized', ...errorResponse },
        404: { description: 'Device not found or not owned', ...errorResponse }
      }
    }
  }, async (request, reply) => {
    try {
      const { id } = request.params
      await verifyDeviceAccess(id, request.authUser)

      const probes = await service.listProbesForDevice(new ObjectId(id))
      return probes
    } catch (err) {
      if (err.message === 'INVALID_DEVICE_ID') {
        return sendError(reply, 400, 'INVALID_DEVICE_ID', 'Invalid device id')
      }
      if (err.message === 'DEVICE_NOT_FOUND') {
        return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found or not owned by you')
      }
      throw err
    }
  })

  /**
   * GET /devices/:id/telemetry/latest
   * Returns latest telemetry per probe for a device.
   */
  fastify.get('/latest', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Telemetry'],
      summary: 'Get latest telemetry per probe',
      description: 'Returns the most recent telemetry reading for each probe stream on an owned device.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Device MongoDB ObjectId' }
        }
      },
      querystring: {
        type: 'object',
        properties: {
          includeUnits: { type: 'boolean', default: false, description: 'If true, measurements include unit and accuracy metadata.' }
        }
      },
      response: {
        200: {
          description: 'Array of latest readings per probe',
          type: 'array',
          items: { oneOf: [latestPerProbeItemCompact, latestPerProbeItemExpanded] }
        },
        400: { description: 'Invalid device ID', ...errorResponse },
        401: { description: 'Unauthorized', ...errorResponse },
        404: { description: 'Device not found or not owned', ...errorResponse }
      }
    }
  }, async (request, reply) => {
    try {
      const { id } = request.params
      const { includeUnits } = request.query
      await verifyDeviceAccess(id, request.authUser)

      const latest = await service.getLatestPerProbe(new ObjectId(id), includeUnits === true || includeUnits === 'true')
      return latest
    } catch (err) {
      if (err.message === 'INVALID_DEVICE_ID') {
        return sendError(reply, 400, 'INVALID_DEVICE_ID', 'Invalid device id')
      }
      if (err.message === 'DEVICE_NOT_FOUND') {
        return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found or not owned by you')
      }
      throw err
    }
  })

  /**
   * GET /devices/:id/telemetry
   * Time-range query with cursor pagination and optional probe filter.
   */
  fastify.get('/', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Telemetry'],
      summary: 'Query telemetry in time range',
      description: 'Returns telemetry readings for a time range with cursor-based pagination. Defaults to last 6 hours if no range specified.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Device MongoDB ObjectId' }
        }
      },
      querystring: {
        type: 'object',
        properties: {
          from: { type: 'string', format: 'date-time', description: 'Query start time (ISO 8601). Default: 6 hours ago.' },
          to: { type: 'string', format: 'date-time', description: 'Query end time (ISO 8601). Default: now.' },
          probe: { type: 'string', description: 'Optional probe name filter. Omit to get all probes.' },
          limit: { type: 'integer', minimum: 1, maximum: 5000, default: 500, description: 'Max results per page (default 500, max 5000).' },
          before: { type: 'string', description: 'Cursor for pagination. Use nextCursor from previous response.' },
          includeUnits: { type: 'boolean', default: false, description: 'If true, measurements include unit and accuracy metadata.' }
        }
      },
      response: {
        200: {
          description: 'Paginated telemetry records',
          oneOf: [rangeResponseCompact, rangeResponseExpanded]
        },
        400: { description: 'Invalid parameters', ...errorResponse },
        401: { description: 'Unauthorized', ...errorResponse },
        404: { description: 'Device not found or not owned', ...errorResponse }
      }
    }
  }, async (request, reply) => {
    try {
      const { id } = request.params
      const { from, to, probe, limit, before, includeUnits } = request.query
      await verifyDeviceAccess(id, request.authUser)

      // Parse and validate time range
      const now = new Date()
      let fromDate = from ? new Date(from) : new Date(now - DEFAULT_RANGE_MS)
      let toDate = to ? new Date(to) : now

      if (isNaN(fromDate.getTime()) || isNaN(toDate.getTime())) {
        return sendError(reply, 400, 'INVALID_RANGE', 'Invalid date format in from/to. Use ISO 8601 format.')
      }

      if (fromDate > toDate) {
        return sendError(reply, 400, 'INVALID_RANGE', 'from must be before to')
      }

      // Validate range span (max 30 days)
      const rangeMsactual = toDate.getTime() - fromDate.getTime()
      if (rangeMsactual > MAX_RANGE_MS) {
        return sendError(reply, 400, 'RANGE_TOO_LARGE', `Time range exceeds maximum of 30 days (requested: ${Math.ceil(rangeMsactual / ONE_DAY_MS)} days)`)
      }

      // Validate limit
      let queryLimit = DEFAULT_LIMIT
      if (limit !== undefined) {
        const parsedLimit = parseInt(limit, 10)
        if (isNaN(parsedLimit) || parsedLimit < 1 || parsedLimit > MAX_LIMIT) {
          return sendError(reply, 400, 'INVALID_LIMIT', `Limit must be between 1 and ${MAX_LIMIT}`)
        }
        queryLimit = parsedLimit
      }

      const result = await service.queryRange(new ObjectId(id), {
        from: fromDate.toISOString(),
        to: toDate.toISOString(),
        probe,
        limit: queryLimit,
        before,
        includeUnits: includeUnits === true || includeUnits === 'true'
      })

      return result
    } catch (err) {
      if (err.message === 'INVALID_DEVICE_ID') {
        return sendError(reply, 400, 'INVALID_DEVICE_ID', 'Invalid device id')
      }
      if (err.message === 'DEVICE_NOT_FOUND') {
        return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found or not owned by you')
      }
      if (err.message === 'INVALID_CURSOR') {
        return sendError(reply, 400, 'INVALID_CURSOR', 'Invalid cursor format or structure')
      }
      throw err
    }
  })

  /**
   * GET /devices/:id/telemetry/aggregated
   * Time-range query with server-side bucketing for chart rendering.
   */
  fastify.get('/aggregated', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Telemetry'],
      summary: 'Query aggregated telemetry in time range',
      description: 'Returns telemetry aggregated into time buckets with average metric values for faster chart rendering over longer periods.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Device MongoDB ObjectId' }
        }
      },
      querystring: {
        type: 'object',
        properties: {
          from: { type: 'string', format: 'date-time', description: 'Query start time (ISO 8601). Default: 6 hours ago.' },
          to: { type: 'string', format: 'date-time', description: 'Query end time (ISO 8601). Default: now.' },
          probe: { type: 'string', description: 'Optional probe name filter. Omit to get all probes.' },
          probes: { type: 'string', description: 'Optional comma-separated probe names. Use __legacy for readings without a probe.' },
          metrics: {
            type: 'string',
            description: 'Optional comma-separated metric keys to include (e.g. temperature,humidity). When given, each point also carries measurementsMin/measurementsMax.'
          },
          targetPoints: {
            type: 'integer',
            minimum: MIN_TARGET_POINTS,
            maximum: MAX_TARGET_POINTS,
            default: DEFAULT_TARGET_POINTS,
            description: `Target max number of chart points per series (default ${DEFAULT_TARGET_POINTS}).`
          }
        }
      },
      response: {
        200: {
          description: 'Aggregated telemetry records',
          ...aggregatedRangeResponse
        },
        400: { description: 'Invalid parameters', ...errorResponse },
        401: { description: 'Unauthorized', ...errorResponse },
        404: { description: 'Device not found or not owned', ...errorResponse }
      }
    }
  }, async (request, reply) => {
    try {
      const { id } = request.params
      const { from, to, probe, probes, targetPoints, metrics } = request.query
      await verifyDeviceAccess(id, request.authUser)

      const now = new Date()
      const fromDate = from ? new Date(from) : new Date(now - DEFAULT_RANGE_MS)
      const toDate = to ? new Date(to) : now

      if (isNaN(fromDate.getTime()) || isNaN(toDate.getTime())) {
        return sendError(reply, 400, 'INVALID_RANGE', 'Invalid date format in from/to. Use ISO 8601 format.')
      }

      if (fromDate > toDate) {
        return sendError(reply, 400, 'INVALID_RANGE', 'from must be before to')
      }

      const rangeMsactual = toDate.getTime() - fromDate.getTime()
      if (rangeMsactual > MAX_AGGREGATED_RANGE_MS) {
        return sendError(reply, 400, 'RANGE_TOO_LARGE', `Time range exceeds maximum of 366 days (requested: ${Math.ceil(rangeMsactual / ONE_DAY_MS)} days)`)
      }

      const parsedTargetPoints = targetPoints === undefined
        ? DEFAULT_TARGET_POINTS
        : parseInt(targetPoints, 10)
      if (isNaN(parsedTargetPoints) || parsedTargetPoints < MIN_TARGET_POINTS || parsedTargetPoints > MAX_TARGET_POINTS) {
        return sendError(reply, 400, 'INVALID_TARGET_POINTS', `targetPoints must be between ${MIN_TARGET_POINTS} and ${MAX_TARGET_POINTS}`)
      }

      const metricsList = typeof metrics === 'string'
        ? metrics.split(',').map((value) => value.trim()).filter(Boolean)
        : []

      const result = await service.aggregateRange(new ObjectId(id), {
        from: fromDate.toISOString(),
        to: toDate.toISOString(),
        probe,
        probes: splitList(probes),
        targetPoints: parsedTargetPoints,
        metrics: metricsList
      })

      return result
    } catch (err) {
      if (err.message === 'INVALID_DEVICE_ID') {
        return sendError(reply, 400, 'INVALID_DEVICE_ID', 'Invalid device id')
      }
      if (err.message === 'DEVICE_NOT_FOUND') {
        return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found or not owned by you')
      }
      throw err
    }
  })

  /**
   * GET /devices/:id/telemetry/summary
   * Climate statistics for a range: per-metric totals, time in target and an
   * hour-of-day profile. Totals (count/sum/sumSq) let clients merge devices.
   */
  fastify.get('/summary', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Telemetry'],
      summary: 'Climate statistics for a time range',
      description: 'Returns per-metric count/sum/sumSq/min/max, readings within target ranges, and an hour-of-day profile.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Device MongoDB ObjectId' }
        }
      },
      querystring: {
        type: 'object',
        properties: {
          from: { type: 'string', format: 'date-time', description: 'Start (ISO 8601). Default: 24 hours ago.' },
          to: { type: 'string', format: 'date-time', description: 'End (ISO 8601). Default: now.' },
          probes: { type: 'string', description: 'Optional comma-separated probe names. Use __legacy for readings without a probe.' },
          metrics: { type: 'string', description: 'Comma-separated metric keys (e.g. temperature,humidity).' },
          timezone: { type: 'string', description: 'IANA timezone for the hour-of-day profile. Default: UTC.' },
          targets: { type: 'string', description: 'Optional target ranges, e.g. temperature:20:30,humidity:60:85 (raw sensor units).' }
        },
        required: ['metrics']
      },
      response: {
        200: { description: 'Range summary', ...summaryResponse },
        400: { description: 'Invalid parameters', ...errorResponse },
        401: { description: 'Unauthorized', ...errorResponse },
        404: { description: 'Device not found or not owned', ...errorResponse }
      }
    }
  }, async (request, reply) => {
    try {
      const { id } = request.params
      const { from, to, probes, metrics, timezone, targets } = request.query
      await verifyDeviceAccess(id, request.authUser)

      const now = new Date()
      const fromDate = from ? new Date(from) : new Date(now - ONE_DAY_MS)
      const toDate = to ? new Date(to) : now
      if (isNaN(fromDate.getTime()) || isNaN(toDate.getTime())) {
        return sendError(reply, 400, 'INVALID_RANGE', 'Invalid date format in from/to. Use ISO 8601 format.')
      }
      if (fromDate > toDate) {
        return sendError(reply, 400, 'INVALID_RANGE', 'from must be before to')
      }
      if (toDate.getTime() - fromDate.getTime() > MAX_AGGREGATED_RANGE_MS) {
        return sendError(reply, 400, 'RANGE_TOO_LARGE', 'Time range exceeds maximum of 366 days')
      }

      const tz = typeof timezone === 'string' && timezone ? timezone : 'UTC'
      if (!isValidTimezone(tz)) {
        return sendError(reply, 400, 'INVALID_TIMEZONE', 'Unknown timezone')
      }

      const metricsList = splitList(metrics) || []
      if (metricsList.length === 0 || metricsList.length > 10 || metricsList.some((m) => !/^[A-Za-z0-9_]+$/.test(m))) {
        return sendError(reply, 400, 'INVALID_METRICS', 'metrics must be 1–10 comma-separated metric keys')
      }

      return await service.summarizeRange(new ObjectId(id), {
        from: fromDate.toISOString(),
        to: toDate.toISOString(),
        probes: splitList(probes),
        metrics: metricsList,
        timezone: tz,
        targets: parseTargets(targets)
      })
    } catch (err) {
      if (err.message === 'INVALID_DEVICE_ID') {
        return sendError(reply, 400, 'INVALID_DEVICE_ID', 'Invalid device id')
      }
      if (err.message === 'DEVICE_NOT_FOUND') {
        return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found or not owned by you')
      }
      throw err
    }
  })
}

function splitList (value) {
  if (typeof value !== 'string') return null
  const items = value.split(',').map((item) => item.trim())
  return items.length > 0 ? items : null
}

function parseTargets (value) {
  const result = {}
  ;(splitList(value) || []).forEach((entry) => {
    const [metric, min, max] = entry.split(':')
    const lo = Number(min)
    const hi = Number(max)
    if (metric && Number.isFinite(lo) && Number.isFinite(hi) && lo <= hi) result[metric] = { min: lo, max: hi }
  })
  return result
}

function isValidTimezone (tz) {
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

module.exports = telemetryRoutes
