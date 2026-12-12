'use strict'

const { test, describe, before, after, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const { MongoMemoryServer } = require('mongodb-memory-server')
const { MongoClient, ObjectId } = require('mongodb')

const AlertService = require('../src/services/alert-service')
const { migrateAlertsV2 } = require('../src/services/alerts/migrate')
const { GLOBAL_SETTINGS_ID } = require('../src/services/alerts/rules')
const catalog = require('../src/services/alerts/catalog')

const noopLog = { debug () {}, info () {}, warn () {}, error () {} }

let mongod
let client
let db

before(async () => {
  mongod = await MongoMemoryServer.create()
  client = await MongoClient.connect(mongod.getUri())
  db = client.db('phasmida_alerts_v2_test')
})

after(async () => {
  if (client) await client.close()
  if (mongod) await mongod.stop()
})

beforeEach(async () => {
  await Promise.all(['alerts', 'alert_rules', 'alert_type_settings', 'devices', 'probe_alert_mutes']
    .map((name) => db.collection(name).deleteMany({})))
})

function makeService (portalUpdates = null) {
  return new AlertService(db, noopLog, {}, portalUpdates)
}

async function insertDevice (ownerId, biosystemId = null) {
  const { insertedId } = await db.collection('devices').insertOne({ owner_id: ownerId, biosystem_id: biosystemId })
  return insertedId
}

function userRule (userId, type, scope, extra = {}) {
  return {
    userId,
    type,
    origin: 'user',
    scope,
    enabled: true,
    channels: { bell: true, email: false },
    params: {},
    createdAt: new Date(),
    updatedAt: new Date(),
    ...extra
  }
}

describe('catalog', () => {
  test('every type has a valid category, kind, severity and render()', () => {
    for (const type of catalog.listTypes()) {
      assert.ok(catalog.CATEGORIES.includes(type.category), type.key)
      assert.ok(catalog.KINDS.includes(type.kind), type.key)
      assert.ok(catalog.SEVERITIES.includes(type.defaultSeverity), type.key)
      const rendered = type.render({})
      assert.equal(typeof rendered.title, 'string', type.key)
    }
  })

  test('maps firmware events to catalog types', () => {
    assert.equal(catalog.typeForDeviceEvent({ type: 'heater-off', details: { reason: 'hard-max' } }), 'heater-safety-cutoff')
    assert.equal(catalog.typeForDeviceEvent({ type: 'heater-on', details: { reason: 'below-threshold' } }), 'heater-relay')
    assert.equal(catalog.typeForDeviceEvent({ type: 'ota-result', details: { result: 'rolled-back' } }), 'ota-failed')
    assert.equal(catalog.typeForDeviceEvent({ type: 'ota-result', details: { result: 'success' } }), 'ota-success')
    assert.equal(catalog.typeForDeviceEvent({ type: 'rgb-verification-result' }), 'rgb-check-result')
    assert.equal(catalog.typeForDeviceEvent({ type: 'something-new' }), 'device-event')
  })

  test('threshold message reads like a sentence', () => {
    const text = catalog.thresholdMessage({ metric: 'temperature', value: 31.24, condition: 'outside_range', threshold: { min: 24, max: 30 }, precision: 1 })
    assert.equal(text, 'Temperature 31.2 °C — above the 24.0–30.0 °C range')
  })

  test('validateParams enforces the schema', () => {
    assert.deepEqual(catalog.validateParams('device-offline', { delayMinutes: 10 }).params, { delayMinutes: 10 })
    assert.ok(catalog.validateParams('device-offline', { delayMinutes: -1 }).error)
    assert.ok(catalog.validateParams('nope', {}).error)
  })
})

describe('rule resolver', () => {
  test('device rule beats biosystem beats all beats catalog', async () => {
    const svc = makeService()
    const userId = new ObjectId()
    const biosystemId = new ObjectId()
    const deviceId = await insertDevice(userId, biosystemId)

    const base = await svc.rules.resolve({ userId, type: 'device-offline', deviceId, biosystemId })
    assert.equal(base.severity, 'critical')
    assert.equal(base.source, 'catalog')

    await db.collection('alert_rules').insertOne(userRule(userId, 'device-offline', { kind: 'all', id: null }, { severity: 'warning' }))
    assert.equal((await svc.rules.resolve({ userId, type: 'device-offline', deviceId, biosystemId })).severity, 'warning')

    await db.collection('alert_rules').insertOne(userRule(userId, 'device-offline', { kind: 'biosystem', id: biosystemId }, { severity: 'info' }))
    assert.equal((await svc.rules.resolve({ userId, type: 'device-offline', deviceId, biosystemId })).severity, 'info')

    await db.collection('alert_rules').insertOne(userRule(userId, 'device-offline', { kind: 'device', id: deviceId }, { enabled: false }))
    const resolved = await svc.rules.resolve({ userId, type: 'device-offline', deviceId, biosystemId })
    assert.equal(resolved.enabled, false)
    assert.equal(resolved.source, 'rule:device')

    // Another device of the same user still gets the biosystem rule.
    const otherDevice = await insertDevice(userId, biosystemId)
    assert.equal((await svc.rules.resolve({ userId, type: 'device-offline', deviceId: otherDevice, biosystemId })).severity, 'info')
  })

  test('admin disable wins over user rules', async () => {
    const svc = makeService()
    const userId = new ObjectId()
    await db.collection('alert_rules').insertOne(userRule(userId, 'ota-failed', { kind: 'all', id: null }))
    await db.collection('alert_type_settings').insertOne({ _id: 'ota-failed', enabled: false })
    svc.rules.invalidate()

    const resolved = await svc.rules.resolve({ userId, type: 'ota-failed' })
    assert.equal(resolved.enabled, false)
    assert.equal(resolved.source, 'admin-disabled')
  })

  test('non-overridable types ignore user rules', async () => {
    const svc = makeService()
    const userId = new ObjectId()
    await db.collection('alert_rules').insertOne(userRule(userId, 'device-offline', { kind: 'all', id: null }, { enabled: false }))
    await db.collection('alert_type_settings').insertOne({ _id: 'device-offline', userOverridable: false, severity: 'warning' })
    svc.rules.invalidate()

    const resolved = await svc.rules.resolve({ userId, type: 'device-offline' })
    assert.equal(resolved.enabled, true)
    assert.equal(resolved.severity, 'warning')
  })

  test('email channel stays off while the global email switch is off', async () => {
    const svc = makeService()
    const userId = new ObjectId()
    await db.collection('alert_rules').insertOne(userRule(userId, 'ota-failed', { kind: 'all', id: null }, { channels: { bell: true, email: true } }))
    assert.equal((await svc.rules.resolve({ userId, type: 'ota-failed' })).channels.email, false)

    await db.collection('alert_type_settings').insertOne({ _id: GLOBAL_SETTINGS_ID, emailEnabled: true })
    svc.rules.invalidate()
    assert.equal((await svc.rules.resolve({ userId, type: 'ota-failed' })).channels.email, true)
  })
})

describe('raise / resolve', () => {
  test('events are stored already resolved; disabled types are not stored', async () => {
    const svc = makeService()
    const userId = new ObjectId()
    const deviceId = await insertDevice(userId)

    const event = await svc.raise('ota-success', { userId, deviceId, ctx: { version: '1.2.0' } })
    assert.ok(event.created)
    assert.ok(event.alert.resolvedAt)
    assert.equal(event.alert.kind, 'event')
    assert.equal(event.alert.message, 'Now running 1.2.0.')

    // scene-transition is off by default
    assert.equal(await svc.raise('scene-transition', { userId, deviceId, ctx: { phaseLabel: 'Dawn' } }), null)
  })

  test('conditions dedupe without counting; incidents count repeats', async () => {
    const svc = makeService()
    const userId = new ObjectId()
    const deviceId = await insertDevice(userId)

    await svc.raise('device-offline', { userId, deviceId, dedupeKey: `device-offline:${deviceId}` })
    const second = await svc.raise('device-offline', { userId, deviceId, dedupeKey: `device-offline:${deviceId}` })
    assert.equal(second.created, false)
    const offline = await db.collection('alerts').find({ alertType: 'device-offline' }).toArray()
    assert.equal(offline.length, 1)
    assert.equal(offline[0].occurrences, 1)

    await svc.raise('sensor-error', { userId, deviceId, dedupeKey: 'sensor-error:x' })
    await svc.raise('sensor-error', { userId, deviceId, dedupeKey: 'sensor-error:x' })
    const incident = await db.collection('alerts').findOne({ alertType: 'sensor-error' })
    assert.equal(incident.occurrences, 2)

    assert.equal(await svc.resolve({ dedupeKey: `device-offline:${deviceId}` }), 1)
    assert.equal(await svc.resolve({}), 0, 'an empty query never resolves everything')
  })

  test('stores biosystemId and notifies the portal', async () => {
    const created = []
    const svc = makeService({ notifyAlertCreated: (userId, alert) => created.push({ userId, alert }) })
    const userId = new ObjectId()
    const biosystemId = new ObjectId()
    const deviceId = await insertDevice(userId, biosystemId)

    await svc.createDeviceOfflineAlert(deviceId, userId)
    const alert = await db.collection('alerts').findOne({ deviceId })
    assert.equal(String(alert.biosystemId), String(biosystemId))
    assert.equal(alert.type, 'device-offline')
    assert.equal(alert.alertType, 'device-offline')
    assert.equal(created.length, 1)
    assert.equal(created[0].userId, String(userId))
  })

  test('light strip checks and factory resets no longer open alerts', async () => {
    const svc = makeService()
    const userId = new ObjectId()
    const deviceId = await insertDevice(userId)

    await svc.createDeviceEventAlert(deviceId, userId, { type: 'rgb-verification-result', severity: 'info', details: { result: 'confirmed' } })
    await svc.createDeviceEventAlert(deviceId, userId, { type: 'factory-reset', severity: 'info', message: 'Factory reset initiated' })
    await svc.createDeviceEventAlert(deviceId, userId, { type: 'sensor-error', severity: 'warning', message: 'DHT22 read timeout' })

    const all = await db.collection('alerts').find({ deviceId }).toArray()
    assert.equal(all.some((a) => a.type === 'rgb-verification-result'), false)
    const reset = all.find((a) => a.type === 'factory-reset')
    assert.ok(reset.resolvedAt, 'factory reset is an activity record')
    const sensor = all.find((a) => a.type === 'sensor-error')
    assert.equal(sensor.resolvedAt, null)
    assert.equal(sensor.alertType, 'sensor-error')
  })

  test('a user rule can switch off probe alerts for one device', async () => {
    const svc = makeService()
    const userId = new ObjectId()
    const deviceId = await insertDevice(userId)
    await db.collection('alert_rules').insertOne(userRule(userId, 'probe-disconnected', { kind: 'device', id: deviceId }, { enabled: false }))

    await svc.createDeviceEventAlert(deviceId, userId, { type: 'probe-disconnected', details: { probe: 'SOIL' } })
    assert.equal(await db.collection('alerts').countDocuments({ deviceId }), 0)
  })

  test('threshold rules of other types are not evaluated against telemetry', async () => {
    const svc = makeService()
    const userId = new ObjectId()
    const deviceId = await insertDevice(userId)
    await db.collection('alert_rules').insertOne(userRule(userId, 'device-offline', { kind: 'device', id: deviceId }, { deviceId }))

    await svc.evaluateTelemetry(deviceId, userId, { temperature: 99 })
    assert.equal(await db.collection('alerts').countDocuments({ deviceId }), 0)
  })
})

describe('biosystem target rules', () => {
  test('changing targets keeps the user’s choices on the rule', async () => {
    const svc = makeService()
    const userId = new ObjectId()
    const deviceId = await insertDevice(userId)

    await svc.upsertManagedTargetRulesForDevice(deviceId, userId, [{ metric: 'temperature', min: 24, max: 30 }])
    const rule = await db.collection('alert_rules').findOne({ deviceId })
    assert.equal(rule.type, 'sensor-threshold')
    assert.equal(rule.origin, 'biosystem-target')
    assert.deepEqual(rule.params.threshold, { min: 24, max: 30 })

    await db.collection('alert_rules').updateOne({ _id: rule._id }, { $set: { severity: 'critical', enabled: false } })
    await svc.upsertManagedTargetRulesForDevice(deviceId, userId, [{ metric: 'temperature', min: 22, max: 28 }])

    const after = await db.collection('alert_rules').findOne({ _id: rule._id })
    assert.equal(after.severity, 'critical')
    assert.equal(after.enabled, false)
    assert.deepEqual(after.threshold, { min: 22, max: 28 })
    assert.deepEqual(after.params.threshold, { min: 22, max: 28 })
  })

  test('violation stores readable context and a dedupe key', async () => {
    const svc = makeService()
    const userId = new ObjectId()
    const deviceId = await insertDevice(userId)
    await svc.upsertManagedTargetRulesForDevice(deviceId, userId, [{ metric: 'temperature', min: 24, max: 30, precision: 1 }])

    await svc.evaluateTelemetry(deviceId, userId, { temperature: 31.24 })
    await svc.evaluateTelemetry(deviceId, userId, { temperature: 31.5 })
    const alerts = await db.collection('alerts').find({ deviceId }).toArray()
    assert.equal(alerts.length, 1)
    assert.equal(alerts[0].type, 'threshold-violation')
    assert.equal(alerts[0].value, 31.5)
    assert.equal(alerts[0].occurrences, 1)
    assert.match(alerts[0].message, /^Temperature 31\.5 °C — above the 24\.0–30\.0 °C range$/)
  })
})

describe('migration', () => {
  test('backfills rules and alerts and is idempotent', async () => {
    const userId = new ObjectId()
    const biosystemId = new ObjectId()
    const deviceId = await insertDevice(userId, biosystemId)
    const at = new Date('2026-12-01T10:00:00Z')

    const { insertedId: ruleId } = await db.collection('alert_rules').insertOne({
      userId, deviceId, metric: 'temperature', condition: 'outside_range', threshold: { min: 20, max: 30 },
      severity: 'warning', cooldownMs: 900000, notifyEmail: true, enabled: true, systemManaged: true
    })
    await db.collection('alerts').insertMany([
      { userId, deviceId, ruleId, type: 'threshold-violation', severity: 'warning', at, resolvedAt: null },
      { userId, deviceId, ruleId: null, type: 'device-offline', severity: 'critical', at, resolvedAt: null },
      { userId, deviceId, ruleId: null, type: 'ota-result', detail: '{"result":"rolled-back"}', at, resolvedAt: null },
      { userId, deviceId, ruleId: null, type: 'rgb-verification-result', at, resolvedAt: null },
      { userId, deviceId, ruleId: null, type: 'probe-disconnected', detail: '{"probe":"SOIL"}', probe: 'SOIL', occurrences: 4, at, resolvedAt: null }
    ])

    const first = await migrateAlertsV2(db, noopLog)
    assert.equal(first.rules, 1)
    assert.equal(first.alerts, 5)

    const rule = await db.collection('alert_rules').findOne({ _id: ruleId })
    assert.equal(rule.type, 'sensor-threshold')
    assert.equal(rule.origin, 'biosystem-target')
    assert.equal(String(rule.scope.id), String(deviceId))
    assert.deepEqual(rule.channels, { bell: true, email: true })

    const byType = Object.fromEntries((await db.collection('alerts').find({}).toArray()).map((a) => [a.type, a]))
    assert.equal(byType['threshold-violation'].alertType, 'sensor-threshold')
    assert.equal(byType['threshold-violation'].dedupeKey, `sensor-threshold:${ruleId}`)
    assert.equal(byType['device-offline'].dedupeKey, `device-offline:${deviceId}`)
    assert.equal(byType['ota-result'].alertType, 'ota-failed')
    assert.equal(byType['probe-disconnected'].dedupeKey, `probe-disconnected:${deviceId}:SOIL`)
    assert.equal(byType['probe-disconnected'].occurrences, 4)
    assert.deepEqual(byType['rgb-verification-result'].resolvedAt, at)
    assert.equal(String(byType['device-offline'].biosystemId), String(biosystemId))
    assert.deepEqual(byType['device-offline'].firstAt, at)

    const second = await migrateAlertsV2(db, noopLog)
    assert.deepEqual(second, { rules: 0, alerts: 0, closedInfo: 0, biosystemLinked: 0 })
  })
})
