'use strict'

const { HOURLY_COLLECTION } = require('./climate-rollup-service')

/**
 * Climatology for a biosystem, read from the hourly rollups (climate_hourly).
 *
 * The aggregation groups rollup hours by local date and day/night (per the
 * biosystem's day window) so the database returns at most a few thousand
 * small rows even for a year; the rest (period summaries, previous-period
 * comparison, months) is plain arithmetic here.
 */

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

const PERIODS = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  '1y': 365
}

const DEFAULT_DAY_WINDOW = { start: '08:00', end: '20:00' }

function toMinute (hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number)
  return h * 60 + m
}

function createClimateReadService (db) {
  const hourly = () => db.collection(HOURLY_COLLECTION)
  const cache = new Map()
  const CACHE_TTL_MS = 5 * 60 * 1000
  const CACHE_MAX = 300

  /**
   * @param {object} options
   * @param {ObjectId[]} options.deviceIds
   * @param {Array<{deviceId: ObjectId, probe: string|null}>|null} options.probes  limit to these sources
   * @param {string} options.period   7d | 30d | 90d | 1y
   * @param {string} options.timezone IANA timezone
   * @param {{start:string,end:string}} options.dayWindow
   * @param {Object<string,{min:number,max:number}>} options.targets raw-unit targets
   * @param {string[]} options.metrics
   */
  async function getClimate (options) {
    const { deviceIds, probes, period, timezone, metrics } = options
    const dayWindow = options.dayWindow || DEFAULT_DAY_WINDOW
    const targets = options.targets || {}
    const days = PERIODS[period] || 30
    const now = Date.now()

    const key = JSON.stringify([
      deviceIds.map(String).sort(), probes && probes.map((p) => `${p.deviceId}:${p.probe}`).sort(),
      period, timezone, dayWindow, targets, metrics, Math.floor(now / CACHE_TTL_MS)
    ])
    const hit = cache.get(key)
    if (hit) return hit

    const promise = compute({ deviceIds, probes, days, timezone, dayWindow, targets, metrics, now })
    cache.set(key, promise)
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value)
    try {
      return await promise
    } catch (err) {
      cache.delete(key)
      throw err
    }
  }

  async function compute ({ deviceIds, probes, days, timezone, dayWindow, targets, metrics, now }) {
    // Current period plus the one before it, for the comparison.
    const periodStart = new Date(Math.floor((now - days * DAY_MS) / HOUR_MS) * HOUR_MS)
    const previousStart = new Date(periodStart.getTime() - days * DAY_MS)

    const match = { device_id: { $in: deviceIds }, hour: { $gte: previousStart } }
    if (probes && probes.length > 0) {
      match.$or = probes.map((p) => ({ device_id: p.deviceId, probe: p.probe }))
    }

    // Day window in local minutes since midnight; may wrap past midnight.
    const startMin = toMinute(dayWindow.start)
    const endMin = toMinute(dayWindow.end)
    const localMinute = {
      $add: [
        { $multiply: [{ $hour: { date: '$hour', timezone } }, 60] },
        { $minute: { date: '$hour', timezone } }
      ]
    }
    // An hour counts as day when its midpoint falls inside the window.
    const midMinute = { $mod: [{ $add: [localMinute, 30] }, 1440] }
    const isDay = startMin < endMin
      ? { $and: [{ $gte: [midMinute, startMin] }, { $lt: [midMinute, endMin] }] }
      : { $or: [{ $gte: [midMinute, startMin] }, { $lt: [midMinute, endMin] }] }

    const metricFilter = { $in: ['$$e.k', metrics] }
    const targetBranches = Object.entries(targets)
      .filter(([m, t]) => metrics.includes(m) && Number.isFinite(t?.min) && Number.isFinite(t?.max))
      .map(([m, t]) => ({ case: { $eq: ['$m.k', m] }, then: [t.min, t.max] }))
    const targetRange = targetBranches.length > 0
      ? { $switch: { branches: targetBranches, default: null } }
      : null
    const hourMean = { $divide: ['$m.v.s', '$m.v.n'] }

    const rows = await hourly().aggregate([
      { $match: match },
      {
        $project: {
          hour: 1,
          prev: { $lt: ['$hour', periodStart] },
          date: { $dateToString: { format: '%Y-%m-%d', date: '$hour', timezone } },
          localHour: { $hour: { date: '$hour', timezone } },
          isDay,
          m: { $filter: { input: { $objectToArray: '$metrics' }, as: 'e', cond: metricFilter } }
        }
      },
      { $unwind: '$m' },
      { $match: { 'm.v.n': { $gt: 0 } } },
      {
        $addFields: {
          target: targetRange,
          mean: hourMean
        }
      },
      {
        $facet: {
          daily: [
            {
              $group: {
                _id: { date: '$date', prev: '$prev', day: '$isDay', k: '$m.k' },
                n: { $sum: '$m.v.n' },
                s: { $sum: '$m.v.s' },
                mn: { $min: '$m.v.mn' },
                mx: { $max: '$m.v.mx' },
                hours: { $sum: 1 },
                inHours: {
                  $sum: {
                    $cond: [
                      { $and: [{ $ne: ['$target', null] }, { $gte: ['$mean', { $arrayElemAt: ['$target', 0] }] }, { $lte: ['$mean', { $arrayElemAt: ['$target', 1] }] }] },
                      1, 0
                    ]
                  }
                },
                belowHours: {
                  $sum: { $cond: [{ $and: [{ $ne: ['$target', null] }, { $lt: ['$mean', { $arrayElemAt: ['$target', 0] }] }] }, 1, 0] }
                }
              }
            }
          ],
          profile: [
            { $match: { prev: false } },
            { $group: { _id: { h: '$localHour', k: '$m.k' }, n: { $sum: '$m.v.n' }, s: { $sum: '$m.v.s' } } }
          ],
          coverage: [
            { $match: { prev: false } },
            { $group: { _id: null, first: { $min: '$hour' }, last: { $max: '$hour' } } }
          ]
        }
      }
    ], { allowDiskUse: true }).toArray()

    const facet = rows[0] || { daily: [], profile: [], coverage: [] }
    return shape({ facet, metrics, targets, days, timezone, dayWindow, periodStart, now })
  }

  return { getClimate }
}

function emptyAcc () {
  return { n: 0, s: 0, mn: Infinity, mx: -Infinity, hours: 0, inHours: 0, belowHours: 0 }
}

function addTo (acc, row) {
  acc.n += row.n
  acc.s += row.s
  acc.mn = Math.min(acc.mn, row.mn)
  acc.mx = Math.max(acc.mx, row.mx)
  acc.hours += row.hours
  acc.inHours += row.inHours
  acc.belowHours += row.belowHours
}

function finish (acc) {
  if (!acc || acc.n === 0) return null
  return { mean: acc.s / acc.n, min: acc.mn, max: acc.mx }
}

function shape ({ facet, metrics, targets, days, timezone, dayWindow, periodStart, now }) {
  const hasTarget = (m) => Number.isFinite(targets[m]?.min) && Number.isFinite(targets[m]?.max)

  // date -> metric -> { day, night, all } accumulators, per period
  const byPeriod = { current: new Map(), previous: new Map() }
  for (const row of facet.daily) {
    const bucket = row._id.prev ? byPeriod.previous : byPeriod.current
    if (!bucket.has(row._id.date)) bucket.set(row._id.date, {})
    const dayEntry = bucket.get(row._id.date)
    const slot = dayEntry[row._id.k] || (dayEntry[row._id.k] = { day: emptyAcc(), night: emptyAcc(), all: emptyAcc() })
    addTo(row._id.day ? slot.day : slot.night, row)
    addTo(slot.all, row)
  }

  function summarize (map) {
    const out = {}
    for (const metric of metrics) {
      const day = emptyAcc()
      const night = emptyAcc()
      const all = emptyAcc()
      const dailyMins = []
      const dailyMaxs = []
      let warmest = null
      let coldest = null
      for (const [date, entry] of map) {
        const slot = entry[metric]
        if (!slot) continue
        addTo(day, slot.day)
        addTo(night, slot.night)
        addTo(all, slot.all)
        // Daily extremes only from reasonably complete days.
        if (slot.all.hours >= 18) {
          dailyMins.push(slot.all.mn)
          dailyMaxs.push(slot.all.mx)
        }
        if (!warmest || slot.all.mx > warmest.value) warmest = { value: slot.all.mx, date }
        if (!coldest || slot.all.mn < coldest.value) coldest = { value: slot.all.mn, date }
      }
      if (all.n === 0) continue
      const avg = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null)
      const dayMean = day.n ? day.s / day.n : null
      const nightMean = night.n ? night.s / night.n : null
      out[metric] = {
        mean: all.s / all.n,
        dayMean,
        nightMean,
        dayNightDiff: dayMean != null && nightMean != null ? dayMean - nightMean : null,
        avgDailyMin: avg(dailyMins),
        avgDailyMax: avg(dailyMaxs),
        highest: warmest,
        lowest: coldest,
        hours: all.hours,
        ...(hasTarget(metric) && all.hours > 0
          ? {
              inTargetPct: (all.inHours / all.hours) * 100,
              belowTargetPct: (all.belowHours / all.hours) * 100,
              aboveTargetPct: ((all.hours - all.inHours - all.belowHours) / all.hours) * 100
            }
          : {})
      }
    }
    return out
  }

  const dailyList = [...byPeriod.current.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, entry]) => {
      const values = {}
      for (const metric of metrics) {
        const slot = entry[metric]
        if (!slot) continue
        values[metric] = { day: finish(slot.day), night: finish(slot.night), all: finish(slot.all), hours: slot.all.hours }
      }
      return { date, metrics: values }
    })

  // Months (calendar, local) for longer periods.
  const monthMap = new Map()
  for (const [date, entry] of byPeriod.current) {
    const month = date.slice(0, 7)
    if (!monthMap.has(month)) monthMap.set(month, new Map())
    monthMap.get(month).set(date, entry)
  }
  const months = [...monthMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, map]) => ({ month, days: map.size, metrics: summarize(map) }))

  const profileAcc = {}
  for (const row of facet.profile) {
    const h = row._id.h
    if (!profileAcc[h]) profileAcc[h] = {}
    profileAcc[h][row._id.k] = row.n ? row.s / row.n : null
  }
  const profile = Array.from({ length: 24 }, (_, hour) => ({ hour, metrics: profileAcc[hour] || {} }))

  const coverage = facet.coverage[0] || null

  return {
    periodDays: days,
    from: periodStart.toISOString(),
    to: new Date(now).toISOString(),
    timezone,
    dayWindow,
    metrics,
    dataFrom: coverage?.first ? new Date(coverage.first).toISOString() : null,
    summary: summarize(byPeriod.current),
    previous: summarize(byPeriod.previous),
    daily: dailyList,
    months,
    profile
  }
}

module.exports = { createClimateReadService, PERIODS, DEFAULT_DAY_WINDOW }
