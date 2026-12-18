'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { getSolarMinutes } = require('../src/services/scenes/solar')
const { compileScene, parseSolarAt } = require('../src/services/scenes/compiler')

const ZAGREB = { lat: 45.815, lon: 15.982 }

function hhmm (minute) {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
}

function assertNear (actual, expected, toleranceMinutes, message) {
  assert.ok(Math.abs(actual - expected) <= toleranceMinutes, `${message}: got ${hhmm(actual)}, expected ~${hhmm(expected)}`)
}

test('sun times for Zagreb match published values within 2 minutes', () => {
  // Summer solstice (CEST): sunrise 05:07, sunset 20:51
  const june = getSolarMinutes('2026-06-21', ZAGREB.lat, ZAGREB.lon, 'Europe/Zagreb')
  assertNear(june.sunrise, 5 * 60 + 7, 2, 'June sunrise')
  assertNear(june.sunset, 20 * 60 + 51, 2, 'June sunset')
  assert.ok(june.dawn < june.sunrise && june.dusk > june.sunset)

  // Winter solstice (CET): sunrise 07:35, sunset 16:15
  const december = getSolarMinutes('2026-12-21', ZAGREB.lat, ZAGREB.lon, 'Europe/Zagreb')
  assertNear(december.sunrise, 7 * 60 + 35, 2, 'December sunrise')
  assertNear(december.sunset, 16 * 60 + 15, 2, 'December sunset')
})

test('sun times follow the DST switch', () => {
  const before = getSolarMinutes('2026-03-28', ZAGREB.lat, ZAGREB.lon, 'Europe/Zagreb')
  const after = getSolarMinutes('2026-03-29', ZAGREB.lat, ZAGREB.lon, 'Europe/Zagreb')
  // Clocks go forward an hour; the sun itself moves about 2 minutes.
  assertNear(after.sunrise - before.sunrise, 58, 3, 'sunrise jump over DST')
})

test('parseSolarAt reads tokens and offsets', () => {
  assert.deepEqual(parseSolarAt('sunrise'), { event: 'sunrise', offsetMinutes: 0 })
  assert.deepEqual(parseSolarAt('sunrise-45m'), { event: 'sunrise', offsetMinutes: -45 })
  assert.deepEqual(parseSolarAt('sunset + 1h30m'), { event: 'sunset', offsetMinutes: 90 })
  assert.deepEqual(parseSolarAt('DUSK+2h'), { event: 'dusk', offsetMinutes: 120 })
  assert.equal(parseSolarAt('sunset+'), null)
  assert.equal(parseSolarAt('moonrise'), null)
})

function sceneYaml ({ mode, location = '', schedule }) {
  return `version: 1
name: Solar Test
timezone: Europe/Zagreb
mode: ${mode}
${location}schedule:
${schedule}`
}

const MIXED = sceneYaml({
  mode: 'mixed',
  schedule: `  - at: sunrise-30m
    set: { color: "#2A1B10", brightness: 10 }
  - at: "12:00"
    set: { color: "#FFFFFF", brightness: 100 }
  - at: sunset+20m
    set: { color: "#000000", brightness: 0 }
`
})

test('mixed scene resolves sun events per date', () => {
  const june = compileScene({ yamlSource: MIXED, sceneId: 's', sceneVersion: 1, effectiveDate: '2026-06-21' })
  const december = compileScene({ yamlSource: MIXED, sceneId: 's', sceneVersion: 1, effectiveDate: '2026-12-21' })

  assert.equal(june.mode, 'mixed')
  assert.equal(june.location.source, 'timezone')
  assert.equal(june.resolvedEvents[0].resolvedMinute, june.sun.sunrise - 30)
  assert.equal(june.resolvedEvents[1].resolvedMinute, 720)
  assert.equal(june.resolvedEvents[2].resolvedMinute, june.sun.sunset + 20)
  assert.deepEqual(june.resolvedEvents[0].origin, { type: 'solar', raw: 'sunrise-30m', resolvedFrom: 'sunrise', offsetMinutes: -30 })

  // Winter morning starts much later than summer morning.
  assert.ok(december.resolvedEvents[0].resolvedMinute - june.resolvedEvents[0].resolvedMinute > 120)
  assert.equal(june.segments.length, 3)
})

test('scene location overrides the timezone reference city', () => {
  const split = compileScene({
    yamlSource: sceneYaml({
      mode: 'solar',
      location: 'location:\n  lat: 43.508\n  lon: 16.440\n',
      schedule: '  - at: sunrise\n    set: { color: "#FFFFFF", brightness: 100 }\n  - at: sunset\n    set: { color: "#000000", brightness: 0 }\n'
    }),
    sceneId: 's',
    sceneVersion: 1,
    effectiveDate: '2026-12-21'
  })
  assert.equal(split.location.source, 'scene')
  const zagreb = getSolarMinutes('2026-12-21', ZAGREB.lat, ZAGREB.lon, 'Europe/Zagreb')
  // Split is further south: later sunset than Zagreb in winter.
  assert.ok(split.sun.sunset > zagreb.sunset)
})

test('mode rules are enforced', () => {
  const fixedWithSun = sceneYaml({ mode: 'fixed', schedule: '  - at: sunrise\n    set: { color: "#FFFFFF", brightness: 100 }\n' })
  assert.throws(() => compileScene({ yamlSource: fixedWithSun, sceneId: 's', sceneVersion: 1, effectiveDate: '2026-06-21' }), { code: 'INVALID_EVENT_AT' })

  const solarWithFixed = sceneYaml({ mode: 'solar', schedule: '  - at: "07:00"\n    set: { color: "#FFFFFF", brightness: 100 }\n' })
  assert.throws(() => compileScene({ yamlSource: solarWithFixed, sceneId: 's', sceneVersion: 1, effectiveDate: '2026-06-21' }), { code: 'INVALID_EVENT_AT' })

  const badLocation = sceneYaml({ mode: 'solar', location: 'location:\n  lat: 123\n  lon: 0\n', schedule: '  - at: sunrise\n    set: { color: "#FFFFFF", brightness: 100 }\n' })
  assert.throws(() => compileScene({ yamlSource: badLocation, sceneId: 's', sceneVersion: 1, effectiveDate: '2026-06-21' }), { code: 'INVALID_LOCATION' })

  const unknownZone = 'version: 1\nname: X\ntimezone: Pacific/Fiji\nmode: solar\nschedule:\n  - at: sunrise\n    set: { color: "#FFFFFF", brightness: 100 }\n'
  assert.throws(() => compileScene({ yamlSource: unknownZone, sceneId: 's', sceneVersion: 1, effectiveDate: '2026-06-21' }), { code: 'LOCATION_REQUIRED' })
})

test('polar day keeps the scene running with a warning', () => {
  const tromso = 'version: 1\nname: North\ntimezone: Europe/Oslo\nmode: solar\nlocation:\n  lat: 69.65\n  lon: 18.96\nschedule:\n  - at: sunrise\n    set: { color: "#FFFFFF", brightness: 100 }\n  - at: sunset\n    set: { color: "#000000", brightness: 0 }\n'
  const plan = compileScene({ yamlSource: tromso, sceneId: 's', sceneVersion: 1, effectiveDate: '2026-06-21' })
  assert.equal(plan.sun.sunrise, 0)
  assert.equal(plan.sun.sunset, 1439)
  assert.ok(plan.warnings.some((w) => w.includes('polar day')))
})

test('fixed scenes compile exactly as before', () => {
  const fixed = sceneYaml({ mode: 'fixed', schedule: '  - at: "07:00"\n    set: { color: "#112233", brightness: 50 }\n' })
  const plan = compileScene({ yamlSource: fixed, sceneId: 's', sceneVersion: 1, effectiveDate: '2026-06-21' })
  assert.equal(plan.mode, 'fixed')
  assert.equal(plan.sun, null)
  assert.equal(plan.location, null)
  assert.deepEqual(plan.resolvedEvents[0].origin, { type: 'fixed', raw: '07:00' })
})

test('device location wins over scene location and timezone city', () => {
  const withSceneLocation = sceneYaml({
    mode: 'solar',
    location: 'location:\n  lat: 45.815\n  lon: 15.982\n',
    schedule: '  - at: sunrise\n    set: { color: "#FFFFFF", brightness: 100 }\n  - at: sunset\n    set: { color: "#000000", brightness: 0 }\n'
  })
  const osijek = { lat: 45.554, lon: 18.696 }
  const plan = compileScene({ yamlSource: withSceneLocation, sceneId: 's', sceneVersion: 1, effectiveDate: '2026-12-21', deviceLocation: osijek })
  assert.equal(plan.location.source, 'device')
  assert.equal(plan.location.lon, osijek.lon)
  // Osijek is ~11 minutes east of Zagreb: the sun rises earlier there.
  const zagreb = getSolarMinutes('2026-12-21', ZAGREB.lat, ZAGREB.lon, 'Europe/Zagreb')
  assert.ok(zagreb.sunrise - plan.sun.sunrise >= 9)
})

test('resolveDevicePlan recompiles sun scenes per device location and caches them', () => {
  const { resolveDevicePlan } = require('../src/services/scenes/worker')
  const effectiveDate = '2026-12-21'
  const scenePlan = compileScene({ yamlSource: MIXED, sceneId: 's', sceneVersion: 1, effectiveDate })
  const cache = new Map()
  const bundle = { plan: scenePlan, effectiveDate, yamlSource: MIXED }

  assert.equal(resolveDevicePlan(bundle, null, cache), scenePlan, 'no device location: scene plan')

  const split = { lat: 43.508, lon: 16.44 }
  const devicePlan = resolveDevicePlan(bundle, split, cache)
  assert.notEqual(devicePlan, scenePlan)
  assert.equal(devicePlan.location.source, 'device')
  assert.equal(resolveDevicePlan(bundle, split, cache), devicePlan, 'cached')

  const fixed = sceneYaml({ mode: 'fixed', schedule: '  - at: "07:00"\n    set: { color: "#112233", brightness: 50 }\n' })
  const fixedPlan = compileScene({ yamlSource: fixed, sceneId: 'f', sceneVersion: 1, effectiveDate })
  assert.equal(resolveDevicePlan({ plan: fixedPlan, effectiveDate, yamlSource: fixed }, split, cache), fixedPlan, 'fixed scenes ignore location')
})

const FIXED_DAY = sceneYaml({
  mode: 'fixed',
  schedule: `  - at: "06:30"
    set: { color: "#000000", brightness: 0 }
  - at: "07:00"
    set: { color: "#FF8040", brightness: 30 }
  - at: "12:00"
    set: { color: "#FFFFFF", brightness: 100 }
  - at: "18:00"
    set: { color: "#FF8040", brightness: 40 }
  - at: "23:00"
    set: { color: "#000000", brightness: 0 }
`
})

test('follow the sun stretches a fixed scene between real sunrise and sunset', () => {
  const { resolveDevicePlan } = require('../src/services/scenes/worker')
  const { mapMinute } = require('../src/services/scenes/stretch')

  const winter = '2026-12-18'
  const plan = compileScene({ yamlSource: FIXED_DAY, sceneId: 'f', sceneVersion: 1, effectiveDate: winter })
  const bundle = { plan, effectiveDate: winter, yamlSource: FIXED_DAY }

  assert.equal(resolveDevicePlan(bundle, null, new Map()), plan, 'off: unchanged')

  const stretched = resolveDevicePlan(bundle, null, new Map(), { followSun: true })
  assert.notEqual(stretched, plan)
  assert.equal(stretched.followSun.location.source, 'timezone')
  const { reference, today } = stretched.followSun
  // Zagreb: the year's average day is ~06:25–18:39, Dec 18 is ~07:34–16:14.
  assertNear(reference.sunrise, 6 * 60 + 25, 5, 'average sunrise')
  assertNear(reference.sunset, 18 * 60 + 39, 5, 'average sunset')

  // Same number of events, same order, same colours.
  assert.equal(stretched.resolvedEvents.length, plan.resolvedEvents.length)
  assert.deepEqual(stretched.resolvedEvents.map((e) => e.set.color), plan.resolvedEvents.map((e) => e.set.color))

  // The reference sunrise and sunset land exactly on today's.
  assert.equal(Math.round(mapMinute(reference.sunrise, reference, today)), today.sunrise)
  assert.equal(Math.round(mapMinute(reference.sunset, reference, today)), today.sunset)

  // Winter: the evening phase (18:00) moves before today's sunset; the day phase shrinks.
  const evening = stretched.resolvedEvents.find((e) => e.origin.stretchedFrom === 18 * 60)
  assert.ok(evening.resolvedMinute < today.sunset)
  const noon = stretched.resolvedEvents.find((e) => e.origin.stretchedFrom === 12 * 60)
  assert.ok(noon.resolvedMinute > today.sunrise && noon.resolvedMinute < today.sunset)

  // Summer stretches the other way.
  const summer = '2026-06-21'
  const summerPlan = compileScene({ yamlSource: FIXED_DAY, sceneId: 'f', sceneVersion: 1, effectiveDate: summer })
  const summerStretched = resolveDevicePlan({ plan: summerPlan, effectiveDate: summer, yamlSource: FIXED_DAY }, { lat: 43.508, lon: 16.44 }, new Map(), { followSun: true })
  assert.equal(summerStretched.followSun.location.source, 'device')
  const summerEvening = summerStretched.resolvedEvents.find((e) => e.origin.stretchedFrom === 18 * 60)
  assert.ok(summerEvening.resolvedMinute > 18 * 60 + 30, 'summer evening later than 18:30')
})

test('follow the sun leaves scenes with their own sun events alone', () => {
  const { resolveDevicePlan } = require('../src/services/scenes/worker')
  const effectiveDate = '2026-12-18'
  const plan = compileScene({ yamlSource: MIXED, sceneId: 's', sceneVersion: 1, effectiveDate })
  const result = resolveDevicePlan({ plan, effectiveDate, yamlSource: MIXED }, null, new Map(), { followSun: true })
  assert.equal(result, plan)
  assert.equal(result.followSun, undefined)
})
