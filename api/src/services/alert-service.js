'use strict'

const nodemailer = require('nodemailer')
const { ObjectId } = require('mongodb')

// Alert notifications by email are disabled for every account.
const ALERT_EMAILS_ENABLED = false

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
  constructor (db, log, config) {
    this.db = db
    this.log = log
    this.config = config
    this._transporter = buildTransporter(config)
  }

  _rules () { return this.db.collection('alert_rules') }
  _alerts () { return this.db.collection('alerts') }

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
        .find({ deviceId, enabled: true })
        .toArray()

      if (!rules.length) return

      const shouldHydrateManagedPrecision = rules.some(rule =>
        rule.systemManaged === true && normalizePrecision(rule.precision) == null
      )

      const managedTargetMeta = shouldHydrateManagedPrecision
        ? await this._loadManagedTargetMetaForDevice(deviceId)
        : new Map()

      const hydratedRules = rules.map((rule) => {
        const metric = normalizeMetric(rule.metric)
        const precision = normalizePrecision(rule.precision)
        if (rule.systemManaged !== true || precision != null) {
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
      await this._rules().updateOne(
        {
          userId,
          deviceId,
          metric: target.metric,
          condition: 'outside_range',
          systemManaged: true
        },
        {
          $set: {
            threshold: { min: target.min, max: target.max },
            severity: 'warning',
            cooldownMs: 900000,
            notifyEmail: false,
            enabled: true,
            precision: target.precision,
            updatedAt: now
          },
          $setOnInsert: {
            createdAt: now,
            userId,
            deviceId,
            metric: target.metric,
            condition: 'outside_range',
            systemManaged: true
          }
        },
        { upsert: true }
      )
    }))

    const existingManagedRules = await this._rules()
      .find(
        { userId, deviceId, condition: 'outside_range', systemManaged: true },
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
      systemManaged: true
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

  async _handleViolation (rule, deviceId, userId, measurements) {
    const now = new Date()
    const value = measurements[normalizeMetric(rule.metric)]
    const detail = buildViolationDetail(rule, value)

    // Check if unresolved alert already exists for this rule
    const existing = await this._alerts().findOne({
      userId,
      deviceId,
      ruleId: rule._id,
      resolvedAt: null,
      type: 'threshold-violation'
    })

    // If alert exists, just update the value and timestamp instead of creating a new one
    if (existing) {
      await this._alerts().updateOne(
        { _id: existing._id },
        { $set: { value, at: now, detail } }
      )
      return
    }

    // Cooldown check: only create new alert if cooldown period has passed
    const cooldownCutoff = new Date(now.getTime() - rule.cooldownMs)
    const recentAlert = await this._alerts().findOne({
      userId,
      deviceId,
      ruleId: rule._id,
      at: { $gte: cooldownCutoff }
    })

    if (recentAlert) return // cooldown active

    const alert = {
      userId,
      deviceId,
      ruleId: rule._id,
      source: 'backend',
      severity: rule.severity,
      type: 'threshold-violation',
      title: `${rule.metric} threshold violated`,
      detail,
      metric: rule.metric,
      value,
      at: now,
      resolvedAt: null,
      acknowledgedAt: null,
      snoozedUntil: null,
      emailSent: false
    }

    const result = await this._alerts().insertOne(alert)

    if (rule.notifyEmail) {
      await this._maybeSendEmail(result.insertedId, { ...alert, _id: result.insertedId }, userId)
    }
  }

  async _autoResolve (rule, deviceId) {
    try {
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
      const alert = {
        userId,
        deviceId,
        ruleId: null,
        source: 'device',
        severity: event.severity || 'warning',
        type: event.type || 'device-event',
        title: event.message || event.type || 'Device event',
        detail: event.details ? JSON.stringify(event.details) : '',
        metric: null,
        value: null,
        at: now,
        resolvedAt: null,
        acknowledgedAt: null,
        snoozedUntil: null,
        emailSent: false
      }
      await this._alerts().insertOne(alert)
    } catch (err) {
      this.log.warn({ err, deviceId }, 'alert: createDeviceEventAlert failed')
    }
  }

  // ── Device offline / online ─────────────────────────────────────────────────

  async createDeviceOfflineAlert (deviceId, userId) {
    try {
      const now = new Date()
      const alert = {
        userId,
        deviceId,
        ruleId: null,
        source: 'backend',
        severity: 'critical',
        type: 'device-offline',
        title: 'Device went offline unexpectedly',
        detail: 'Device disconnected with reason: unexpected',
        metric: null,
        value: null,
        at: now,
        resolvedAt: null,
        acknowledgedAt: null,
        snoozedUntil: null,
        emailSent: false
      }
      await this._alerts().insertOne(alert)
    } catch (err) {
      this.log.warn({ err, deviceId }, 'alert: createDeviceOfflineAlert failed')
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
    // Alert emails are switched off: alerts live in the portal (bell +
    // dashboard) only. Remove this return to re-enable them.
    if (!ALERT_EMAILS_ENABLED) return
    try {
      if (!this._transporter) return

      const user = await this.db.collection('users').findOne(
        { _id: userId },
        { projection: { email: 1 } }
      )
      if (!user?.email) return

      // Email cooldown: don't send more than once per 24 hours for the same rule
      const emailCooldownMs = 24 * 60 * 60 * 1000
      const emailCooldownCutoff = new Date(Date.now() - emailCooldownMs)

      const recentEmail = await this._alerts().findOne({
        userId,
        ruleId: alert.ruleId,
        emailSent: true,
        at: { $gte: emailCooldownCutoff }
      })

      if (recentEmail) return // Email cooldown active

      try {
        await this._transporter.sendMail({
          from: this.config.EMAIL_FROM,
          to: user.email,
          subject: `[Phasmida] Alert: ${alert.title}`,
          text: `An alert has been triggered on your device.\n\nType: ${alert.type}\nSeverity: ${alert.severity}\nDetail: ${alert.detail}\nTime: ${alert.at.toISOString()}`
        })
        await this._alerts().updateOne({ _id: alertId }, { $set: { emailSent: true } })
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
