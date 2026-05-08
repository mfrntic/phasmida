'use strict'

const { randomUUID } = require('node:crypto')
const { ObjectId } = require('mongodb')
const { compileFixedScene, DAYS } = require('./compiler')

const DEFAULT_TICK_MS = 20000
const DEFAULT_REFRESH_BEFORE_MS = 10 * 60 * 1000

function createSceneWorker ({ db, mqttClient, log, tickMs = DEFAULT_TICK_MS, refreshBeforeMs = DEFAULT_REFRESH_BEFORE_MS }) {
  let timer = null
  let running = false
  let tickInProgress = false
  let lastTickAt = null
  let lastError = null

  async function start () {
    if (running) return
    running = true
    timer = setInterval(() => {
      void tick()
    }, tickMs)
    timer.unref()
    void tick()
    log.info({ tickMs, refreshBeforeMs }, 'scene worker started')
  }

  async function stop () {
    running = false
    if (timer) {
      clearInterval(timer)
      timer = null
    }
    log.info('scene worker stopped')
  }

  async function trigger () {
    if (!running) return
    void tick()
  }

  function getStatus () {
    return {
      enabled: true,
      running,
      tick_in_progress: tickInProgress,
      tick_ms: tickMs,
      refresh_before_ms: refreshBeforeMs,
      last_tick_at: lastTickAt,
      last_error: lastError
    }
  }

  async function tick () {
    if (!running || tickInProgress) return
    tickInProgress = true

    try {
      const now = new Date()
      const assignments = await db.collection('scene_assignments').find({
        enabled: true,
        $and: [
          {
            $or: [
              { startsAt: { $exists: false } },
              { startsAt: null },
              { startsAt: { $lte: now } }
            ]
          },
          {
            $or: [
              { endsAt: { $exists: false } },
              { endsAt: null },
              { endsAt: { $gt: now } }
            ]
          }
        ]
      }).toArray()

      for (const assignment of assignments) {
        await processAssignment(assignment, now)
      }

      lastTickAt = now
      lastError = null
    } catch (err) {
      lastError = err.message
      log.error({ err }, 'scene worker tick failed')
    } finally {
      tickInProgress = false
    }
  }

  async function processAssignment (assignment, now) {
    const deviceId = assignment.deviceId
    const runtimeCol = db.collection('scene_runtime')

    const scene = await db.collection('scenes').findOne({ _id: assignment.sceneId })
    if (!scene) {
      await runtimeCol.updateOne(
        { deviceId },
        { $set: { deviceId, sceneAssignmentId: assignment._id, lastTickAt: now, lastError: 'SCENE_NOT_FOUND' } },
        { upsert: true }
      )
      return
    }

    const sceneVersion = resolveSceneVersion(scene, assignment)
    if (!sceneVersion) {
      await runtimeCol.updateOne(
        { deviceId },
        { $set: { deviceId, sceneAssignmentId: assignment._id, lastTickAt: now, lastError: 'SCENE_VERSION_NOT_RESOLVED' } },
        { upsert: true }
      )
      return
    }

    const planBundle = await ensurePlan({ sceneId: scene._id, sceneVersion, now })
    if (!planBundle?.plan) {
      await runtimeCol.updateOne(
        { deviceId },
        { $set: { deviceId, sceneAssignmentId: assignment._id, lastTickAt: now, lastError: 'PLAN_NOT_AVAILABLE' } },
        { upsert: true }
      )
      return
    }

    const { plan, effectiveDate } = planBundle
    const desired = evaluateDesiredState(plan, now)

    if (!desired) {
      await runtimeCol.updateOne(
        { deviceId },
        {
          $set: {
            deviceId,
            sceneAssignmentId: assignment._id,
            sceneId: scene._id,
            sceneVersion,
            effectiveDate,
            lastTickAt: now,
            lastDesiredState: null,
            lastError: 'NO_DESIRED_STATE'
          }
        },
        { upsert: true }
      )
      return
    }

    const statusDoc = await db.collection('device_status').findOne(
      { device_id: deviceId },
      { projection: { online: 1 } }
    )
    const online = statusDoc?.online === true

    const runtime = await runtimeCol.findOne({ deviceId })

    if (!online) {
      await runtimeCol.updateOne(
        { deviceId },
        {
          $set: {
            deviceId,
            sceneAssignmentId: assignment._id,
            sceneId: scene._id,
            sceneVersion,
            effectiveDate,
            lastTickAt: now,
            lastDesiredState: desired,
            lastError: null
          }
        },
        { upsert: true }
      )
      return
    }

    const shouldSend = !sameState(runtime?.lastSentState, desired)
    const shouldRefresh = !runtime?.lastCommandAt || (now.getTime() - new Date(runtime.lastCommandAt).getTime()) >= refreshBeforeMs

    if (!shouldSend && !shouldRefresh) {
      await runtimeCol.updateOne(
        { deviceId },
        {
          $set: {
            deviceId,
            sceneAssignmentId: assignment._id,
            sceneId: scene._id,
            sceneVersion,
            effectiveDate,
            lastTickAt: now,
            lastDesiredState: desired,
            lastError: null
          }
        },
        { upsert: true }
      )
      return
    }

    const device = await db.collection('devices').findOne({ _id: deviceId }, { projection: { mac_address: 1 } })
    const slug = normalizeMacToSlug(device?.mac_address)
    if (!slug) {
      await runtimeCol.updateOne(
        { deviceId },
        {
          $set: {
            deviceId,
            sceneAssignmentId: assignment._id,
            sceneId: scene._id,
            sceneVersion,
            effectiveDate,
            lastTickAt: now,
            lastDesiredState: desired,
            lastError: 'DEVICE_SLUG_INVALID'
          }
        },
        { upsert: true }
      )
      return
    }

    // Re-read assignment to guard against scene-stop running concurrently during a long tick.
    // Without this check, the worker could publish a set-light command AFTER scene-stop sent its
    // OFF command, leaving the device on.
    const freshAssignment = await db.collection('scene_assignments').findOne(
      { _id: assignment._id },
      { projection: { enabled: 1, endsAt: 1 } }
    )
    if (!freshAssignment?.enabled || (freshAssignment.endsAt && freshAssignment.endsAt <= now)) {
      log.info({ deviceId: String(deviceId) }, 'scene worker: assignment disabled mid-tick, skipping dispatch')
      return
    }

    const cmdId = randomUUID()
    const command = {
      cmdId,
      type: 'set-light',
      issuedAt: now.getTime(),
      ttlMs: 30000,
      params: {
        targetColor: desired.color,
        brightness: desired.brightness,
        fadeMs: desired.fadeMs,
        holdMs: 0
      }
    }

    await db.collection('command_log').updateOne(
      { cmdId },
      {
        $set: {
          device_id: deviceId,
          cmdId,
          command_type: 'set-light',
          status: 'sent',
          issued_at: now,
          scene_assignment_id: assignment._id,
          scene_id: scene._id,
          scene_version: sceneVersion
        }
      },
      { upsert: true }
    )

    const minuteInZone = getMinuteInTimezonePrecise(now, plan.timezone)
    log.debug({
      deviceId: String(deviceId),
      color: desired.color,
      brightness: desired.brightness,
      minuteInZone: Math.round(minuteInZone * 10) / 10,
      cmdId,
      shouldRefresh: !shouldSend
    }, 'scene worker dispatching interpolated state')

    try {
      mqttClient.publish(`phasmida/${slug}/cmd`, JSON.stringify(command), { qos: 1, retain: false })
    } catch (err) {
      await runtimeCol.updateOne(
        { deviceId },
        {
          $set: {
            deviceId,
            sceneAssignmentId: assignment._id,
            sceneId: scene._id,
            sceneVersion,
            effectiveDate,
            lastTickAt: now,
            lastDesiredState: desired,
            lastError: `COMMAND_DISPATCH_FAILED: ${err.message}`
          }
        },
        { upsert: true }
      )
      return
    }

    await runtimeCol.updateOne(
      { deviceId },
      {
        $set: {
          deviceId,
          sceneAssignmentId: assignment._id,
          sceneId: scene._id,
          sceneVersion,
          effectiveDate,
          lastTickAt: now,
          lastDesiredState: desired,
          lastSentState: desired,
          lastCommandAt: now,
          lastCmdId: cmdId,
          lastError: null
        }
      },
      { upsert: true }
    )
  }

  function resolveSceneVersion (scene, assignment) {
    if (assignment.sceneVersionPolicy === 'pinned') {
      return assignment.sceneVersion || null
    }
    return scene.activeVersion || null
  }

  async function ensurePlan ({ sceneId, sceneVersion, now }) {
    const sceneVersionDoc = await db.collection('scene_versions').findOne({ sceneId, version: sceneVersion })
    if (!sceneVersionDoc) return null

    const timezone = sceneVersionDoc.normalizedMeta?.timezone || 'UTC'
    const effectiveDate = getDateInTimezone(now, timezone)

    const existing = await db.collection('scene_compiled_daily').findOne({
      sceneId,
      sceneVersion,
      effectiveDate
    })

    if (existing?.compiledPlan) {
      return { plan: existing.compiledPlan, effectiveDate }
    }

    try {
      const compiled = compileFixedScene({
        yamlSource: sceneVersionDoc.yamlSource,
        sceneId,
        sceneVersion,
        effectiveDate
      })

      await db.collection('scene_compiled_daily').updateOne(
        { sceneId, sceneVersion, effectiveDate },
        {
          $set: {
            sceneId,
            sceneVersion,
            effectiveDate,
            timezone: compiled.timezone,
            days: compiled.days,
            compiledPlan: compiled,
            compileSourceHash: compiled.sourceHash,
            compiledAt: compiled.compiledAt
          }
        },
        { upsert: true }
      )

      await db.collection('scene_versions').updateOne(
        { _id: sceneVersionDoc._id },
        { $set: { compileStatus: 'ok', compileErrors: [] } }
      )

      return { plan: compiled, effectiveDate }
    } catch (err) {
      await db.collection('scene_versions').updateOne(
        { _id: sceneVersionDoc._id },
        {
          $set: {
            compileStatus: 'failed',
            compileErrors: [{ code: err.code || 'COMPILE_ERROR', message: err.message }]
          }
        }
      )

      const fallback = await db.collection('scene_compiled_daily').find(
        { sceneId, sceneVersion },
        { sort: { effectiveDate: -1 }, limit: 1 }
      ).next()

      if (fallback?.compiledPlan) {
        return { plan: fallback.compiledPlan, effectiveDate: fallback.effectiveDate }
      }

      return null
    }
  }

  return {
    start,
    stop,
    trigger,
    getStatus
  }
}

function evaluateDesiredState (plan, now) {
  if (!plan || !Array.isArray(plan.segments) || plan.segments.length === 0) return null
  const day = getDayInTimezone(now, plan.timezone)
  if (!plan.days?.includes(day)) return null

  const minute = getMinuteInTimezonePrecise(now, plan.timezone)

  let active = null
  let activeIndex = -1
  for (let i = 0; i < plan.segments.length; i += 1) {
    const segment = plan.segments[i]
    if (minute >= segment.startMinute && minute < segment.endMinute) {
      active = segment
      activeIndex = i
      break
    }
  }

  if (!active) {
    active = plan.segments[plan.segments.length - 1]
    activeIndex = plan.segments.length - 1
  }

  const next = plan.segments[activeIndex + 1] || null

  // Worker computes the exact interpolated state for the current moment in time.
  // Firmware receives an absolute target with fadeMs=0 every tick — no cumulative drift.

  if (!next) {
    return {
      color: active.state.color,
      brightness: active.state.brightness,
      fadeMs: 0
    }
  }

  const spanMinutes = Math.max(0, active.endMinute - active.startMinute)
  if (spanMinutes <= 0) {
    return {
      color: active.state.color,
      brightness: active.state.brightness,
      fadeMs: 0
    }
  }

  const progress = clamp01((minute - active.startMinute) / spanMinutes)
  const color = interpolateHexColor(active.state.color, next.state.color, progress)
  const brightness = Math.round(lerp(active.state.brightness, next.state.brightness, progress))

  return {
    color,
    brightness,
    fadeMs: 0
  }
}

function getDateInTimezone (date, timezone) {
  const parts = datePartsInTimezone(date, timezone)
  return `${parts.year}-${parts.month}-${parts.day}`
}

function getDayInTimezone (date, timezone) {
  const day = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: timezone }).format(date)
  return day.toLowerCase()
}

function getMinuteInTimezone (date, timezone) {
  const parts = datePartsInTimezone(date, timezone)
  return (Number.parseInt(parts.hour, 10) * 60) + Number.parseInt(parts.minute, 10)
}

function getMinuteInTimezonePrecise (date, timezone) {
  const parts = datePartsInTimezone(date, timezone)
  const hour = Number.parseInt(parts.hour, 10)
  const minute = Number.parseInt(parts.minute, 10)
  const second = Number.parseInt(parts.second || '0', 10)
  return (hour * 60) + minute + (second / 60)
}

function datePartsInTimezone (date, timezone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date)

  const out = {}
  for (const part of parts) {
    if (part.type !== 'literal') {
      out[part.type] = part.value
    }
  }

  return out
}

function sameState (a, b) {
  if (!a || !b) return false
  // fadeMs is always 0 in interpolated mode — compare only color and brightness.
  return a.color === b.color && a.brightness === b.brightness
}

function lerp (from, to, t) {
  return from + ((to - from) * t)
}

function clamp01 (value) {
  if (value < 0) return 0
  if (value > 1) return 1
  return value
}

function interpolateHexColor (fromHex, toHex, t) {
  const from = parseHexColor(fromHex)
  const to = parseHexColor(toHex)

  if (!from || !to) {
    return typeof toHex === 'string' ? toHex : fromHex
  }

  const r = Math.round(lerp(from.r, to.r, t))
  const g = Math.round(lerp(from.g, to.g, t))
  const b = Math.round(lerp(from.b, to.b, t))

  return toHexColor(r, g, b)
}

function parseHexColor (value) {
  if (typeof value !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value)) return null
  return {
    r: Number.parseInt(value.slice(1, 3), 16),
    g: Number.parseInt(value.slice(3, 5), 16),
    b: Number.parseInt(value.slice(5, 7), 16)
  }
}

function toHexColor (r, g, b) {
  const rr = clampByte(r).toString(16).padStart(2, '0')
  const gg = clampByte(g).toString(16).padStart(2, '0')
  const bb = clampByte(b).toString(16).padStart(2, '0')
  return `#${rr}${gg}${bb}`.toUpperCase()
}

function clampByte (value) {
  if (value < 0) return 0
  if (value > 255) return 255
  return value
}

function normalizeMacToSlug (macAddress) {
  if (typeof macAddress !== 'string') return null
  const normalized = macAddress.replace(/[^a-fA-F0-9]/g, '').toLowerCase()
  return normalized.length === 12 ? normalized : null
}

module.exports = {
  DAYS,
  DEFAULT_TICK_MS,
  DEFAULT_REFRESH_BEFORE_MS,
  createSceneWorker,
  evaluateDesiredState,
  getDateInTimezone,
  getMinuteInTimezone
}
