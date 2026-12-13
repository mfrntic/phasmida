'use strict'

const { test, describe, before, after, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const bcrypt = require('bcryptjs')
const { MongoMemoryServer } = require('mongodb-memory-server')
const { ObjectId } = require('mongodb')

let mongod
let app

before(async () => {
  mongod = await MongoMemoryServer.create()

  process.env.PORT = '3009'
  process.env.NODE_ENV = 'test'
  process.env.MONGO_URI = mongod.getUri()
  process.env.MONGO_DB = 'phasmida_alerts_test'
  process.env.SERVICE_NAME = 'phasmida-api'
  process.env.VERSION = '0.1.0'
  process.env.JWT_SECRET = 'test-super-secret-jwt-key-alerts'
  process.env.MQTT_BACKEND_PASSWORD = 'test-mqtt-backend-password-a'
  process.env.MQTT_BROKER_URL = 'mqtt://127.0.0.1:11884'
  process.env.JWT_EXPIRES_IN = '1h'
  process.env.EMAIL_VERIFICATION_TOKEN_TTL_MINUTES = '60'
  process.env.AUTH_EXPOSE_VERIFICATION_TOKEN = 'true'
  process.env.AUTH_LOGIN_RATE_LIMIT_MAX = '200'
  process.env.AUTH_VERIFY_EMAIL_RATE_LIMIT_MAX = '200'
  process.env.AZURE_STORAGE_CONNECTION_STRING = 'UseDevelopmentStorage=true'

  const buildApp = require('../src/app')
  app = await buildApp({ logger: false })
})

after(async () => {
  if (app) await app.close()
  if (mongod) await mongod.stop()
})

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function createVerifiedUser (email, role = 'user', subscriptionTier = 'free') {
  const passwordHash = await bcrypt.hash('TestPass!1', 12)
  const result = await app.mongo.db.collection('users').insertOne({
    email,
    password_hash: passwordHash,
    role,
    subscriptionTier,
    email_verified: true,
    email_verified_at: new Date(),
    created_at: new Date(),
    updated_at: new Date()
  })
  return result.insertedId
}

async function loginAs (email) {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email, password: 'TestPass!1' }
  })
  assert.equal(response.statusCode, 200, `Login failed for ${email}`)
  return response.json().access_token
}

async function issueDevice (adminToken) {
  const response = await app.inject({
    method: 'POST',
    url: '/admin/devices',
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { device_type: 'GAD-CLIMATE-01', key_type: 'bundled' }
  })
  assert.equal(response.statusCode, 201, 'Device creation failed')
  return response.json()
}

async function claimDevice (userToken, pairingCode) {
  const response = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: pairingCode }
  })
  assert.equal(response.statusCode, 200, 'Device claim failed')
  return response.json()
}

async function waitFor (lookup, message) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const value = await lookup()
    if (value) return value
    await new Promise(resolve => setTimeout(resolve, 10))
  }

  assert.fail(message)
}

// ─── Alert Rule CRUD ──────────────────────────────────────────────────────────

describe('Alert Rules CRUD', () => {
  let userToken
  let userId
  let deviceId

  before(async () => {
    userId = await createVerifiedUser('rules-user@example.com')
    const adminId = await createVerifiedUser('rules-admin@example.com', 'admin')
    const adminToken = await loginAs('rules-admin@example.com')
    userToken = await loginAs('rules-user@example.com')

    const device = await issueDevice(adminToken)
    const claimed = await claimDevice(userToken, device.pairing_code)
    deviceId = claimed.id
  })

  test('POST /alerts/rules creates a rule', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/alerts/rules',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        deviceId,
        metric: 'temperature',
        condition: 'above',
        threshold: 28,
        severity: 'warning'
      }
    })
    assert.equal(res.statusCode, 201)
    const body = res.json()
    assert.equal(body.metric, 'temperature')
    assert.equal(body.condition, 'above')
    assert.equal(body.threshold, 28)
    assert.equal(body.severity, 'warning')
    assert.equal(body.cooldownMs, 900000)
    assert.equal(body.channels.email, false)
    assert.equal(body.enabled, true)
  })

  test('POST /alerts/rules normalizes metric casing and spacing', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/alerts/rules',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        deviceId,
        metric: ' Temperature ',
        condition: 'above',
        threshold: 28,
        severity: 'warning'
      }
    })

    assert.equal(res.statusCode, 201)
    assert.equal(res.json().metric, 'temperature')
    assert.equal(res.json().origin, 'user')
  })

  test('POST /alerts/rules returns 400 for outside_range with scalar threshold', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/alerts/rules',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        deviceId,
        metric: 'temperature',
        condition: 'outside_range',
        threshold: 25,
        severity: 'warning'
      }
    })
    assert.equal(res.statusCode, 400)
    assert.equal(res.json().error.code, 'INVALID_THRESHOLD')
  })

  test('POST /alerts/rules returns 400 for missing metric', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/alerts/rules',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        deviceId,
        condition: 'above',
        threshold: 28,
        severity: 'warning'
      }
    })
    assert.equal(res.statusCode, 400)
  })

  test('GET /alerts/rules returns rules for user', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/alerts/rules',
      headers: { authorization: `Bearer ${userToken}` }
    })
    assert.equal(res.statusCode, 200)
    const body = res.json()
    assert.ok(Array.isArray(body))
    assert.ok(body.length >= 1)
  })

  test('PATCH /alerts/rules/:id updates rule', async () => {
    const createRes = await app.inject({
      method: 'POST',
      url: '/alerts/rules',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        deviceId,
        metric: 'humidity',
        condition: 'below',
        threshold: 30,
        severity: 'warning'
      }
    })
    const rule = createRes.json()

    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/alerts/rules/${rule._id}`,
      headers: { authorization: `Bearer ${userToken}` },
      payload: { enabled: false }
    })
    assert.equal(patchRes.statusCode, 200)
    assert.equal(patchRes.json().enabled, false)
  })

  test('DELETE /alerts/rules/:id removes rule', async () => {
    const createRes = await app.inject({
      method: 'POST',
      url: '/alerts/rules',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        deviceId,
        metric: 'co2eq',
        condition: 'above',
        threshold: 1000,
        severity: 'warning'
      }
    })
    const rule = createRes.json()

    const delRes = await app.inject({
      method: 'DELETE',
      url: `/alerts/rules/${rule._id}`,
      headers: { authorization: `Bearer ${userToken}` }
    })
    assert.equal(delRes.statusCode, 204)

    const getRes = await app.inject({
      method: 'GET',
      url: '/alerts/rules',
      headers: { authorization: `Bearer ${userToken}` }
    })
    const rules = getRes.json()
    assert.ok(!rules.some(r => r._id === rule._id))
  })

  test('DELETE /alerts/rules/:id returns 404 for other user rule', async () => {
    const other = await createVerifiedUser('rules-other@example.com')
    const otherToken = await loginAs('rules-other@example.com')

    const adminToken2 = await loginAs('rules-admin@example.com')
    const device2 = await issueDevice(adminToken2)
    await claimDevice(otherToken, device2.pairing_code)

    const createRes = await app.inject({
      method: 'POST',
      url: '/alerts/rules',
      headers: { authorization: `Bearer ${otherToken}` },
      payload: {
        deviceId: device2.id,
        metric: 'temperature',
        condition: 'above',
        threshold: 30,
        severity: 'warning'
      }
    })
    const rule = createRes.json()

    const delRes = await app.inject({
      method: 'DELETE',
      url: `/alerts/rules/${rule._id}`,
      headers: { authorization: `Bearer ${userToken}` }
    })
    assert.equal(delRes.statusCode, 404)
  })
})

// ─── Alert lifecycle ──────────────────────────────────────────────────────────

describe('Alert lifecycle', () => {
  let userToken
  let userId
  let deviceId
  let alertId

  before(async () => {
    userId = await createVerifiedUser('lifecycle-user@example.com')
    const adminToken = await loginAs('rules-admin@example.com')
    userToken = await loginAs('lifecycle-user@example.com')
    const device = await issueDevice(adminToken)
    const claimed = await claimDevice(userToken, device.pairing_code)
    deviceId = claimed.id
  })

  async function insertAlert (overrides = {}) {
    const doc = {
      userId: new ObjectId(userId),
      deviceId: new ObjectId(deviceId),
      ruleId: null,
      source: 'backend',
      severity: 'warning',
      type: 'threshold-violation',
      title: 'temperature threshold violated',
      detail: 'temperature value 30 violates rule condition above',
      metric: 'temperature',
      value: 30,
      at: new Date(),
      resolvedAt: null,
      acknowledgedAt: null,
      snoozedUntil: null,
      emailSent: false,
      ...overrides
    }
    const result = await app.mongo.db.collection('alerts').insertOne(doc)
    return result.insertedId.toString()
  }

  test('GET /alerts returns only user alerts', async () => {
    await insertAlert()
    const res = await app.inject({
      method: 'GET',
      url: '/alerts',
      headers: { authorization: `Bearer ${userToken}` }
    })
    assert.equal(res.statusCode, 200)
    const { alerts } = res.json()
    assert.ok(Array.isArray(alerts))
    assert.ok(alerts.length >= 1)
    for (const a of alerts) {
      assert.equal(a.userId.toString(), userId.toString())
    }
  })

  test('PATCH /alerts/:id/acknowledge sets acknowledgedAt', async () => {
    alertId = await insertAlert()
    const res = await app.inject({
      method: 'PATCH',
      url: `/alerts/${alertId}/acknowledge`,
      headers: { authorization: `Bearer ${userToken}` }
    })
    assert.equal(res.statusCode, 200)
    assert.ok(res.json().acknowledgedAt)
  })

  test('PATCH /alerts/:id/snooze sets snoozedUntil', async () => {
    const id = await insertAlert()
    const res = await app.inject({
      method: 'PATCH',
      url: `/alerts/${id}/snooze`,
      headers: { authorization: `Bearer ${userToken}` },
      payload: { durationMs: 3600000 }
    })
    assert.equal(res.statusCode, 200)
    assert.ok(res.json().snoozedUntil)
  })

  test('PATCH /alerts/:id/snooze returns 400 for invalid durationMs', async () => {
    const id = await insertAlert()
    const res = await app.inject({
      method: 'PATCH',
      url: `/alerts/${id}/snooze`,
      headers: { authorization: `Bearer ${userToken}` },
      payload: { durationMs: -1 }
    })
    assert.equal(res.statusCode, 400)
  })

  test('DELETE /alerts/:id removes the alert', async () => {
    const id = await insertAlert()
    const res = await app.inject({
      method: 'DELETE',
      url: `/alerts/${id}`,
      headers: { authorization: `Bearer ${userToken}` }
    })
    assert.equal(res.statusCode, 204)
  })

  test('PATCH /alerts/:id/acknowledge returns 404 for other user alert', async () => {
    const otherId = await createVerifiedUser('lifecycle-other2@example.com')
    const otherToken = await loginAs('lifecycle-other2@example.com')

    const id = await insertAlert({ userId: otherId })
    const res = await app.inject({
      method: 'PATCH',
      url: `/alerts/${id}/acknowledge`,
      headers: { authorization: `Bearer ${userToken}` }
    })
    assert.equal(res.statusCode, 404)
  })

  test('GET /alerts?resolved=false returns only unresolved', async () => {
    await insertAlert({ resolvedAt: null })
    await insertAlert({ resolvedAt: new Date() })

    const res = await app.inject({
      method: 'GET',
      url: '/alerts?resolved=false',
      headers: { authorization: `Bearer ${userToken}` }
    })
    assert.equal(res.statusCode, 200)
    const { alerts } = res.json()
    for (const a of alerts) {
      assert.equal(a.resolvedAt, null)
    }
  })

  test('GET /alerts?resolved=false auto-resolves stale device-offline alert when device is online', async () => {
    const devicesCol = app.mongo.db.collection('devices')
    const alertsCol = app.mongo.db.collection('alerts')
    const deviceObjectId = new ObjectId(deviceId)
    const userObjectId = new ObjectId(userId)

    await devicesCol.updateOne(
      { _id: deviceObjectId },
      {
        $set: {
          last_seen_at: new Date(),
          'capabilities.camera.status': 'online'
        }
      }
    )

    const inserted = await alertsCol.insertOne({
      userId: userObjectId,
      deviceId: deviceObjectId,
      ruleId: null,
      source: 'backend',
      severity: 'critical',
      type: 'device-offline',
      title: 'Device went offline unexpectedly',
      detail: 'Device disconnected with reason: unexpected',
      metric: null,
      value: null,
      at: new Date(),
      resolvedAt: null,
      acknowledgedAt: null,
      snoozedUntil: null,
      emailSent: false
    })

    const res = await app.inject({
      method: 'GET',
      url: '/alerts?resolved=false',
      headers: { authorization: `Bearer ${userToken}` }
    })

    assert.equal(res.statusCode, 200)
    const { alerts } = res.json()
    assert.equal(alerts.some(a => String(a._id) === String(inserted.insertedId)), false)

    const updated = await alertsCol.findOne({ _id: inserted.insertedId })
    assert.ok(updated?.resolvedAt)
  })

  test('GET /alerts?biosystemId returns only alerts for devices in that biosystem', async () => {
    const adminToken = await loginAs('rules-admin@example.com')

    const createBiosystemA = await app.inject({
      method: 'POST',
      url: '/biosystem',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        label: 'Alert biosystem A',
        species: 'Test species A'
      }
    })
    assert.equal(createBiosystemA.statusCode, 201)
    const biosystemAId = createBiosystemA.json().id

    const createBiosystemB = await app.inject({
      method: 'POST',
      url: '/biosystem',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        label: 'Alert biosystem B',
        species: 'Test species B'
      }
    })
    assert.equal(createBiosystemB.statusCode, 201)
    const biosystemBId = createBiosystemB.json().id

    const secondDevice = await issueDevice(adminToken)
    const claimedSecondDevice = await claimDevice(userToken, secondDevice.pairing_code)

    const assignPrimary = await app.inject({
      method: 'POST',
      url: `/biosystem/${biosystemAId}/devices`,
      headers: { authorization: `Bearer ${userToken}` },
      payload: { device_id: deviceId }
    })
    assert.equal(assignPrimary.statusCode, 200)

    const assignSecondary = await app.inject({
      method: 'POST',
      url: `/biosystem/${biosystemBId}/devices`,
      headers: { authorization: `Bearer ${userToken}` },
      payload: { device_id: claimedSecondDevice.id }
    })
    assert.equal(assignSecondary.statusCode, 200)

    const alertsCol = app.mongo.db.collection('alerts')
    const alertForA = await alertsCol.insertOne({
      userId: new ObjectId(userId),
      deviceId: new ObjectId(deviceId),
      ruleId: null,
      source: 'backend',
      severity: 'warning',
      type: 'threshold-violation',
      title: 'A alert',
      detail: 'A detail',
      metric: 'temperature',
      value: 31,
      at: new Date(),
      resolvedAt: null,
      acknowledgedAt: null,
      snoozedUntil: null,
      emailSent: false
    })

    await alertsCol.insertOne({
      userId: new ObjectId(userId),
      deviceId: new ObjectId(claimedSecondDevice.id),
      ruleId: null,
      source: 'backend',
      severity: 'warning',
      type: 'threshold-violation',
      title: 'B alert',
      detail: 'B detail',
      metric: 'humidity',
      value: 15,
      at: new Date(),
      resolvedAt: null,
      acknowledgedAt: null,
      snoozedUntil: null,
      emailSent: false
    })

    const response = await app.inject({
      method: 'GET',
      url: `/alerts?resolved=false&biosystemId=${biosystemAId}`,
      headers: { authorization: `Bearer ${userToken}` }
    })

    assert.equal(response.statusCode, 200)
    const body = response.json()
    assert.ok(Array.isArray(body.alerts))
    assert.ok(body.alerts.some((alert) => String(alert._id) === String(alertForA.insertedId)))
    assert.ok(body.alerts.every((alert) => String(alert.deviceId) === String(deviceId)))
  })
})

// ─── AlertService unit-style via direct DB ─────────────────────────────────────

describe('AlertService threshold evaluation', () => {
  let AlertService
  let db
  let deviceId
  let userId
  let noopLog

  before(async () => {
    AlertService = require('../src/services/alert-service')
    db = app.mongo.db
    deviceId = new ObjectId()
    userId = new ObjectId()
    noopLog = { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} }
  })

  test('evaluateTelemetry creates threshold-violation alert', async () => {
    const svc = new AlertService(db, noopLog, {})
    const ruleId = (await db.collection('alert_rules').insertOne({
      userId,
      deviceId,
      metric: 'temperature',
      condition: 'above',
      threshold: 28,
      severity: 'warning',
      cooldownMs: 900000,
      channels: { bell: true, email: false },
      enabled: true,
      createdAt: new Date(),
      updatedAt: new Date()
    })).insertedId

    await svc.evaluateTelemetry(deviceId, userId, { temperature: 30 })

    const alert = await db.collection('alerts').findOne({ deviceId, ruleId, type: 'threshold-violation' })
    assert.ok(alert, 'alert should be created')
    assert.equal(alert.value, 30)
    assert.equal(alert.source, 'backend')
    assert.equal(alert.resolvedAt, null)
  })

  test('evaluateTelemetry skips when cooldown active', async () => {
    const svc = new AlertService(db, noopLog, {})
    const deviceId2 = new ObjectId()
    const userId2 = new ObjectId()

    const ruleId = (await db.collection('alert_rules').insertOne({
      userId: userId2,
      deviceId: deviceId2,
      metric: 'humidity',
      condition: 'below',
      threshold: 30,
      severity: 'warning',
      cooldownMs: 900000,
      channels: { bell: true, email: false },
      enabled: true,
      createdAt: new Date(),
      updatedAt: new Date()
    })).insertedId

    // First violation
    await svc.evaluateTelemetry(deviceId2, userId2, { humidity: 20 })
    // Second violation within cooldown
    await svc.evaluateTelemetry(deviceId2, userId2, { humidity: 20 })

    const count = await db.collection('alerts').countDocuments({ deviceId: deviceId2, ruleId, type: 'threshold-violation' })
    assert.equal(count, 1, 'only one alert should be created during cooldown')
  })

  test('evaluateTelemetry auto-resolves when metric returns to range', async () => {
    const svc = new AlertService(db, noopLog, {})
    const deviceId3 = new ObjectId()
    const userId3 = new ObjectId()

    const ruleId = (await db.collection('alert_rules').insertOne({
      userId: userId3,
      deviceId: deviceId3,
      metric: 'temperature',
      condition: 'above',
      threshold: 28,
      severity: 'warning',
      cooldownMs: 0,
      channels: { bell: true, email: false },
      enabled: true,
      createdAt: new Date(),
      updatedAt: new Date()
    })).insertedId

    await svc.evaluateTelemetry(deviceId3, userId3, { temperature: 30 })
    // Now back in range
    await svc.evaluateTelemetry(deviceId3, userId3, { temperature: 25 })

    const alert = await db.collection('alerts').findOne({ deviceId: deviceId3, ruleId })
    assert.ok(alert.resolvedAt, 'alert should be auto-resolved')
  })

  test('createDeviceOfflineAlert creates device-offline alert', async () => {
    const svc = new AlertService(db, noopLog, {})
    const dId = new ObjectId()
    const uId = new ObjectId()

    await svc.createDeviceOfflineAlert(dId, uId)

    const alert = await db.collection('alerts').findOne({ deviceId: dId, type: 'device-offline' })
    assert.ok(alert)
    assert.equal(alert.severity, 'critical')
    assert.equal(alert.source, 'backend')
    assert.equal(alert.resolvedAt, null)
  })

  test('resolveDeviceOfflineAlert resolves device-offline alert', async () => {
    const svc = new AlertService(db, noopLog, {})
    const dId = new ObjectId()
    const uId = new ObjectId()

    await svc.createDeviceOfflineAlert(dId, uId)
    await svc.resolveDeviceOfflineAlert(dId)

    const alert = await db.collection('alerts').findOne({ deviceId: dId, type: 'device-offline' })
    assert.ok(alert.resolvedAt)
  })

  test('createDeviceEventAlert creates device event alert', async () => {
    const svc = new AlertService(db, noopLog, {})
    const dId = new ObjectId()
    const uId = new ObjectId()

    await svc.createDeviceEventAlert(dId, uId, { type: 'sensor-error', severity: 'warning', message: 'Sensor failed' })

    const alert = await db.collection('alerts').findOne({ deviceId: dId, type: 'sensor-error' })
    assert.ok(alert)
    assert.equal(alert.source, 'device')
    assert.equal(alert.severity, 'warning')
  })
})

// ─── Email tier gate ─────────────────────────────────────────────────────────

describe('Email tier gating', () => {
  let AlertService
  let db
  let noopLog

  before(async () => {
    AlertService = require('../src/services/alert-service')
    db = app.mongo.db
    noopLog = { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} }
  })

  test('no alert email is sent while email is off, even if the rule asks for it', async () => {
    const deviceId = new ObjectId()
    const userId = (await db.collection('users').insertOne({
      email: 'free-tier@example.com',
      subscriptionTier: 'free',
      created_at: new Date()
    })).insertedId

    const svc = new AlertService(db, noopLog, { SMTP_HOST: '', EMAIL_FROM: 'alerts@example.com' })
    const sent = []
    svc._transporter = { sendMail: async (message) => { sent.push(message) } }

    const ruleId = (await db.collection('alert_rules').insertOne({
      userId,
      deviceId,
      metric: 'temperature',
      condition: 'above',
      threshold: 20,
      severity: 'warning',
      cooldownMs: 0,
      channels: { bell: true, email: true },
      enabled: true,
      createdAt: new Date(),
      updatedAt: new Date()
    })).insertedId

    await svc.evaluateTelemetry(deviceId, userId, { temperature: 25 })

    const alert = await db.collection('alerts').findOne({ deviceId, ruleId })
    assert.ok(alert)
    assert.equal(alert.emailSent, false, 'alert emails are disabled')
    assert.equal(sent.length, 0)
  })

  test('a flapping probe produces one disconnect alert with a count, no connect alerts', async () => {
    const deviceId = new ObjectId()
    const userId = new ObjectId()
    const svc = new AlertService(db, noopLog, { SMTP_HOST: '', EMAIL_FROM: '' })
    const down = { type: 'probe-disconnected', severity: 'info', message: 'Sensor probe disconnected', details: { probe: 'SOIL' } }
    const up = { type: 'probe-connected', severity: 'info', message: 'Sensor probe connected', details: { probe: 'SOIL' } }

    for (let i = 0; i < 5; i++) {
      await svc.createDeviceEventAlert(deviceId, userId, down)
      await svc.createDeviceEventAlert(deviceId, userId, up)
    }
    await svc.createDeviceEventAlert(deviceId, userId, down)

    const all = await db.collection('alerts').find({ deviceId }).toArray()
    assert.equal(all.length, 1, 'one alert for the probe')
    assert.equal(all[0].type, 'probe-disconnected')
    assert.equal(all[0].occurrences, 6)
    assert.equal(all[0].resolvedAt, null, 'last event was a disconnect, so it is open')

    await svc.createDeviceEventAlert(deviceId, userId, up)
    const afterUp = await db.collection('alerts').findOne({ deviceId })
    assert.ok(afterUp.resolvedAt, 'reconnect resolves it')
  })

  test('dismissing a probe alert mutes that probe', async () => {
    const deviceId = new ObjectId()
    const userId = new ObjectId()
    const svc = new AlertService(db, noopLog, { SMTP_HOST: '', EMAIL_FROM: '' })
    const down = { type: 'probe-disconnected', severity: 'info', message: 'Sensor probe disconnected', details: { probe: 'SOIL' } }

    await svc.createDeviceEventAlert(deviceId, userId, down)
    const alert = await db.collection('alerts').findOne({ deviceId })
    await db.collection('alerts').deleteOne({ _id: alert._id })
    await svc.muteProbeAlerts(alert)

    await svc.createDeviceEventAlert(deviceId, userId, down)
    assert.equal(await db.collection('alerts').countDocuments({ deviceId }), 0)

    // Another probe on the same device still alerts.
    await svc.createDeviceEventAlert(deviceId, userId, { ...down, details: { probe: 'ENV PRO' } })
    assert.equal(await db.collection('alerts').countDocuments({ deviceId }), 1)
  })
})

describe('HTTP telemetry alert parity', () => {
  let adminToken
  let userToken
  let device
  let biosystemId
  let deviceApiKey

  before(async () => {
    await createVerifiedUser('http-telemetry-admin@example.com', 'admin')
    await createVerifiedUser('http-telemetry-user@example.com')

    adminToken = await loginAs('http-telemetry-admin@example.com')
    userToken = await loginAs('http-telemetry-user@example.com')

    device = await issueDevice(adminToken)

    const claim = await claimDevice(userToken, device.pairing_code)
    const claimedDevice = await app.mongo.db.collection('devices').findOne({ _id: new ObjectId(claim.id) })
    const keyRow = await app.mongo.db.collection('api_keys').findOne({ bound_device_id: claimedDevice._id })
    deviceApiKey = keyRow?.api_key || claimedDevice.api_key

    const biosystem = await app.inject({
      method: 'POST',
      url: '/biosystem',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        label: 'HTTP Sync System',
        targets: [
          { metric: 'Humidity', min: 60, max: 75, precision: 3 }
        ]
      }
    })
    assert.equal(biosystem.statusCode, 201)
    biosystemId = biosystem.json().id

    const assign = await app.inject({
      method: 'POST',
      url: `/biosystem/${biosystemId}/devices`,
      headers: { authorization: `Bearer ${userToken}` },
      payload: { device_id: device.id }
    })
    assert.equal(assign.statusCode, 200)
  })

  test('POST /telemetry creates and resolves alert from managed humidity target', async () => {
    const highRes = await app.inject({
      method: 'POST',
      url: '/telemetry',
      headers: { authorization: `Bearer ${deviceApiKey}` },
      payload: {
        apiVersion: 1,
        macaddress: 'AA:BB:CC:DD:EE:FF',
        sensorType: 'ENV',
        timestampMs: Date.now(),
        measurements: [
          { metric: 'humidity', value: 80, unit: '%' }
        ]
      }
    })
    assert.equal(highRes.statusCode, 201)

    const deviceDoc = await app.mongo.db.collection('devices').findOne({ _id: new ObjectId(device.id) })
    const managedRule = await app.mongo.db.collection('alert_rules').findOne({
      deviceId: deviceDoc._id,
      metric: 'humidity',
      origin: 'biosystem-target'
    })
    assert.ok(managedRule)

    const createdAlert = await waitFor(
      () => app.mongo.db.collection('alerts').findOne({ ruleId: managedRule._id, resolvedAt: null }),
      'expected unresolved alert for HTTP telemetry violation'
    )
    assert.equal(createdAlert.type, 'threshold-violation')

    const inRangeRes = await app.inject({
      method: 'POST',
      url: '/telemetry',
      headers: { authorization: `Bearer ${deviceApiKey}` },
      payload: {
        apiVersion: 1,
        macaddress: 'AA:BB:CC:DD:EE:FF',
        sensorType: 'ENV',
        timestampMs: Date.now() + 1000,
        measurements: [
          { metric: 'humidity', value: 70, unit: '%' }
        ]
      }
    })
    assert.equal(inRangeRes.statusCode, 201)

    const resolvedAlert = await waitFor(
      async () => {
        const alert = await app.mongo.db.collection('alerts').findOne({ _id: createdAlert._id })
        return alert && alert.resolvedAt ? alert : null
      },
      'expected HTTP telemetry recovery to resolve alert'
    )
    assert.ok(resolvedAlert.resolvedAt)
  })

  test('managed rules evaluate normalized telemetry metric names', async () => {
    await app.mongo.db.collection('alerts').deleteMany({})

    const res = await app.inject({
      method: 'POST',
      url: '/telemetry',
      headers: { authorization: `Bearer ${deviceApiKey}` },
      payload: {
        apiVersion: 1,
        macaddress: 'AA:BB:CC:DD:EE:FF',
        sensorType: 'ENV',
        timestampMs: Date.now() + 2000,
        measurements: [
          { metric: ' Humidity ', value: 80, unit: '%' }
        ]
      }
    })
    assert.equal(res.statusCode, 201)

    const createdAlert = await waitFor(
      () => app.mongo.db.collection('alerts').findOne({ metric: 'humidity', resolvedAt: null }),
      'expected normalized telemetry metric to trigger managed alert'
    )
    assert.ok(createdAlert)
  })

  test('managed rules format alert detail using biosystem target precision', async () => {
    await app.mongo.db.collection('alerts').deleteMany({})

    const res = await app.inject({
      method: 'POST',
      url: '/telemetry',
      headers: { authorization: `Bearer ${deviceApiKey}` },
      payload: {
        apiVersion: 1,
        macaddress: 'AA:BB:CC:DD:EE:FF',
        sensorType: 'ENV',
        timestampMs: Date.now() + 3000,
        measurements: [
          { metric: 'humidity', value: 80.12345, unit: '%' }
        ]
      }
    })
    assert.equal(res.statusCode, 201)

    const createdAlert = await waitFor(
      () => app.mongo.db.collection('alerts').findOne({ metric: 'humidity', resolvedAt: null }),
      'expected managed alert with formatted value detail'
    )
    assert.equal(createdAlert.value, 80.12345)
    assert.match(createdAlert.detail, /humidity value 80\.123 violates rule condition outside_range/)
  })
})
