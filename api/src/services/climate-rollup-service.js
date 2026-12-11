'use strict'

/**
 * Climate rollups.
 *
 * Raw telemetry is far too large to scan for "average night temperature over
 * the last year". We keep one small document per device, probe and UTC hour in
 * `climate_hourly` with, for every numeric metric, the reading count, sum, sum
 * of squares, min and max. Everything climatological (day/night means, daily
 * extremes, months, typical day) is derived from these.
 *
 * Rollups are idempotent: an hour is always recomputed from raw telemetry and
 * replaced, so re-running a window (or several API instances doing it) is safe.
 */

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

const HOURLY_COLLECTION = 'climate_hourly'
const STATE_COLLECTION = 'climate_rollup_state'
const BACKFILL_STATE_ID = 'backfill'

function createClimateRollupService (db, { log } = {}) {
  const telemetry = () => db.collection('telemetry')
  const hourly = () => db.collection(HOURLY_COLLECTION)
  const state = () => db.collection(STATE_COLLECTION)

  async function ensureIndexes () {
    await hourly().createIndex({ device_id: 1, hour: 1 })
  }

  /**
   * Recompute every hour that starts within [from, to) for all devices.
   * `from` is floored to the hour; the window should not be much larger than a
   * day so a single aggregation stays light.
   */
  async function rollupWindow (from, to) {
    const start = new Date(Math.floor(from.getTime() / HOUR_MS) * HOUR_MS)
    const end = new Date(Math.ceil(to.getTime() / HOUR_MS) * HOUR_MS)
    if (end <= start) return 0

    const pipeline = [
      { $match: { timestamp: { $gte: start, $lt: end } } },
      {
        $project: {
          d: '$meta.device_id',
          p: { $ifNull: ['$meta.probe', null] },
          h: { $dateTrunc: { date: '$timestamp', unit: 'hour' } },
          kv: {
            $filter: {
              input: { $objectToArray: '$$ROOT' },
              as: 'e',
              cond: {
                $and: [
                  { $not: { $in: ['$$e.k', ['_id', 'timestamp', 'meta']] } },
                  { $in: [{ $type: '$$e.v' }, ['double', 'int', 'long', 'decimal']] }
                ]
              }
            }
          }
        }
      },
      { $unwind: '$kv' },
      {
        $group: {
          _id: { d: '$d', p: '$p', h: '$h', k: '$kv.k' },
          n: { $sum: 1 },
          s: { $sum: '$kv.v' },
          q: { $sum: { $multiply: ['$kv.v', '$kv.v'] } },
          mn: { $min: '$kv.v' },
          mx: { $max: '$kv.v' }
        }
      },
      {
        $group: {
          _id: { d: '$_id.d', p: '$_id.p', h: '$_id.h' },
          m: { $push: { k: '$_id.k', v: { n: '$n', s: '$s', q: '$q', mn: '$mn', mx: '$mx' } } }
        }
      },
      {
        $project: {
          _id: 1,
          device_id: '$_id.d',
          probe: '$_id.p',
          hour: '$_id.h',
          metrics: { $arrayToObject: '$m' },
          updated_at: '$$NOW'
        }
      },
      { $merge: { into: HOURLY_COLLECTION, on: '_id', whenMatched: 'replace', whenNotMatched: 'insert' } }
    ]

    await telemetry().aggregate(pipeline, { allowDiskUse: true }).toArray()
    return Math.round((end - start) / HOUR_MS)
  }

  /** Recent hours: called on a short interval. */
  async function rollupRecent (now = new Date(), lookbackMs = 2 * HOUR_MS) {
    return rollupWindow(new Date(now.getTime() - lookbackMs), now)
  }

  /**
   * One backfill step: rolls up the day before the stored cursor, walking back
   * to the oldest telemetry. Returns false once history is complete.
   */
  async function backfillStep (now = new Date()) {
    let doc = await state().findOne({ _id: BACKFILL_STATE_ID })
    if (doc?.done) return false

    if (!doc) {
      const oldest = await telemetry().find({}, { projection: { timestamp: 1 } }).sort({ timestamp: 1 }).limit(1).toArray()
      if (oldest.length === 0) return false
      doc = {
        _id: BACKFILL_STATE_ID,
        cursor: new Date(Math.floor(now.getTime() / HOUR_MS) * HOUR_MS),
        oldest: oldest[0].timestamp,
        done: false,
        started_at: now
      }
      await state().insertOne(doc)
    }

    const to = new Date(doc.cursor)
    const from = new Date(to.getTime() - DAY_MS)
    await rollupWindow(from, to)

    const done = from <= new Date(doc.oldest)
    await state().updateOne(
      { _id: BACKFILL_STATE_ID },
      { $set: { cursor: from, done, updated_at: new Date(), ...(done ? { finished_at: new Date() } : {}) } }
    )
    if (done && log) log.info('climate backfill finished')
    return !done
  }

  async function getBackfillState () {
    return state().findOne({ _id: BACKFILL_STATE_ID })
  }

  return { ensureIndexes, rollupWindow, rollupRecent, backfillStep, getBackfillState }
}

/**
 * Background loop: keeps recent hours fresh and walks the backfill back in
 * small steps so it never hogs the database.
 */
function createClimateRollupWorker ({ db, log, recentIntervalMs = 10 * 60 * 1000, backfillIntervalMs = 5000 }) {
  const service = createClimateRollupService(db, { log })
  let recentTimer = null
  let backfillTimer = null
  let recentBusy = false
  let backfillBusy = false
  let lastError = null

  async function runRecent () {
    if (recentBusy) return
    recentBusy = true
    try {
      await service.rollupRecent()
    } catch (err) {
      lastError = err.message
      log.warn({ err }, 'climate rollup (recent) failed')
    } finally {
      recentBusy = false
    }
  }

  async function runBackfill () {
    if (backfillBusy) return
    backfillBusy = true
    try {
      const more = await service.backfillStep()
      if (!more && backfillTimer) {
        clearInterval(backfillTimer)
        backfillTimer = null
      }
    } catch (err) {
      lastError = err.message
      log.warn({ err }, 'climate backfill step failed')
    } finally {
      backfillBusy = false
    }
  }

  async function start () {
    await service.ensureIndexes()
    recentTimer = setInterval(() => { void runRecent() }, recentIntervalMs)
    recentTimer.unref()
    backfillTimer = setInterval(() => { void runBackfill() }, backfillIntervalMs)
    backfillTimer.unref()
    void runRecent()
    log.info({ recentIntervalMs, backfillIntervalMs }, 'climate rollup worker started')
  }

  async function stop () {
    if (recentTimer) clearInterval(recentTimer)
    if (backfillTimer) clearInterval(backfillTimer)
    recentTimer = null
    backfillTimer = null
  }

  return { start, stop, service, getStatus: () => ({ lastError }) }
}

module.exports = {
  HOURLY_COLLECTION,
  createClimateRollupService,
  createClimateRollupWorker
}
