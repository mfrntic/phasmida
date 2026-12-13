'use strict'

// Alerts 2.0 phase F5: admin management, retention, legacy rule fields retired.

const { test, describe, before, after, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const bcrypt = require('bcryptjs')
const { MongoMemoryServer } = require('mongodb-memory-server')

const { migrateAlertsV3 } = require('../src/services/alerts/migrate')

let mongod
let app
let db
let user
let admin

const noopLog = { debug () {}, info () {}, warn () {}, error () {} }
const DAY = 24 * 60 * 60 * 1000

before(async () => {
  mongod = await MongoMemoryServer.create()
  process.env.PORT = '3021'
  process.env.NODE_ENV = 'test'
  process.env.MONGO_URI = mongod.getUri()
  process.env.MONGO_DB = 'phasmida_alerts_f5_test'
  process.env.SERVICE_NAME = 'phasmida-api'
  process.env.VERSION = '0.1.0'
  process.env.JWT_SECRET = 'test-super-secret-jwt-key-alerts-f5'
  process.env.MQTT_BACKEND_PASSWORD = 'test-mqtt-backend-password-f5'
  process.env.MQTT_BROKER_URL = 'mqtt://127.0.0.1:11886'
  process.env.JWT_EXPIRES_IN = '1h'
  process.env.AUTH_LOGIN_RATE_LIMIT_MAX = '200'
  process.env.AZURE_STORAGE_CONNECTION_STRING = 'UseDevelopmentStorage=true'

  const buildApp = require('../src/app')
  app = await buildApp({ logger: false })
  db = app.mongo.db
  user = await createUser('f5-user@example.com')
  admin = await createUser('f5-admin@example.com', 'admin')
})

after(async () => {
  if (app) await app.close()
  if (mongod) await mongod.stop()
})

beforeEach(async () => {
  await Promise.all(['alerts', 'alert_rules', 'alert_type_settings', 'devices']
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

describe('admin access', () => {
  test('every admin alert route refuses normal users', async () => {
    for (const [method, url, body] of [
      ['GET', '/admin/alerts/types'],
      ['PATCH', '/admin/alerts/types/device-online', { enabled: false }],
      ['DELETE', '/admin/alerts/types/device-online'],
      ['GET', '/admin/alerts/settings'],
      ['PATCH', '/admin/alerts/settings', { emailEnabled: true }],
      ['GET', '/admin/alerts/stats']
    ]) {
      const res = await call(user, method, url, body)
      assert.equal(res.statusCode, 403, `${method} ${url}`)
    }
  })
})

describe('admin types', () => {
  test('switching a type off stops it for everyone at once', async () => {
    const before = await app.alertService.raise('device-paired', { userId: user.id, deviceId: null, biosystemId: null })
    assert.ok(before?.alert)

    const res = await call(admin, 'PATCH', '/admin/alerts/types/device-paired', { enabled: false })
    assert.equal(res.statusCode, 200, res.body)
    const after = await app.alertService.raise('device-paired', { userId: user.id, deviceId: null, biosystemId: null })
    assert.equal(after, null)

    // Users still see it in the catalog, switched off.
    const catalog = (await call(user, 'GET', '/alerts/catalog')).json()
    assert.equal(catalog.types.find((t) => t.key === 'device-paired').adminEnabled, false)
  })

  test('defaults, lock and reset', async () => {
    let res = await call(admin, 'PATCH', '/admin/alerts/types/device-offline', {
      severity: 'warning', params: { delayMinutes: 15 }, userOverridable: false, channels: { bell: false }
    })
    assert.equal(res.statusCode, 200, res.body)

    const effective = await app.alertService.rules.resolve({ userId: user.id, type: 'device-offline', deviceId: null, biosystemId: null })
    assert.equal(effective.severity, 'warning')
    assert.equal(effective.params.delayMinutes, 15)
    assert.equal(effective.channels.bell, false)

    const locked = await call(user, 'POST', '/alerts/rules', { type: 'device-offline', scope: { kind: 'all' }, enabled: false })
    assert.equal(locked.statusCode, 403)

    res = await call(admin, 'PATCH', '/admin/alerts/types/device-offline', { severity: null })
    assert.equal(res.json().severity, undefined)

    const types = (await call(admin, 'GET', '/admin/alerts/types')).json()
    const offline = types.find((t) => t.key === 'device-offline')
    assert.equal(offline.admin.userOverridable, false)
    assert.equal(offline.admin.params.delayMinutes, 15)
    assert.ok(!types.some((t) => t.key === 'test'))

    assert.equal((await call(admin, 'DELETE', '/admin/alerts/types/device-offline')).statusCode, 204)
    const reset = await app.alertService.rules.resolve({ userId: user.id, type: 'device-offline', deviceId: null, biosystemId: null })
    assert.equal(reset.params.delayMinutes, 5)
    assert.equal(reset.severity, 'critical')
  })

  test('validates input', async () => {
    const cases = [
      ['/admin/alerts/types/nope', { enabled: false }, 404],
      ['/admin/alerts/types/test', { enabled: false }, 404],
      ['/admin/alerts/types/device-offline', { enabled: 'no' }, 400],
      ['/admin/alerts/types/device-offline', { severity: 'loud' }, 400],
      ['/admin/alerts/types/device-offline', { params: { delayMinutes: 99999 } }, 400],
      ['/admin/alerts/types/device-offline', { channels: { email: 'yes' } }, 400]
    ]
    for (const [url, body, status] of cases) {
      assert.equal((await call(admin, 'PATCH', url, body)).statusCode, status, JSON.stringify(body))
    }
  })

  test('counts per type for the last 24 h and 7 days', async () => {
    const now = Date.now()
    await db.collection('alerts').insertMany([
      { userId: user.id, alertType: 'device-offline', type: 'device-offline', at: new Date(now - 2 * 60 * 60 * 1000), occurrences: 1, resolvedAt: null },
      { userId: user.id, alertType: 'device-offline', type: 'device-offline', at: new Date(now - 3 * DAY), occurrences: 4, resolvedAt: new Date() },
      { userId: user.id, alertType: 'device-offline', type: 'device-offline', at: new Date(now - 9 * DAY), occurrences: 1, resolvedAt: new Date() }
    ])
    const types = (await call(admin, 'GET', '/admin/alerts/types')).json()
    assert.deepEqual(types.find((t) => t.key === 'device-offline').counts, { last24h: 1, last7d: 5, open: 1 })
  })
})

describe('admin settings', () => {
  test('email switch reaches the user catalog; retention is validated', async () => {
    let res = (await call(admin, 'GET', '/admin/alerts/settings')).json()
    assert.equal(res.emailEnabled, false)
    assert.equal(res.retentionDays, 90)

    res = await call(admin, 'PATCH', '/admin/alerts/settings', { emailEnabled: true, retentionDays: 60, infoRetentionDays: 14 })
    assert.equal(res.statusCode, 200, res.body)
    assert.equal(res.json().retentionDays, 60)
    assert.equal((await call(user, 'GET', '/alerts/catalog')).json().emailAvailable, true)

    assert.equal((await call(admin, 'PATCH', '/admin/alerts/settings', { retentionDays: 2 })).statusCode, 400)
    assert.equal((await call(admin, 'PATCH', '/admin/alerts/settings', { emailEnabled: 'on' })).statusCode, 400)

    await call(admin, 'PATCH', '/admin/alerts/settings', { emailEnabled: false })
  })
})

describe('retention', () => {
  test('purges old events and long-closed problems, never open ones', async () => {
    await call(admin, 'PATCH', '/admin/alerts/settings', { retentionDays: 30, infoRetentionDays: 7 })
    const now = new Date()
    const ago = (days) => new Date(now.getTime() - days * DAY)
    await db.collection('alerts').insertMany([
      { userId: user.id, kind: 'event', title: 'old event', at: ago(8), resolvedAt: ago(8) },
      { userId: user.id, kind: 'event', title: 'new event', at: ago(2), resolvedAt: ago(2) },
      { userId: user.id, kind: 'condition', title: 'long closed', at: ago(60), resolvedAt: ago(31) },
      { userId: user.id, kind: 'condition', title: 'recently closed', at: ago(60), resolvedAt: ago(3) },
      { userId: user.id, kind: 'incident', title: 'old but open', at: ago(200), resolvedAt: null },
      { userId: user.id, title: 'legacy closed', at: ago(90), resolvedAt: ago(40) }
    ])
    const purged = await app.alertService.purgeExpiredAlerts(now)
    assert.deepEqual(purged, { events: 1, problems: 2 })
    const left = (await db.collection('alerts').find({}).toArray()).map((a) => a.title).sort()
    assert.deepEqual(left, ['new event', 'old but open', 'recently closed'])
  })
})

describe('admin list', () => {
  test('filters by user and shows the owner', async () => {
    const other = await createUser('f5-other@example.com')
    await db.collection('alerts').insertMany([
      { userId: user.id, title: 'Mine', severity: 'warning', kind: 'incident', at: new Date(), resolvedAt: null },
      { userId: other.id, title: 'Theirs', severity: 'warning', kind: 'incident', at: new Date(), resolvedAt: null }
    ])
    const res = (await call(admin, 'GET', `/alerts?state=open&userId=${user.id}`)).json()
    assert.deepEqual(res.alerts.map((a) => a.title), ['Mine'])
    assert.equal(res.alerts[0].user.email, 'f5-user@example.com')

    // A user cannot use userId to look at someone else.
    const mine = (await call(other, 'GET', `/alerts?state=open&userId=${user.id}`)).json()
    assert.deepEqual(mine.alerts.map((a) => a.title), ['Theirs'])
    assert.equal(mine.alerts[0].user, undefined)
  })
})

describe('legacy rule fields', () => {
  test('migration v3 moves systemManaged and notifyEmail to origin and channels, and is idempotent', async () => {
    await db.collection('alert_rules').insertMany([
      { userId: user.id, deviceId: user.id, metric: 'temperature', condition: 'outside_range', systemManaged: true, notifyEmail: true },
      { userId: user.id, deviceId: user.id, metric: 'humidity', condition: 'above', systemManaged: false, notifyEmail: false, channels: { bell: true } }
    ])
    await migrateAlertsV3(db, noopLog)
    const second = await migrateAlertsV3(db, noopLog)
    assert.deepEqual(second, { origin: 0, email: 0, unset: 0, index: false })

    const rules = await db.collection('alert_rules').find({}).sort({ metric: 1 }).toArray()
    assert.equal(rules[0].metric, 'humidity')
    assert.equal(rules[0].origin, 'user')
    assert.equal(rules[0].channels.email, false)
    assert.equal(rules[1].origin, 'biosystem-target')
    assert.equal(rules[1].channels.email, true)
    for (const rule of rules) {
      assert.equal(rule.systemManaged, undefined)
      assert.equal(rule.notifyEmail, undefined)
    }

    const indexes = await db.collection('alert_rules').indexes()
    assert.ok(indexes.some((i) => i.name === 'managed_target_rule_unique'))
    assert.ok(!indexes.some((i) => i.name === 'userId_1_deviceId_1_metric_1_condition_1_systemManaged_1'))
  })

  test('new rules are written without the legacy fields', async () => {
    const { insertedId: deviceId } = await db.collection('devices').insertOne({ owner_id: user.id, label: 'Probe' })
    const res = await call(user, 'POST', '/alerts/rules', {
      deviceId: String(deviceId), metric: 'temperature', condition: 'above', threshold: 30, severity: 'warning', notifyEmail: true
    })
    assert.equal(res.statusCode, 201, res.body)
    const stored = await db.collection('alert_rules').findOne({ deviceId })
    assert.equal(stored.systemManaged, undefined)
    assert.equal(stored.notifyEmail, undefined)
    assert.equal(stored.channels.email, true)

    await app.alertService.upsertManagedTargetRulesForDevice(deviceId, user.id, [{ metric: 'humidity', min: 40, max: 80 }])
    const managed = await db.collection('alert_rules').findOne({ deviceId, metric: 'humidity' })
    assert.equal(managed.origin, 'biosystem-target')
    assert.equal(managed.systemManaged, undefined)
    assert.equal(managed.notifyEmail, undefined)
  })
})
