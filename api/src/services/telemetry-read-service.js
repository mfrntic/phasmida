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
    24 * 60 * 60000,
    2 * 24 * 60 * 60000,
    7 * 24 * 60 * 60000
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
      probes,
      targetPoints = 1000,
      metrics
    } = options

    const now = new Date()
    const rawFrom = from ? new Date(from) : new Date(now.getTime() - 6 * 60 * 60 * 1000)
    const rawTo = to ? new Date(to) : now

    const safeTargetPoints = Math.max(50, Math.min(Number(targetPoints) || 1000, 5000))
    const bucketMs = resolveBucketMs(rawFrom, rawTo, safeTargetPoints, BUCKET_CANDIDATES_MS)
    const selectedMetrics = normalizeMetrics(metrics)

    // Long ranges hit a lot of telemetry. With explicit metrics we can group
    // in a single pass (avg/min/max per field) and cache the result briefly.
    if (selectedMetrics.length > 0) {
      const fromDate = new Date(Math.floor(rawFrom.getTime() / bucketMs) * bucketMs)
      const toDate = rawTo
      const probeList = normalizeProbeList(probe, probes)
      const cacheKey = [
        'agg', String(deviceId), probeList ? probeList.join('|') : '*', selectedMetrics.join(','),
        fromDate.getTime(), Math.floor(toDate.getTime() / cacheGranularityMs(bucketMs)), bucketMs
      ].join(':')
      return cached(cacheKey, cacheTtlMs(toDate.getTime() - fromDate.getTime()), async () => {
        const groupStage = { _id: { bucket: '$bucket', probe: '$meta.probe' } }
        selectedMetrics.forEach((metric, i) => {
          const field = `$${metric}`
          const numeric = { $cond: [{ $in: [{ $type: field }, ['double', 'int', 'long', 'decimal']] }, field, null] }
          groupStage[`a${i}`] = { $avg: numeric }
          groupStage[`n${i}`] = { $min: numeric }
          groupStage[`x${i}`] = { $max: numeric }
        })
        const docs = await col().aggregate([
          { $match: buildMatch(deviceId, fromDate, toDate, probeList) },
          { $addFields: { bucket: { $toDate: { $multiply: [{ $floor: { $divide: [{ $toLong: '$timestamp' }, bucketMs] } }, bucketMs] } } } },
          { $group: groupStage },
          { $sort: { '_id.bucket': 1, '_id.probe': 1 } }
        ], { allowDiskUse: true }).toArray()

        const data = docs.map((doc) => {
          const measurements = {}
          const measurementsMin = {}
          const measurementsMax = {}
          selectedMetrics.forEach((metric, i) => {
            if (typeof doc[`a${i}`] === 'number') measurements[metric] = doc[`a${i}`]
            if (typeof doc[`n${i}`] === 'number') measurementsMin[metric] = doc[`n${i}`]
            if (typeof doc[`x${i}`] === 'number') measurementsMax[metric] = doc[`x${i}`]
          })
          return {
            timestamp: doc._id.bucket?.toISOString?.() || doc._id.bucket,
            probe: doc._id.probe ?? null,
            measurements,
            measurementsMin,
            measurementsMax
          }
        }).filter((item) => Object.keys(item.measurements).length > 0)

        return {
          data,
          bucketMs,
          from: fromDate.toISOString(),
          to: toDate.toISOString(),
          targetPoints: safeTargetPoints
        }
      })
    }

    const fromDate = rawFrom
    const toDate = rawTo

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

  /**
   * summarizeRange(deviceId, { from, to, probes, metrics, timezone, targets })
   * One pass over the range: per-metric count/sum/sumSq/min/max (so callers can
   * merge several devices), how many readings fell inside each target, and an
   * hour-of-day profile in the given timezone.
   */
  async function summarizeRange (deviceId, options = {}) {
    const { from, to, probe, probes, metrics, timezone = 'UTC', targets = {} } = options
    const now = new Date()
    const toDate = to ? new Date(to) : now
    const rawFrom = from ? new Date(from) : new Date(now.getTime() - 24 * 60 * 60 * 1000)
    // Align "from" to the minute so repeated requests share a cache entry.
    const fromDate = new Date(Math.floor(rawFrom.getTime() / 60000) * 60000)
    const selectedMetrics = normalizeMetrics(metrics)
    if (selectedMetrics.length === 0) {
      return { from: fromDate.toISOString(), to: toDate.toISOString(), timezone, metrics: {}, hourly: [] }
    }
    const probeList = normalizeProbeList(probe, probes)
    const span = toDate.getTime() - fromDate.getTime()
    const targetKey = selectedMetrics.map((m) => targets[m] ? `${m}=${targets[m].min}..${targets[m].max}` : '').join(',')
    const cacheKey = [
      'sum', String(deviceId), probeList ? probeList.join('|') : '*', selectedMetrics.join(','), timezone, targetKey,
      fromDate.getTime(), Math.floor(toDate.getTime() / cacheGranularityMs(span / 500))
    ].join(':')

    return cached(cacheKey, cacheTtlMs(span), async () => {
      const statsGroup = { _id: null }
      const hourlyGroup = { _id: { $hour: { date: '$timestamp', timezone } } }
      selectedMetrics.forEach((metric, i) => {
        const field = `$${metric}`
        const isNum = { $in: [{ $type: field }, ['double', 'int', 'long', 'decimal']] }
        statsGroup[`c${i}`] = { $sum: { $cond: [isNum, 1, 0] } }
        statsGroup[`s${i}`] = { $sum: { $cond: [isNum, field, 0] } }
        statsGroup[`q${i}`] = { $sum: { $cond: [isNum, { $multiply: [field, field] }, 0] } }
        statsGroup[`n${i}`] = { $min: { $cond: [isNum, field, null] } }
        statsGroup[`x${i}`] = { $max: { $cond: [isNum, field, null] } }
        const t = targets[metric]
        if (t && Number.isFinite(t.min) && Number.isFinite(t.max)) {
          statsGroup[`t${i}`] = {
            $sum: { $cond: [{ $and: [isNum, { $gte: [field, t.min] }, { $lte: [field, t.max] }] }, 1, 0] }
          }
          statsGroup[`b${i}`] = {
            $sum: { $cond: [{ $and: [isNum, { $lt: [field, t.min] }] }, 1, 0] }
          }
        }
        hourlyGroup[`c${i}`] = { $sum: { $cond: [isNum, 1, 0] } }
        hourlyGroup[`s${i}`] = { $sum: { $cond: [isNum, field, 0] } }
      })

      const [result] = await col().aggregate([
        { $match: buildMatch(deviceId, fromDate, toDate, probeList) },
        { $facet: { stats: [{ $group: statsGroup }], hourly: [{ $group: hourlyGroup }, { $sort: { _id: 1 } }] } }
      ], { allowDiskUse: true }).toArray()

      const statsDoc = result?.stats?.[0] || {}
      const metricsOut = {}
      selectedMetrics.forEach((metric, i) => {
        const count = statsDoc[`c${i}`] || 0
        if (count === 0) return
        metricsOut[metric] = {
          count,
          sum: statsDoc[`s${i}`],
          sumSq: statsDoc[`q${i}`],
          min: statsDoc[`n${i}`],
          max: statsDoc[`x${i}`],
          ...(statsDoc[`t${i}`] !== undefined ? { inTarget: statsDoc[`t${i}`], belowTarget: statsDoc[`b${i}`] || 0 } : {})
        }
      })
      const hourly = (result?.hourly || []).map((doc) => {
        const entry = { hour: doc._id, metrics: {} }
        selectedMetrics.forEach((metric, i) => {
          if (doc[`c${i}`] > 0) entry.metrics[metric] = { count: doc[`c${i}`], sum: doc[`s${i}`] }
        })
        return entry
      })

      return { from: fromDate.toISOString(), to: toDate.toISOString(), timezone, metrics: metricsOut, hourly }
    })
  }

  function buildMatch (deviceId, fromDate, toDate, probeList) {
    const match = { 'meta.device_id': deviceId, timestamp: { $gte: fromDate, $lte: toDate } }
    if (probeList) match['meta.probe'] = probeList.length === 1 ? probeList[0] : { $in: probeList }
    return match
  }

  // Probe filter: a single `probe` (legacy) or a list. '__legacy' or '' means
  // readings without a probe name. Returns null for "all probes".
  function normalizeProbeList (probe, probes) {
    const list = Array.isArray(probes) ? probes : (probe !== undefined ? [probe] : null)
    if (!list) return null
    const normalized = list.map((p) => (p === null || p === '' || p === '__legacy' ? null : String(p)))
    return [...new Set(normalized)].sort((a, b) => String(a).localeCompare(String(b)))
  }

  // Small in-process cache: long ranges are expensive and change slowly.
  const cache = new Map()
  const CACHE_MAX_ENTRIES = 500

  function cacheTtlMs (spanMs) {
    const day = 24 * 60 * 60 * 1000
    if (spanMs > 60 * day) return 30 * 60 * 1000
    if (spanMs > 7 * day) return 10 * 60 * 1000
    if (spanMs > day) return 3 * 60 * 1000
    return 30 * 1000
  }

  // How far "to" may move before the cache key changes.
  function cacheGranularityMs (bucketMs) {
    return Math.max(30000, Math.min(Number(bucketMs) || 60000, 30 * 60 * 1000))
  }

  async function cached (key, ttlMs, compute) {
    const hit = cache.get(key)
    const now = Date.now()
    if (hit && hit.expires > now) return hit.value
    const promise = compute()
    cache.set(key, { expires: now + ttlMs, value: promise })
    try {
      const value = await promise
      if (cache.size > CACHE_MAX_ENTRIES) {
        for (const [k, v] of cache) {
          if (v.expires <= now || cache.size > CACHE_MAX_ENTRIES) cache.delete(k)
          if (cache.size <= CACHE_MAX_ENTRIES * 0.8) break
        }
      }
      return value
    } catch (err) {
      cache.delete(key)
      throw err
    }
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
    aggregateRange,
    summarizeRange
  }
}

module.exports = { createTelemetryReadService }
