'use strict'

const { randomUUID } = require('node:crypto')
const { ObjectId } = require('mongodb')
const { compileScene, buildSegments, DAYS } = require('./compiler')
const { locationForTimezone } = require('./solar')
const { stretchPlanToSun } = require('./stretch')

/** True when the device has a shared accessory port that is not set to RGB. */
function isRgbPortDisabled (statusDoc) {
  const use = statusDoc?.accessory_port?.use
  return typeof use === 'string' && use !== 'rgb'
}

const DEFAULT_TICK_MS = 20000
const DEFAULT_REFRESH_BEFORE_MS = 10 * 60 * 1000
const LIGHTING_BRIGHTNESS_MULTIPLIER_MIN = 0.1
const LIGHTING_BRIGHTNESS_MULTIPLIER_MAX = 2
const LIGHTING_BRIGHTNESS_MULTIPLIER_DEFAULT = 1

function normalizeBrightnessMultiplier (value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return LIGHTING_BRIGHTNESS_MULTIPLIER_DEFAULT
  }
  if (value < LIGHTING_BRIGHTNESS_MULTIPLIER_MIN || value > LIGHTING_BRIGHTNESS_MULTIPLIER_MAX) {
    return LIGHTING_BRIGHTNESS_MULTIPLIER_DEFAULT
  }
  return Math.round(value * 100) / 100
}

function applyBrightnessMultiplier (brightness, multiplier) {
  const clampedBase = clampByte(Math.round(Number(brightness) || 0))
  return clampByte(Math.round(clampedBase * normalizeBrightnessMultiplier(multiplier)))
}

function createSceneWorker ({ db, mqttClient, log, alertService = null, tickMs = DEFAULT_TICK_MS, refreshBeforeMs = DEFAULT_REFRESH_BEFORE_MS }) {
  let timer = null
  let running = false
  let tickInProgress = false
  let lastTickAt = null
  let lastError = null
  // Plans of sun-following scenes compiled for a device's own location, kept in
  // memory: they are cheap to build and change every day anyway.
  const devicePlanCache = new Map()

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

      // Collect all device IDs that have an enabled scene_assignment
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

      // Collect all device IDs that have any schedule doc (may not have an assignment)
      const scheduleDocs = await db.collection('device_scene_schedules').find(
        {},
        { projection: { deviceId: 1, slots: 1 } }
      ).toArray()

      // Build a map: deviceId string -> schedule doc
      const scheduleByDevice = new Map()
      for (const doc of scheduleDocs) {
        scheduleByDevice.set(String(doc.deviceId), doc)
      }

      // Build a map: deviceId string -> assignment
      const assignmentByDevice = new Map()
      for (const a of assignments) {
        assignmentByDevice.set(String(a.deviceId), a)
      }

      // Union of all device IDs to process
      const allDeviceIds = new Set([
        ...assignmentByDevice.keys(),
        ...scheduleByDevice.keys()
      ])

      for (const deviceIdStr of allDeviceIds) {
        const assignment = assignmentByDevice.get(deviceIdStr) || null
        const scheduleDoc = scheduleByDevice.get(deviceIdStr) || null
        const hasEnabledScheduleSlots = Boolean(scheduleDoc?.slots?.some((slot) => slot?.enabled))

        // Resolve active slot (user schedule has priority over assignment)
        const activeSlot = hasEnabledScheduleSlots ? await resolveActiveSlot(scheduleDoc, now) : null

        if (activeSlot) {
          // Use schedule slot — synthesize a virtual assignment-like object
          const virtualAssignment = {
            _id: null,
            deviceId: scheduleDoc.deviceId,
            sceneId: activeSlot.sceneId,
            sceneVersionPolicy: activeSlot.sceneVersionPolicy || 'follow_active',
            sceneVersion: activeSlot.sceneVersion || null,
            enabled: true
          }
          await processAssignment(virtualAssignment, now, activeSlot.slotId)
        } else if (hasEnabledScheduleSlots) {
          // Schedule exists but nothing is active now -> force device OFF.
          await processScheduleOff(scheduleDoc.deviceId || assignment?.deviceId, now)
        } else if (assignment) {
          await processAssignment(assignment, now, null)
        }
        // else: no assignment and no active slot → nothing to do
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

  async function processAssignment (assignment, now, activeSlotId = null) {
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

    const device = await db.collection('devices').findOne(
      { _id: deviceId },
      { projection: { mac_address: 1, 'capabilities.lighting.brightnessMultiplier': 1, 'capabilities.lighting.location': 1, 'capabilities.lighting.followSun': 1 } }
    )

    const planBundle = await ensurePlan({ sceneId: scene._id, sceneVersion, now })
    if (!planBundle?.plan) {
      await runtimeCol.updateOne(
        { deviceId },
        { $set: { deviceId, sceneAssignmentId: assignment._id, lastTickAt: now, lastError: 'PLAN_NOT_AVAILABLE' } },
        { upsert: true }
      )
      return
    }

    const { effectiveDate } = planBundle
    const plan = planForDevice(planBundle, device)
    const desired = evaluateDesiredState(plan, now)
    const prevRuntime = await runtimeCol.findOne(
      { deviceId },
      { projection: { lastSegmentEventId: 1, lastSegmentSceneId: 1, lastError: 1 } }
    )
    await trackScenePhase({ deviceId, scene, plan, now, prevRuntime })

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
      { projection: { online: 1, accessory_port: 1 } }
    )
    const online = statusDoc?.online === true

    // CoreS3 with the shared port not set to RGB rejects set-light (rgb_not_supported).
    if (isRgbPortDisabled(statusDoc)) {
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
            lastError: 'RGB_NOT_SUPPORTED'
          }
        },
        { upsert: true }
      )
      return
    }

    const runtime = await runtimeCol.findOne({ deviceId })

    const multiplier = normalizeBrightnessMultiplier(device?.capabilities?.lighting?.brightnessMultiplier)
    const desiredEffective = {
      ...desired,
      brightness: applyBrightnessMultiplier(desired.brightness, multiplier)
    }

    const shouldRefresh = !runtime?.lastCommandAt || (now.getTime() - new Date(runtime.lastCommandAt).getTime()) >= refreshBeforeMs

    // Device is flagged offline: don't stream every change, but still send a periodic
    // probe (refresh cadence). device_status.online can be stale (e.g. a late LWT after
    // the device already reconnected); a connected device will ack the probe and the
    // ack handler flips it back online. A truly offline device simply drops it.
    if (!online && !shouldRefresh) {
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
            lastEffectiveDesiredState: desiredEffective,
            lastError: null
          }
        },
        { upsert: true }
      )
      return
    }

    // If active slot changed, force immediate re-send for the new scene
    const slotChanged = activeSlotId !== (runtime?.activeSlotId ?? null)
    const shouldSend = online && (slotChanged || !sameState(runtime?.lastSentState, desiredEffective))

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
            lastEffectiveDesiredState: desiredEffective,
            lastError: null
          }
        },
        { upsert: true }
      )
      return
    }

    if (runtime?.blockedByLocalOverride === true) {
      log.info({ deviceId: String(deviceId) }, 'scene worker: device blocked by local override, skipping set-light dispatch')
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
            lastEffectiveDesiredState: desiredEffective,
            lastError: null
          }
        },
        { upsert: true }
      )
      return
    }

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
            lastEffectiveDesiredState: desiredEffective,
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
    // Skip this guard for virtual (schedule-driven) assignments where _id is null.
    if (assignment._id !== null) {
      const freshAssignment = await db.collection('scene_assignments').findOne(
        { _id: assignment._id },
        { projection: { enabled: 1, endsAt: 1 } }
      )
      if (!freshAssignment?.enabled || (freshAssignment.endsAt && freshAssignment.endsAt <= now)) {
        log.info({ deviceId: String(deviceId) }, 'scene worker: assignment disabled mid-tick, skipping dispatch')
        return
      }
    }

    const cmdId = randomUUID()
    const command = {
      cmdId,
      type: 'set-light',
      issuedAt: now.getTime(),
      ttlMs: 30000,
      params: {
        targetColor: desired.color,
        brightness: desiredEffective.brightness,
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
      brightnessBase: desired.brightness,
      brightnessEffective: desiredEffective.brightness,
      brightnessMultiplier: multiplier,
      minuteInZone: Math.round(minuteInZone * 10) / 10,
      cmdId,
      shouldRefresh: !shouldSend
    }, 'scene worker dispatching interpolated state')

    try {
      mqttClient.publish(`phasmida/${slug}/cmd`, JSON.stringify(command), { qos: 1, retain: false })
    } catch (err) {
      await raiseForDevice(deviceId, 'scene-dispatch-failed', {
        dedupeKey: `scene-dispatch-failed:${deviceId}`,
        ctx: { sceneName: scene.name || null, error: err.message }
      })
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
            lastEffectiveDesiredState: desiredEffective,
            lastError: `COMMAND_DISPATCH_FAILED: ${err.message}`
          }
        },
        { upsert: true }
      )
      return
    }

    if (alertService && typeof prevRuntime?.lastError === 'string' && prevRuntime.lastError.startsWith('COMMAND_DISPATCH_FAILED')) {
      await alertService.resolve({ dedupeKey: `scene-dispatch-failed:${deviceId}` })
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
          activeSlotId,
          lastTickAt: now,
          lastDesiredState: desired,
          lastEffectiveDesiredState: desiredEffective,
          lastSentState: desiredEffective,
          lastCommandAt: now,
          lastCmdId: cmdId,
          lastError: null
        }
      },
      { upsert: true }
    )
  }

  function planForDevice (planBundle, device) {
    try {
      const lighting = device?.capabilities?.lighting
      return resolveDevicePlan(planBundle, lighting?.location, devicePlanCache, { followSun: lighting?.followSun === true })
    } catch (err) {
      log.warn({ err, deviceId: String(device?._id), sceneId: String(planBundle.plan?.sceneId) }, 'scene worker: device-location compile failed, using scene plan')
      return planBundle.plan
    }
  }

  async function raiseForDevice (deviceId, type, options) {
    if (!alertService) return null
    try {
      const device = await db.collection('devices').findOne({ _id: deviceId }, { projection: { owner_id: 1, biosystem_id: 1 } })
      if (!device?.owner_id) return null
      return await alertService.raise(type, { userId: device.owner_id, deviceId, biosystemId: device.biosystem_id || null, ...options })
    } catch (err) {
      log.warn({ err, deviceId: String(deviceId), type }, 'scene worker: alert failed')
      return null
    }
  }

  /**
   * Remember which schedule phase is active and raise scene-transition when it
   * changes. The first tick after start-up (or a scene change) only records.
   */
  async function trackScenePhase ({ deviceId, scene, plan, now, prevRuntime }) {
    const active = findActiveSegment(plan, now)
    const eventId = active?.sourceEventId || null
    if (prevRuntime && eventId === (prevRuntime.lastSegmentEventId ?? null) &&
      String(prevRuntime.lastSegmentSceneId) === String(scene._id)) return

    await db.collection('scene_runtime').updateOne(
      { deviceId },
      { $set: { deviceId, lastSegmentEventId: eventId, lastSegmentSceneId: scene._id } },
      { upsert: true }
    )

    const knewPhase = prevRuntime && prevRuntime.lastSegmentEventId !== undefined &&
      String(prevRuntime.lastSegmentSceneId) === String(scene._id)
    if (!knewPhase || !active) return
    await raiseForDevice(deviceId, 'scene-transition', {
      now,
      ctx: {
        sceneName: scene.name || null,
        phaseLabel: active.label || `Phase ${minuteToHhmm(active.startMinute)}`,
        color: active.state?.color || null
      }
    })
  }

  async function processScheduleOff (deviceId, now) {
    if (!deviceId) return

    const runtimeCol = db.collection('scene_runtime')
    const offState = {
      color: '#000000',
      brightness: 0,
      fadeMs: 0
    }

    const runtime = await runtimeCol.findOne({ deviceId })
    const statusDoc = await db.collection('device_status').findOne(
      { device_id: deviceId },
      { projection: { online: 1, accessory_port: 1 } }
    )
    if (isRgbPortDisabled(statusDoc)) return
    const online = statusDoc?.online === true
    const shouldRefresh = !runtime?.lastCommandAt || (now.getTime() - new Date(runtime.lastCommandAt).getTime()) >= refreshBeforeMs

    // Offline flag may be stale — still probe at refresh cadence (see processAssignment).
    if (!online && !shouldRefresh) {
      await runtimeCol.updateOne(
        { deviceId },
        {
          $set: {
            deviceId,
            activeSlotId: null,
            lastTickAt: now,
            lastDesiredState: offState,
            lastError: null
          }
        },
        { upsert: true }
      )
      return
    }

    const shouldSend = online && !sameState(runtime?.lastSentState, offState)

    if (!shouldSend && !shouldRefresh) {
      await runtimeCol.updateOne(
        { deviceId },
        {
          $set: {
            deviceId,
            activeSlotId: null,
            lastTickAt: now,
            lastDesiredState: offState,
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
            activeSlotId: null,
            lastTickAt: now,
            lastDesiredState: offState,
            lastError: 'DEVICE_SLUG_INVALID'
          }
        },
        { upsert: true }
      )
      return
    }

    const cmdId = randomUUID()
    const command = {
      cmdId,
      type: 'set-light',
      issuedAt: now.getTime(),
      ttlMs: 30000,
      params: {
        targetColor: '#000000',
        brightness: 0,
        fadeMs: 0,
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
          issued_at: now
        }
      },
      { upsert: true }
    )

    try {
      mqttClient.publish(`phasmida/${slug}/cmd`, JSON.stringify(command), { qos: 1, retain: false })
    } catch (err) {
      await runtimeCol.updateOne(
        { deviceId },
        {
          $set: {
            deviceId,
            activeSlotId: null,
            lastTickAt: now,
            lastDesiredState: offState,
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
          activeSlotId: null,
          lastTickAt: now,
          lastDesiredState: offState,
          lastSentState: offState,
          lastCommandAt: now,
          lastCmdId: cmdId,
          lastError: null
        }
      },
      { upsert: true }
    )
  }

  /**
   * Resolves which schedule slot is active right now.
   * Overnight slots (startTime > endTime, e.g. "19:00"–"06:00") are supported.
   * Returns the first enabled matching slot, or null.
   */
  async function resolveActiveSlot (scheduleDoc, now) {
    if (!scheduleDoc?.slots?.length) return null
    const timezoneBySceneId = new Map()

    for (const slot of scheduleDoc.slots) {
      if (!slot.enabled) continue

      const timezone = await resolveScheduleTimezone(slot, timezoneBySceneId)
      const { dayName, nowTime } = getSlotWallClock(now, timezone)
      if (!slot.days?.includes(dayName)) continue

      const { startTime, endTime } = slot
      let active
      if (startTime < endTime) {
        // Normal slot: e.g. 06:00–19:00
        active = nowTime >= startTime && nowTime < endTime
      } else {
        // Overnight slot: e.g. 19:00–06:00
        active = nowTime >= startTime || nowTime < endTime
      }

      if (active) return slot
    }

    return null
  }

  async function resolveScheduleTimezone (slot, timezoneBySceneId) {
    if (typeof slot?.timezone === 'string' && slot.timezone.trim().length > 0) {
      return slot.timezone.trim()
    }

    const sceneId = normalizeSceneIdString(slot?.sceneId)
    if (!sceneId) return 'UTC'

    if (timezoneBySceneId.has(sceneId)) {
      return timezoneBySceneId.get(sceneId)
    }

    let timezone = 'UTC'
    if (ObjectId.isValid(sceneId)) {
      const scene = await db.collection('scenes').findOne(
        { _id: new ObjectId(sceneId) },
        { projection: { timezone: 1 } }
      )
      if (typeof scene?.timezone === 'string' && scene.timezone.trim().length > 0) {
        timezone = scene.timezone.trim()
      }
    }

    timezoneBySceneId.set(sceneId, timezone)
    return timezone
  }

  function getSlotWallClock (now, timezone) {
    const requestedTimezone = typeof timezone === 'string' && timezone.trim().length > 0
      ? timezone.trim()
      : 'UTC'

    try {
      const parts = datePartsInTimezone(now, requestedTimezone)
      return {
        nowTime: `${parts.hour}:${parts.minute}`,
        dayName: getDayInTimezone(now, requestedTimezone)
      }
    } catch {
      const parts = datePartsInTimezone(now, 'UTC')
      return {
        nowTime: `${parts.hour}:${parts.minute}`,
        dayName: getDayInTimezone(now, 'UTC')
      }
    }
  }

  function normalizeSceneIdString (sceneId) {
    if (!sceneId) return ''
    if (typeof sceneId === 'string') return sceneId
    if (typeof sceneId === 'object' && sceneId !== null && typeof sceneId.toString === 'function') {
      return sceneId.toString()
    }
    return String(sceneId)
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
      return { plan: existing.compiledPlan, effectiveDate, yamlSource: sceneVersionDoc.yamlSource }
    }

    try {
      const compiled = compileScene({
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

      return { plan: compiled, effectiveDate, yamlSource: sceneVersionDoc.yamlSource }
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
        return { plan: fallback.compiledPlan, effectiveDate: fallback.effectiveDate, yamlSource: sceneVersionDoc.yamlSource }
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

const DEVICE_PLAN_CACHE_MAX = 2000

function isUsableLocation (location) {
  return Boolean(location) && Number.isFinite(location.lat) && Number.isFinite(location.lon)
}

/**
 * The plan a device actually runs:
 * - a scene with sun events: recompiled with sun events at the device's own
 *   location, when it has one;
 * - a fixed scene with `followSun` on: stretched to today's daylight at the
 *   device location (or the scene timezone's reference city);
 * - otherwise the shared scene plan.
 * Results are memoised in `cache` per scene version, date and location.
 * Throws when the device-location compile fails.
 */
function resolveDevicePlan ({ plan, effectiveDate, yamlSource }, location, cache, { followSun = false } = {}) {
  if (!plan) return plan
  // A fallback plan from an earlier day: don't rework it for a new date.
  if (plan.effectiveDate !== effectiveDate) return plan

  if (!plan.sun) {
    if (!followSun) return plan
    const where = isUsableLocation(location)
      ? { lat: location.lat, lon: location.lon, source: 'device' }
      : (() => { const city = locationForTimezone(plan.timezone); return city ? { ...city, source: 'timezone' } : null })()
    if (!where) return plan

    const key = `${plan.sceneId}|${plan.sceneVersion}|${effectiveDate}|${plan.sourceHash}|stretch|${where.lat},${where.lon}`
    const cached = cache.get(key)
    if (cached) return cached
    const stretched = stretchPlanToSun(plan, { location: where, effectiveDate, buildSegments })
    rememberPlan(cache, key, effectiveDate, stretched)
    return stretched
  }

  if (!yamlSource || !isUsableLocation(location)) return plan

  const key = `${plan.sceneId}|${plan.sceneVersion}|${effectiveDate}|${plan.sourceHash}|${location.lat},${location.lon}`
  const cached = cache.get(key)
  if (cached) return cached

  const devicePlan = compileScene({
    yamlSource,
    sceneId: plan.sceneId,
    sceneVersion: plan.sceneVersion,
    effectiveDate,
    deviceLocation: { lat: location.lat, lon: location.lon }
  })

  rememberPlan(cache, key, effectiveDate, devicePlan)
  return devicePlan
}

function rememberPlan (cache, key, effectiveDate, plan) {
  if (cache.size >= DEVICE_PLAN_CACHE_MAX) {
    for (const k of cache.keys()) {
      if (!k.includes(`|${effectiveDate}|`)) cache.delete(k)
    }
    if (cache.size >= DEVICE_PLAN_CACHE_MAX) cache.clear()
  }
  cache.set(key, plan)
}

/** The schedule segment active at `now`, or null (scene off today / outside its hours). */
function findActiveSegment (plan, now) {
  if (!plan || !Array.isArray(plan.segments) || plan.segments.length === 0) return null
  const day = getDayInTimezone(now, plan.timezone)
  if (!plan.days?.includes(day)) return null
  const minute = getMinuteInTimezonePrecise(now, plan.timezone)
  for (const segment of plan.segments) {
    const minuteForSegment = resolveMinuteForSegment(minute, segment)
    if (minuteForSegment >= segment.startMinute && minuteForSegment < segment.endMinute) return segment
  }
  return null
}

function minuteToHhmm (minute) {
  const m = ((Math.floor(minute) % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

function evaluateDesiredState (plan, now) {
  if (!plan || !Array.isArray(plan.segments) || plan.segments.length === 0) return null
  const day = getDayInTimezone(now, plan.timezone)
  if (!plan.days?.includes(day)) return null

  const minute = getMinuteInTimezonePrecise(now, plan.timezone)

  let active = null
  let activeIndex = -1
  let activeMinute = minute
  for (let i = 0; i < plan.segments.length; i += 1) {
    const segment = plan.segments[i]
    const minuteForSegment = resolveMinuteForSegment(minute, segment)
    if (minuteForSegment >= segment.startMinute && minuteForSegment < segment.endMinute) {
      active = segment
      activeIndex = i
      activeMinute = minuteForSegment
      break
    }
  }

  // Outside any segment (e.g. before the first event of the day, or after the scene ends):
  // the scene is not active right now → return OFF. This avoids re-applying the last daytime
  // color in the middle of the night when a scene only covers part of the day (e.g. 06:00–19:00).
  if (!active) {
    return {
      color: '#000000',
      brightness: 0,
      fadeMs: 0
    }
  }

  const next = plan.segments.length > 1
    ? plan.segments[(activeIndex + 1) % plan.segments.length]
    : null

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

  const progress = clamp01((activeMinute - active.startMinute) / spanMinutes)
  const color = interpolateHexColor(active.state.color, next.state.color, progress)
  const brightness = Math.round(lerp(active.state.brightness, next.state.brightness, progress))

  return {
    color,
    brightness,
    fadeMs: 0
  }
}

function resolveMinuteForSegment (minute, segment) {
  if (!segment || typeof segment.endMinute !== 'number') return minute
  if (segment.endMinute <= 1440) return minute

  const overflowEnd = segment.endMinute - 1440
  if (minute < overflowEnd) {
    return minute + 1440
  }

  return minute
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
  findActiveSegment,
  resolveDevicePlan,
  getDateInTimezone,
  getMinuteInTimezone
}
