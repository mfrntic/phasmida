'use strict'

const { createHash } = require('node:crypto')
const yaml = require('js-yaml')

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const HH_MM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/

function compileFixedScene ({ yamlSource, sceneId, sceneVersion, effectiveDate }) {
  const normalizedSource = normalizeSource(yamlSource)
  const sourceHash = `sha256:${createHash('sha256').update(normalizedSource).digest('hex')}`

  let parsed
  try {
    parsed = yaml.load(normalizedSource)
  } catch (err) {
    throw createCompileError('YAML_PARSE_ERROR', err.message)
  }

  validateTopLevel(parsed)

  const days = normalizeDays(parsed.days)
  const resolvedEvents = normalizeResolvedEvents(parsed.schedule)

  if (resolvedEvents.length === 0) {
    throw createCompileError('EMPTY_SCHEDULE', 'Scene must contain at least one valid schedule event')
  }

  const segments = buildSegments(resolvedEvents)

  return {
    sceneId,
    sceneVersion,
    effectiveDate,
    timezone: parsed.timezone,
    days,
    sourceHash,
    mode: 'fixed',
    resolvedEvents,
    segments,
    compiledAt: new Date()
  }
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

  if (parsed.mode !== 'fixed') {
    throw createCompileError('MODE_NOT_SUPPORTED', 'MVP supports fixed mode only')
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

function normalizeResolvedEvents (schedule) {
  const byMinute = new Map()

  schedule.forEach((event, index) => {
    if (!event || typeof event !== 'object' || Array.isArray(event)) {
      throw createCompileError('INVALID_EVENT', `schedule[${index}] must be an object`)
    }

    if (typeof event.at !== 'string' || !HH_MM_RE.test(event.at)) {
      throw createCompileError('INVALID_EVENT_AT', `schedule[${index}].at must be HH:mm`)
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

    const minute = hhmmToMinute(event.at)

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
      origin: {
        type: 'fixed',
        raw: event.at
      },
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

function createCompileError (code, message) {
  const err = new Error(message)
  err.code = code
  return err
}

module.exports = {
  DAYS,
  compileFixedScene,
  hhmmToMinute
}
