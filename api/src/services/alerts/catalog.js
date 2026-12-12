'use strict'

/**
 * Alert type catalog: the single source of truth for every alert the backend
 * can raise. Admin settings (`alert_type_settings`) and user rules
 * (`alert_rules`) only overlay these defaults.
 *
 * kind:
 *  - condition: open while the problem lasts, closed automatically when it clears
 *  - incident:  something went wrong once; open until the user acknowledges or dismisses it
 *  - event:     informational record; stored already resolved (activity feed only)
 */

const CATEGORIES = Object.freeze(['device', 'heater', 'lighting', 'firmware', 'pairing', 'sensor'])
const KINDS = Object.freeze(['condition', 'incident', 'event'])
const SEVERITIES = Object.freeze(['info', 'warning', 'critical'])
const SCOPE_KINDS = Object.freeze(['all', 'biosystem', 'device'])

const METRIC_UNITS = Object.freeze({
  temperature: '°C',
  humidity: '%',
  soil_moisture: '%',
  soil: '%',
  pressure: 'hPa',
  co2: 'ppm',
  lux: 'lx'
})

function intParam (min, max, defaultValue, label) {
  return { type: 'integer', min, max, default: defaultValue, label }
}

function humanizeMetric (metric) {
  const text = String(metric || 'value').replace(/[_-]+/g, ' ').trim()
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function formatNumber (value, precision) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return value == null ? '?' : String(value)
  return Number.isInteger(precision) ? value.toFixed(precision) : String(value)
}

function withUnit (value, metric, precision) {
  const unit = METRIC_UNITS[String(metric || '').toLowerCase()]
  const text = formatNumber(value, precision)
  if (!unit) return text
  return unit === '%' ? `${text}%` : `${text} ${unit}`
}

function formatDuration (ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return null
  const mins = Math.round(ms / 60000)
  if (mins < 60) return `${mins} min`
  const hours = Math.floor(mins / 60)
  const rest = mins % 60
  if (hours < 24) return rest ? `${hours} h ${rest} min` : `${hours} h`
  const days = Math.floor(hours / 24)
  return `${days} d ${hours % 24} h`
}

function thresholdMessage (ctx = {}) {
  const { metric, value, condition, threshold, precision } = ctx
  const name = humanizeMetric(metric)
  const current = withUnit(value, metric, precision)
  if (condition === 'outside_range' && threshold && typeof threshold === 'object') {
    const range = `${formatNumber(threshold.min, precision)}–${withUnit(threshold.max, metric, precision)}`
    const side = typeof value === 'number' && value < threshold.min ? 'below' : 'above'
    return `${name} ${current} — ${side} the ${range} range`
  }
  if (condition === 'above') return `${name} ${current} — above ${withUnit(threshold, metric, precision)}`
  if (condition === 'below') return `${name} ${current} — below ${withUnit(threshold, metric, precision)}`
  return `${name} ${current}`
}

const TYPES = [
  // ── Device ────────────────────────────────────────────────────────────────
  {
    key: 'device-offline',
    category: 'device',
    kind: 'condition',
    label: 'Device offline',
    description: 'The device lost its connection without saying goodbye (power cut, Wi-Fi gone, crash).',
    defaultEnabled: true,
    defaultSeverity: 'critical',
    params: { delayMinutes: intParam(0, 1440, 5, 'Alert after offline for (min)') },
    render: () => ({ title: 'Device went offline', message: 'The device disconnected unexpectedly.' })
  },
  {
    key: 'device-online',
    category: 'device',
    kind: 'event',
    label: 'Device back online',
    description: 'The device reconnected after an offline alert.',
    defaultEnabled: false,
    defaultSeverity: 'info',
    render: (ctx = {}) => {
      const offlineFor = formatDuration(ctx.offlineForMs)
      return { title: 'Device back online', message: offlineFor ? `Back after ${offlineFor} offline.` : 'The device reconnected.' }
    }
  },
  {
    key: 'device-silent',
    category: 'device',
    kind: 'condition',
    label: 'Device not reporting',
    description: 'The broker still shows the device online, but nothing has arrived from it for a while.',
    defaultEnabled: true,
    defaultSeverity: 'warning',
    params: { silentMinutes: intParam(5, 1440, 15, 'Silent for (min)') },
    render: (ctx = {}) => ({
      title: 'Device not reporting',
      message: ctx.silentForMs ? `Nothing received for ${formatDuration(ctx.silentForMs)}.` : 'Nothing received recently.'
    })
  },
  {
    key: 'device-flapping',
    category: 'device',
    kind: 'condition',
    label: 'Unstable connection',
    description: 'The device keeps dropping and reconnecting.',
    defaultEnabled: true,
    defaultSeverity: 'warning',
    params: { reconnectsPerHour: intParam(2, 120, 6, 'Reconnects per hour') },
    render: (ctx = {}) => ({
      title: 'Unstable connection',
      message: ctx.reconnects ? `${ctx.reconnects} reconnects in the last hour.` : 'The device keeps reconnecting.'
    })
  },
  {
    key: 'device-event',
    category: 'device',
    kind: 'incident',
    label: 'Other device events',
    description: 'Warnings the device reports that have no dedicated alert type yet.',
    defaultEnabled: true,
    defaultSeverity: 'warning',
    render: (ctx = {}) => ({ title: ctx.message || ctx.eventType || 'Device event', message: '' })
  },

  // ── Heater ────────────────────────────────────────────────────────────────
  {
    key: 'heater-relay',
    category: 'heater',
    kind: 'event',
    label: 'Heater switched on / off',
    description: 'Every thermostat cycle. Usually noise; turn on to see them in Activity.',
    defaultEnabled: false,
    defaultSeverity: 'info',
    render: (ctx = {}) => ({
      title: ctx.on ? 'Heater switched on' : 'Heater switched off',
      message: typeof ctx.temperatureC === 'number' ? `At ${withUnit(ctx.temperatureC, 'temperature', 1)}.` : ''
    })
  },
  {
    key: 'heater-safety-cutoff',
    category: 'heater',
    kind: 'incident',
    label: 'Heater safety cut-off',
    description: 'The device switched the heater off for safety (over 42 °C or no temperature reading).',
    defaultEnabled: true,
    defaultSeverity: 'warning',
    render: (ctx = {}) => ({
      title: ctx.reason === 'no-sensor'
        ? 'Heater switched off — no temperature reading'
        : 'Heater switched off — safety cut-off at 42 °C',
      message: typeof ctx.temperatureC === 'number' ? `Last reading ${withUnit(ctx.temperatureC, 'temperature', 1)}.` : ''
    })
  },
  {
    key: 'heater-stuck-on',
    category: 'heater',
    kind: 'condition',
    label: 'Heater on too long',
    description: 'The relay has been on longer than expected; the heater or relay may be faulty.',
    defaultEnabled: true,
    defaultSeverity: 'warning',
    params: { maxOnMinutes: intParam(10, 1440, 180, 'On longer than (min)') },
    render: (ctx = {}) => ({
      title: 'Heater on too long',
      message: ctx.onForMs ? `On for ${formatDuration(ctx.onForMs)}.` : ''
    })
  },
  {
    key: 'heater-target-not-reached',
    category: 'heater',
    kind: 'condition',
    label: 'Temperature not reached',
    description: 'The heater is on but the temperature stays below the switch-on point.',
    defaultEnabled: true,
    defaultSeverity: 'warning',
    params: { minutes: intParam(10, 1440, 60, 'Below target for (min)') },
    render: (ctx = {}) => ({
      title: 'Temperature not reached',
      message: typeof ctx.temperatureC === 'number' && typeof ctx.onBelowC === 'number'
        ? `${withUnit(ctx.temperatureC, 'temperature', 1)}, heater on below ${withUnit(ctx.onBelowC, 'temperature', 1)}.`
        : ''
    })
  },
  {
    key: 'heater-command-failed',
    category: 'heater',
    kind: 'incident',
    label: 'Heater settings not applied',
    description: 'The device rejected or did not confirm new heater settings.',
    defaultEnabled: true,
    defaultSeverity: 'warning',
    render: (ctx = {}) => ({ title: 'Heater settings not applied', message: ctx.error || '' })
  },

  // ── Lighting / scenes ─────────────────────────────────────────────────────
  {
    key: 'scene-transition',
    category: 'lighting',
    kind: 'event',
    label: 'Scene phase changes',
    description: 'A light scene moves to its next phase, e.g. “Evening starts”.',
    defaultEnabled: false,
    defaultSeverity: 'info',
    render: (ctx = {}) => ({
      title: ctx.phaseLabel ? `${ctx.phaseLabel} starts` : 'Scene phase changed',
      message: ctx.sceneName ? `Scene “${ctx.sceneName}”.` : ''
    })
  },
  {
    key: 'scene-dispatch-failed',
    category: 'lighting',
    kind: 'condition',
    label: 'Scene could not reach the light',
    description: 'The cloud could not send the scene’s light command to the device.',
    defaultEnabled: true,
    defaultSeverity: 'warning',
    render: (ctx = {}) => ({ title: 'Scene could not reach the light', message: ctx.error || '' })
  },
  {
    key: 'scene-local-override',
    category: 'lighting',
    kind: 'event',
    label: 'Scene paused by local control',
    description: 'Someone changed the light on the device, so the scene paused.',
    defaultEnabled: false,
    defaultSeverity: 'info',
    render: () => ({ title: 'Scene paused by local control', message: '' })
  },
  {
    key: 'rgb-check-result',
    category: 'lighting',
    kind: 'event',
    label: 'Light strip check',
    description: 'Result of the light strip verification you started.',
    defaultEnabled: false,
    defaultSeverity: 'info',
    render: (ctx = {}) => ({ title: 'Light strip check finished', message: ctx.result ? `Result: ${ctx.result}.` : '' })
  },

  // ── Firmware ──────────────────────────────────────────────────────────────
  {
    key: 'ota-success',
    category: 'firmware',
    kind: 'event',
    label: 'Firmware updated',
    description: 'The device installed a new firmware version.',
    defaultEnabled: true,
    defaultSeverity: 'info',
    render: (ctx = {}) => ({ title: 'Firmware updated', message: ctx.version ? `Now running ${ctx.version}.` : '' })
  },
  {
    key: 'ota-failed',
    category: 'firmware',
    kind: 'incident',
    label: 'Firmware update failed',
    description: 'An update failed, rolled back or timed out; the device kept its previous version.',
    defaultEnabled: true,
    defaultSeverity: 'warning',
    render: (ctx = {}) => ({
      title: ctx.result === 'rolled-back'
        ? 'Firmware update rolled back — the new version did not start correctly'
        : ctx.result === 'timeout'
          ? 'Firmware update timed out'
          : 'Firmware update failed — the device kept its previous version',
      message: ctx.error || ''
    })
  },
  {
    key: 'factory-reset',
    category: 'firmware',
    kind: 'event',
    label: 'Factory reset',
    description: 'The device was reset to factory settings.',
    defaultEnabled: true,
    defaultSeverity: 'info',
    render: () => ({ title: 'Factory reset', message: 'The device is restarting with factory settings.' })
  },

  // ── Pairing ───────────────────────────────────────────────────────────────
  {
    key: 'device-paired',
    category: 'pairing',
    kind: 'event',
    label: 'Device paired',
    description: 'A device enrolled with one of your API keys.',
    defaultEnabled: true,
    defaultSeverity: 'info',
    render: () => ({ title: 'Device paired', message: 'The device enrolled and is ready.' })
  },
  {
    key: 'pairing-rejected',
    category: 'pairing',
    kind: 'incident',
    label: 'Pairing rejected',
    description: 'Different hardware tried to enroll with a key already bound to another device.',
    defaultEnabled: true,
    defaultSeverity: 'warning',
    render: () => ({ title: 'Pairing rejected', message: 'Another device tried to use this API key.' })
  },

  // ── Sensors ───────────────────────────────────────────────────────────────
  {
    key: 'sensor-threshold',
    category: 'sensor',
    kind: 'condition',
    label: 'Reading out of range',
    description: 'A sensor reading is outside the range you set (from the biosystem targets or your own rule).',
    defaultEnabled: true,
    defaultSeverity: 'warning',
    params: { sustainMinutes: intParam(0, 1440, 0, 'Only after out of range for (min)') },
    render: (ctx = {}) => ({ title: `${humanizeMetric(ctx.metric)} out of range`, message: thresholdMessage(ctx) })
  },
  {
    key: 'probe-disconnected',
    category: 'sensor',
    kind: 'condition',
    label: 'Sensor probe disconnected',
    description: 'A sensor probe was unplugged or stopped answering.',
    defaultEnabled: true,
    defaultSeverity: 'warning',
    render: (ctx = {}) => ({ title: 'Sensor probe disconnected', message: ctx.probe ? `Probe ${ctx.probe}.` : '' })
  },
  {
    key: 'sensor-error',
    category: 'sensor',
    kind: 'incident',
    label: 'Sensor error',
    description: 'The device could not read a sensor.',
    defaultEnabled: true,
    defaultSeverity: 'warning',
    render: (ctx = {}) => ({ title: ctx.message || 'Sensor error', message: '' })
  },
  {
    key: 'telemetry-stale',
    category: 'sensor',
    kind: 'condition',
    label: 'No sensor data',
    description: 'A probe has not sent readings for a while.',
    defaultEnabled: true,
    defaultSeverity: 'warning',
    params: { staleMinutes: intParam(5, 1440, 30, 'No data for (min)') },
    render: (ctx = {}) => ({
      title: 'No sensor data',
      message: ctx.probe ? `Probe ${ctx.probe}${ctx.staleForMs ? `, ${formatDuration(ctx.staleForMs)}` : ''}.` : ''
    })
  }
]

// Not shown in the rules screen: a probe the user sends to see where alerts land.
TYPES.push({
  key: 'test',
  category: 'device',
  kind: 'incident',
  internal: true,
  label: 'Test alert',
  description: 'A test alert you sent yourself.',
  defaultEnabled: true,
  defaultSeverity: 'info',
  render: () => ({ title: 'Test alert', message: 'If you can read this, alerts reach you here.' })
})

const TYPE_MAP = new Map(TYPES.map((type) => [type.key, Object.freeze(type)]))

function getType (key) {
  return TYPE_MAP.get(key) || null
}

function listTypes ({ includeInternal = false } = {}) {
  return [...TYPE_MAP.values()].filter((type) => includeInternal || !type.internal)
}

function defaultParams (type) {
  const out = {}
  for (const [name, spec] of Object.entries(type?.params || {})) out[name] = spec.default
  return out
}

/** Validate user/admin params against a type's schema. Returns { params } or { error }. */
function validateParams (typeKey, raw) {
  const type = getType(typeKey)
  if (!type) return { error: `Unknown alert type: ${typeKey}` }
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const params = {}
  for (const [name, value] of Object.entries(input)) {
    const spec = type.params?.[name]
    if (!spec) continue // type-specific extras (e.g. metric/threshold) are validated by the caller
    if (!Number.isInteger(value) || value < spec.min || value > spec.max) {
      return { error: `params.${name} must be an integer between ${spec.min} and ${spec.max}` }
    }
    params[name] = value
  }
  return { params }
}

/**
 * Map a firmware event (MQTT `events` topic) to a catalog type. Routine heater
 * cycles and OTA progress are filtered before this by the ingestion service.
 */
function typeForDeviceEvent (evt) {
  switch (evt?.type) {
    case 'heater-on':
    case 'heater-off': {
      const reason = evt?.details?.reason
      return reason === 'hard-max' || reason === 'no-sensor' ? 'heater-safety-cutoff' : 'heater-relay'
    }
    case 'ota-result': {
      const result = evt?.details?.result
      return result === 'failed' || result === 'rolled-back' ? 'ota-failed' : 'ota-success'
    }
    case 'probe-connected':
    case 'probe-disconnected':
      return 'probe-disconnected'
    case 'sensor-error':
      return 'sensor-error'
    case 'factory-reset':
      return 'factory-reset'
    case 'rgb-verification-result':
      return 'rgb-check-result'
    default:
      return 'device-event'
  }
}

/** Catalog type for an alert stored before alert types existed (`alerts.type`). */
function typeForLegacyAlert (alert) {
  switch (alert?.type) {
    case 'threshold-violation': return 'sensor-threshold'
    case 'device-offline': return 'device-offline'
    default: return typeForDeviceEvent({ type: alert?.type, details: safeParse(alert?.detail) })
  }
}

function safeParse (text) {
  if (typeof text !== 'string' || !text.trim().startsWith('{')) return {}
  try { return JSON.parse(text) } catch { return {} }
}

module.exports = {
  CATEGORIES,
  KINDS,
  SEVERITIES,
  SCOPE_KINDS,
  getType,
  listTypes,
  defaultParams,
  validateParams,
  typeForDeviceEvent,
  typeForLegacyAlert,
  formatDuration,
  thresholdMessage
}
