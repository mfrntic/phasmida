'use strict'

const { ObjectId } = require('mongodb')

/**
 * createTelemetryReadService(db)
 *
 * Service for reading telemetry data with probe awareness.
 * No dependencies on Fastify — pure MongoDB queries.
 */
function createTelemetryReadService (db, options = {}) {
  const col = () => db.collection('telemetry')
  const probeInactiveMinutes = normalizeProbeInactiveMinutes(options.probeInactiveMinutes)
  const BUCKET_CANDIDATES_MS = [
    1000,
    5000,
    10000,
    30000,
    60000,
    5 * 60000,
    10 * 60000,
    15 * 60000,
    30 * 60000,
    60 * 60000,
    3 * 60 * 60000,
    6 * 60 * 60000,
    12 * 60 * 60000,
    24 * 60 * 60000
  ]

  /**
   * listProbesForDevice(deviceId)
   * Returns distinct probes for a device with metadata and last_seen_at.
   */
  async function listProbesForDevice (deviceId) {
    const pipeline = [
      {
        $match: {
          'meta.device_id': deviceId
        }
      },
      {
        $group: {
          _id: '$meta.probe',
          sensorType: { $first: '$meta.sensorType' },
          sensors: { $first: '$meta.sensors' },
          last_seen_at: { $max: '$meta.received_at' }
        }
      },
      {
        $sort: { last_seen_at: -1 }
      },
      {
        $project: {
          _id: 0,
          probe: '$_id',
          sensorType: 1,
          sensors: 1,
          last_seen_at: 1
        }
      }
    ]

    const probes = await col().aggregate(pipeline).toArray()
    return probes.map(probe => ({
      ...probe,
      is_active: isActiveWithin(probe.last_seen_at, probeInactiveMinutes)
    }))
  }

  /**
   * getLatestPerProbe(deviceId, includeUnits)
   * Returns latest document per probe for a device.
   * "Latest" decided by meta.received_at, with _id as tie-breaker.
   */
  async function getLatestPerProbe (deviceId, includeUnits = false) {
    // Find the latest document _id for each probe.
    // $sort before $group ensures $first picks the newest document.
    // _id is a monotonically increasing ObjectId, so _id DESC = newest first.
    const latestPipeline = [
      {
        $match: {
          'meta.device_id': deviceId
        }
      },
      {
        $sort: { _id: -1 }
      },
      {
        $group: {
          _id: '$meta.probe',
          latestId: { $first: '$_id' },
          latestReceivedAt: { $first: '$meta.received_at' }
        }
      },
      {
        $project: {
          _id: 0,
          probe: '$_id',
          latestId: 1,
          latestReceivedAt: 1
        }
      }
    ]

    const probes = await col().aggregate(latestPipeline).toArray()

    // Fetch the full documents for these IDs
    const ids = probes.map(p => p.latestId)
    if (ids.length === 0) return []

    const docs = await col().find({
      _id: { $in: ids }
    }).toArray()

    // Transform docs: apply compact or expanded measurements
    return docs.map(doc => transformLatestDoc(doc, includeUnits))
  }

  /**
   * queryRange(deviceId, { from, to, probe, limit, before })
   * Returns paginated telemetry for a time range with cursor support.
   * Returns { data: [...], nextCursor: "..." or null }
   */
  async function queryRange (deviceId, options = {}) {
    const {
      from,
      to,
      probe,
      limit = 500,
      before,
      includeUnits = false
    } = options

    // Validate and parse cursor
    let cursorPredicate = {}
    if (before) {
      try {
        const decoded = Buffer.from(before, 'base64url').toString('utf-8')
        const cursor = JSON.parse(decoded)
        if (!cursor.ts || !cursor.id) throw new Error('invalid cursor structure')
        // Predicate: (timestamp < ts) OR (timestamp = ts AND _id < id)
        cursorPredicate = {
          $or: [
            { timestamp: { $lt: new Date(cursor.ts) } },
            {
              $and: [
                { timestamp: { $eq: new Date(cursor.ts) } },
                { _id: { $lt: new ObjectId(cursor.id) } }
              ]
            }
          ]
        }
      } catch (err) {
        throw new Error('INVALID_CURSOR')
      }
    }

    // Build time-range filter
    const timeRangeFilter = {}
    if (from || to) {
      if (from) timeRangeFilter.$gte = new Date(from)
      if (to) timeRangeFilter.$lte = new Date(to)
    }

    // Build query filter
    const filter = {
      'meta.device_id': deviceId,
      ...cursorPredicate
    }

    if (Object.keys(timeRangeFilter).length > 0) {
      filter.timestamp = timeRangeFilter
    }

    if (probe !== undefined && probe !== null && probe !== '') {
      filter['meta.probe'] = probe
    } else if (probe === null || probe === '') {
      // Explicitly query for null probe (legacy behavior)
      filter['meta.probe'] = null
    }

    // Query with limit + 1 to detect if there are more rows
    const docs = await col()
      .find(filter)
      .sort({ timestamp: -1, _id: -1 })
      .limit(limit + 1)
      .toArray()

    const hasMore = docs.length > limit
    const result = docs.slice(0, limit)

    // Compute nextCursor if there are more rows
    let nextCursor = null
    if (hasMore && result.length > 0) {
      const lastDoc = result[result.length - 1]
      const cursorObj = {
        ts: lastDoc.timestamp.toISOString(),
        id: lastDoc._id.toHexString()
      }
      nextCursor = Buffer.from(JSON.stringify(cursorObj), 'utf-8').toString('base64url')
    }

    // Transform docs
    const data = result.map(doc => transformRangeDoc(doc, includeUnits))

    return {
      data,
      nextCursor
    }
  }

  /**
   * aggregateRange(deviceId, { from, to, probe, targetPoints, metrics })
   * Returns chart-ready telemetry points bucketed in time with avg values.
   */
  async function aggregateRange (deviceId, options = {}) {
    const {
      from,
      to,
      probe,
      targetPoints = 1000,
      metrics
    } = options

    const now = new Date()
    const fromDate = from ? new Date(from) : new Date(now.getTime() - 6 * 60 * 60 * 1000)
    const toDate = to ? new Date(to) : now

    const safeTargetPoints = Math.max(50, Math.min(Number(targetPoints) || 1000, 5000))
    const bucketMs = resolveBucketMs(fromDate, toDate, safeTargetPoints, BUCKET_CANDIDATES_MS)
    const selectedMetrics = normalizeMetrics(metrics)

    const metricFilterConditions = [
      { $not: { $in: ['$$entry.k', ['_id', 'timestamp', 'meta']] } },
      { $in: [{ $type: '$$entry.v' }, ['double', 'int', 'long', 'decimal']] }
    ]
    if (selectedMetrics.length > 0) {
      metricFilterConditions.push({ $in: ['$$entry.k', selectedMetrics] })
    }

    const matchFilter = {
      'meta.device_id': deviceId,
      timestamp: {
        $gte: fromDate,
        $lte: toDate
      }
    }

    if (probe !== undefined && probe !== null && probe !== '') {
      matchFilter['meta.probe'] = probe
    } else if (probe === null || probe === '') {
      matchFilter['meta.probe'] = null
    }

    const pipeline = [
      { $match: matchFilter },
      {
        $project: {
          probe: '$meta.probe',
          bucket: {
            $toDate: {
              $multiply: [
                {
                  $floor: {
                    $divide: [{ $toLong: '$timestamp' }, bucketMs]
                  }
                },
                bucketMs
              ]
            }
          },
          metrics: {
            $filter: {
              input: { $objectToArray: '$$ROOT' },
              as: 'entry',
              cond: { $and: metricFilterConditions }
            }
          }
        }
      },
      { $unwind: '$metrics' },
      {
        $group: {
          _id: {
            bucket: '$bucket',
            probe: '$probe',
            metric: '$metrics.k'
          },
          avg: { $avg: '$metrics.v' }
        }
      },
      {
        $group: {
          _id: {
            bucket: '$_id.bucket',
            probe: '$_id.probe'
          },
          measurements: {
            $push: {
              k: '$_id.metric',
              v: '$avg'
            }
          }
        }
      },
      {
        $project: {
          _id: 0,
          timestamp: '$_id.bucket',
          probe: '$_id.probe',
          measurements: { $arrayToObject: '$measurements' }
        }
      },
      { $sort: { timestamp: 1, probe: 1 } }
    ]

    const docs = await col().aggregate(pipeline).toArray()
    const data = docs.map((doc) => ({
      timestamp: doc.timestamp?.toISOString?.() || doc.timestamp,
      probe: doc.probe ?? null,
      measurements: doc.measurements || {}
    }))

    return {
      data,
      bucketMs,
      from: fromDate.toISOString(),
      to: toDate.toISOString(),
      targetPoints: safeTargetPoints
    }
  }

  /**
   * transformLatestDoc(doc, includeUnits)
   * Converts a MongoDB document to a latest-per-probe response item.
   * Extracts measurements, hides mac_address, applies compact or expanded mode.
   */
  function transformLatestDoc (doc, includeUnits = false) {
    const measurements = extractMeasurements(doc, includeUnits)
    const receivedAt = doc.meta?.received_at?.toISOString?.() || doc.meta?.received_at

    const item = {
      probe: doc.meta?.probe ?? null,
      sensorType: doc.meta?.sensorType,
      timestamp: doc.timestamp.toISOString(),
      received_at: receivedAt,
      is_active: isActiveWithin(receivedAt || doc.timestamp, probeInactiveMinutes),
      measurements
    }

    return item
  }

  /**
   * transformRangeDoc(doc, includeUnits)
   * Converts a MongoDB document to a range-query response item.
   * Includes metadata but hides mac_address.
   */
  function transformRangeDoc (doc, includeUnits = false) {
    const measurements = extractMeasurements(doc, includeUnits)

    const item = {
      id: doc._id.toHexString(),
      timestamp: doc.timestamp.toISOString(),
      meta: {
        device_id: doc.meta.device_id.toHexString?.() || String(doc.meta.device_id),
        probe: doc.meta.probe ?? null,
        sensorType: doc.meta.sensorType,
        received_at: doc.meta.received_at?.toISOString?.() || doc.meta.received_at
      },
      measurements
    }

    return item
  }

  /**
   * extractMeasurements(doc, includeUnits)
   * Extracts measurement values from a telemetry document.
   * Compact mode: { metric: value }
   * Expanded mode: { metric: { value, unit?, accuracy? } }
   */
  function extractMeasurements (doc, includeUnits = false) {
    const reserved = new Set(['_id', 'timestamp', 'meta'])
    const measurements = {}

    for (const [key, value] of Object.entries(doc)) {
      if (reserved.has(key)) continue

      // Skip metadata-like fields that aren't measurements
      if (typeof value === 'object' && value !== null) continue

      if (includeUnits) {
        // Expanded mode: include unit and accuracy from meta.sensors if available
        const sensorMeta = doc.meta?.sensors?.[key] || {}
        const item = { value }

        if (sensorMeta.unit !== undefined) {
          item.unit = sensorMeta.unit
        }
        if (sensorMeta.accuracy !== undefined) {
          item.accuracy = sensorMeta.accuracy
        }

        measurements[key] = item
      } else {
        // Compact mode: just the value
        measurements[key] = value
      }
    }

    return measurements
  }

  function isActiveWithin (value, minutes) {
    if (!value) return false

    const ts = new Date(value).getTime()
    if (Number.isNaN(ts)) return false

    return Date.now() - ts < minutes * 60 * 1000
  }

  function normalizeProbeInactiveMinutes (value) {
    return Number.isFinite(value) && value > 0 ? value : 10
  }

  function normalizeMetrics (metrics) {
    if (!Array.isArray(metrics)) return []
    return metrics
      .map((metric) => (typeof metric === 'string' ? metric.trim() : ''))
      .filter(Boolean)
  }

  function resolveBucketMs (fromDate, toDate, targetPoints, candidates) {
    const spanMs = Math.max(1000, toDate.getTime() - fromDate.getTime())
    const rawBucketMs = Math.max(1000, Math.ceil(spanMs / Math.max(1, targetPoints)))
    const candidate = candidates.find((value) => value >= rawBucketMs)
    return candidate || rawBucketMs
  }

  return {
    listProbesForDevice,
    getLatestPerProbe,
    queryRange,
    aggregateRange
  }
}

module.exports = { createTelemetryReadService }
