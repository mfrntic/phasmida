'use strict'

const nodemailer = require('nodemailer')
const { getType, typeForDeviceEvent } = require('./alerts/catalog')
const { AlertRuleResolver } = require('./alerts/rules')

// Rules created before alert types existed have no `type`; they are threshold rules.
const THRESHOLD_RULE_FILTER = { $or: [{ type: 'sensor-threshold' }, { type: { $exists: false } }] }

/** A threshold rule that follows the biosystem targets (systemManaged before alerts v3). */
function isManagedRule (rule) {
  return rule?.origin === 'biosystem-target' || rule?.systemManaged === true
}

// A probe that reconnects and drops again within this window reuses its
// existing disconnect alert instead of creating a new one.
const PROBE_FLAP_WINDOW_MS = 24 * 60 * 60 * 1000
// Dismissing a probe-disconnected alert silences that probe for this long,
// so a known-broken sensor stops nagging.
const PROBE_MUTE_MS = 7 * 24 * 60 * 60 * 1000

function normalizeMetric (metric) {
  if (typeof metric !== 'string') return null
  const normalized = metric.trim().toLowerCase()
  return normalized.length > 0 ? normalized : null
}

function normalizePrecision (precision) {
  if (!Number.isFinite(precision)) return null
  const normalized = Math.trunc(precision)
  if (normalized < 0 || normalized > 10) return null
  return normalized
}

function normalizeMeasurements (measurements) {
  const normalized = {}

  for (const [metric, value] of Object.entries(measurements || {})) {
    const normalizedMetric = normalizeMetric(metric)
    if (!normalizedMetric) continue
    normalized[normalizedMetric] = value
  }

  return normalized
}

function extractManagedTargets (targets) {
  const managedTargets = new Map()

  for (const target of Array.isArray(targets) ? targets : []) {
    const metric = normalizeMetric(target?.metric)
    if (!metric) continue
    if (typeof target.min !== 'number' || typeof target.max !== 'number') continue
    if (target.min === 0 && target.max === 0) continue

    managedTargets.set(metric, {
      metric,
      min: target.min,
      max: target.max,
      precision: normalizePrecision(target?.precision)
    })
  }

  return [...managedTargets.values()]
}

function formatValueForAlertDetail (value, precision) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return String(value)
  const normalizedPrecision = normalizePrecision(precision)
  if (normalizedPrecision == null) return String(value)
  return value.toFixed(normalizedPrecision)
}

function buildViolationDetail (rule, value) {
  const displayValue = formatValueForAlertDetail(value, rule?.precision)
  return `${rule.metric} value ${displayValue} violates rule condition ${rule.condition}`
}

// Firmware uses "error" for some failures; alerts only know info/warning/critical.
function normalizeEventSeverity (severity) {
  if (severity === 'info' || severity === 'warning' || severity === 'critical') return severity
  if (severity === 'error') return 'warning'
  return null
}

function buildTransporter (config) {
  const hasSmtpConfig = Boolean(
    config.SMTP_HOST &&
    config.SMTP_USER &&
    config.SMTP_PASS &&
    config.EMAIL_FROM
  )
  if (!hasSmtpConfig) return null

  return nodemailer.createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_SECURE,
    auth: {
      user: config.SMTP_USER,
      pass: config.SMTP_PASS
    }
  })
}

function violatesRule (rule, measurements) {
  const value = measurements[normalizeMetric(rule.metric)]
  if (value === undefined || value === null) return false

  if (rule.condition === 'above') {
    return value > rule.threshold
  }
  if (rule.condition === 'below') {
    return value < rule.threshold
  }
  if (rule.condition === 'outside_range') {
    const { min, max } = rule.threshold || {}
    if (min == null || max == null || (min === 0 && max === 0)) return false
    return value < min || value > max
  }
  return false
}

function inRange (rule, measurements) {
  const value = measurements[normalizeMetric(rule.metric)]
  if (value === undefined || value === null) return false

  if (rule.condition === 'above') return value <= rule.threshold
  if (rule.condition === 'below') return value >= rule.threshold
  if (rule.condition === 'outside_range') {
    const { min, max } = rule.threshold || {}
    if (min == null || max == null || (min === 0 && max === 0)) return false
    return value >= min && value <= max
  }
  return false
}

class AlertService {
  constructor (db, log, config, portalUpdates = null) {
    this.db = db
    this.log = log
    this.config = config || {}
    this.portalUpdates = portalUpdates
    this.rules = new AlertRuleResolver(db)
    this._transporter = buildTransporter(this.config)
  }

  _rules () { return this.db.collection('alert_rules') }
  _alerts () { return this.db.collection('alerts') }

  async _biosystemIdFor (deviceId) {
    if (!deviceId) return null
    const device = await this.db.collection('devices').findOne(
      { _id: deviceId },
      { projection: { biosystem_id: 1 } }
    )
    return device?.biosystem_id || null
  }

  // ── Raise / resolve: the single way alerts are written ─────────────────────

  /**
   * Raise an alert of a catalog type for a user.
   *
   * Resolves the user's rules (unless `config` is given), dedupes against an
   * open alert with the same `dedupeKey`, honours `cooldownMs`, stores the
   * alert and notifies the portal. Returns `{ alert, created }` or null when
   * the alert is switched off or suppressed.
   *
   * `legacy` carries fields older readers still use (`type`, `source`,
   * `metric`, `value`, `ruleId`, `probe`), so stored documents stay compatible.
   */
  async raise (typeKey, {
    userId,
    deviceId = null,
    biosystemId,
    ctx = {},
    dedupeKey = null,
    severity = null,
    title = null,
    detail = null,
    cooldownMs = 0,
    config = null,
    legacy = {},
    now = new Date()
  } = {}) {
    const type = getType(typeKey)
    if (!type) {
      this.log.warn({ typeKey }, 'alert: raise called with unknown type')
      return null
    }

    const resolvedBiosystemId = biosystemId !== undefined ? biosystemId : await this._biosystemIdFor(deviceId)
    const cfg = config || await this.rules.resolve({ userId, type: typeKey, deviceId, biosystemId: resolvedBiosystemId })
    if (!cfg?.enabled) return null

    const rendered = type.render(ctx) || {}
    // A severity the user chose in a rule wins over what the device reported.
    const userChoseSeverity = typeof cfg.source === 'string' && cfg.source.startsWith('rule:')
    const effectiveSeverity = (userChoseSeverity ? cfg.severity : severity) || cfg.severity || type.defaultSeverity
    const effectiveTitle = title || rendered.title || type.label
    const effectiveDetail = detail != null ? detail : (rendered.message || '')

    if (dedupeKey && type.kind !== 'event') {
      const open = await this._alerts().findOne({ userId, dedupeKey, resolvedAt: null })
      if (open) {
        const update = {
          $set: {
            at: now,
            lastAt: now,
            severity: effectiveSeverity,
            title: effectiveTitle,
            detail: effectiveDetail,
            message: rendered.message || '',
            context: ctx,
            ...(legacy.value !== undefined ? { value: legacy.value } : {})
          }
        }
        // A repeated incident is a new occurrence; an ongoing condition is not.
        if (type.kind === 'incident') update.$inc = { occurrences: 1 }
        await this._alerts().updateOne({ _id: open._id }, update)
        return { alert: { ...open, ...update.$set }, created: false }
      }

      if (cooldownMs > 0) {
        const recent = await this._alerts().findOne({
          userId,
          dedupeKey,
          at: { $gte: new Date(now.getTime() - cooldownMs) }
        })
        if (recent) return null
      }
    }

    const alert = {
      userId,
      deviceId,
      biosystemId: resolvedBiosystemId || null,
      ruleId: legacy.ruleId !== undefined ? legacy.ruleId : (cfg.ruleId || null),
      source: legacy.source || 'backend',
      severity: effectiveSeverity,
      type: legacy.type || typeKey,
      alertType: typeKey,
      category: type.category,
      kind: type.kind,
      title: effectiveTitle,
      detail: effectiveDetail,
      message: rendered.message || '',
      context: ctx,
      metric: legacy.metric !== undefined ? legacy.metric : null,
      value: legacy.value !== undefined ? legacy.value : null,
      ...(legacy.probe !== undefined ? { probe: legacy.probe } : {}),
      dedupeKey,
      occurrences: 1,
      at: now,
      firstAt: now,
      lastAt: now,
      resolvedAt: type.kind === 'event' ? now : null,
      acknowledgedAt: null,
      snoozedUntil: null,
      emailSent: false,
      delivered: { bell: Boolean(cfg.channels?.bell), email: false }
    }

    const result = await this._alerts().insertOne(alert)
    const stored = { ...alert, _id: result.insertedId }

    if (this.portalUpdates && userId && typeof this.portalUpdates.notifyAlertCreated === 'function') {
      this.portalUpdates.notifyAlertCreated(String(userId), stored)
    }
    if (cfg.channels?.email) {
      await this._maybeSendEmail(result.insertedId, stored, userId)
    }
    return { alert: stored, created: true }
  }

  /**
   * Delete alerts past the admin's retention: activity events after
   * infoRetentionDays, closed problems after retentionDays (counted from when
   * they closed). Open problems are never removed.
   */
  async purgeExpiredAlerts (now = new Date()) {
    const { retentionDays, infoRetentionDays } = await this.rules.globalSettings()
    const day = 24 * 60 * 60 * 1000
    const events = await this._alerts().deleteMany({
      kind: 'event',
      at: { $lt: new Date(now.getTime() - infoRetentionDays * day) }
    })
    const problems = await this._alerts().deleteMany({
      kind: { $ne: 'event' },
      resolvedAt: { $ne: null, $lt: new Date(now.getTime() - retentionDays * day) }
    })
    const purged = { events: events.deletedCount || 0, problems: problems.deletedCount || 0 }
    if (purged.events || purged.problems) this.log.info({ purged }, 'alert: purged alerts past retention')
    return purged
  }

  /**
   * Close open alerts matching `query` (any of dedupeKey, deviceId, alertType,
   * type, ruleId, userId). Returns the number of alerts closed.
   */
  async resolve (query = {}, now = new Date()) {
    const filter = { resolvedAt: null }
    for (const key of ['dedupeKey', 'deviceId', 'alertType', 'type', 'ruleId', 'userId', 'source']) {
      if (query[key] !== undefined) filter[key] = query[key]
    }
    if (Object.keys(filter).length === 1) return 0 // never resolve everything by accident
    const result = await this._alerts().updateMany(filter, { $set: { resolvedAt: now } })
    return result.modifiedCount || 0
  }

  async _loadManagedTargetMetaForDevice (deviceId) {
    const device = await this.db.collection('devices').findOne(
      { _id: deviceId },
      { projection: { biosystem_id: 1 } }
    )
    if (!device?.biosystem_id) return new Map()

    const biosystem = await this.db.collection('bioactive_systems').findOne(
      { _id: device.biosystem_id },
      { projection: { targets: 1 } }
    )

    const out = new Map()
    for (const target of Array.isArray(biosystem?.targets) ? biosystem.targets : []) {
      const metric = normalizeMetric(target?.metric)
      if (!metric) continue
      out.set(metric, {
        precision: normalizePrecision(target?.precision)
      })
    }
    return out
  }

  // ── Threshold evaluation ────────────────────────────────────────────────────

  async evaluateTelemetry (deviceId, userId, measurements) {
    try {
      const normalizedMeasurements = normalizeMeasurements(measurements)
      const rules = await this._rules()
        .find({ deviceId, enabled: true, ...THRESHOLD_RULE_FILTER })
        .toArray()

      if (!rules.length) return

      const typeDefaults = await this.rules.typeDefaults('sensor-threshold')
      if (typeDefaults && !typeDefaults.adminEnabled) return

      const shouldHydrateManagedPrecision = rules.some(rule =>
        isManagedRule(rule) && normalizePrecision(rule.precision) == null
      )

      const managedTargetMeta = shouldHydrateManagedPrecision
        ? await this._loadManagedTargetMetaForDevice(deviceId)
        : new Map()

      const hydratedRules = rules.map((rule) => {
        const metric = normalizeMetric(rule.metric)
        const precision = normalizePrecision(rule.precision)
        if (!isManagedRule(rule) || precision != null) {
          return { ...rule, metric, precision }
        }

        const targetMeta = managedTargetMeta.get(metric)
        return {
          ...rule,
          metric,
          precision: normalizePrecision(targetMeta?.precision)
        }
      })

      await Promise.all(hydratedRules.map(rule => this._evaluateRule(rule, deviceId, userId, normalizedMeasurements)))
    } catch (err) {
      this.log.warn({ err, deviceId }, 'alert: evaluateTelemetry failed')
    }
  }

  async upsertManagedTargetRulesForDevice (deviceId, userId, targets) {
    const managedTargets = extractManagedTargets(targets)
    const activeMetrics = new Set(managedTargets.map(target => target.metric))
    const now = new Date()

    await Promise.all(managedTargets.map(async (target) => {
      const threshold = { min: target.min, max: target.max }
      await this._rules().updateOne(
        {
          userId,
          deviceId,
          metric: target.metric,
          condition: 'outside_range',
          origin: 'biosystem-target'
        },
        {
          // Only the range follows the biosystem targets; the user's own
          // choices on this rule (on/off, severity, channels) are kept.
          $set: {
            threshold,
            precision: target.precision,
            type: 'sensor-threshold',
            origin: 'biosystem-target',
            scope: { kind: 'device', id: deviceId },
            'params.metric': target.metric,
            'params.condition': 'outside_range',
            'params.threshold': threshold,
            'params.precision': target.precision,
            updatedAt: now
          },
          $setOnInsert: {
            createdAt: now,
            userId,
            deviceId,
            metric: target.metric,
            condition: 'outside_range',
            severity: 'warning',
            cooldownMs: 900000,
            enabled: true,
            channels: { bell: true, email: false }
          }
        },
        { upsert: true }
      )
    }))

    const existingManagedRules = await this._rules()
      .find(
        { userId, deviceId, condition: 'outside_range', origin: 'biosystem-target' },
        { projection: { metric: 1 } }
      )
      .toArray()

    const staleMetrics = existingManagedRules
      .map(rule => normalizeMetric(rule.metric))
      .filter(metric => metric && !activeMetrics.has(metric))

    if (staleMetrics.length > 0) {
      await this.removeManagedTargetRulesForDevice(deviceId, userId, staleMetrics)
    }
  }

  async removeManagedTargetRulesForDevice (deviceId, userId, metrics) {
    const normalizedMetrics = Array.isArray(metrics)
      ? metrics.map(normalizeMetric).filter(Boolean)
      : null

    const query = {
      userId,
      deviceId,
      condition: 'outside_range',
      origin: 'biosystem-target'
    }

    if (normalizedMetrics && normalizedMetrics.length > 0) {
      query.metric = { $in: normalizedMetrics }
    }

    await this._rules().deleteMany(query)
  }

  async _evaluateRule (rule, deviceId, userId, measurements) {
    try {
      if (violatesRule(rule, measurements)) {
        await this._handleViolation(rule, deviceId, userId, measurements)
      } else if (inRange(rule, measurements)) {
        await this._autoResolve(rule, deviceId)
      }
    } catch (err) {
      this.log.warn({ err, ruleId: rule._id }, 'alert: _evaluateRule failed')
    }
  }

  _watchState () { return this.db.collection('alert_watch_state') }

  async _handleViolation (rule, deviceId, userId, measurements) {
    const value = measurements[normalizeMetric(rule.metric)]

    // "Only after out of range for N min": remember when the violation began
    // and raise once it has lasted long enough.
    const sustainMinutes = Number.isInteger(rule.params?.sustainMinutes) ? rule.params.sustainMinutes : 0
    if (sustainMinutes > 0) {
      const now = new Date()
      const key = `sustain:${rule._id}`
      const state = await this._watchState().findOneAndUpdate(
        { _id: key },
        { $setOnInsert: { since: now } },
        { upsert: true, returnDocument: 'after', includeResultMetadata: false }
      )
      const since = state?.since || now
      if (now.getTime() - since.getTime() < sustainMinutes * 60000) return
    }
    const { global } = await this.rules._loadSettings()
    const wantsEmail = Boolean(rule.channels?.email)

    await this.raise('sensor-threshold', {
      userId,
      deviceId,
      dedupeKey: `sensor-threshold:${rule._id}`,
      cooldownMs: typeof rule.cooldownMs === 'number' ? rule.cooldownMs : 0,
      severity: rule.severity,
      title: `${rule.metric} threshold violated`,
      detail: buildViolationDetail(rule, value),
      ctx: {
        metric: rule.metric,
        value,
        condition: rule.condition,
        threshold: rule.threshold,
        precision: rule.precision
      },
      config: {
        enabled: true,
        severity: rule.severity,
        channels: {
          bell: rule.channels?.bell !== undefined ? Boolean(rule.channels.bell) : true,
          email: Boolean(global.emailEnabled) && wantsEmail
        },
        ruleId: rule._id
      },
      legacy: {
        type: 'threshold-violation',
        source: 'backend',
        ruleId: rule._id,
        metric: rule.metric,
        value
      }
    })
  }

  async _autoResolve (rule, deviceId) {
    try {
      if (rule.params?.sustainMinutes > 0) await this._watchState().deleteOne({ _id: `sustain:${rule._id}` })
      await this._alerts().updateMany(
        { deviceId, ruleId: rule._id, source: 'backend', resolvedAt: null },
        { $set: { resolvedAt: new Date() } }
      )
    } catch (err) {
      this.log.warn({ err, ruleId: rule._id, deviceId }, 'alert: _autoResolve failed')
    }
  }

  // ── Device event bridge ─────────────────────────────────────────────────────

  async createDeviceEventAlert (deviceId, userId, event) {
    try {
      const now = new Date()

      // A probe that is unplugged or broken can flap between connected and
      // disconnected many times an hour. Treat it as one ongoing problem:
      // "connected" is a recovery (resolves the open disconnect alert, no new
      // alert) and repeated "disconnected" updates a single alert per probe.
      if (event?.type === 'probe-connected' || event?.type === 'probe-disconnected') {
        await this._handleProbePresenceEvent(deviceId, userId, event, now)
        return
      }

      const typeKey = typeForDeviceEvent(event)
      await this.raise(typeKey, {
        userId,
        deviceId,
        now,
        severity: normalizeEventSeverity(event?.severity),
        title: event?.message || event?.type || 'Device event',
        detail: event?.details ? JSON.stringify(event.details) : '',
        ctx: {
          ...(event?.details && typeof event.details === 'object' ? event.details : {}),
          eventType: event?.type || null,
          message: event?.message || null,
          ...(event?.type === 'heater-on' || event?.type === 'heater-off' ? { on: event.type === 'heater-on' } : {})
        },
        legacy: { type: event?.type || 'device-event', source: 'device' }
      })
    } catch (err) {
      this.log.warn({ err, deviceId }, 'alert: createDeviceEventAlert failed')
    }
  }

  /** Called when the user dismisses a probe-disconnected alert. */
  async muteProbeAlerts (alert) {
    if (alert?.type !== 'probe-disconnected' || !alert.deviceId) return
    await this.db.collection('probe_alert_mutes').updateOne(
      { deviceId: alert.deviceId, detail: alert.detail || '' },
      { $set: { until: new Date(Date.now() + PROBE_MUTE_MS), userId: alert.userId || null } },
      { upsert: true }
    )
  }

  async _handleProbePresenceEvent (deviceId, userId, event, now) {
    const probe = typeof event?.details?.probe === 'string' ? event.details.probe : null
    const detail = event.details ? JSON.stringify(event.details) : ''
    const sameProbe = { deviceId, type: 'probe-disconnected', detail }

    if (event.type === 'probe-connected') {
      await this._alerts().updateMany(
        { ...sameProbe, resolvedAt: null },
        { $set: { resolvedAt: now } }
      )
      return
    }

    const muted = await this.db.collection('probe_alert_mutes').findOne({
      deviceId, detail, until: { $gt: now }
    })
    if (muted) return

    const biosystemId = await this._biosystemIdFor(deviceId)
    const cfg = await this.rules.resolve({ userId, type: 'probe-disconnected', deviceId, biosystemId })
    if (!cfg?.enabled) return

    // Reuse the alert for this probe if it was active recently (flapping), so
    // a broken sensor shows up once with a count instead of a new alert each time.
    const flapWindowStart = new Date(now.getTime() - PROBE_FLAP_WINDOW_MS)
    const reopened = await this._alerts().findOneAndUpdate(
      { ...sameProbe, at: { $gte: flapWindowStart } },
      {
        $set: { at: now, lastAt: now, resolvedAt: null, title: event.message || 'Sensor probe disconnected' },
        $inc: { occurrences: 1 }
      },
      // Explicit metadata mode: alert docs have their own `value` field, so the
      // bare-document return shape would be ambiguous.
      { sort: { at: -1 }, returnDocument: 'after', includeResultMetadata: true }
    )
    if (reopened?.value) return

    await this.raise('probe-disconnected', {
      userId,
      deviceId,
      biosystemId,
      now,
      config: cfg,
      severity: event.severity && event.severity !== 'info' ? event.severity : null,
      title: event.message || 'Sensor probe disconnected',
      detail,
      dedupeKey: `probe-disconnected:${deviceId}:${probe || detail}`,
      ctx: { probe },
      legacy: { type: 'probe-disconnected', source: 'device', probe }
    })
  }

  // ── Device offline / online ─────────────────────────────────────────────────

  async createDeviceOfflineAlert (deviceId, userId) {
    try {
      await this.raise('device-offline', {
        userId,
        deviceId,
        dedupeKey: `device-offline:${deviceId}`,
        title: 'Device went offline unexpectedly',
        detail: 'Device disconnected with reason: unexpected',
        legacy: { type: 'device-offline', source: 'backend' }
      })
    } catch (err) {
      this.log.warn({ err, deviceId }, 'alert: createDeviceOfflineAlert failed')
    }
  }

  /**
   * The broker reported an unexpected disconnect. With a delay configured the
   * alert watchdog raises it later (a quick reconnect then never alerts);
   * with delayMinutes 0 it is raised right away.
   */
  async handleDeviceOffline (deviceId, userId) {
    try {
      const cfg = await this.rules.resolve({ userId, type: 'device-offline', deviceId, biosystemId: await this._biosystemIdFor(deviceId) })
      if (!cfg?.enabled) return
      if ((cfg.params?.delayMinutes ?? 0) > 0) return
      await this.createDeviceOfflineAlert(deviceId, userId)
    } catch (err) {
      this.log.warn({ err, deviceId }, 'alert: handleDeviceOffline failed')
    }
  }

  /**
   * The device is reachable again: close its offline alert and, if there was
   * one, record how long it was gone (device-online, off by default).
   */
  async handleDeviceOnline (deviceId, userId, now = new Date()) {
    try {
      const open = await this._alerts()
        .find({ deviceId, type: 'device-offline', resolvedAt: null }, { projection: { firstAt: 1, at: 1 } })
        .toArray()
      if (open.length === 0) return false
      await this.resolveDeviceOfflineAlert(deviceId)
      const startedAt = open.reduce((min, a) => {
        const t = new Date(a.firstAt || a.at).getTime()
        return Number.isFinite(t) && t < min ? t : min
      }, now.getTime())
      if (userId) {
        await this.raise('device-online', {
          userId,
          deviceId,
          now,
          ctx: { offlineForMs: now.getTime() - startedAt }
        })
      }
      return true
    } catch (err) {
      this.log.warn({ err, deviceId }, 'alert: handleDeviceOnline failed')
      return false
    }
  }

  async resolveDeviceOfflineAlert (deviceId) {
    try {
      await this._alerts().updateMany(
        { deviceId, type: 'device-offline', resolvedAt: null },
        { $set: { resolvedAt: new Date() } }
      )
    } catch (err) {
      this.log.warn({ err, deviceId }, 'alert: resolveDeviceOfflineAlert failed')
    }
  }

  // ── Email ───────────────────────────────────────────────────────────────────

  async _maybeSendEmail (alertId, alert, userId) {
    try {
      // Alert email is a global admin switch (alert_type_settings `_global`),
      // off by default: alerts live in the portal (bell + Alerts page).
      const { emailEnabled } = await this.rules.globalSettings()
      if (!emailEnabled) return
      if (!this._transporter) return

      const user = await this.db.collection('users').findOne(
        { _id: userId },
        { projection: { email: 1 } }
      )
      if (!user?.email) return

      // Email cooldown: don't send more than once per 24 hours for the same alert source
      const emailCooldownMs = 24 * 60 * 60 * 1000
      const emailCooldownCutoff = new Date(Date.now() - emailCooldownMs)

      const recentEmail = await this._alerts().findOne({
        userId,
        ...(alert.dedupeKey ? { dedupeKey: alert.dedupeKey } : { ruleId: alert.ruleId }),
        emailSent: true,
        at: { $gte: emailCooldownCutoff }
      })

      if (recentEmail) return // Email cooldown active

      try {
        await this._transporter.sendMail({
          from: this.config.EMAIL_FROM,
          to: user.email,
          subject: `[Phasmida] ${alert.title}`,
          text: `${alert.title}\n\n${alert.message || alert.detail || ''}\n\nSeverity: ${alert.severity}\nTime: ${alert.at.toISOString()}`
        })
        await this._alerts().updateOne(
          { _id: alertId },
          { $set: { emailSent: true, 'delivered.email': true, 'delivered.emailAt': new Date() } }
        )
      } catch (err) {
        this.log.error({ err, alertId }, 'alert: failed to send email')
      }
    } catch (err) {
      this.log.warn({ err, alertId }, 'alert: _maybeSendEmail failed')
    }
  }
}

module.exports = AlertService
module.exports.normalizeMetric = normalizeMetric
