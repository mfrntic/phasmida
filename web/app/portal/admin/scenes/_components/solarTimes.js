// Sun times for the scene editor preview. Mirrors api/src/services/scenes/solar.js
// (NOAA / suncalc approximation) so the preview matches what the API compiles;
// keep the two in step.

/**
 * Sun position times for a date and place: dawn, sunrise, solar noon, sunset, dusk.
 *
 * Follows the NOAA / suncalc approximation (accurate to about a minute for
 * inhabited latitudes). No external API, no dependency. Times come back as
 * UTC instants; callers turn them into local wall-clock minutes for the
 * scene's timezone, which also takes care of daylight saving time.
 */

const RAD = Math.PI / 180
const DAY_MS = 86400000
const J1970 = 2440588
const J2000 = 2451545
const J0 = 0.0009
const OBLIQUITY = RAD * 23.4397

/** Sun altitude (degrees) that defines each event. */
const SOLAR_EVENT_ALTITUDE = {
  sunrise: -0.833, // upper limb on the horizon, with refraction
  sunset: -0.833,
  dawn: -6, // civil twilight: it is getting light outside
  dusk: -6
}

const SOLAR_EVENTS = ['dawn', 'sunrise', 'noon', 'sunset', 'dusk']

function toDays (date) {
  return (date.getTime() / DAY_MS) - 0.5 + J1970 - J2000
}

function fromJulian (j) {
  return new Date((j + 0.5 - J1970) * DAY_MS)
}

function solarMeanAnomaly (d) {
  return RAD * (357.5291 + 0.98560028 * d)
}

function eclipticLongitude (m) {
  const center = RAD * (1.9148 * Math.sin(m) + 0.02 * Math.sin(2 * m) + 0.0003 * Math.sin(3 * m))
  const perihelion = RAD * 102.9372
  return m + center + perihelion + Math.PI
}

function declination (l) {
  return Math.asin(Math.sin(OBLIQUITY) * Math.sin(l))
}

function julianCycle (d, lw) {
  return Math.round(d - J0 - lw / (2 * Math.PI))
}

function approxTransit (ht, lw, n) {
  return J0 + (ht + lw) / (2 * Math.PI) + n
}

function solarTransitJ (ds, m, l) {
  return J2000 + ds + 0.0053 * Math.sin(m) - 0.0069 * Math.sin(2 * l)
}

/** Hour angle for altitude h; NaN when the sun never reaches it (polar day/night). */
function hourAngle (h, phi, dec) {
  const cos = (Math.sin(h) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec))
  if (cos < -1 || cos > 1) return Number.NaN
  return Math.acos(cos)
}

/**
 * Solar times for a calendar date at a place.
 *
 * @param {string} isoDate  "YYYY-MM-DD" (the local date of the scene)
 * @param {number} lat      latitude, degrees
 * @param {number} lon      longitude, degrees (east positive)
 * @returns {{dawn: Date|null, sunrise: Date|null, noon: Date, sunset: Date|null, dusk: Date|null}}
 *          null for an event that does not happen that day (polar day or night).
 */
function getSolarTimes (isoDate, lat, lon) {
  const [y, mo, d] = isoDate.split('-').map((v) => Number.parseInt(v, 10))
  // Approximate local solar noon of that date, so the Julian cycle lands on the right day.
  const reference = new Date(Date.UTC(y, mo - 1, d, 12) - (lon / 360) * DAY_MS)

  const lw = RAD * -lon
  const phi = RAD * lat
  const days = toDays(reference)
  const n = julianCycle(days, lw)
  const ds = approxTransit(0, lw, n)
  const m = solarMeanAnomaly(ds)
  const l = eclipticLongitude(m)
  const dec = declination(l)
  const jNoon = solarTransitJ(ds, m, l)

  const out = { noon: fromJulian(jNoon) }

  for (const [rise, set, altitude] of [['sunrise', 'sunset', SOLAR_EVENT_ALTITUDE.sunrise], ['dawn', 'dusk', SOLAR_EVENT_ALTITUDE.dawn]]) {
    const w = hourAngle(altitude * RAD, phi, dec)
    if (Number.isNaN(w)) {
      out[rise] = null
      out[set] = null
      continue
    }
    const jSet = solarTransitJ(approxTransit(w, lw, n), m, l)
    const jRise = jNoon - (jSet - jNoon)
    out[rise] = fromJulian(jRise)
    out[set] = fromJulian(jSet)
  }

  return out
}

/** Wall-clock minute of day (0..1439.x) of an instant in an IANA timezone. */
function minuteOfDayInTimezone (date, timezone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date)
  const get = (type) => Number.parseInt(parts.find((p) => p.type === type)?.value || '0', 10)
  return get('hour') * 60 + get('minute') + get('second') / 60
}

/**
 * Solar events of a date as local minutes of day (rounded), null where the
 * event does not happen.
 */
export function getSolarMinutes (isoDate, lat, lon, timezone) {
  const times = getSolarTimes(isoDate, lat, lon)
  const out = {}
  for (const name of SOLAR_EVENTS) {
    const t = times[name]
    out[name] = t ? Math.round(minuteOfDayInTimezone(t, timezone)) % 1440 : null
  }
  return out
}

/**
 * Reference coordinates for common IANA zones (the zone's namesake city).
 * Used when a scene uses sun events but gives no `location`. It is only a
 * fallback: within one zone sunrise can differ by 20+ minutes.
 */
const TIMEZONE_REFERENCE_LOCATION = {
  'Europe/Zagreb': { lat: 45.815, lon: 15.982 },
  'Europe/Ljubljana': { lat: 46.056, lon: 14.506 },
  'Europe/Belgrade': { lat: 44.787, lon: 20.457 },
  'Europe/Sarajevo': { lat: 43.856, lon: 18.413 },
  'Europe/Podgorica': { lat: 42.441, lon: 19.263 },
  'Europe/Skopje': { lat: 41.998, lon: 21.425 },
  'Europe/Tirane': { lat: 41.328, lon: 19.818 },
  'Europe/Budapest': { lat: 47.498, lon: 19.040 },
  'Europe/Vienna': { lat: 48.208, lon: 16.373 },
  'Europe/Bratislava': { lat: 48.149, lon: 17.107 },
  'Europe/Prague': { lat: 50.075, lon: 14.438 },
  'Europe/Warsaw': { lat: 52.230, lon: 21.012 },
  'Europe/Berlin': { lat: 52.520, lon: 13.405 },
  'Europe/Zurich': { lat: 47.377, lon: 8.540 },
  'Europe/Rome': { lat: 41.903, lon: 12.496 },
  'Europe/Paris': { lat: 48.857, lon: 2.352 },
  'Europe/Brussels': { lat: 50.850, lon: 4.352 },
  'Europe/Amsterdam': { lat: 52.368, lon: 4.904 },
  'Europe/Luxembourg': { lat: 49.612, lon: 6.130 },
  'Europe/Madrid': { lat: 40.417, lon: -3.704 },
  'Europe/Lisbon': { lat: 38.722, lon: -9.139 },
  'Europe/London': { lat: 51.507, lon: -0.128 },
  'Europe/Dublin': { lat: 53.350, lon: -6.260 },
  'Europe/Copenhagen': { lat: 55.676, lon: 12.568 },
  'Europe/Stockholm': { lat: 59.329, lon: 18.069 },
  'Europe/Oslo': { lat: 59.914, lon: 10.752 },
  'Europe/Helsinki': { lat: 60.170, lon: 24.938 },
  'Europe/Athens': { lat: 37.984, lon: 23.728 },
  'Europe/Sofia': { lat: 42.698, lon: 23.322 },
  'Europe/Bucharest': { lat: 44.426, lon: 26.103 },
  'Europe/Istanbul': { lat: 41.008, lon: 28.978 },
  'Europe/Kiev': { lat: 50.450, lon: 30.524 },
  'Europe/Kyiv': { lat: 50.450, lon: 30.524 },
  'America/New_York': { lat: 40.713, lon: -74.006 },
  'America/Chicago': { lat: 41.878, lon: -87.630 },
  'America/Denver': { lat: 39.739, lon: -104.990 },
  'America/Los_Angeles': { lat: 34.052, lon: -118.244 },
  'America/Toronto': { lat: 43.653, lon: -79.383 },
  'America/Sao_Paulo': { lat: -23.551, lon: -46.633 },
  'Asia/Tokyo': { lat: 35.676, lon: 139.650 },
  'Asia/Singapore': { lat: 1.352, lon: 103.820 },
  'Asia/Dubai': { lat: 25.205, lon: 55.271 },
  'Australia/Sydney': { lat: -33.869, lon: 151.209 }
}

export function locationForTimezone (timezone) {
  const loc = TIMEZONE_REFERENCE_LOCATION[timezone]
  return loc ? { ...loc } : null
}


// sunrise | sunset | dawn | dusk | noon with an optional offset (+20m, -1h30m).
const SOLAR_AT_RE = /^(sunrise|sunset|dawn|dusk|noon)(?:\s*([+-])\s*(?:(\d{1,2})h)?\s*(?:(\d{1,3})m)?)?$/i;

export function parseSolarAt(value) {
  const match = SOLAR_AT_RE.exec(String(value || '').trim());
  if (!match) return null;
  const [, event, sign, hours, mins] = match;
  if (sign && hours == null && mins == null) return null;
  const magnitude = Number.parseInt(hours || '0', 10) * 60 + Number.parseInt(mins || '0', 10);
  return { event: event.toLowerCase(), offsetMinutes: sign === '-' ? -magnitude : magnitude };
}

/** Today's date (YYYY-MM-DD) in a timezone. */
export function todayInTimezone(timezone, now = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

/**
 * Sun-event minutes for the editor preview: today's date, the YAML location
 * or the timezone's reference city. Null when neither is known.
 */
export function previewSolarMinutes(timezone, location, now = new Date()) {
  const loc = location || locationForTimezone(timezone);
  if (!loc) return null;
  try {
    const minutes = getSolarMinutes(todayInTimezone(timezone, now), loc.lat, loc.lon, timezone);
    // Polar day / night: same stand-ins as the API compiler.
    for (const [rise, set] of [['dawn', 'dusk'], ['sunrise', 'sunset']]) {
      if (minutes[rise] == null || minutes[set] == null) {
        minutes[rise] = minutes.noon;
        minutes[set] = minutes.noon;
      }
    }
    return minutes;
  } catch {
    return null;
  }
}
