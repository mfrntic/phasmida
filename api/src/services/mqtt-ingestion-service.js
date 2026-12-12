'use strict'

const MAX_TELEMETRY_BYTES = 8192
const DEDUP_WINDOW_MS = 5 * 60 * 1000
const DEDUP_CLEANUP_INTERVAL_MS = 5 * 60 * 1000
const RGB_VERIFICATION_METHOD = 'soft-hotplug'
const {
  ACCESSORY_PORT_USES,
  HEATER_EVENT_TYPES,
  HEATER_WARNING_REASONS,
  sanitizeHeaterState,
  sanitizeAccessoryPort,
  sanitizeHardwareType
} = require('./heater')
const { typeForDeviceEvent } = require('./alerts/catalog')
const { sanitizeFwString } = require('./firmware/constants')

// device_type values that mean "not set": the hardware's own report replaces them.
const UNSET_DEVICE_TYPES = ['', 'Unknown', 'unknown']

// Mongo field names cannot contain "." or start with "$".
function probeKey (probe) {
  const raw = typeof probe === 'string' && probe.trim() ? probe.trim() : 'default'
  return raw.replace(/[.$]/g, '_').slice(0, 40)
}

function isUnsetDeviceType (value) {
  return value == null || UNSET_DEVICE_TYPES.includes(value)
}

function normalizeRgbVerificationResult (rawResult) {
  if (typeof rawResult !== 'string') return null
  const value = rawResult.toLowerCase()
  if (value === 'confirmed' || value === 'rejected' || value === 'timeout' || value === 'error') return value
  return null
}

function normalizeCameraOrientationResult (result) {
  if (!result || typeof result !== 'object') return null
  const rotation = result.rotation === 0 || result.rotation === 180
    ? result.rotation
    : null
  if (rotation == null) return null

  return {
    rotation,
    vflip: result.vflip === 0 ? 0 : 1,
    hmirror: result.hmirror === 0 ? 0 : 1
  }
}

class MqttIngestionService {
  constructor (db, log, alertService, portalUpdates) {
    this.db = db
    this.log = log
    this._alertService = alertService || null
    this._portalUpdates = portalUpdates || null
    this._firmwareTracker = null
    this._dedup = new Map()
    this._cleanupTimer = setInterval(() => this._cleanupDedup(), DEDUP_CLEANUP_INTERVAL_MS)
    this._cleanupTimer.unref()
  }

  stop () {
    clearInterval(this._cleanupTimer)
  }

  /** OTA rollout service; gets acks, ota-* events and online status (spec-ota §9). */
  setFirmwareTracker (tracker) {
    this._firmwareTracker = tracker || null
  }

  /** Call an alert service method if this alert service has it (tests pass partial stubs). */
  _alert (method, ...args) {
    const fn = this._alertService?.[method]
    if (typeof fn !== 'function') return null
    return fn.apply(this._alertService, args)
  }

  async _trackFirmware (method, deviceDoc, arg) {
    if (!this._firmwareTracker) return
    try {
      await this._firmwareTracker[method](deviceDoc, arg)
    } catch (err) {
      this.log.error({ err, device_id: deviceDoc._id }, `firmware tracker ${method} failed`)
    }
  }

  _isDuplicate (deviceId, msgId) {
    if (!msgId) return false
    const key = `${deviceId}:${msgId}`
    const seen = this._dedup.get(key)
    if (seen && Date.now() - seen < DEDUP_WINDOW_MS) return true
    this._dedup.set(key, Date.now())
    return false
  }

  _cleanupDedup () {
    const cutoff = Date.now() - DEDUP_WINDOW_MS
    for (const [key, ts] of this._dedup) {
      if (ts < cutoff) this._dedup.delete(key)
    }
  }

  /**
   * Any uplink message (events, cmd/ack) proves the device is connected right now.
   * Refresh last_seen_at and, if device_status still says offline (e.g. a stale LWT
   * that the broker published after the device had already reconnected), flip it back
   * to online. Without this, the scene worker would stop dispatching to the device
   * and the portal would show it as offline while it is actually working.
   */
  async _markAlive (deviceDoc, at = new Date(), extraSet = null) {
    try {
      const statusCol = this.db.collection('device_status')
      const current = await statusCol.findOne({ device_id: deviceDoc._id }, { projection: { online: 1 } })
      const recovered = current?.online !== true

      const set = { device_id: deviceDoc._id, mac_address: deviceDoc.mac_address, online: true, last_seen_at: at, ...(extraSet || {}) }
      if (recovered) {
        set.updated_at = at
        set.recovered_by = 'uplink'
      }
      await statusCol.updateOne({ device_id: deviceDoc._id }, { $set: set }, { upsert: true })

      await this.db.collection('devices').updateOne(
        { _id: deviceDoc._id },
        { $set: { last_seen_at: at } }
      )

      if (recovered) {
        this.log.info({ device_id: deviceDoc._id }, 'mqtt device marked online again after uplink message')
        if (this._alertService && deviceDoc.owner_id) {
          void this._alert('handleDeviceOnline', deviceDoc._id, deviceDoc.owner_id, at)
          if (this._portalUpdates) {
            this._portalUpdates.notifyAlertResolved(
              String(deviceDoc.owner_id),
              { deviceId: String(deviceDoc._id), type: 'device-offline' }
            )
          }
        }
      }

      if (this._portalUpdates && deviceDoc.owner_id) {
        this._portalUpdates.notifyDeviceUpdated(
          String(deviceDoc.owner_id),
          String(deviceDoc._id),
          { id: String(deviceDoc._id), last_seen_at: at, online: true }
        )
      }
    } catch (err) {
      this.log.error({ err, device_id: deviceDoc._id }, 'Failed to mark device alive after uplink message')
    }
  }

  async handleTelemetry (deviceDoc, payload, rawBytes) {
    if (rawBytes > MAX_TELEMETRY_BYTES) {
      this.log.warn({ device_id: deviceDoc._id, bytes: rawBytes }, 'mqtt telemetry payload too large, discarding')
      return
    }

    let parsed
    try {
      parsed = typeof payload === 'string' ? JSON.parse(payload) : payload
    } catch {
      this.log.warn({ device_id: deviceDoc._id }, 'mqtt telemetry invalid JSON, discarding')
      return
    }

    if (!parsed || typeof parsed !== 'object') {
      this.log.warn({ device_id: deviceDoc._id }, 'mqtt telemetry payload is not an object, discarding')
      return
    }

    const {
      msgId,
      ts,
      timestampMs,
      apiVersion,
      sensorType,
      probe,
      probes,
      measurements,
      macaddress: _macaddress, // discarded: deviceDoc.mac_address is authoritative
      ...extra
    } = parsed
    const deviceTs = ts ?? timestampMs

    if (!Array.isArray(measurements) || measurements.length === 0) {
      this.log.warn({ device_id: deviceDoc._id }, 'mqtt telemetry missing measurements, discarding')
      return
    }

    const metrics = measurements.map(m => m.metric)
    if (new Set(metrics).size !== metrics.length) {
      this.log.warn({ device_id: deviceDoc._id }, 'mqtt telemetry duplicate metric in payload, discarding')
      return
    }

    if (msgId && this._isDuplicate(String(deviceDoc._id), msgId)) {
      this.log.debug({ device_id: deviceDoc._id, msgId }, 'mqtt telemetry duplicate msgId, discarding')
      return
    }

    const measurementValues = {}
    const sensors = {}
    for (const { metric, value, unit, source, accuracy, ...mExtra } of measurements) {
      measurementValues[metric] = value
      const sMeta = {}
      if (unit !== undefined) sMeta.unit = unit
      if (source !== undefined) sMeta.source = source
      if (accuracy !== undefined) sMeta.accuracy = accuracy
      for (const [k, v] of Object.entries(mExtra)) {
        if (v !== undefined) sMeta[k] = v
      }
      if (Object.keys(sMeta).length > 0) sensors[metric] = sMeta
    }

    const meta = {
      device_id: deviceDoc._id,
      mac_address: deviceDoc.mac_address,
      received_at: new Date()
    }
    if (msgId !== undefined) meta.msgId = msgId
    if (apiVersion !== undefined) meta.apiVersion = apiVersion
    if (sensorType !== undefined) meta.sensorType = sensorType
    if (probe !== undefined) meta.probe = probe
    if (Array.isArray(probes) && probes.length > 0) meta.probes = probes
    if (timestampMs !== undefined) meta.device_timestamp_ms = timestampMs
    else if (ts !== undefined) meta.device_timestamp_ms = ts
    if (Object.keys(sensors).length > 0) meta.sensors = sensors
    // Forward any future top-level fields the firmware might add
    for (const [k, v] of Object.entries(extra)) {
      if (v !== undefined && meta[k] === undefined) meta[k] = v
    }

    const doc = {
      timestamp: deviceTs ? new Date(deviceTs) : new Date(),
      meta,
      ...measurementValues
    }

    await this.db.collection('telemetry').insertOne(doc)
    this.log.debug({ device_id: deviceDoc._id, msgId }, 'mqtt telemetry stored')

    if (this._portalUpdates && deviceDoc.owner_id) {
      const reading = {
        probe: probe ?? null,
        sensorType: sensorType ?? null,
        timestamp: doc.timestamp.toISOString(),
        received_at: meta.received_at.toISOString(),
        is_active: true,
        measurements: measurementValues
      }

      this._portalUpdates.notifyTelemetryUpdate(
        String(deviceDoc.owner_id),
        String(deviceDoc._id),
        {
          reading,
          readings: [reading],
          replace: false
        }
      )
    }

    if (this._alertService && deviceDoc.owner_id) {
      void this._alertService.evaluateTelemetry(deviceDoc._id, deviceDoc.owner_id, measurementValues)
    }

    // Per-probe freshness for the "no sensor data" alert.
    await this._markAlive(deviceDoc, meta.received_at, { [`probes_seen.${probeKey(probe)}`]: meta.received_at })
  }

  async handleStatus (deviceDoc, payload) {
    let parsed
    try {
      parsed = typeof payload === 'string' ? JSON.parse(payload) : payload
    } catch {
      this.log.warn({ device_id: deviceDoc._id }, 'mqtt status invalid JSON, discarding')
      return
    }

    if (!parsed || typeof parsed !== 'object') {
      this.log.warn({ device_id: deviceDoc._id }, 'mqtt status payload is not an object, discarding')
      return
    }

    const { state, ts, fwVersion, ip, reason, deviceType } = parsed
    const online = state === 'online'
    const now = new Date()
    const heater = sanitizeHeaterState(parsed.heater)
    const accessoryPort = sanitizeAccessoryPort(parsed.accessoryPort)
    const hardwareType = sanitizeHardwareType(deviceType)

    const update = {
      $set: {
        device_id: deviceDoc._id,
        mac_address: deviceDoc.mac_address,
        online,
        updated_at: now
      }
    }

    // Only an online status proves the device is reachable right now. An offline
    // status (LWT) is published by the broker after the device has gone silent, so
    // it must not refresh last_seen_at — otherwise the portal's last_seen_at
    // fallback keeps a dead device "online" for another few minutes.
    // The device clock may run ahead: never record a last-seen time in the future.
    if (online) update.$set.last_seen_at = ts && ts < now.getTime() ? new Date(ts) : now

    if (hardwareType) update.$set.hardware_type = hardwareType

    // heater / accessoryPort: present on online status only when the hardware
    // supports them. An online status without the field means the feature is
    // not enabled (e.g. CoreS3 port switched away from relay), so clear it.
    // Offline statuses (LWT) never carry them — keep the last known value.
    if (heater) {
      update.$set.heater = { ...heater, reported_at: now }
      // When the relay switched on, for the "heater on too long" and
      // "temperature not reached" alerts.
      if (heater.relayOn) {
        const prev = await this.db.collection('device_status').findOne(
          { device_id: deviceDoc._id },
          { projection: { 'heater.relayOn': 1, heater_on_since: 1 } }
        )
        update.$set.heater_on_since = prev?.heater?.relayOn === true && prev?.heater_on_since ? prev.heater_on_since : now
      } else {
        update.$set.heater_on_since = null
      }
    } else if (online && parsed.heater === undefined) {
      update.$unset = { ...(update.$unset || {}), heater: '' }
    }
    if (accessoryPort) {
      update.$set.accessory_port = { ...accessoryPort, reported_at: now }
    } else if (online && parsed.accessoryPort === undefined) {
      update.$unset = { ...(update.$unset || {}), accessory_port: '' }
    }

    // fwTarget / fwBuild (spec-ota §3): keep the last reported value when an
    // online status omits them (older firmware), so rollouts keep matching.
    const fwTarget = sanitizeFwString(parsed.fwTarget, 32)
    const fwBuild = sanitizeFwString(parsed.fwBuild, 64)
    if (online) {
      if (fwVersion !== undefined) update.$set.fw_version = fwVersion
      if (fwTarget) update.$set.fw_target = fwTarget
      if (fwBuild) update.$set.fw_build = fwBuild
      if (fwVersion !== undefined || fwTarget) update.$set.fw_reported_at = now
      if (ip !== undefined) update.$set.ip = ip
    } else {
      update.$set.last_offline_at = ts ? new Date(ts) : now
      if (reason === 'unexpected') {
        // Recent drops, for the "unstable connection" alert.
        update.$push = { recent_offline_at: { $each: [now], $slice: -30 } }
      }
      if (reason !== undefined) {
        update.$set.offline_reason = reason
        if (reason === 'unexpected' || reason === 'revoked') {
          this.log.info({ device_id: deviceDoc._id, reason }, 'mqtt device went offline unexpectedly')
        }
      }
    }

    await this.db.collection('device_status').updateOne(
      { device_id: deviceDoc._id },
      update,
      { upsert: true }
    )
    this.log.debug({ device_id: deviceDoc._id, state }, 'mqtt status upserted')

    await this._trackFirmware('handleStatus', deviceDoc, { online, fwVersion, fwTarget })

    if (this._alertService && deviceDoc.owner_id) {
      if (online) {
        void this._alert('handleDeviceOnline', deviceDoc._id, deviceDoc.owner_id, now)
        if (this._portalUpdates) {
          this._portalUpdates.notifyAlertResolved(
            String(deviceDoc.owner_id),
            { deviceId: String(deviceDoc._id), type: 'device-offline' }
          )
        }
      } else if (reason === 'unexpected') {
        void this._alert('handleDeviceOffline', deviceDoc._id, deviceDoc.owner_id)
      }
    }

    try {
      if (online) {
        await this.db.collection('devices').updateOne(
          { _id: deviceDoc._id },
          { $set: { last_seen_at: update.$set.last_seen_at } }
        )
      }

      // A device created with its API key has no type yet ('Unknown'): take the
      // one the hardware reports. A type an admin typed in is left alone.
      if (hardwareType && isUnsetDeviceType(deviceDoc.device_type)) {
        await this.db.collection('devices').updateOne(
          { _id: deviceDoc._id, device_type: { $in: [...UNSET_DEVICE_TYPES, null] } },
          { $set: { device_type: hardwareType } }
        )
      }

      if (this._portalUpdates && deviceDoc.owner_id) {
        this._portalUpdates.notifyDeviceUpdated(
          String(deviceDoc.owner_id),
          String(deviceDoc._id),
          {
            id: String(deviceDoc._id),
            ...(online ? { last_seen_at: update.$set.last_seen_at } : {}),
            online,
            ...(heater ? { heater: update.$set.heater } : {}),
            ...(accessoryPort ? { accessoryPort: update.$set.accessory_port } : {}),
            ...(update.$unset?.heater !== undefined ? { heater: null } : {}),
            ...(update.$unset?.accessory_port !== undefined ? { accessoryPort: null } : {}),
            ...(hardwareType ? { hardware_type: hardwareType } : {}),
            ...(online && (fwVersion !== undefined || fwTarget)
              ? { firmware: { version: update.$set.fw_version ?? null, target: fwTarget, build: fwBuild } }
              : {})
          }
        )
      }
    } catch (err) {
      this.log.error({ err, device_id: deviceDoc._id }, 'Failed to update devices.last_seen_at after MQTT status')
    }
  }

  async handleEvents (deviceDoc, payload) {
    let parsed
    try {
      parsed = typeof payload === 'string' ? JSON.parse(payload) : payload
    } catch {
      this.log.warn({ device_id: deviceDoc._id }, 'mqtt events invalid JSON, discarding')
      return
    }

    if (!parsed || typeof parsed !== 'object') {
      this.log.warn({ device_id: deviceDoc._id }, 'mqtt events payload is not an object, discarding')
      return
    }

    const { msgId, ts, events: eventsField, ...rest } = parsed

    // Accept two payload shapes:
    //  - { events: [ { type, severity, ... }, ... ] } (batch form)
    //  - { type, severity, message?, details?, ... } (single-event form, per protocol v1 §7
    //    and current firmware which publishes one event per message)
    let events
    if (Array.isArray(eventsField) && eventsField.length > 0) {
      events = eventsField
    } else if (typeof rest.type === 'string' && rest.type.length > 0) {
      const { macaddress: _m, apiVersion: _v, ...evt } = rest
      events = [evt]
    } else {
      this.log.warn({ device_id: deviceDoc._id }, 'mqtt events missing type/events, discarding')
      return
    }

    if (msgId && this._isDuplicate(String(deviceDoc._id) + ':evt', msgId)) {
      this.log.debug({ device_id: deviceDoc._id, msgId }, 'mqtt events duplicate msgId, discarding')
      return
    }

    // Heater safety cut-offs must surface as warnings even if firmware sent info.
    events = events.map((evt) => (
      evt && HEATER_EVENT_TYPES.includes(evt.type) && HEATER_WARNING_REASONS.includes(evt?.details?.reason)
        ? {
            ...evt,
            severity: 'warning',
            message: evt.details.reason === 'hard-max'
              ? 'Heater switched off — safety cut-off at 42 °C'
              : 'Heater switched off — no temperature reading'
          }
        : evt
    ))

    const doc = {
      device_id: deviceDoc._id,
      mac_address: deviceDoc.mac_address,
      ts: ts ? new Date(ts) : new Date(),
      msgId: msgId || null,
      events,
      received_at: new Date()
    }

    await this.db.collection('device_events').insertOne(doc)
    this.log.debug({ device_id: deviceDoc._id, msgId }, 'mqtt events stored')
    await this._markAlive(deviceDoc, doc.received_at)

    for (const evt of events) {
      if (evt?.type === 'ota-progress' || evt?.type === 'ota-result') {
        await this._trackFirmware('handleEvent', deviceDoc, evt)
      }
    }

    for (const evt of events) {
      if (evt?.type !== 'rgb-verification-result') continue

      const sessionId = typeof evt.sessionId === 'string' && evt.sessionId.length > 0
        ? evt.sessionId
        : (typeof evt?.details?.sessionId === 'string' ? evt.details.sessionId : null)
      const result = normalizeRgbVerificationResult(evt?.result ?? evt?.details?.result)
      if (!sessionId || !result) {
        this.log.warn({ device_id: deviceDoc._id, msgId }, 'rgb verification event missing sessionId/result')
        continue
      }

      const statusByResult = {
        confirmed: 'enabled',
        rejected: 'disabled',
        timeout: 'unknown',
        error: 'error'
      }

      const now = new Date()
      const update = {
        $set: {
          'capabilities.lighting.rgbStatus': statusByResult[result],
          'capabilities.lighting.lastSessionId': null
        }
      }

      if (result === 'confirmed') {
        update.$set['capabilities.lighting.verifiedAt'] = now
        update.$set['capabilities.lighting.verificationMethod'] = RGB_VERIFICATION_METHOD
      }

      const updated = await this.db.collection('devices').updateOne(
        {
          _id: deviceDoc._id,
          'capabilities.lighting.rgbStatus': 'pending_verification',
          'capabilities.lighting.lastSessionId': sessionId
        },
        update
      )

      if (updated.matchedCount === 0) {
        this.log.debug({ device_id: deviceDoc._id, sessionId, result }, 'rgb verification event ignored due to stale/mismatched session')
      } else if (this._portalUpdates && deviceDoc.owner_id) {
        this._portalUpdates.notifyDeviceUpdated(
          String(deviceDoc.owner_id),
          String(deviceDoc._id),
          {
            id: String(deviceDoc._id),
            capabilities: {
              lighting: {
                rgbStatus: statusByResult[result]
              }
            }
          }
        )
      }
    }

    // A disconnected probe has its own alert; stop watching it for fresh data.
    const goneProbes = events
      .filter((evt) => evt?.type === 'probe-disconnected' && typeof evt?.details?.probe === 'string')
      .map((evt) => `probes_seen.${probeKey(evt.details.probe)}`)
    if (goneProbes.length > 0) {
      await this.db.collection('device_status').updateOne(
        { device_id: deviceDoc._id },
        { $unset: Object.fromEntries(goneProbes.map((field) => [field, ''])) }
      )
    }

    // Every event is stored above; each maps to one alert type and the user's
    // rules decide whether it becomes an alert (routine heater cycles,
    // light strip checks and scene changes are off by default).
    if (this._alertService && deviceDoc.owner_id) {
      for (const evt of events) {
        // OTA progress is shown live on the device page; only outcomes may alert.
        if (evt?.type === 'ota-progress') continue
        // Unknown event types only alert when the device itself flags a problem.
        if (typeForDeviceEvent(evt) === 'device-event' && evt?.severity !== 'warning' && evt?.severity !== 'critical' && evt?.severity !== 'error') continue
        if (evt?.type === 'ota-result') {
          const result = evt?.details?.result
          const failed = result === 'failed' || result === 'rolled-back'
          void this._alertService.createDeviceEventAlert(deviceDoc._id, deviceDoc.owner_id, {
            ...evt,
            severity: failed ? 'warning' : 'info',
            message: result === 'failed'
              ? 'Firmware update failed — the device kept its previous version'
              : result === 'rolled-back'
                ? 'Firmware update rolled back — the new version did not start correctly'
                : 'Firmware updated'
          })
          continue
        }
        void this._alertService.createDeviceEventAlert(deviceDoc._id, deviceDoc.owner_id, evt)
      }
    }
  }

  async handleCmdAck (deviceDoc, payload) {
    let parsed
    try {
      parsed = typeof payload === 'string' ? JSON.parse(payload) : payload
    } catch {
      this.log.warn({ device_id: deviceDoc._id }, 'mqtt cmd/ack invalid JSON, discarding')
      return
    }

    if (!parsed || typeof parsed !== 'object') {
      this.log.warn({ device_id: deviceDoc._id }, 'mqtt cmd/ack payload is not an object, discarding')
      return
    }

    const { cmdId, status: ackStatus, ts, result, error } = parsed

    if (!cmdId) {
      this.log.warn({ device_id: deviceDoc._id }, 'mqtt cmd/ack missing cmdId, discarding')
      return
    }

    const commandEntry = await this.db.collection('command_log').findOne(
      { cmdId },
      { projection: { command_type: 1, params: 1 } }
    )

    const set = {
      device_id: deviceDoc._id,
      acked_at: ts ? new Date(ts) : new Date(),
      ack_status: ackStatus || 'ok'
    }
    if (result !== undefined) set.result = result
    if (error !== undefined) set.error = error

    await this.db.collection('command_log').updateOne(
      { cmdId },
      { $set: set },
      { upsert: true }
    )
    await this._markAlive(deviceDoc)

    const commandType = commandEntry?.command_type || null
    const ackOk = !ackStatus || ackStatus === 'ok' || ackStatus === 'success'

    if (commandType === 'firmware-update' || !commandEntry) {
      await this._trackFirmware('handleCmdAck', deviceDoc, { cmdId, status: ackStatus, result, error, ts })
    }

    if (commandType === 'set-light' && ackStatus === 'rejected' && error?.code === 'local_override_active') {
      try {
        const runtime = await this.db.collection('scene_runtime').findOne(
          { deviceId: deviceDoc._id },
          { projection: { blockedByLocalOverride: 1 } }
        )
        if (runtime?.blockedByLocalOverride !== true && this._alertService && deviceDoc.owner_id) {
          void this._alert('raise', 'scene-local-override', { userId: deviceDoc.owner_id, deviceId: deviceDoc._id })
        }
        await this.db.collection('scene_runtime').updateOne(
          { deviceId: deviceDoc._id },
          { $set: { blockedByLocalOverride: true, blockedAt: ts ? new Date(ts) : new Date() } },
          { upsert: true }
        )
      } catch (err) {
        this.log.warn({ err, device_id: deviceDoc._id, cmdId }, 'failed to set blockedByLocalOverride in scene_runtime')
      }
    }

    if ((commandType === 'force-light-on' || commandType === 'set-light') && ackOk) {
      try {
        await this.db.collection('scene_runtime').updateOne(
          { deviceId: deviceDoc._id },
          { $unset: { blockedByLocalOverride: 1, blockedAt: 1 } }
        )
      } catch (err) {
        this.log.warn({ err, device_id: deviceDoc._id, cmdId }, 'failed to clear blockedByLocalOverride in scene_runtime')
      }
    }

    const normalizedOrientation = ackOk && commandType === 'set-camera-orientation'
      ? normalizeCameraOrientationResult(result)
      : null
    if (normalizedOrientation) {
      const nextOrientation = {
        ...normalizedOrientation,
        appliedAt: ts ? new Date(ts) : new Date()
      }

      try {
        await this.db.collection('devices').updateOne(
          { _id: deviceDoc._id },
          { $set: { 'capabilities.camera.orientation': nextOrientation } }
        )
      } catch (err) {
        this.log.warn({ err, device_id: deviceDoc._id, cmdId }, 'failed to sync camera orientation from cmd/ack result')
      }

      if (this._portalUpdates && deviceDoc.owner_id) {
        this._portalUpdates.notifyDeviceUpdated(
          String(deviceDoc.owner_id),
          String(deviceDoc._id),
          {
            id: String(deviceDoc._id),
            capabilities: {
              camera: {
                orientation: nextOrientation
              }
            }
          }
        )
      }
    }

    if (ackOk && (commandType === 'stream-start' || commandType === 'stream-stop')) {
      const nextStreamState = commandType === 'stream-start' ? 'running' : 'stopped'
      const streamUpdatedAt = ts ? new Date(ts) : new Date()

      try {
        await this.db.collection('devices').updateOne(
          { _id: deviceDoc._id },
          {
            $set: {
              'capabilities.camera.stream.state': nextStreamState,
              'capabilities.camera.stream.updated_at': streamUpdatedAt,
              'capabilities.camera.stream.source': 'cmd_ack'
            }
          }
        )
      } catch (err) {
        this.log.warn({ err, device_id: deviceDoc._id, cmdId }, 'failed to sync camera stream state from cmd/ack')
      }

      if (this._portalUpdates && deviceDoc.owner_id) {
        this._portalUpdates.notifyDeviceUpdated(
          String(deviceDoc.owner_id),
          String(deviceDoc._id),
          {
            id: String(deviceDoc._id),
            capabilities: {
              camera: {
                stream: {
                  state: nextStreamState,
                  updated_at: streamUpdatedAt,
                  source: 'cmd_ack'
                }
              }
            }
          }
        )
      }
    }

    const hasCoreQuality = result && typeof result === 'object'
      && Number.isFinite(result.jpegQuality)
      && Number.isFinite(result.frameSize)
    if (ackOk && commandType === 'set-camera-quality' && hasCoreQuality) {
      const nextQuality = {
        jpegQuality: Math.max(0, Math.min(63, Math.round(result.jpegQuality))),
        frameSize: [5, 8, 9, 10, 12, 13].includes(Number(result.frameSize))
          ? Number(result.frameSize)
          : 9,
        appliedAt: ts ? new Date(ts) : new Date()
      }

      if (Number.isFinite(result.sharpness)) {
        nextQuality.sharpness = Math.max(-2, Math.min(2, Math.round(result.sharpness)))
      }
      if (Number.isFinite(result.denoise)) {
        nextQuality.denoise = Math.max(0, Math.min(8, Math.round(result.denoise)))
      }
      if (Number.isFinite(result.frameDelay)) {
        nextQuality.frameDelay = Math.max(0, Math.min(2000, Math.round(result.frameDelay)))
      }

      const flags = ['lenc', 'rawGma', 'aec2', 'wpc', 'bpc']
      for (const flag of flags) {
        if (result[flag] === 0 || result[flag] === 1) {
          nextQuality[flag] = result[flag]
        }
      }

      if (Number.isFinite(result.gainCeiling)) {
        nextQuality.gainCeiling = Math.max(0, Math.min(6, Math.round(result.gainCeiling)))
      }

      try {
        await this.db.collection('devices').updateOne(
          { _id: deviceDoc._id },
          { $set: { 'capabilities.camera.quality': nextQuality } }
        )
      } catch (err) {
        this.log.warn({ err, device_id: deviceDoc._id, cmdId }, 'failed to sync camera quality from cmd/ack result')
      }
    }

    if (ackOk && commandType === 'set-timezone') {
      const fromResult = typeof result?.posixTz === 'string' ? result.posixTz.trim() : ''
      const fromCommandParams = typeof commandEntry?.params?.posixTz === 'string'
        ? commandEntry.params.posixTz.trim()
        : ''
      const nextPosixTz = fromResult || fromCommandParams

      if (nextPosixTz && nextPosixTz.length <= 64 && /^[\x20-\x7E]+$/.test(nextPosixTz)) {
        const timezoneUpdatedAt = ts ? new Date(ts) : new Date()
        try {
          await this.db.collection('devices').updateOne(
            { _id: deviceDoc._id },
            {
              $set: {
                'capabilities.lighting.timezonePosix': nextPosixTz,
                'capabilities.lighting.clockMode': 'local',
                'capabilities.lighting.timezoneUpdatedAt': timezoneUpdatedAt
              }
            }
          )
        } catch (err) {
          this.log.warn({ err, device_id: deviceDoc._id, cmdId }, 'failed to sync timezone from cmd/ack result')
        }

        if (this._portalUpdates && deviceDoc.owner_id) {
          this._portalUpdates.notifyDeviceUpdated(
            String(deviceDoc.owner_id),
            String(deviceDoc._id),
            {
              id: String(deviceDoc._id),
              capabilities: {
                lighting: {
                  timezonePosix: nextPosixTz,
                  clockMode: 'local',
                  timezoneUpdatedAt
                }
              }
            }
          )
        }
      }
    }

    if (ackOk && commandType === 'set-heater') {
      await this._syncHeaterFromAck(deviceDoc, cmdId, result, commandEntry, ts)
      if (this._alertService) void this._alert('resolve', { dedupeKey: `heater-command-failed:${deviceDoc._id}` })
    } else if (commandType === 'set-heater' && this._alertService && deviceDoc.owner_id) {
      const reason = typeof error?.message === 'string' ? error.message.slice(0, 200) : (error?.code || ackStatus || null)
      void this._alert('raise', 'heater-command-failed', {
        userId: deviceDoc.owner_id,
        deviceId: deviceDoc._id,
        dedupeKey: `heater-command-failed:${deviceDoc._id}`,
        ctx: { error: reason ? `The device answered: ${reason}` : '' }
      })
    }

    if (ackOk && commandType === 'set-accessory-port') {
      await this._syncAccessoryPortFromAck(deviceDoc, cmdId, result, commandEntry, ts)
    }

    this.log.debug({ device_id: deviceDoc._id, cmdId, ackStatus }, 'mqtt cmd/ack stored')
  }

  async _syncHeaterFromAck (deviceDoc, cmdId, result, commandEntry, ts) {
    // Ack result carries the full applied config; fall back to sent params.
    const applied = sanitizeHeaterState(result) ||
      sanitizeHeaterState({
        mode: 'off',
        ...(deviceDoc.capabilities?.heater || {}),
        ...(commandEntry?.params || {})
      })
    if (!applied) {
      this.log.warn({ device_id: deviceDoc._id, cmdId }, 'set-heater ack without usable result')
      return
    }

    const appliedAt = ts ? new Date(ts) : new Date()
    const config = {
      mode: applied.mode,
      onBelowC: applied.onBelowC,
      offAboveC: applied.offAboveC,
      appliedAt
    }

    try {
      await this.db.collection('devices').updateOne(
        { _id: deviceDoc._id },
        { $set: { 'capabilities.heater': config } }
      )
      if (sanitizeHeaterState(result)) {
        await this.db.collection('device_status').updateOne(
          { device_id: deviceDoc._id },
          { $set: { heater: { ...applied, reported_at: appliedAt } } }
        )
      }
    } catch (err) {
      this.log.warn({ err, device_id: deviceDoc._id, cmdId }, 'failed to sync heater config from cmd/ack result')
      return
    }

    if (this._portalUpdates && deviceDoc.owner_id) {
      this._portalUpdates.notifyDeviceUpdated(
        String(deviceDoc.owner_id),
        String(deviceDoc._id),
        {
          id: String(deviceDoc._id),
          capabilities: { heater: config },
          ...(sanitizeHeaterState(result) ? { heater: { ...applied, reported_at: appliedAt } } : {})
        }
      )
    }
  }

  async _syncAccessoryPortFromAck (deviceDoc, cmdId, result, commandEntry, ts) {
    const use = ACCESSORY_PORT_USES.includes(result?.use)
      ? result.use
      : (ACCESSORY_PORT_USES.includes(commandEntry?.params?.use) ? commandEntry.params.use : null)
    if (!use) {
      this.log.warn({ device_id: deviceDoc._id, cmdId }, 'set-accessory-port ack without usable result')
      return
    }

    const updatedAt = ts ? new Date(ts) : new Date()
    try {
      await this.db.collection('devices').updateOne(
        { _id: deviceDoc._id },
        { $set: { 'capabilities.accessoryPort': { use, updatedAt } } }
      )
      await this.db.collection('device_status').updateOne(
        { device_id: deviceDoc._id },
        { $set: { 'accessory_port.use': use } }
      )
    } catch (err) {
      this.log.warn({ err, device_id: deviceDoc._id, cmdId }, 'failed to sync accessory port from cmd/ack result')
      return
    }

    if (this._portalUpdates && deviceDoc.owner_id) {
      this._portalUpdates.notifyDeviceUpdated(
        String(deviceDoc.owner_id),
        String(deviceDoc._id),
        {
          id: String(deviceDoc._id),
          capabilities: { accessoryPort: { use, updatedAt } },
          rebooting: result?.rebooting === true
        }
      )
    }
  }
}

module.exports = MqttIngestionService
