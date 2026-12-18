'use strict'

const { createHash } = require('node:crypto')
const yaml = require('js-yaml')
const { getSolarMinutes, locationForTimezone } = require('./solar')

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const HH_MM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MODES = ['fixed', 'solar', 'mixed']
// sunrise | sunset | dawn | dusk | noon, optional offset: +20m, -45m, +1h, -1h30m
const SOLAR_AT_RE = /^(sunrise|sunset|dawn|dusk|noon)(?:\s*([+-])\s*(?:(\d{1,2})h)?\s*(?:(\d{1,3})m)?)?$/i
const MAX_SOLAR_OFFSET_MINUTES = 720

/**
 * Compile a scene YAML into the daily plan for `effectiveDate` (YYYY-MM-DD, local
 * to the scene timezone). Fixed times resolve directly; sun events (sunrise-30m,
 * sunset+20m, dawn, dusk, noon) resolve to that date's local minute of day, so
 * the plan is recompiled every day.
 *
 * Sun events are placed at `deviceLocation` ({ lat, lon }) when given, else at
 * the scene's `location`, else at the timezone's reference city.
 */
function compileScene ({ yamlSource, sceneId, sceneVersion, effectiveDate, deviceLocation = null }) {
  const normalizedSource = normalizeSource(yamlSource)
  const sourceHash = `sha256:${createHash('sha256').update(normalizedSource).digest('hex')}`

  let parsed
  try {
    parsed = yaml.load(normalizedSource)
  } catch (err) {
    throw createCompileError('YAML_PARSE_ERROR', err.message)
  }

  validateTopLevel(parsed)

  const mode = parsed.mode
  const days = normalizeDays(parsed.days)
  const timezone = parsed.timezone.trim()
  const usesSolar = parsed.schedule.some((event) => typeof event?.at === 'string' && SOLAR_AT_RE.test(event.at.trim()))

  let solar = null
  const warnings = []
  if (usesSolar) {
    solar = resolveSolarContext({ parsed, timezone, effectiveDate, deviceLocation, warnings })
  }

  const resolvedEvents = normalizeResolvedEvents(parsed.schedule, { mode, solar, warnings })

  if (resolvedEvents.length === 0) {
    throw createCompileError('EMPTY_SCHEDULE', 'Scene must contain at least one valid schedule event')
  }

  const segments = buildSegments(resolvedEvents)

  return {
    sceneId,
    sceneVersion,
    effectiveDate,
    timezone,
    days,
    sourceHash,
    mode,
    location: solar ? solar.location : null,
    sun: solar ? solar.minutes : null,
    warnings,
    resolvedEvents,
    segments,
    compiledAt: new Date()
  }
}

/**
 * Location and sun-event minutes for the date. Location comes from the device,
 * then the scene (`location: { lat, lon }`), then the timezone's reference city.
 */
function resolveSolarContext ({ parsed, timezone, effectiveDate, deviceLocation, warnings }) {
  if (typeof effectiveDate !== 'string' || !DATE_RE.test(effectiveDate)) {
    throw createCompileError('INVALID_EFFECTIVE_DATE', 'effectiveDate (YYYY-MM-DD) is required for sun events')
  }

  let location
  if (isValidLocation(deviceLocation)) {
    location = { lat: deviceLocation.lat, lon: deviceLocation.lon, source: 'device' }
    if (parsed.location != null) validateSceneLocation(parsed.location)
  } else if (parsed.location != null) {
    const { lat, lon } = parsed.location || {}
    if (typeof lat !== 'number' || !Number.isFinite(lat) || lat < -90 || lat > 90) {
      throw createCompileError('INVALID_LOCATION', 'location.lat must be a number -90..90')
    }
    if (typeof lon !== 'number' || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      throw createCompileError('INVALID_LOCATION', 'location.lon must be a number -180..180')
    }
    location = { lat, lon, source: 'scene' }
  } else {
    const fallback = locationForTimezone(timezone)
    if (!fallback) {
      throw createCompileError('LOCATION_REQUIRED', `Sun events need location: { lat, lon } (no reference location known for ${timezone})`)
    }
    location = { ...fallback, source: 'timezone' }
  }

  let minutes
  try {
    minutes = getSolarMinutes(effectiveDate, location.lat, location.lon, timezone)
  } catch (err) {
    throw createCompileError('INVALID_TIMEZONE', `Cannot resolve sun times in timezone ${timezone}: ${err.message}`)
  }

  // Polar day / night: keep the scene running with sensible stand-ins.
  const noon = minutes.noon
  const fill = (rise, set) => {
    if (minutes[rise] != null && minutes[set] != null) return
    const polarDay = isPolarDay(effectiveDate, location.lat)
    minutes[rise] = polarDay ? 0 : noon
    minutes[set] = polarDay ? 1439 : noon
    warnings.push(`${rise}/${set} do not occur on ${effectiveDate} at this location (polar ${polarDay ? 'day' : 'night'}); using ${polarDay ? '00:00/23:59' : 'solar noon'}`)
  }
  fill('dawn', 'dusk')
  fill('sunrise', 'sunset')

  return { location, minutes }
}

function isValidLocation (location) {
  return Boolean(location) &&
    typeof location.lat === 'number' && Number.isFinite(location.lat) && location.lat >= -90 && location.lat <= 90 &&
    typeof location.lon === 'number' && Number.isFinite(location.lon) && location.lon >= -180 && location.lon <= 180
}

/** A scene `location` must still be valid even when a device location overrides it. */
function validateSceneLocation (location) {
  if (!isValidLocation(location)) {
    throw createCompileError('INVALID_LOCATION', 'location must be { lat: -90..90, lon: -180..180 }')
  }
}

/** Northern summer at a northern latitude (or vice versa) means the sun stays up. */
function isPolarDay (isoDate, lat) {
  const month = Number.parseInt(isoDate.slice(5, 7), 10)
  const northernSummer = month >= 4 && month <= 9
  return lat >= 0 ? northernSummer : !northernSummer
}

function parseSolarAt (value) {
  const match = SOLAR_AT_RE.exec(value.trim())
  if (!match) return null
  const [, event, sign, hours, mins] = match
  if (sign && hours == null && mins == null) return null
  const magnitude = (Number.parseInt(hours || '0', 10) * 60) + Number.parseInt(mins || '0', 10)
  const offsetMinutes = sign === '-' ? -magnitude : magnitude
  return { event: event.toLowerCase(), offsetMinutes }
}

function validateTopLevel (parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw createCompileError('INVALID_SCENE', 'Scene YAML must be an object')
  }

  if (parsed.version !== 1) {
    throw createCompileError('INVALID_VERSION', 'version must be 1')
  }

  if (typeof parsed.name !== 'string' || parsed.name.trim().length === 0) {
    throw createCompileError('INVALID_NAME', 'name is required')
  }

  if (typeof parsed.timezone !== 'string' || parsed.timezone.trim().length === 0) {
    throw createCompileError('INVALID_TIMEZONE', 'timezone is required')
  }

  if (!MODES.includes(parsed.mode)) {
    throw createCompileError('MODE_NOT_SUPPORTED', 'mode must be fixed, solar or mixed')
  }

  if (!Array.isArray(parsed.schedule) || parsed.schedule.length === 0) {
    throw createCompileError('INVALID_SCHEDULE', 'schedule must contain at least one event')
  }
}

function normalizeDays (days) {
  if (days == null) return DAYS.slice()

  if (!Array.isArray(days) || days.length === 0) {
    throw createCompileError('INVALID_DAYS', 'days must be a non-empty array when provided')
  }

  const normalized = []
  const seen = new Set()

  for (const day of days) {
    if (typeof day !== 'string') {
      throw createCompileError('INVALID_DAYS', 'days entries must be strings')
    }
    const value = day.toLowerCase()
    if (!DAYS.includes(value)) {
      throw createCompileError('INVALID_DAYS', `invalid day: ${day}`)
    }
    if (!seen.has(value)) {
      seen.add(value)
      normalized.push(value)
    }
  }

  return normalized
}

function normalizeResolvedEvents (schedule, { mode = 'fixed', solar = null, warnings = [] } = {}) {
  const byMinute = new Map()
  let previousMinute = null

  schedule.forEach((event, index) => {
    if (!event || typeof event !== 'object' || Array.isArray(event)) {
      throw createCompileError('INVALID_EVENT', `schedule[${index}] must be an object`)
    }

    const at = typeof event.at === 'string' ? event.at.trim() : null
    const isFixed = at != null && HH_MM_RE.test(at)
    const solarAt = at != null && !isFixed ? parseSolarAt(at) : null

    if (!isFixed && !solarAt) {
      throw createCompileError('INVALID_EVENT_AT', `schedule[${index}].at must be HH:mm or a sun event like sunrise-30m`)
    }
    if (mode === 'fixed' && !isFixed) {
      throw createCompileError('INVALID_EVENT_AT', `schedule[${index}].at: sun events need mode solar or mixed`)
    }
    if (mode === 'solar' && !solarAt) {
      throw createCompileError('INVALID_EVENT_AT', `schedule[${index}].at: solar mode allows only sun events; use mixed for HH:mm`)
    }
    if (solarAt && Math.abs(solarAt.offsetMinutes) > MAX_SOLAR_OFFSET_MINUTES) {
      throw createCompileError('INVALID_EVENT_AT', `schedule[${index}].at offset must be within ±12h`)
    }

    const set = event.set
    if (!set || typeof set !== 'object' || Array.isArray(set)) {
      throw createCompileError('INVALID_EVENT_SET', `schedule[${index}].set must be an object`)
    }

    if (typeof set.color !== 'string' || !HEX_COLOR_RE.test(set.color)) {
      throw createCompileError('INVALID_COLOR', `schedule[${index}].set.color must be #RRGGBB`)
    }

    const brightness = normalizeBrightness(set, index)

    const fadeMs = set.fadeMs == null ? 0 : set.fadeMs
    if (!Number.isInteger(fadeMs) || fadeMs < 0 || fadeMs > 600000) {
      throw createCompileError('INVALID_FADE', `schedule[${index}].set.fadeMs must be integer 0..600000`)
    }

    let minute
    let origin
    if (isFixed) {
      minute = hhmmToMinute(at)
      origin = { type: 'fixed', raw: at }
    } else {
      const base = solar.minutes[solarAt.event]
      minute = (((base + solarAt.offsetMinutes) % 1440) + 1440) % 1440
      origin = { type: 'solar', raw: at, resolvedFrom: solarAt.event, offsetMinutes: solarAt.offsetMinutes }
    }

    // Events are applied in time order. With sun events that order can drift
    // through the year (sunset+20m passing a fixed 21:00), so flag it.
    if (previousMinute != null && minute <= previousMinute && origin.type === 'solar') {
      warnings.push(`schedule[${index}] (${at}) resolves to ${minuteToHhmm(minute)}, not after the previous event on this date`)
    }
    previousMinute = minute

    // Optional phase name ("Dawn", "Evening") shown when the scene moves on.
    let label = null
    if (event.label != null) {
      if (typeof event.label !== 'string' || event.label.trim().length === 0 || event.label.trim().length > 40) {
        throw createCompileError('INVALID_LABEL', `schedule[${index}].label must be 1-40 characters`)
      }
      label = event.label.trim()
    }

    // last write wins for collisions in the same minute
    byMinute.set(minute, {
      eventId: `evt_${String(index + 1).padStart(4, '0')}`,
      resolvedMinute: minute,
      origin,
      label,
      set: {
        color: set.color.toUpperCase(),
        brightness,
        fadeMs
      }
    })
  })

  return Array.from(byMinute.values()).sort((a, b) => a.resolvedMinute - b.resolvedMinute)
}

function buildSegments (resolvedEvents) {
  const segments = []

  if (!Array.isArray(resolvedEvents) || resolvedEvents.length === 0) {
    return segments
  }

  for (let i = 0; i < resolvedEvents.length; i += 1) {
    const event = resolvedEvents[i]
    const isLast = i === resolvedEvents.length - 1
    const next = isLast ? resolvedEvents[0] : resolvedEvents[i + 1]
    const endMinute = next.resolvedMinute + (isLast ? 1440 : 0)

    if (event.resolvedMinute >= endMinute) continue

    segments.push({
      startMinute: event.resolvedMinute,
      endMinute,
      state: {
        color: event.set.color,
        brightness: event.set.brightness
      },
      fadeMs: event.set.fadeMs,
      sourceEventId: event.eventId,
      label: event.label || null
    })
  }

  return segments
}

function normalizeBrightness (set, index) {
  const hasBrightness = set.brightness != null

  if (set.brightnessPct != null) {
    throw createCompileError('INVALID_BRIGHTNESS', `schedule[${index}].set.brightnessPct is not supported; use brightness (0..100)`)
  }

  if (hasBrightness) {
    if (!Number.isInteger(set.brightness) || set.brightness < 0 || set.brightness > 100) {
      throw createCompileError('INVALID_BRIGHTNESS', `schedule[${index}].set.brightness must be integer 0..100`)
    }
    return Math.round((set.brightness * 255) / 100)
  }

  throw createCompileError('INVALID_BRIGHTNESS', `schedule[${index}].set must include brightness (0..100)`)
}

function normalizeSource (source) {
  if (typeof source !== 'string' || source.trim().length === 0) {
    throw createCompileError('EMPTY_SOURCE', 'yamlSource is required')
  }
  return source.replace(/\r\n/g, '\n').trim()
}

function hhmmToMinute (value) {
  const match = HH_MM_RE.exec(value)
  if (!match) return 0
  return Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10)
}

function minuteToHhmm (minute) {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
}

function createCompileError (code, message) {
  const err = new Error(message)
  err.code = code
  return err
}

module.exports = {
  DAYS,
  MODES,
  compileScene,
  // Kept for existing callers; compiles every mode.
  compileFixedScene: compileScene,
  buildSegments,
  hhmmToMinute,
  parseSolarAt
}
