'use strict'

/**
 * Alert watchdog: conditions that no single message reveals, only the passing
 * of time. Runs every minute over device_status.
 *
 * Each condition is tracked in `alert_watch_state` (one doc per dedupeKey):
 * raised once when it starts, closed when it clears. Dismissing the alert
 * therefore does not bring it back every minute; the next episode does.
 */

const PURGE_EVERY_MS = 60 * 60 * 1000
const DEFAULT_TICK_MS = 60 * 1000
const HOUR_MS = 60 * 60 * 1000
// Probe readings older than this are a removed probe, not a stale one.
const STALE_PROBE_MAX_AGE_MS = 7 * 24 * HOUR_MS
// The timer camera only reports on connect, so silence is normal for it.
const NO_HEARTBEAT_TARGETS = ['timer_camera_f']

function minutes (n) { return n * 60 * 1000 }

class AlertWatchdog {
  constructor ({ db, alertService, log, tickMs = DEFAULT_TICK_MS }) {
    this.db = db
    this.alertService = alertService
    this.log = log || { debug () {}, info () {}, warn () {}, error () {} }
    this.tickMs = tickMs
    this._timer = null
    this._running = false
  }

  _state () { return this.db.collection('alert_watch_state') }

  start () {
    if (this._timer) return
    this._timer = setInterval(() => { void this.tick() }, this.tickMs)
    this._timer.unref()
  }

  stop () {
    if (this._timer) clearInterval(this._timer)
    this._timer = null
  }

  /** Retention clean-up, at most once an hour. */
  async _maybePurge (now) {
    if (this._lastPurgeAt && now.getTime() - this._lastPurgeAt < PURGE_EVERY_MS) return
    this._lastPurgeAt = now.getTime()
    try {
      await this.alertService.purgeExpiredAlerts(now)
    } catch (err) {
      this.log.warn({ err }, 'alert watchdog: purge failed')
    }
  }

  async tick (now = new Date()) {
    if (this._running) return
    this._running = true
    try {
      await this._maybePurge(now)
      const statuses = await this.db.collection('device_status').find({}, {
        projection: {
          device_id: 1, online: 1, offline_reason: 1, last_offline_at: 1, last_seen_at: 1,
          recent_offline_at: 1, probes_seen: 1, heater: 1, heater_on_since: 1, fw_target: 1
        }
      }).toArray()
      if (statuses.length === 0) return

      const devices = await this.db.collection('devices').find(
        { _id: { $in: statuses.map((s) => s.device_id) }, owner_id: { $ne: null } },
        { projection: { owner_id: 1, biosystem_id: 1 } }
      ).toArray()
      const deviceById = new Map(devices.map((d) => [String(d._id), d]))

      for (const status of statuses) {
        const device = deviceById.get(String(status.device_id))
        if (!device?.owner_id) continue
        try {
          await this._checkDevice(device, status, now)
        } catch (err) {
          this.log.warn({ err, device_id: status.device_id }, 'alert watchdog: device check failed')
        }
      }
    } catch (err) {
      this.log.warn({ err }, 'alert watchdog: tick failed')
    } finally {
      this._running = false
    }
  }

  async _config (device, type) {
    return this.alertService.rules.resolve({
      userId: device.owner_id,
      type,
      deviceId: device._id,
      biosystemId: device.biosystem_id || null
    })
  }

  /**
   * Raise on the first tick the condition holds, close when it clears.
   * `raise` gets the resolved config and returns the raise() result.
   */
  async _condition (key, active, raise) {
    const state = await this._state().findOne({ _id: key })
    if (!active) {
      if (state) {
        await this._state().deleteOne({ _id: key })
        await this.alertService.resolve({ dedupeKey: key })
      }
      return
    }
    if (state) return
    const result = await raise()
    if (result) await this._state().insertOne({ _id: key, at: new Date() })
  }

  async _checkDevice (device, status, now) {
    const deviceId = device._id
    const nowMs = now.getTime()
    const base = { userId: device.owner_id, deviceId, biosystemId: device.biosystem_id || null, now }

    // ── Offline (after the configured delay) ────────────────────────────────
    const offline = await this._config(device, 'device-offline')
    const offlineSince = status.last_offline_at ? new Date(status.last_offline_at).getTime() : null
    const offlineDue = status.online === false && status.offline_reason === 'unexpected' && offlineSince != null &&
      nowMs - offlineSince >= minutes(offline?.params?.delayMinutes ?? 0)
    await this._condition(`device-offline:${deviceId}`, Boolean(offline?.enabled) && offlineDue, async () => {
      // The ingestion path may already have raised it (delay 0): reuse it.
      const open = await this.db.collection('alerts').findOne({ deviceId, type: 'device-offline', resolvedAt: null }, { projection: { _id: 1 } })
      if (open) return { alert: open, created: false }
      return this.alertService.raise('device-offline', {
        ...base,
        config: offline,
        dedupeKey: `device-offline:${deviceId}`,
        title: 'Device went offline unexpectedly',
        detail: 'Device disconnected with reason: unexpected',
        legacy: { type: 'device-offline', source: 'backend' }
      })
    })

    // ── Online but silent ───────────────────────────────────────────────────
    const silent = await this._config(device, 'device-silent')
    const lastSeen = status.last_seen_at ? new Date(status.last_seen_at).getTime() : null
    const silentFor = lastSeen != null ? nowMs - lastSeen : null
    const silentDue = status.online === true && !NO_HEARTBEAT_TARGETS.includes(status.fw_target) &&
      silentFor != null && silentFor >= minutes(silent?.params?.silentMinutes ?? 15)
    await this._condition(`device-silent:${deviceId}`, Boolean(silent?.enabled) && silentDue, () =>
      this.alertService.raise('device-silent', {
        ...base, config: silent, dedupeKey: `device-silent:${deviceId}`, ctx: { silentForMs: silentFor }
      }))

    // ── Unstable connection ─────────────────────────────────────────────────
    const flapping = await this._config(device, 'device-flapping')
    const drops = (status.recent_offline_at || []).filter((at) => nowMs - new Date(at).getTime() <= HOUR_MS).length
    const flapDue = drops >= (flapping?.params?.reconnectsPerHour ?? 6)
    await this._condition(`device-flapping:${deviceId}`, Boolean(flapping?.enabled) && flapDue, () =>
      this.alertService.raise('device-flapping', {
        ...base, config: flapping, dedupeKey: `device-flapping:${deviceId}`, ctx: { reconnects: drops }
      }))

    // ── No sensor data per probe (only while the device is online) ──────────
    const stale = await this._config(device, 'telemetry-stale')
    const staleMs = minutes(stale?.params?.staleMinutes ?? 30)
    for (const [probe, seenAt] of Object.entries(status.probes_seen || {})) {
      const age = nowMs - new Date(seenAt).getTime()
      const staleDue = status.online === true && age >= staleMs && age <= STALE_PROBE_MAX_AGE_MS
      const shownProbe = probe === 'default' ? null : probe
      await this._condition(`telemetry-stale:${deviceId}:${probe}`, Boolean(stale?.enabled) && staleDue, () =>
        this.alertService.raise('telemetry-stale', {
          ...base, config: stale, dedupeKey: `telemetry-stale:${deviceId}:${probe}`, ctx: { probe: shownProbe, staleForMs: age }
        }))
    }

    // Probes no longer reported (unplugged / removed): close what was open.
    const knownProbes = new Set(Object.keys(status.probes_seen || {}).map((probe) => `telemetry-stale:${deviceId}:${probe}`))
    const staleStates = await this._state()
      .find({ _id: { $regex: `^telemetry-stale:${deviceId}:` } }, { projection: { _id: 1 } })
      .toArray()
    for (const { _id: key } of staleStates) {
      if (!knownProbes.has(key)) await this._condition(key, false, null)
    }

    // ── Heater ──────────────────────────────────────────────────────────────
    const heater = status.heater
    const onSince = heater?.relayOn === true && status.heater_on_since ? new Date(status.heater_on_since).getTime() : null
    const onFor = onSince != null ? nowMs - onSince : null

    const stuck = await this._config(device, 'heater-stuck-on')
    const stuckDue = onFor != null && onFor >= minutes(stuck?.params?.maxOnMinutes ?? 180)
    await this._condition(`heater-stuck-on:${deviceId}`, Boolean(stuck?.enabled) && stuckDue, () =>
      this.alertService.raise('heater-stuck-on', {
        ...base, config: stuck, dedupeKey: `heater-stuck-on:${deviceId}`, ctx: { onForMs: onFor }
      }))

    const target = await this._config(device, 'heater-target-not-reached')
    const below = typeof heater?.temperatureC === 'number' && typeof heater?.onBelowC === 'number' && heater.temperatureC < heater.onBelowC
    const targetDue = heater?.mode === 'auto' && below && onFor != null && onFor >= minutes(target?.params?.minutes ?? 60)
    await this._condition(`heater-target-not-reached:${deviceId}`, Boolean(target?.enabled) && targetDue, () =>
      this.alertService.raise('heater-target-not-reached', {
        ...base,
        config: target,
        dedupeKey: `heater-target-not-reached:${deviceId}`,
        ctx: { temperatureC: heater.temperatureC, onBelowC: heater.onBelowC }
      }))
  }
}

module.exports = { AlertWatchdog, DEFAULT_TICK_MS }
