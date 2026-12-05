'use strict'

/**
 * Heater thermostat + shared accessory port — device contract helpers.
 *
 * The thermostat runs on the device. The cloud only validates and forwards
 * configuration (set-heater / set-accessory-port) and records reported state.
 * Limits mirror the firmware so users get an immediate 400 instead of a
 * device-side rejection.
 */

const HEATER_MODES = Object.freeze(['off', 'on', 'auto'])
const HEATER_MIN_C = 5
const HEATER_MAX_C = 40
const HEATER_MIN_HYSTERESIS_C = 0.5
const HEATER_REASONS = Object.freeze([
  'manual',
  'below-threshold',
  'above-threshold',
  'in-band',
  'no-sensor',
  'hard-max',
  'not-evaluated'
])
const HEATER_WARNING_REASONS = Object.freeze(['hard-max', 'no-sensor'])
const HEATER_EVENT_TYPES = Object.freeze(['heater-on', 'heater-off'])

const ACCESSORY_PORT_USES = Object.freeze(['none', 'rgb', 'relay'])
const HARDWARE_TYPES = Object.freeze(['atoms3_lite', 'core_s3'])

function finiteOrNull (value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/**
 * Validate set-heater params against firmware limits.
 * `current` is the last known config (from status or capabilities) and is used
 * to check thresholds when only one of them is sent.
 * Returns { params } or { error: { code, message } }.
 */
function validateHeaterParams (raw, current = {}) {
  const params = {}
  const input = raw && typeof raw === 'object' ? raw : {}

  if (input.mode !== undefined) {
    if (!HEATER_MODES.includes(input.mode)) {
      return { error: { code: 'INVALID_HEATER_MODE', message: `params.mode must be one of ${HEATER_MODES.join(', ')}` } }
    }
    params.mode = input.mode
  }

  for (const key of ['onBelowC', 'offAboveC']) {
    if (input[key] === undefined) continue
    const value = finiteOrNull(input[key])
    if (value == null || value < HEATER_MIN_C || value > HEATER_MAX_C) {
      return {
        error: {
          code: 'HEATER_THRESHOLD_OUT_OF_RANGE',
          message: `params.${key} must be a number between ${HEATER_MIN_C} and ${HEATER_MAX_C} °C`
        }
      }
    }
    params[key] = Math.round(value * 10) / 10
  }

  if (Object.keys(params).length === 0) {
    return { error: { code: 'EMPTY_HEATER_PARAMS', message: 'params must contain at least one of mode, onBelowC, offAboveC' } }
  }

  const onBelowC = params.onBelowC ?? finiteOrNull(current.onBelowC)
  const offAboveC = params.offAboveC ?? finiteOrNull(current.offAboveC)
  if (onBelowC != null && offAboveC != null && offAboveC - onBelowC < HEATER_MIN_HYSTERESIS_C) {
    return {
      error: {
        code: 'INVALID_HEATER_HYSTERESIS',
        message: `offAboveC must be at least ${HEATER_MIN_HYSTERESIS_C} °C above onBelowC`
      }
    }
  }

  return { params }
}

/** Sanitize the `heater` object from a status payload / set-heater ack result. */
function sanitizeHeaterState (raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  if (!HEATER_MODES.includes(raw.mode)) return null

  const state = {
    mode: raw.mode,
    onBelowC: finiteOrNull(raw.onBelowC),
    offAboveC: finiteOrNull(raw.offAboveC),
    relayOn: raw.relayOn === true,
    reason: typeof raw.reason === 'string' && HEATER_REASONS.includes(raw.reason) ? raw.reason : null,
    temperatureC: finiteOrNull(raw.temperatureC)
  }
  return state
}

/** Sanitize the `accessoryPort` object from a status payload. */
function sanitizeAccessoryPort (raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  if (!ACCESSORY_PORT_USES.includes(raw.use)) return null
  return {
    pin: Number.isInteger(raw.pin) && raw.pin >= 0 && raw.pin <= 64 ? raw.pin : null,
    use: raw.use
  }
}

function sanitizeHardwareType (raw) {
  return typeof raw === 'string' && HARDWARE_TYPES.includes(raw) ? raw : null
}

/** heater-on/off with info severity are routine thermostat cycles, not alerts. */
function isRoutineHeaterEvent (evt) {
  if (!evt || !HEATER_EVENT_TYPES.includes(evt.type)) return false
  const reason = evt?.details?.reason
  if (HEATER_WARNING_REASONS.includes(reason)) return false
  return evt.severity !== 'warning' && evt.severity !== 'critical'
}

module.exports = {
  HEATER_MODES,
  HEATER_MIN_C,
  HEATER_MAX_C,
  HEATER_MIN_HYSTERESIS_C,
  HEATER_REASONS,
  HEATER_WARNING_REASONS,
  HEATER_EVENT_TYPES,
  ACCESSORY_PORT_USES,
  HARDWARE_TYPES,
  validateHeaterParams,
  sanitizeHeaterState,
  sanitizeAccessoryPort,
  sanitizeHardwareType,
  isRoutineHeaterEvent
}
