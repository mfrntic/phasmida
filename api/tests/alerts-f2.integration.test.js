'use strict'

const { test, describe, before, after, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const { MongoMemoryServer } = require('mongodb-memory-server')
const { MongoClient, ObjectId } = require('mongodb')

const AlertService = require('../src/services/alert-service')
const MqttIngestionService = require('../src/services/mqtt-ingestion-service')
const { AlertWatchdog } = require('../src/services/alerts/watchdog')
const { FirmwareRolloutService } = require('../src/services/firmware/rollout-service')
const { compileFixedScene } = require('../src/services/scenes/compiler')
const { findActiveSegment } = require('../src/services/scenes/worker')

const noopLog = { debug () {}, info () {}, warn () {}, error () {} }
const MIN = 60 * 1000

let mongod
let client
let db
let alertService
let ingestion
let watchdog

before(async () => {
  mongod = await MongoMemoryServer.create()
  client = await MongoClient.connect(mongod.getUri())
  db = client.db('phasmida_alerts_f2_test')
})

after(async () => {
  if (client) await client.close()
  if (mongod) await mongod.stop()
})

beforeEach(async () => {
  await Promise.all(['alerts', 'alert_rules', 'alert_type_settings', 'alert_watch_state', 'devices', 'device_status',
    'device_events', 'telemetry', 'probe_alert_mutes', 'scene_runtime', 'command_log']
    .map((name) => db.collection(name).deleteMany({})))
  if (ingestion) ingestion.stop()
  alertService = new AlertService(db, noopLog, {})
  ingestion = new MqttIngestionService(db, noopLog, alertService, null)
  watchdog = new AlertWatchdog({ db, alertService, log: noopLog })
})

after(() => { if (ingestion) ingestion.stop() })

const settle = () => new Promise((resolve) => setTimeout(resolve, 60))

async function makeDevice () {
  const ownerId = new ObjectId()
  const { insertedId } = await db.collection('devices').insertOne({
    owner_id: ownerId, biosystem_id: null, mac_address: 'AA:BB:CC:DD:EE:FF'
  })
  return { _id: insertedId, owner_id: ownerId, mac_address: 'AA:BB:CC:DD:EE:FF' }
}

async function userRule (device, type, extra = {}) {
  await db.collection('alert_rules').insertOne({
    userId: device.owner_id,
    type,
    origin: 'user',
    scope: { kind: 'device', id: device._id },
    enabled: true,
    channels: { bell: true, email: false },
    params: {},
    ...extra
  })
}

const alertsOf = (device, query = {}) => db.collection('alerts').find({ deviceId: device._id, ...query }).toArray()

async function event (device, evt) {
  await ingestion.handleEvents(device, { msgId: String(new ObjectId()), ...evt })
  await settle()
}

describe('device offline / online', () => {
  test('offline alerts only after the delay, once, and closes when back', async () => {
    const device = await makeDevice()
    await ingestion.handleStatus(device, { state: 'offline', reason: 'unexpected' })
    await settle()
    assert.equal((await alertsOf(device)).length, 0, 'no alert before the 5 min delay')

    const t0 = Date.now()
    await watchdog.tick(new Date(t0 + 2 * MIN))
    assert.equal((await alertsOf(device)).length, 0)

    await watchdog.tick(new Date(t0 + 6 * MIN))
    await watchdog.tick(new Date(t0 + 7 * MIN))
    const open = await alertsOf(device, { type: 'device-offline', resolvedAt: null })
    assert.equal(open.length, 1)

    await ingestion.handleStatus(device, { state: 'online' })
    await settle()
    assert.equal((await alertsOf(device, { type: 'device-offline', resolvedAt: null })).length, 0)
    assert.equal((await alertsOf(device, { alertType: 'device-online' })).length, 0, 'device-online is off by default')
  })

  test('a quick reconnect never alerts', async () => {
    const device = await makeDevice()
    await ingestion.handleStatus(device, { state: 'offline', reason: 'unexpected' })
    await ingestion.handleStatus(device, { state: 'online' })
    await settle()
    await watchdog.tick(new Date(Date.now() + 30 * MIN))
    assert.equal((await alertsOf(device, { type: 'device-offline' })).length, 0)
  })

  test('a dismissed offline alert is not raised again in the same outage', async () => {
    const device = await makeDevice()
    await ingestion.handleStatus(device, { state: 'offline', reason: 'unexpected' })
    await settle()
    await watchdog.tick(new Date(Date.now() + 6 * MIN))
    await db.collection('alerts').deleteMany({ deviceId: device._id })
    await watchdog.tick(new Date(Date.now() + 8 * MIN))
    assert.equal((await alertsOf(device)).length, 0)
  })

  test('delay 0 alerts at once; device-online records the outage when enabled', async () => {
    const device = await makeDevice()
    await userRule(device, 'device-offline', { params: { delayMinutes: 0 } })
    await userRule(device, 'device-online')
    await ingestion.handleStatus(device, { state: 'offline', reason: 'unexpected' })
    await settle()
    assert.equal((await alertsOf(device, { type: 'device-offline', resolvedAt: null })).length, 1)

    await ingestion.handleStatus(device, { state: 'online' })
    await settle()
    const online = await alertsOf(device, { alertType: 'device-online' })
    assert.equal(online.length, 1)
    assert.ok(online[0].resolvedAt, 'an event is stored as activity')
    assert.equal(typeof online[0].context.offlineForMs, 'number')
  })

  test('expected disconnects do not alert', async () => {
    const device = await makeDevice()
    await ingestion.handleStatus(device, { state: 'offline', reason: 'expected' })
    await settle()
    await watchdog.tick(new Date(Date.now() + 30 * MIN))
    assert.equal((await alertsOf(device)).length, 0)
  })

  test('silent device alerts; the timer camera is exempt', async () => {
    const device = await makeDevice()
    const camera = await makeDevice()
    await ingestion.handleStatus(device, { state: 'online' })
    await ingestion.handleStatus(camera, { state: 'online', fwTarget: 'timer_camera_f' })
    await watchdog.tick(new Date(Date.now() + 16 * MIN))
    assert.equal((await alertsOf(device, { alertType: 'device-silent' })).length, 1)
    assert.equal((await alertsOf(camera, { alertType: 'device-silent' })).length, 0)
  })

  test('many drops in an hour raise an unstable connection alert', async () => {
    const device = await makeDevice()
    for (let i = 0; i < 6; i++) {
      await ingestion.handleStatus(device, { state: 'offline', reason: 'unexpected' })
      await ingestion.handleStatus(device, { state: 'online' })
    }
    await settle()
    await watchdog.tick(new Date())
    assert.equal((await alertsOf(device, { alertType: 'device-flapping' })).length, 1)
  })
})

describe('device events', () => {
  test('routine heater cycles are off by default, on with a rule', async () => {
    const device = await makeDevice()
    await event(device, { type: 'heater-on', severity: 'info', message: 'Heater switched on', details: { reason: 'below-threshold', temperatureC: 22.5 } })
    assert.equal((await alertsOf(device)).length, 0)

    await userRule(device, 'heater-relay')
    await event(device, { type: 'heater-off', severity: 'info', message: 'Heater switched off', details: { reason: 'above-threshold' } })
    const relay = await alertsOf(device, { alertType: 'heater-relay' })
    assert.equal(relay.length, 1)
    assert.ok(relay[0].resolvedAt)
  })

  test('heater safety cut-off stays open as a warning', async () => {
    const device = await makeDevice()
    await event(device, { type: 'heater-off', severity: 'info', details: { reason: 'hard-max', temperatureC: 42.3 } })
    const [alert] = await alertsOf(device)
    assert.equal(alert.alertType, 'heater-safety-cutoff')
    assert.equal(alert.severity, 'warning')
    assert.equal(alert.resolvedAt, null)
  })

  test('OTA results: success is activity, failure is open', async () => {
    const device = await makeDevice()
    await event(device, { type: 'ota-result', severity: 'info', message: 'success', details: { result: 'success' } })
    await event(device, { type: 'ota-result', severity: 'error', message: 'failed', details: { result: 'failed' } })
    const success = await alertsOf(device, { alertType: 'ota-success' })
    const failed = await alertsOf(device, { alertType: 'ota-failed' })
    assert.equal(success.length, 1)
    assert.ok(success[0].resolvedAt)
    assert.equal(failed.length, 1)
    assert.equal(failed[0].resolvedAt, null)
    assert.equal(failed[0].severity, 'warning')
  })

  test('unknown info events are only stored; unknown warnings alert', async () => {
    const device = await makeDevice()
    await event(device, { type: 'boot', severity: 'info', message: 'Booted' })
    await event(device, { type: 'rgb-verification-result', severity: 'info', details: { sessionId: 'x', result: 'confirmed' } })
    assert.equal((await alertsOf(device)).length, 0)
    assert.equal(await db.collection('device_events').countDocuments({ device_id: device._id }), 2)

    await event(device, { type: 'watchdog-reset', severity: 'warning', message: 'Watchdog reset' })
    assert.equal((await alertsOf(device, { alertType: 'device-event' })).length, 1)
  })

  test('a user severity beats the device severity', async () => {
    const device = await makeDevice()
    await userRule(device, 'sensor-error', { severity: 'critical' })
    await event(device, { type: 'sensor-error', severity: 'warning', message: 'DHT22 read timeout' })
    const [alert] = await alertsOf(device)
    assert.equal(alert.severity, 'critical')
  })

  test('rejected heater settings alert and clear on the next success', async () => {
    const device = await makeDevice()
    await db.collection('command_log').insertOne({ cmdId: 'c1', command_type: 'set-heater', device_id: device._id })
    await ingestion.handleCmdAck(device, { cmdId: 'c1', status: 'rejected', error: { code: 'invalid', message: 'threshold out of range' } })
    await settle()
    const [alert] = await alertsOf(device, { alertType: 'heater-command-failed' })
    assert.equal(alert.resolvedAt, null)
    assert.match(alert.message, /threshold out of range/)

    await db.collection('command_log').insertOne({ cmdId: 'c2', command_type: 'set-heater', device_id: device._id })
    await ingestion.handleCmdAck(device, { cmdId: 'c2', status: 'ok', result: { mode: 'auto', onBelowC: 24, offAboveC: 26, relayOn: false } })
    await settle()
    assert.ok((await alertsOf(device, { alertType: 'heater-command-failed' }))[0].resolvedAt)
  })
})

describe('watchdog: heater and probes', () => {
  test('heater not reaching target, then on too long, both clear when it stops', async () => {
    const device = await makeDevice()
    const heater = { mode: 'auto', onBelowC: 25, offAboveC: 26, relayOn: true, reason: 'below-threshold', temperatureC: 20 }
    await ingestion.handleStatus(device, { state: 'online', heater })
    const t0 = Date.now()

    await watchdog.tick(new Date(t0 + 61 * MIN))
    assert.equal((await alertsOf(device, { alertType: 'heater-target-not-reached', resolvedAt: null })).length, 1)
    assert.equal((await alertsOf(device, { alertType: 'heater-stuck-on' })).length, 0)

    // A second status with the relay still on keeps the original on-since.
    await ingestion.handleStatus(device, { state: 'online', heater })
    await watchdog.tick(new Date(t0 + 181 * MIN))
    assert.equal((await alertsOf(device, { alertType: 'heater-stuck-on', resolvedAt: null })).length, 1)

    await ingestion.handleStatus(device, { state: 'online', heater: { ...heater, relayOn: false, reason: 'above-threshold', temperatureC: 26.2 } })
    await watchdog.tick(new Date(t0 + 182 * MIN))
    const open = await alertsOf(device, { resolvedAt: null, alertType: { $in: ['heater-stuck-on', 'heater-target-not-reached'] } })
    assert.equal(open.length, 0)
  })

  test('stale probe alerts while online and stops after the probe is unplugged', async () => {
    const device = await makeDevice()
    await ingestion.handleStatus(device, { state: 'online' })
    await ingestion.handleTelemetry(device, { probe: 'ENV III', measurements: [{ metric: 'temperature', value: 24 }] }, 50)
    const t0 = Date.now()

    await watchdog.tick(new Date(t0 + 10 * MIN))
    assert.equal((await alertsOf(device, { alertType: 'telemetry-stale' })).length, 0)
    await watchdog.tick(new Date(t0 + 31 * MIN))
    const [stale] = await alertsOf(device, { alertType: 'telemetry-stale' })
    assert.equal(stale.context.probe, 'ENV III')

    await event(device, { type: 'probe-disconnected', severity: 'info', details: { probe: 'ENV III' } })
    await watchdog.tick(new Date(t0 + 32 * MIN))
    assert.ok((await db.collection('alerts').findOne({ _id: stale._id })).resolvedAt)
  })
})

describe('sustained thresholds', () => {
  test('a reading must stay out of range for the configured time', async () => {
    const device = await makeDevice()
    const { insertedId: ruleId } = await db.collection('alert_rules').insertOne({
      userId: device.owner_id, deviceId: device._id, type: 'sensor-threshold', metric: 'temperature',
      condition: 'above', threshold: 28, severity: 'warning', cooldownMs: 0, enabled: true,
      params: { metric: 'temperature', condition: 'above', threshold: 28, sustainMinutes: 10 }
    })

    await alertService.evaluateTelemetry(device._id, device.owner_id, { temperature: 30 })
    assert.equal((await alertsOf(device)).length, 0)

    await db.collection('alert_watch_state').updateOne({ _id: `sustain:${ruleId}` }, { $set: { since: new Date(Date.now() - 11 * MIN) } })
    await alertService.evaluateTelemetry(device._id, device.owner_id, { temperature: 30 })
    assert.equal((await alertsOf(device)).length, 1)

    await alertService.evaluateTelemetry(device._id, device.owner_id, { temperature: 25 })
    assert.equal(await db.collection('alert_watch_state').countDocuments({ _id: `sustain:${ruleId}` }), 0)
  })
})

describe('scenes, firmware rollouts', () => {
  test('scene phases carry their label and the active one is found', () => {
    const plan = compileFixedScene({
      yamlSource: [
        'version: 1',
        'name: Day',
        'timezone: UTC',
        'mode: fixed',
        'schedule:',
        '  - at: "06:00"',
        '    label: Dawn',
        '    set: { color: "#FFAA00", brightness: 40 }',
        '  - at: "19:00"',
        '    label: Evening',
        '    set: { color: "#AA4400", brightness: 20 }'
      ].join('\n'),
      sceneId: 'scene',
      sceneVersion: 1,
      effectiveDate: '2026-12-13'
    })
    assert.deepEqual(plan.segments.map((seg) => seg.label), ['Dawn', 'Evening'])
    assert.equal(findActiveSegment(plan, new Date('2026-12-13T07:30:00Z')).label, 'Dawn')
    assert.equal(findActiveSegment(plan, new Date('2026-12-13T21:00:00Z')).label, 'Evening')
    assert.throws(() => compileFixedScene({
      yamlSource: 'version: 1\nname: X\ntimezone: UTC\nmode: fixed\nschedule:\n  - at: "06:00"\n    label: ""\n    set: { color: "#FFAA00", brightness: 10 }'
    }), /label/)
  })

  test('backend-decided rollout outcomes alert; device-reported ones do not double', async () => {
    const device = await makeDevice()
    const rollouts = new FirmwareRolloutService({ db, log: noopLog, alertService })
    const entry = { _id: new ObjectId(), device_id: device._id, to_version: '1.4.0' }

    await rollouts._alertOutcome(entry, 'timeout', { error: { message: 'No result within 10 minutes' } }, new Date())
    await rollouts._alertOutcome(entry, 'failed', { result_source: 'event' }, new Date())
    const failed = await alertsOf(device, { alertType: 'ota-failed' })
    assert.equal(failed.length, 1)
    assert.match(failed[0].title, /timed out/)
  })
})
