'use strict'

const { randomUUID } = require('node:crypto')
const { ObjectId } = require('mongodb')
const {
  COMMAND_TYPE,
  COMMAND_TTL_MS,
  ACCEPTED_TIMEOUT_MS,
  ACK_GRACE_MS,
  MAX_SEND_ATTEMPTS,
  ACTIVE_STATES,
  IN_FLIGHT_STATES,
  FAILURE_STATES,
  DEFAULT_FAILURE_THRESHOLD_PCT,
  compareVersions,
  normalizeMacToSlug,
  sanitizeFwString
} = require('./constants')

class RolloutError extends Error {
  constructor (statusCode, code, message, details = undefined) {
    super(message)
    this.statusCode = statusCode
    this.code = code
    if (details !== undefined) this.details = details
  }
}

const SELECTION_MODES = ['single', 'list', 'all']
const MAX_LIST_DEVICES = 1000

/**
 * Firmware rollouts (spec §9): one release sent to a selection of devices in
 * batches, with per-device state driven by cmd/ack, ota-progress / ota-result
 * events and, as a fallback, the fwVersion in status.
 *
 * Per-device state:
 *   queued → sent → accepted → downloading → success | failed | rolled-back | timeout
 * plus `cancelled` (rollout stopped before sending) and `skipped` (device no
 * longer matches when its turn came). An entry is `active` until terminal; a
 * device can be in at most one active entry (unique partial index).
 *
 * A single-device update from the device page is a rollout of one.
 */
class FirmwareRolloutService {
  constructor ({ db, log, publish = null, portalUpdates = null, alertService = null, now = null }) {
    this.db = db
    this.log = log || { debug () {}, info () {}, warn () {}, error () {} }
    this.publish = publish
    this.portalUpdates = portalUpdates
    this.alertService = alertService
    this.now = now || (() => Date.now())
  }

  rollouts () { return this.db.collection('firmware_rollouts') }
  entries () { return this.db.collection('firmware_rollout_devices') }
  releases () { return this.db.collection('firmware_releases') }
  devices () { return this.db.collection('devices') }
  statuses () { return this.db.collection('device_status') }

  // ─── Creation ──────────────────────────────────────────────────────────────

  async _resolveCandidates (release, selection) {
    const mode = selection?.mode
    if (!SELECTION_MODES.includes(mode)) {
      throw new RolloutError(400, 'INVALID_SELECTION', `selection.mode must be one of ${SELECTION_MODES.join(', ')}`)
    }
    if (mode === 'all') {
      const rows = await this.statuses()
        .find({ fw_target: release.fw_target }, { projection: { device_id: 1 } })
        .toArray()
      return rows.map((row) => row.device_id)
    }
    const rawIds = Array.isArray(selection.deviceIds) ? selection.deviceIds : []
    if (rawIds.length === 0) throw new RolloutError(400, 'INVALID_SELECTION', 'selection.deviceIds is required')
    if (mode === 'single' && rawIds.length !== 1) throw new RolloutError(400, 'INVALID_SELECTION', 'single selection takes exactly one device')
    if (rawIds.length > MAX_LIST_DEVICES) throw new RolloutError(400, 'INVALID_SELECTION', `at most ${MAX_LIST_DEVICES} devices per rollout`)
    const invalid = rawIds.filter((id) => !ObjectId.isValid(id))
    if (invalid.length > 0) throw new RolloutError(400, 'INVALID_DEVICE_ID', `Invalid device id: ${invalid[0]}`)
    const unique = [...new Set(rawIds.map(String))]
    return unique.map((id) => new ObjectId(id))
  }

  /**
   * Splits candidates into eligible devices and excluded ones with a reason.
   * Eligibility is checked again when each device's turn comes.
   */
  async _checkEligibility (release, deviceIds, force) {
    const [devices, statuses, busy] = await Promise.all([
      this.devices().find({ _id: { $in: deviceIds } }, { projection: { _id: 1, mac_address: 1, owner_id: 1, status: 1, label: 1 } }).toArray(),
      this.statuses().find({ device_id: { $in: deviceIds } }, { projection: { device_id: 1, fw_target: 1, fw_version: 1, online: 1 } }).toArray(),
      this.entries().find({ device_id: { $in: deviceIds }, active: true }, { projection: { device_id: 1 } }).toArray()
    ])
    const deviceById = new Map(devices.map((d) => [String(d._id), d]))
    const statusById = new Map(statuses.map((s) => [String(s.device_id), s]))
    const busyIds = new Set(busy.map((e) => String(e.device_id)))

    const eligible = []
    const excluded = []
    for (const id of deviceIds) {
      const key = String(id)
      const device = deviceById.get(key)
      const status = statusById.get(key)
      const exclude = (reason) => excluded.push({ deviceId: key, reason, fwTarget: status?.fw_target ?? null, fwVersion: status?.fw_version ?? null })

      if (!device) { exclude('not_found'); continue }
      if (device.status === 'revoked') { exclude('device_revoked'); continue }
      if (!normalizeMacToSlug(device.mac_address)) { exclude('not_bound'); continue }
      if (!status?.fw_target) { exclude('target_unknown'); continue }
      if (status.fw_target !== release.fw_target) { exclude('target_mismatch'); continue }
      if (busyIds.has(key)) { exclude('update_in_progress'); continue }
      const cmp = compareVersions(release.version, status.fw_version)
      if (!force && cmp !== null && cmp <= 0) { exclude(cmp === 0 ? 'already_installed' : 'not_newer'); continue }
      eligible.push({ device, status })
    }
    return { eligible, excluded }
  }

  async createRollout ({ release, selection, batchSize = null, canary = false, failureThresholdPct = DEFAULT_FAILURE_THRESHOLD_PCT, force = false, createdBy = null, name = null }) {
    if (!release) throw new RolloutError(404, 'RELEASE_NOT_FOUND', 'Release not found')
    if (release.revoked) throw new RolloutError(409, 'RELEASE_REVOKED', 'This release has been revoked and cannot be sent')

    const threshold = Number(failureThresholdPct)
    if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100) {
      throw new RolloutError(400, 'INVALID_THRESHOLD', 'failureThresholdPct must be between 0 and 100')
    }

    const candidates = await this._resolveCandidates(release, selection)
    const { eligible, excluded } = await this._checkEligibility(release, candidates, force === true)
    if (eligible.length === 0) {
      throw new RolloutError(409, 'NO_ELIGIBLE_DEVICES', 'None of the selected devices can receive this release', { excluded })
    }

    const size = Number.isInteger(batchSize) && batchSize > 0 ? batchSize : eligible.length
    const batchOf = (index) => {
      if (!canary) return Math.floor(index / size)
      return index === 0 ? 0 : 1 + Math.floor((index - 1) / size)
    }
    const lastBatch = batchOf(eligible.length - 1)

    const now = new Date(this.now())
    const rollout = {
      release_id: release._id,
      fw_target: release.fw_target,
      version: release.version,
      name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 120) : null,
      selection: { mode: selection.mode, device_ids: selection.mode === 'all' ? null : candidates },
      batch_size: size,
      canary: canary === true,
      batch_count: lastBatch + 1,
      current_batch: 0,
      failure_threshold_pct: threshold,
      force: force === true,
      state: 'running',
      paused_reason: null,
      halt: null,
      excluded,
      created_at: now,
      updated_at: now,
      finished_at: null,
      created_by: createdBy?._id ? { user_id: createdBy._id, email: createdBy.email || null } : null
    }
    const { insertedId } = await this.rollouts().insertOne(rollout)
    rollout._id = insertedId

    const entryDocs = eligible.map(({ device, status }, index) => ({
      rollout_id: insertedId,
      release_id: release._id,
      device_id: device._id,
      owner_id: device.owner_id || null,
      slug: normalizeMacToSlug(device.mac_address),
      fw_target: release.fw_target,
      to_version: release.version,
      from_version: status.fw_version || null,
      force: force === true,
      batch: batchOf(index),
      state: 'queued',
      active: true,
      cmd_id: null,
      cmd_ids: [],
      attempts: 0,
      progress: null,
      error: null,
      result_source: null,
      skip_reason: null,
      queued_at: now,
      sent_at: null,
      accepted_at: null,
      deadline_at: null,
      finished_at: null,
      updated_at: now
    }))

    // A concurrent request may have queued one of these devices meanwhile;
    // the unique index on active entries rejects it, the rest go through.
    const inserted = []
    for (const doc of entryDocs) {
      try {
        const res = await this.entries().insertOne(doc)
        inserted.push({ _id: res.insertedId, ...doc })
      } catch (err) {
        if (err?.code !== 11000) throw err
        excluded.push({ deviceId: String(doc.device_id), reason: 'update_in_progress', fwTarget: doc.fw_target, fwVersion: doc.from_version })
      }
    }
    if (inserted.length === 0) {
      await this.rollouts().deleteOne({ _id: insertedId })
      throw new RolloutError(409, 'NO_ELIGIBLE_DEVICES', 'None of the selected devices can receive this release', { excluded })
    }
    await this.rollouts().updateOne({ _id: insertedId }, { $set: { excluded } })
    rollout.excluded = excluded

    this.log.info({ rollout_id: insertedId, release: `${release.fw_target} ${release.version}`, devices: inserted.length }, 'firmware rollout created')
    await this.dispatchRollout(insertedId)
    return { rollout: await this.rollouts().findOne({ _id: insertedId }), entries: await this.entries().find({ rollout_id: insertedId }).toArray(), excluded }
  }

  // ─── Dispatch ──────────────────────────────────────────────────────────────

  async dispatchRollout (rolloutId) {
    const rollout = await this.rollouts().findOne({ _id: rolloutId })
    if (!rollout || rollout.state !== 'running') return 0
    const release = await this.releases().findOne({ _id: rollout.release_id })
    if (!release || release.revoked) {
      await this._haltForRevokedRelease(rollout)
      return 0
    }
    const queued = await this.entries()
      .find({ rollout_id: rollout._id, state: 'queued', batch: { $lte: rollout.current_batch } })
      .toArray()
    let sent = 0
    for (const entry of queued) {
      if (await this._dispatchEntry(entry, rollout, release)) sent++
    }
    return sent
  }

  /** Device just came online: send whatever is waiting for it. */
  async dispatchForDevice (deviceId) {
    const queued = await this.entries().find({ device_id: deviceId, state: 'queued' }).toArray()
    for (const entry of queued) {
      const rollout = await this.rollouts().findOne({ _id: entry.rollout_id })
      if (!rollout || rollout.state !== 'running' || entry.batch > rollout.current_batch) continue
      const release = await this.releases().findOne({ _id: rollout.release_id })
      if (!release || release.revoked) {
        await this._haltForRevokedRelease(rollout)
        continue
      }
      await this._dispatchEntry(entry, rollout, release)
    }
  }

  async _dispatchEntry (entry, rollout, release) {
    const status = await this.statuses().findOne(
      { device_id: entry.device_id },
      { projection: { online: 1, fw_target: 1, fw_version: 1 } }
    )
    if (!status?.online) return false // stays queued until the device is back

    if (status.fw_target && status.fw_target !== release.fw_target) {
      await this._finish(entry, 'skipped', { skip_reason: 'target_changed' })
      return false
    }
    const cmp = compareVersions(release.version, status.fw_version)
    if (!entry.force && cmp !== null && cmp <= 0) {
      await this._finish(entry, 'skipped', { skip_reason: cmp === 0 ? 'already_installed' : 'not_newer' })
      return false
    }
    if (!entry.slug) {
      await this._finish(entry, 'skipped', { skip_reason: 'not_bound' })
      return false
    }

    const cmdId = randomUUID()
    const issuedAt = this.now()
    const params = {
      fwTarget: release.fw_target,
      version: release.version,
      url: release.url,
      size: release.size,
      sha256: release.sha256,
      signature: release.signature
    }
    if (entry.force) params.force = true

    // Claim the entry first so a concurrent tick / status handler cannot send twice.
    const claimed = await this.entries().updateOne(
      { _id: entry._id, state: 'queued' },
      {
        $set: {
          state: 'sent',
          cmd_id: cmdId,
          sent_at: new Date(issuedAt),
          from_version: status.fw_version || entry.from_version || null,
          progress: null,
          error: null,
          updated_at: new Date(issuedAt)
        },
        $push: { cmd_ids: cmdId },
        $inc: { attempts: 1 }
      }
    )
    if (claimed.modifiedCount !== 1) return false

    await this.db.collection('command_log').updateOne(
      { cmdId },
      {
        $set: {
          device_id: entry.device_id,
          cmdId,
          command_type: COMMAND_TYPE,
          status: 'sent',
          params,
          issued_at: new Date(issuedAt),
          expires_at: new Date(issuedAt + COMMAND_TTL_MS),
          rollout_id: rollout._id
        }
      },
      { upsert: true }
    )

    const command = { cmdId, type: COMMAND_TYPE, issuedAt, ttlMs: COMMAND_TTL_MS, params }
    try {
      if (typeof this.publish !== 'function') throw new Error('MQTT publisher not configured')
      await this.publish(`phasmida/${entry.slug}/cmd`, JSON.stringify(command))
    } catch (err) {
      this.log.error({ err, device_id: entry.device_id, cmdId }, 'failed to publish firmware-update; requeued')
      await this.entries().updateOne(
        { _id: entry._id, cmd_id: cmdId, state: 'sent' },
        { $set: { state: 'queued', cmd_id: null, sent_at: null, updated_at: new Date(this.now()) } }
      )
      return false
    }

    this.log.info({ device_id: entry.device_id, cmdId, version: release.version }, 'firmware-update sent')
    await this._notify(entry.device_id)
    return true
  }

  // ─── Device messages ───────────────────────────────────────────────────────

  async _entryForCmd (deviceDoc, cmdId) {
    if (typeof cmdId !== 'string' || !cmdId) return null
    return this.entries().findOne(
      { device_id: deviceDoc._id, cmd_ids: cmdId },
      { sort: { queued_at: -1 } }
    )
  }

  /** Returns true when the ack belonged to a firmware-update of a rollout. */
  async handleCmdAck (deviceDoc, { cmdId, status, result, error, ts } = {}) {
    const entry = await this._entryForCmd(deviceDoc, cmdId)
    if (!entry) return false
    // Only the latest attempt moves the state; acks of older attempts are history.
    if (entry.cmd_id !== cmdId) return true

    const at = new Date(this.now())
    const ackStatus = status || 'ok'
    if (ackStatus === 'ok' || ackStatus === 'success') {
      if (entry.state !== 'sent') return true // duplicate re-ACK, or progress already arrived
      await this.entries().updateOne(
        { _id: entry._id, state: 'sent', cmd_id: cmdId },
        {
          $set: {
            state: 'accepted',
            accepted_at: at,
            deadline_at: new Date(at.getTime() + ACCEPTED_TIMEOUT_MS),
            ...(sanitizeFwString(result?.fromVersion, 32) ? { from_version: sanitizeFwString(result.fromVersion, 32) } : {}),
            updated_at: at
          }
        }
      )
      await this._notify(entry.device_id)
      return true
    }

    if (ackStatus === 'expired') {
      if (entry.state !== 'sent') return true
      await this._requeueOrFail(entry, { code: 'expired', message: 'The command expired before the device received it' })
      return true
    }

    // rejected / error
    if (!IN_FLIGHT_STATES.includes(entry.state)) return true
    const errorInfo = {
      code: typeof error?.code === 'string' ? error.code.slice(0, 64) : (ackStatus === 'rejected' ? 'rejected' : 'error'),
      message: typeof error?.message === 'string' ? error.message.slice(0, 300) : null
    }
    await this._finish(entry, 'failed', { error: errorInfo, result_source: 'ack' })
    return true
  }

  async handleEvent (deviceDoc, evt) {
    if (!evt || (evt.type !== 'ota-progress' && evt.type !== 'ota-result')) return false
    const details = evt.details && typeof evt.details === 'object' ? evt.details : {}
    const entry = await this._entryForCmd(deviceDoc, details.cmdId)
    if (!entry) return false
    const at = new Date(this.now())

    if (evt.type === 'ota-progress') {
      if (entry.cmd_id !== details.cmdId || !IN_FLIGHT_STATES.includes(entry.state)) return true
      const phase = ['downloading', 'verifying', 'rebooting'].includes(details.phase) ? details.phase : 'downloading'
      const percent = Number.isFinite(details.percent) ? Math.max(0, Math.min(100, Math.round(details.percent))) : null
      const set = {
        state: 'downloading',
        progress: {
          phase,
          percent,
          bytes: Number.isFinite(details.bytes) ? details.bytes : null,
          total: Number.isFinite(details.total) ? details.total : null,
          at
        },
        updated_at: at
      }
      // ACK lost but the download runs: start the 10 min clock now.
      if (!entry.accepted_at) {
        set.accepted_at = at
        set.deadline_at = new Date(at.getTime() + ACCEPTED_TIMEOUT_MS)
      }
      await this.entries().updateOne({ _id: entry._id, state: { $in: IN_FLIGHT_STATES } }, { $set: set })
      await this._notify(entry.device_id)
      return true
    }

    // ota-result: accepted from any in-flight state, and also after a timeout
    // (a late result is still the truth).
    if (!IN_FLIGHT_STATES.includes(entry.state) && entry.state !== 'timeout') return true
    const result = details.result
    const extra = { result_source: 'event' }
    if (Number.isFinite(details.durationMs)) extra.duration_ms = details.durationMs
    if (sanitizeFwString(details.fromVersion, 32)) extra.from_version = sanitizeFwString(details.fromVersion, 32)
    if (result === 'success') {
      await this._finish(entry, 'success', extra, ['timeout'])
    } else if (result === 'failed') {
      await this._finish(entry, 'failed', { ...extra, error: { code: typeof details.error === 'string' ? details.error.slice(0, 64) : 'failed', message: typeof evt.message === 'string' ? evt.message.slice(0, 300) : null } }, ['timeout'])
    } else if (result === 'rolled-back') {
      await this._finish(entry, 'rolled-back', { ...extra, error: { code: 'rolled_back', message: 'The new image did not confirm itself and the device went back to the previous version' } }, ['timeout'])
    }
    return true
  }

  /**
   * Status fallback: a device reporting the target version after an update
   * succeeded even if no ota-result arrives (images older than phase 3).
   * Online also triggers sending of queued entries.
   */
  async handleStatus (deviceDoc, { online, fwVersion, fwTarget }) {
    if (!online) return
    const version = sanitizeFwString(fwVersion, 32)
    const target = sanitizeFwString(fwTarget, 32)
    if (version) {
      const candidates = await this.entries().find({
        device_id: deviceDoc._id,
        state: { $in: [...IN_FLIGHT_STATES, 'timeout'] },
        to_version: version
      }).toArray()
      for (const entry of candidates) {
        if (target && entry.fw_target !== target) continue
        // A reinstall of the same version cannot be told apart from the old
        // image reconnecting, unless the device already said it is rebooting.
        const changedVersion = entry.from_version && entry.from_version !== version
        const rebooted = entry.progress?.phase === 'rebooting'
        if (!changedVersion && !rebooted) continue
        await this._finish(entry, 'success', { result_source: 'status' }, ['timeout'])
      }
    }
    await this.dispatchForDevice(deviceDoc._id)
  }

  // ─── Transitions ───────────────────────────────────────────────────────────

  async _requeueOrFail (entry, errorInfo) {
    if ((entry.attempts || 0) >= MAX_SEND_ATTEMPTS) {
      await this._finish(entry, 'failed', { error: { code: 'no_ack', message: `No usable answer after ${entry.attempts} attempts (last: ${errorInfo.code})` } })
      return
    }
    await this.entries().updateOne(
      { _id: entry._id, state: entry.state, cmd_id: entry.cmd_id },
      { $set: { state: 'queued', cmd_id: null, sent_at: null, error: errorInfo, updated_at: new Date(this.now()) } }
    )
    await this._notify(entry.device_id)
  }

  async _finish (entry, state, extra = {}, alsoFrom = []) {
    const at = new Date(this.now())
    const allowedFrom = [...ACTIVE_STATES, ...alsoFrom]
    const res = await this.entries().updateOne(
      { _id: entry._id, state: { $in: allowedFrom } },
      { $set: { state, active: false, finished_at: at, updated_at: at, ...extra } }
    )
    if (res.modifiedCount !== 1) return false
    this.log.info({ device_id: entry.device_id, rollout_id: entry.rollout_id, state, error: extra.error?.code }, 'firmware rollout entry finished')
    await this._alertOutcome(entry, state, extra, at)
    await this._notify(entry.device_id)
    await this.evaluateRollout(entry.rollout_id)
    return true
  }

  /**
   * Alert the device owner about outcomes the backend decides (no ack, timeout,
   * success seen in the status). Outcomes the device reports as an ota-result
   * event are alerted by the MQTT ingestion, so they are not doubled here.
   */
  async _alertOutcome (entry, state, extra, at) {
    if (!this.alertService || extra.result_source === 'event') return
    const failed = state === 'failed' || state === 'timeout' || state === 'rolled-back'
    if (!failed && state !== 'success') return
    try {
      const device = await this.devices().findOne({ _id: entry.device_id }, { projection: { owner_id: 1, biosystem_id: 1 } })
      if (!device?.owner_id) return
      await this.alertService.raise(failed ? 'ota-failed' : 'ota-success', {
        userId: device.owner_id,
        deviceId: entry.device_id,
        biosystemId: device.biosystem_id || null,
        now: at,
        ctx: {
          result: state,
          version: entry.to_version || null,
          error: extra.error?.message || null
        },
        legacy: { type: 'ota-result', source: 'backend' }
      })
    } catch (err) {
      this.log.warn({ err, device_id: entry.device_id }, 'firmware rollout: alert failed')
    }
  }

  async _haltForRevokedRelease (rollout) {
    await this.stop(rollout._id, { reason: 'release_revoked' })
  }

  // ─── Batches ───────────────────────────────────────────────────────────────

  /**
   * Batch rules: a batch is settled when nothing in it is in flight and at
   * least one device in it was actually attempted (queued offline devices
   * keep their place and are sent when they come online). If more than
   * failure_threshold_pct of the attempted devices failed / rolled back /
   * timed out, the rollout pauses (reason failure_threshold) instead of
   * advancing; resuming accepts the batch and moves on.
   */
  async evaluateRollout (rolloutId) {
    const rollout = await this.rollouts().findOne({ _id: rolloutId })
    if (!rollout || rollout.state === 'completed') return rollout

    const activeLeft = await this.entries().countDocuments({ rollout_id: rollout._id, active: true })
    if (activeLeft === 0 && rollout.state !== 'stopped') {
      const at = new Date(this.now())
      await this.rollouts().updateOne({ _id: rollout._id, state: rollout.state }, { $set: { state: 'completed', finished_at: at, updated_at: at } })
      return { ...rollout, state: 'completed' }
    }
    if (rollout.state !== 'running') return rollout

    const batchEntries = await this.entries()
      .find({ rollout_id: rollout._id, batch: rollout.current_batch }, { projection: { state: 1 } })
      .toArray()
    if (batchEntries.some((e) => IN_FLIGHT_STATES.includes(e.state))) return rollout
    const attempted = batchEntries.filter((e) => ['success', ...FAILURE_STATES].includes(e.state))
    if (attempted.length === 0) return rollout

    const failed = attempted.filter((e) => FAILURE_STATES.includes(e.state)).length
    const failedPct = (failed / attempted.length) * 100
    const at = new Date(this.now())
    if (failedPct > rollout.failure_threshold_pct) {
      const halt = { batch: rollout.current_batch, failed, attempted: attempted.length, failed_pct: Math.round(failedPct), at }
      await this.rollouts().updateOne(
        { _id: rollout._id, state: 'running' },
        { $set: { state: 'paused', paused_reason: 'failure_threshold', halt, updated_at: at } }
      )
      this.log.warn({ rollout_id: rollout._id, ...halt }, 'firmware rollout paused: failure threshold exceeded')
      return { ...rollout, state: 'paused', paused_reason: 'failure_threshold', halt }
    }

    if (rollout.current_batch + 1 < rollout.batch_count) {
      const res = await this.rollouts().updateOne(
        { _id: rollout._id, state: 'running', current_batch: rollout.current_batch },
        { $set: { current_batch: rollout.current_batch + 1, updated_at: at } }
      )
      if (res.modifiedCount === 1) {
        this.log.info({ rollout_id: rollout._id, batch: rollout.current_batch + 1 }, 'firmware rollout advanced to next batch')
        await this.dispatchRollout(rollout._id)
        return this.evaluateRollout(rollout._id)
      }
    }
    return rollout
  }

  // ─── Worker tick ───────────────────────────────────────────────────────────

  async tick () {
    const now = this.now()

    // Accepted / downloading too long without a result → timeout.
    const overdue = await this.entries().find({
      state: { $in: ['accepted', 'downloading'] },
      deadline_at: { $lte: new Date(now) }
    }).toArray()
    for (const entry of overdue) {
      await this._finish(entry, 'timeout', { error: { code: 'timeout', message: 'No result within 10 minutes after the device accepted the update' } })
    }

    // Sent but never acknowledged (device went offline, message lost) → resend with a fresh cmdId.
    const unacked = await this.entries().find({
      state: 'sent',
      sent_at: { $lte: new Date(now - COMMAND_TTL_MS - ACK_GRACE_MS) }
    }).toArray()
    for (const entry of unacked) {
      await this._requeueOrFail(entry, { code: 'no_ack', message: 'The device did not acknowledge the command' })
    }

    const running = await this.rollouts().find({ state: { $in: ['running', 'paused'] } }, { projection: { _id: 1 } }).toArray()
    for (const { _id } of running) {
      await this.dispatchRollout(_id)
      await this.evaluateRollout(_id)
    }
  }

  // ─── Operator actions ──────────────────────────────────────────────────────

  async _getRolloutOrThrow (rolloutId) {
    if (!ObjectId.isValid(rolloutId)) throw new RolloutError(400, 'INVALID_ROLLOUT_ID', 'Invalid rollout id')
    const rollout = await this.rollouts().findOne({ _id: new ObjectId(rolloutId) })
    if (!rollout) throw new RolloutError(404, 'ROLLOUT_NOT_FOUND', 'Rollout not found')
    return rollout
  }

  async pause (rolloutId) {
    const rollout = await this._getRolloutOrThrow(rolloutId)
    if (rollout.state !== 'running') throw new RolloutError(409, 'ROLLOUT_NOT_RUNNING', `Rollout is ${rollout.state}`)
    await this.rollouts().updateOne({ _id: rollout._id, state: 'running' }, { $set: { state: 'paused', paused_reason: 'manual', updated_at: new Date(this.now()) } })
    return this.rollouts().findOne({ _id: rollout._id })
  }

  async resume (rolloutId) {
    const rollout = await this._getRolloutOrThrow(rolloutId)
    if (rollout.state !== 'paused') throw new RolloutError(409, 'ROLLOUT_NOT_PAUSED', `Rollout is ${rollout.state}`)
    const release = await this.releases().findOne({ _id: rollout.release_id })
    if (!release || release.revoked) throw new RolloutError(409, 'RELEASE_REVOKED', 'The release of this rollout was revoked')
    const set = { state: 'running', paused_reason: null, updated_at: new Date(this.now()) }
    // Resuming after an automatic halt accepts the failed batch and moves on.
    if (rollout.paused_reason === 'failure_threshold' && rollout.current_batch + 1 < rollout.batch_count) {
      set.current_batch = rollout.current_batch + 1
    }
    await this.rollouts().updateOne({ _id: rollout._id, state: 'paused' }, { $set: set })
    await this.dispatchRollout(rollout._id)
    await this.evaluateRollout(rollout._id)
    return this.rollouts().findOne({ _id: rollout._id })
  }

  /** Cancels everything not yet sent; updates already on a device are still followed. */
  async stop (rolloutId, { reason = 'manual' } = {}) {
    const rollout = rolloutId instanceof ObjectId
      ? await this.rollouts().findOne({ _id: rolloutId })
      : await this._getRolloutOrThrow(rolloutId)
    if (!rollout) return null
    if (rollout.state === 'stopped' || rollout.state === 'completed') return rollout
    const at = new Date(this.now())
    await this.rollouts().updateOne(
      { _id: rollout._id },
      { $set: { state: 'stopped', stop_reason: reason, paused_reason: null, finished_at: at, updated_at: at } }
    )
    const queued = await this.entries().find({ rollout_id: rollout._id, state: 'queued' }, { projection: { device_id: 1 } }).toArray()
    await this.entries().updateMany(
      { rollout_id: rollout._id, state: 'queued' },
      { $set: { state: 'cancelled', active: false, skip_reason: reason, finished_at: at, updated_at: at } }
    )
    for (const e of queued) await this._notify(e.device_id)
    this.log.info({ rollout_id: rollout._id, reason, cancelled: queued.length }, 'firmware rollout stopped')
    return this.rollouts().findOne({ _id: rollout._id })
  }

  async stopRolloutsForRelease (releaseId) {
    const open = await this.rollouts().find({ release_id: releaseId, state: { $in: ['running', 'paused'] } }, { projection: { _id: 1 } }).toArray()
    for (const { _id } of open) await this.stop(_id, { reason: 'release_revoked' })
    return open.length
  }

  /** Cancels a device's update that has not been sent yet. */
  async cancelQueuedForDevice (deviceId) {
    const entry = await this.entries().findOne({ device_id: deviceId, active: true })
    if (!entry) throw new RolloutError(404, 'NO_ACTIVE_UPDATE', 'No firmware update is pending for this device')
    if (entry.state !== 'queued') {
      throw new RolloutError(409, 'UPDATE_ALREADY_SENT', 'The update was already sent to the device and cannot be cancelled')
    }
    await this._finish(entry, 'cancelled', { skip_reason: 'manual' })
    return this.entries().findOne({ _id: entry._id })
  }

  // ─── Queries ───────────────────────────────────────────────────────────────

  async countsByRollout (rolloutIds) {
    if (rolloutIds.length === 0) return new Map()
    const rows = await this.entries().aggregate([
      { $match: { rollout_id: { $in: rolloutIds } } },
      { $group: { _id: { r: '$rollout_id', s: '$state' }, n: { $sum: 1 } } }
    ]).toArray()
    const map = new Map()
    for (const row of rows) {
      const key = String(row._id.r)
      if (!map.has(key)) map.set(key, {})
      map.get(key)[row._id.s] = row.n
    }
    return map
  }

  async activeEntryForDevice (deviceId) {
    return this.entries().findOne({ device_id: deviceId, active: true })
  }

  async historyForDevice (deviceId, limit = 20) {
    return this.entries().find({ device_id: deviceId }).sort({ queued_at: -1 }).limit(limit).toArray()
  }

  async _notify (deviceId) {
    if (!this.portalUpdates) return
    try {
      const entry = await this.entries().findOne({ device_id: deviceId }, { sort: { queued_at: -1 } })
      if (!entry?.owner_id) return
      this.portalUpdates.notifyDeviceUpdated(String(entry.owner_id), String(deviceId), {
        id: String(deviceId),
        firmwareUpdate: serializeEntry(entry)
      })
    } catch (err) {
      this.log.warn({ err, device_id: deviceId }, 'failed to notify portal about firmware update')
    }
  }
}

function serializeEntry (entry) {
  if (!entry) return null
  return {
    id: String(entry._id),
    rolloutId: String(entry.rollout_id),
    releaseId: String(entry.release_id),
    deviceId: String(entry.device_id),
    fwTarget: entry.fw_target,
    fromVersion: entry.from_version || null,
    toVersion: entry.to_version,
    force: entry.force === true,
    batch: entry.batch,
    state: entry.state,
    active: entry.active === true,
    cmdId: entry.cmd_id || null,
    attempts: entry.attempts || 0,
    progress: entry.progress
      ? { phase: entry.progress.phase, percent: entry.progress.percent, bytes: entry.progress.bytes, total: entry.progress.total, at: entry.progress.at }
      : null,
    error: entry.error || null,
    skipReason: entry.skip_reason || null,
    resultSource: entry.result_source || null,
    durationMs: entry.duration_ms ?? null,
    queuedAt: entry.queued_at,
    sentAt: entry.sent_at || null,
    acceptedAt: entry.accepted_at || null,
    finishedAt: entry.finished_at || null
  }
}

function serializeRollout (rollout, counts = {}, release = null) {
  if (!rollout) return null
  return {
    id: String(rollout._id),
    releaseId: String(rollout.release_id),
    fwTarget: rollout.fw_target,
    version: rollout.version,
    name: rollout.name || null,
    selectionMode: rollout.selection?.mode || null,
    batchSize: rollout.batch_size,
    canary: rollout.canary === true,
    batchCount: rollout.batch_count,
    currentBatch: rollout.current_batch,
    failureThresholdPct: rollout.failure_threshold_pct,
    force: rollout.force === true,
    state: rollout.state,
    pausedReason: rollout.paused_reason || null,
    stopReason: rollout.stop_reason || null,
    halt: rollout.halt || null,
    excluded: rollout.excluded || [],
    counts,
    total: Object.values(counts).reduce((a, b) => a + b, 0),
    releaseRevoked: release ? release.revoked === true : undefined,
    createdAt: rollout.created_at,
    updatedAt: rollout.updated_at,
    finishedAt: rollout.finished_at || null,
    createdBy: rollout.created_by?.email || null
  }
}

module.exports = { FirmwareRolloutService, RolloutError, serializeEntry, serializeRollout, SELECTION_MODES }
