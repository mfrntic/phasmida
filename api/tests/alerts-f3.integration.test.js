'use strict'

// Alerts 2.0 phase F3: the API the new Alerts page and rules screen use.

const { test, describe, before, after, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const bcrypt = require('bcryptjs')
const { MongoMemoryServer } = require('mongodb-memory-server')
const { ObjectId } = require('mongodb')

let mongod
let app
let db
let user
let other
let admin

before(async () => {
  mongod = await MongoMemoryServer.create()
  process.env.PORT = '3019'
  process.env.NODE_ENV = 'test'
  process.env.MONGO_URI = mongod.getUri()
  process.env.MONGO_DB = 'phasmida_alerts_f3_test'
  process.env.SERVICE_NAME = 'phasmida-api'
  process.env.VERSION = '0.1.0'
  process.env.JWT_SECRET = 'test-super-secret-jwt-key-alerts-f3'
  process.env.MQTT_BACKEND_PASSWORD = 'test-mqtt-backend-password-f3'
  process.env.MQTT_BROKER_URL = 'mqtt://127.0.0.1:11885'
  process.env.JWT_EXPIRES_IN = '1h'
  process.env.AUTH_LOGIN_RATE_LIMIT_MAX = '200'
  process.env.AZURE_STORAGE_CONNECTION_STRING = 'UseDevelopmentStorage=true'

  const buildApp = require('../src/app')
  app = await buildApp({ logger: false })
  db = app.mongo.db

  user = await createUser('f3-user@example.com')
  other = await createUser('f3-other@example.com')
  admin = await createUser('f3-admin@example.com', 'admin')
})

after(async () => {
  if (app) await app.close()
  if (mongod) await mongod.stop()
})

beforeEach(async () => {
  await Promise.all(['alerts', 'alert_rules', 'alert_type_settings', 'devices', 'bioactive_systems']
    .map((name) => db.collection(name).deleteMany({})))
  app.alertService.rules.invalidate()
})

async function createUser (email, role = 'user') {
  const { insertedId } = await db.collection('users').insertOne({
    email,
    password_hash: await bcrypt.hash('TestPass!1', 4),
    role,
    email_verified: true,
    created_at: new Date(),
    updated_at: new Date()
  })
  const res = await app.inject({ method: 'POST', url: '/auth/login', payload: { email, password: 'TestPass!1' } })
  assert.equal(res.statusCode, 200)
  return { id: insertedId, token: res.json().access_token }
}

function call (who, method, url, payload) {
  return app.inject({ method, url, payload, headers: { authorization: `Bearer ${who.token}` } })
}

async function biosystem (owner, label) {
  const { insertedId } = await db.collection('bioactive_systems').insertOne({ owner_id: owner.id, label })
  return insertedId
}

async function device (owner, label, biosystemId = null) {
  const { insertedId } = await db.collection('devices').insertOne({ owner_id: owner.id, label, biosystem_id: biosystemId, device_type: 'esp32' })
  return insertedId
}

let seq = 0
async function alert (owner, extra = {}) {
  seq += 1
  const at = extra.at || new Date(Date.now() - (1000 - seq) * 1000)
  const doc = {
    userId: owner.id,
    deviceId: null,
    type: 'device-event',
    alertType: 'device-event',
    category: 'device',
    kind: 'incident',
    severity: 'warning',
    title: `Alert ${seq}`,
    detail: '',
    message: '',
    at,
    firstAt: at,
    lastAt: at,
    occurrences: 1,
    resolvedAt: null,
    acknowledgedAt: null,
    snoozedUntil: null,
    ...extra
  }
  const { insertedId } = await db.collection('alerts').insertOne(doc)
  return insertedId
}

describe('GET /alerts filters', () => {
  test('filters by state, severity, category and text; never shows other users', async () => {
    const dev = await device(user, 'Tank light')
    await alert(user, { deviceId: dev, severity: 'critical', category: 'device', title: 'Device offline' })
    await alert(user, { deviceId: dev, severity: 'warning', category: 'heater', title: 'Heater cut off' })
    await alert(user, { severity: 'info', category: 'firmware', title: 'Firmware updated', resolvedAt: new Date() })
    await alert(user, { severity: 'warning', category: 'sensor', title: 'Probe gone', acknowledgedAt: new Date() })
    await alert(other, { severity: 'critical', title: 'Not yours' })

    const open = (await call(user, 'GET', '/alerts?state=open')).json()
    assert.equal(open.alerts.length, 3)
    assert.ok(open.alerts.every((a) => a.title !== 'Not yours'))

    const acknowledged = (await call(user, 'GET', '/alerts?state=acknowledged')).json()
    assert.deepEqual(acknowledged.alerts.map((a) => a.title), ['Probe gone'])

    const resolved = (await call(user, 'GET', '/alerts?state=resolved')).json()
    assert.deepEqual(resolved.alerts.map((a) => a.title), ['Firmware updated'])

    const severe = (await call(user, 'GET', '/alerts?state=all&severity=critical,info')).json()
    assert.deepEqual(severe.alerts.map((a) => a.title).sort(), ['Device offline', 'Firmware updated'])

    const heater = (await call(user, 'GET', '/alerts?category=heater')).json()
    assert.deepEqual(heater.alerts.map((a) => a.title), ['Heater cut off'])

    const text = (await call(user, 'GET', '/alerts?q=offline')).json()
    assert.deepEqual(text.alerts.map((a) => a.title), ['Device offline'])

    // Each alert carries its device for the link in the list.
    assert.equal(text.alerts[0].device.label, 'Tank light')

    const bad = await call(user, 'GET', '/alerts?severity=loud')
    assert.equal(bad.statusCode, 400)
    assert.equal(bad.json().error.code, 'INVALID_SEVERITY')
  })

  test('legacy resolved=false still lists open alerts', async () => {
    await alert(user, { title: 'Open one' })
    await alert(user, { title: 'Closed one', resolvedAt: new Date() })
    const res = (await call(user, 'GET', '/alerts?resolved=false')).json()
    assert.deepEqual(res.alerts.map((a) => a.title), ['Open one'])
  })

  test('biosystem filter covers its devices and alerts recorded against it', async () => {
    const tank = await biosystem(user, 'Tank A')
    const otherTank = await biosystem(user, 'Tank B')
    const inTank = await device(user, 'Sensor A', tank)
    const elsewhere = await device(user, 'Sensor B', otherTank)
    await alert(user, { deviceId: inTank, title: 'From device in tank' })
    await alert(user, { biosystemId: tank, title: 'Recorded on tank' })
    await alert(user, { deviceId: elsewhere, title: 'Other tank' })

    const res = (await call(user, 'GET', `/alerts?biosystemId=${tank}`)).json()
    assert.deepEqual(res.alerts.map((a) => a.title).sort(), ['From device in tank', 'Recorded on tank'])
    const fromDevice = res.alerts.find((a) => a.title === 'From device in tank')
    assert.equal(fromDevice.biosystem.label, 'Tank A')

    // Someone else's biosystem gives nothing.
    const foreign = (await call(other, 'GET', `/alerts?biosystemId=${tank}`)).json()
    assert.equal(foreign.alerts.length, 0)
  })

  test('group=true gives one row per problem with counts and pages by offset', async () => {
    const dev = await device(user, 'Heater box')
    for (let i = 0; i < 3; i++) {
      await alert(user, { deviceId: dev, dedupeKey: `sensor-threshold:r1`, title: 'Too hot', occurrences: 2, resolvedAt: i < 2 ? new Date() : null, severity: i === 0 ? 'critical' : 'warning' })
    }
    await alert(user, { title: 'Single' })
    await alert(user, { title: 'Another single' })

    const page1 = (await call(user, 'GET', '/alerts?state=all&group=true&limit=2')).json()
    assert.equal(page1.total, 3)
    assert.equal(page1.groups.length, 2)
    assert.equal(page1.nextOffset, 2)
    const page2 = (await call(user, 'GET', '/alerts?state=all&group=true&limit=2&offset=2')).json()
    assert.equal(page2.groups.length, 1)
    assert.equal(page2.nextOffset, null)

    const all = [...page1.groups, ...page2.groups]
    const hot = all.find((g) => g.key === 'sensor-threshold:r1')
    assert.equal(hot.count, 3)
    assert.equal(hot.occurrences, 6)
    assert.equal(hot.open, true)
    assert.equal(hot.openCount, 1)
    assert.equal(hot.severity, 'critical', 'the worst severity in the group')
    assert.equal(hot.device.label, 'Heater box')
    assert.equal(hot.alertIds.length, 3)
  })
})

describe('GET /alerts/summary', () => {
  test('counts open alerts by severity and category', async () => {
    await alert(user, { severity: 'critical', category: 'device' })
    await alert(user, { severity: 'warning', category: 'heater' })
    await alert(user, { severity: 'warning', category: 'heater', acknowledgedAt: new Date() })
    await alert(user, { severity: 'info', category: 'lighting', resolvedAt: new Date() })
    await alert(other, { severity: 'critical' })

    const res = (await call(user, 'GET', '/alerts/summary')).json()
    assert.deepEqual(res.open, { total: 3, critical: 1, warning: 2, info: 0 })
    assert.equal(res.byCategory.heater, 2)
    assert.equal(res.byCategory.lighting, 0)
    assert.equal(res.acknowledged, 1)
  })
})

describe('POST /alerts/bulk', () => {
  test('acknowledges by ids, ignoring alerts of other users', async () => {
    const mine = await alert(user)
    const theirs = await alert(other)
    const res = await call(user, 'POST', '/alerts/bulk', { action: 'acknowledge', ids: [String(mine), String(theirs)] })
    assert.equal(res.statusCode, 200)
    assert.deepEqual(res.json(), { matched: 1, modified: 1 })
    assert.ok((await db.collection('alerts').findOne({ _id: mine })).acknowledgedAt)
    assert.equal((await db.collection('alerts').findOne({ _id: theirs })).acknowledgedAt, null)
  })

  test('resolves everything matching a filter', async () => {
    await alert(user, { category: 'heater' })
    await alert(user, { category: 'heater' })
    await alert(user, { category: 'device' })
    await alert(other, { category: 'heater' })
    const res = await call(user, 'POST', '/alerts/bulk', { action: 'resolve', filter: { state: 'open', category: 'heater' } })
    assert.deepEqual(res.json(), { matched: 2, modified: 2 })
    assert.equal(await db.collection('alerts').countDocuments({ resolvedAt: null }), 2)
  })

  test('deletes and snoozes; rejects bad input', async () => {
    const a = await alert(user)
    const b = await alert(user)
    const snooze = await call(user, 'POST', '/alerts/bulk', { action: 'snooze', ids: [String(a)], durationMs: 3600000 })
    assert.equal(snooze.json().modified, 1)
    assert.ok((await db.collection('alerts').findOne({ _id: a })).snoozedUntil > new Date())

    const del = await call(user, 'POST', '/alerts/bulk', { action: 'delete', ids: [String(b)] })
    assert.equal(del.json().modified, 1)
    assert.equal(await db.collection('alerts').countDocuments({ _id: b }), 0)

    assert.equal((await call(user, 'POST', '/alerts/bulk', { action: 'explode', ids: [] })).statusCode, 400)
    assert.equal((await call(user, 'POST', '/alerts/bulk', { action: 'snooze', ids: [String(a)] })).statusCode, 400)
    assert.equal((await call(user, 'POST', '/alerts/bulk', { action: 'resolve' })).statusCode, 400)
  })
})

describe('GET /alerts/catalog', () => {
  test('lists types with effective defaults, without internal ones', async () => {
    await db.collection('alert_type_settings').insertOne({ _id: 'device-online', defaultEnabled: true, severity: 'warning', userOverridable: false })
    app.alertService.rules.invalidate()

    const res = (await call(user, 'GET', '/alerts/catalog')).json()
    assert.equal(res.emailAvailable, false)
    assert.ok(res.types.length > 10)
    assert.ok(!res.types.some((t) => t.key === 'test'))
    const offline = res.types.find((t) => t.key === 'device-offline')
    assert.equal(offline.defaults.params.delayMinutes, 5)
    const online = res.types.find((t) => t.key === 'device-online')
    assert.equal(online.defaults.enabled, true)
    assert.equal(online.defaults.severity, 'warning')
    assert.equal(online.userOverridable, false)
  })
})

describe('typed rules', () => {
  test('creates, updates and deletes a rule for a biosystem', async () => {
    const tank = await biosystem(user, 'Tank')
    const created = await call(user, 'POST', '/alerts/rules', {
      type: 'device-offline',
      scope: { kind: 'biosystem', id: String(tank) },
      severity: 'warning',
      channels: { bell: false },
      params: { delayMinutes: 20 }
    })
    assert.equal(created.statusCode, 201, created.body)
    const rule = created.json()
    assert.equal(rule.scope.kind, 'biosystem')
    assert.equal(rule.params.delayMinutes, 20)

    // The resolver now uses it for a device in that tank.
    const dev = await device(user, 'In tank', tank)
    const effective = await app.alertService.rules.resolve({ userId: user.id, type: 'device-offline', deviceId: dev, biosystemId: tank })
    assert.equal(effective.params.delayMinutes, 20)
    assert.equal(effective.channels.bell, false)
    assert.equal(effective.source, 'rule:biosystem')

    const dup = await call(user, 'POST', '/alerts/rules', { type: 'device-offline', scope: { kind: 'biosystem', id: String(tank) } })
    assert.equal(dup.statusCode, 409)
    assert.equal(dup.json().error.ruleId, rule._id)

    const patched = await call(user, 'PATCH', `/alerts/rules/${rule._id}`, { enabled: false, params: { delayMinutes: 30 } })
    assert.equal(patched.statusCode, 200)
    assert.equal(patched.json().enabled, false)
    assert.equal(patched.json().params.delayMinutes, 30)

    const listed = (await call(user, 'GET', '/alerts/rules?type=device-offline')).json()
    assert.equal(listed.length, 1)

    assert.equal((await call(other, 'PATCH', `/alerts/rules/${rule._id}`, { enabled: true })).statusCode, 404)
    assert.equal((await call(user, 'DELETE', `/alerts/rules/${rule._id}`)).statusCode, 204)
  })

  test('validates type, scope, params and ownership', async () => {
    const theirTank = await biosystem(other, 'Not mine')
    const cases = [
      [{ type: 'nope', scope: { kind: 'all' } }, 400, 'INVALID_TYPE'],
      [{ type: 'test', scope: { kind: 'all' } }, 400, 'INVALID_TYPE'],
      [{ type: 'device-offline', scope: { kind: 'planet' } }, 400, 'INVALID_SCOPE'],
      [{ type: 'device-offline', scope: { kind: 'biosystem', id: String(theirTank) } }, 404, 'BIOSYSTEM_NOT_FOUND'],
      [{ type: 'device-offline', scope: { kind: 'all' }, params: { delayMinutes: -4 } }, 400, 'INVALID_PARAMS'],
      [{ type: 'device-offline', scope: { kind: 'all' }, severity: 'loud' }, 400, 'INVALID_SEVERITY'],
      [{ type: 'device-offline', scope: { kind: 'all' }, channels: { bell: 'yes' } }, 400, 'INVALID_CHANNELS']
    ]
    for (const [body, status, code] of cases) {
      const res = await call(user, 'POST', '/alerts/rules', body)
      assert.equal(res.statusCode, status, JSON.stringify(body))
      assert.equal(res.json().error.code, code, JSON.stringify(body))
    }
  })

  test('a type the admin locked cannot be changed by users', async () => {
    await db.collection('alert_type_settings').insertOne({ _id: 'device-online', userOverridable: false })
    app.alertService.rules.invalidate()
    const res = await call(user, 'POST', '/alerts/rules', { type: 'device-online', scope: { kind: 'all' }, enabled: true })
    assert.equal(res.statusCode, 403)
    assert.equal(res.json().error.code, 'RULE_LOCKED')
  })

  test('legacy threshold body still works and accepts info severity', async () => {
    const dev = await device(user, 'Probe box')
    const res = await call(user, 'POST', '/alerts/rules', {
      deviceId: String(dev), metric: 'temperature', condition: 'above', threshold: 30, severity: 'info'
    })
    assert.equal(res.statusCode, 201, res.body)
    const rule = res.json()
    assert.equal(rule.type, 'sensor-threshold')
    assert.equal(rule.origin, 'user')
    assert.equal(rule.params.threshold, 30)

    const patched = (await call(user, 'PATCH', `/alerts/rules/${rule._id}`, { threshold: 32, params: { sustainMinutes: 10 } })).json()
    assert.equal(patched.threshold, 32)
    assert.equal(patched.params.threshold, 32)
    assert.equal(patched.params.sustainMinutes, 10)
  })

  test('a range from biosystem targets is changed on the biosystem, not here', async () => {
    const dev = await device(user, 'Managed')
    const { insertedId } = await db.collection('alert_rules').insertOne({
      userId: user.id,
      deviceId: dev,
      type: 'sensor-threshold',
      origin: 'biosystem-target',
      systemManaged: true,
      metric: 'temperature',
      condition: 'outside_range',
      threshold: { min: 20, max: 28 },
      severity: 'warning',
      enabled: true,
      params: { metric: 'temperature', condition: 'outside_range', threshold: { min: 20, max: 28 } },
      channels: { bell: true, email: false }
    })
    const range = await call(user, 'PATCH', `/alerts/rules/${insertedId}`, { threshold: { min: 10, max: 40 } })
    assert.equal(range.statusCode, 409)
    const severity = await call(user, 'PATCH', `/alerts/rules/${insertedId}`, { severity: 'critical', params: { sustainMinutes: 5 } })
    assert.equal(severity.statusCode, 200)
    assert.equal(severity.json().severity, 'critical')
    assert.equal((await call(user, 'DELETE', `/alerts/rules/${insertedId}`)).statusCode, 409)
  })
})

describe('POST /alerts/test', () => {
  test('stores a test alert for the caller only', async () => {
    const res = await call(user, 'POST', '/alerts/test')
    assert.equal(res.statusCode, 201, res.body)
    const stored = await db.collection('alerts').find({ alertType: 'test' }).toArray()
    assert.equal(stored.length, 1)
    assert.ok(stored[0].userId.equals(user.id))
    assert.equal(stored[0].title, 'Test alert')
    assert.ok(ObjectId.isValid(res.json()._id))
  })
})

describe('admin', () => {
  test('sees alerts of every user', async () => {
    await alert(user, { title: 'Mine' })
    await alert(other, { title: 'Theirs' })
    const res = (await call(admin, 'GET', '/alerts?state=open')).json()
    assert.deepEqual(res.alerts.map((a) => a.title).sort(), ['Mine', 'Theirs'])

    await call(user, 'POST', '/alerts/rules', { type: 'device-online', scope: { kind: 'all' }, enabled: true })
    assert.equal((await call(admin, 'GET', '/alerts/rules')).json().length, 1)
    assert.equal((await call(admin, 'GET', '/alerts/rules?mine=true')).json().length, 0)
  })
})
