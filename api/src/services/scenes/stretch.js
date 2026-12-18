'use strict'

/**
 * "Follow the sun" for fixed scenes: a scene written with clock times is
 * treated as designed for an average day at the location (the year's mean
 * sunrise and sunset). Each day its daytime part is stretched or squeezed
 * proportionally between today's real sunrise and sunset, and its night part
 * between today's sunset and the next sunrise. The mapping is continuous and
 * keeps the order of events, so the scene keeps its shape: a summer day gets
 * a longer day phase, a winter day a shorter one.
 */

const { getSolarMinutes } = require('./solar')

const averageCache = new Map()

/** Mean local sunrise/sunset (minutes of day) over a calendar year at a place. */
function getAverageSunMinutes (year, lat, lon, timezone) {
  const key = `${year}|${lat}|${lon}|${timezone}`
  const cached = averageCache.get(key)
  if (cached) return cached

  let rise = 0
  let set = 0
  let n = 0
  for (let day = 0; day < 366; day += 1) {
    const date = new Date(Date.UTC(year, 0, 1 + day))
    if (date.getUTCFullYear() !== year) break
    const minutes = getSolarMinutes(date.toISOString().slice(0, 10), lat, lon, timezone)
    if (minutes.sunrise == null || minutes.sunset == null || minutes.sunset <= minutes.sunrise) continue
    rise += minutes.sunrise
    set += minutes.sunset
    n += 1
  }
  const result = n > 0 ? { sunrise: Math.round(rise / n), sunset: Math.round(set / n) } : null

  if (averageCache.size > 200) averageCache.clear()
  averageCache.set(key, result)
  return result
}

/**
 * Map a minute of the reference day to today's day.
 * reference/today: { sunrise, sunset } in minutes of day, sunrise < sunset.
 */
function mapMinute (minute, reference, today) {
  const refDay = reference.sunset - reference.sunrise
  const refNight = 1440 - refDay
  const day = today.sunset - today.sunrise
  const night = 1440 - day

  if (minute >= reference.sunrise && minute <= reference.sunset) {
    return today.sunrise + ((minute - reference.sunrise) * day) / refDay
  }
  const intoNight = (((minute - reference.sunset) % 1440) + 1440) % 1440
  return today.sunset + (intoNight * night) / refNight
}

/**
 * A copy of a compiled fixed-scene plan with its events moved to today's sun.
 * `buildSegments` comes from the compiler (passed in to avoid a require cycle).
 * Returns the plan unchanged when the sun does not rise and set normally today.
 */
function stretchPlanToSun (plan, { location, effectiveDate, buildSegments }) {
  if (!plan || plan.sun || !Array.isArray(plan.resolvedEvents) || plan.resolvedEvents.length === 0) return plan

  const timezone = plan.timezone
  const year = Number.parseInt(String(effectiveDate).slice(0, 4), 10)
  const reference = getAverageSunMinutes(year, location.lat, location.lon, timezone)
  const todayMinutes = getSolarMinutes(effectiveDate, location.lat, location.lon, timezone)
  const today = { sunrise: todayMinutes.sunrise, sunset: todayMinutes.sunset }
  if (!reference || today.sunrise == null || today.sunset == null || today.sunset <= today.sunrise) {
    return plan
  }

  const byMinute = new Map()
  for (const event of plan.resolvedEvents) {
    const minute = ((Math.round(mapMinute(event.resolvedMinute, reference, today)) % 1440) + 1440) % 1440
    byMinute.set(minute, {
      ...event,
      resolvedMinute: minute,
      origin: { ...event.origin, stretchedFrom: event.resolvedMinute }
    })
  }
  const resolvedEvents = Array.from(byMinute.values()).sort((a, b) => a.resolvedMinute - b.resolvedMinute)

  return {
    ...plan,
    resolvedEvents,
    segments: buildSegments(resolvedEvents),
    followSun: {
      location: { lat: location.lat, lon: location.lon, source: location.source || 'device' },
      reference,
      today
    }
  }
}

module.exports = {
  getAverageSunMinutes,
  mapMinute,
  stretchPlanToSun
}
