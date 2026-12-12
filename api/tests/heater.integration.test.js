'use strict'

const { test, describe, before, after } = require('node:test')
const assert = require('node:assert/strict')
const bcrypt = require('bcryptjs')
const { MongoMemoryServer } = require('mongodb-memory-server')
const { ObjectId } = require('mongodb')
const MqttIngestionService = require('../src/services/mqtt-ingestion-service')

let mongod
let app
let service
const alertCalls = []

before(async () => {
  mongod = await MongoMemoryServer.create()

  process.env.PORT = '3001'
  process.env.NODE_ENV = 'test'
  process.env.MONGO_URI = mongod.getUri()
  process.env.MONGO_DB = 'phasmida_heater_test'
  process.env.SERVICE_NAME = 'phasmida-api'
  process.env.VERSION = '0.1.0'
  process.env.JWT_SECRET = 'test-super-secret-jwt-key-heater'
  process.env.MQTT_BACKEND_PASSWORD = 'test-mqtt-backend-password-heater'
  process.env.MQTT_BROKER_URL = 'mqtt://127.0.0.1:11883'
  process.env.JWT_EXPIRES_IN = '1h'
  process.env.EMAIL_VERIFICATION_TOKEN_TTL_MINUTES = '60'
  process.env.AUTH_EXPOSE_VERIFICATION_TOKEN = 'true'
  process.env.AUTH_LOGIN_RATE_LIMIT_MAX = '200'
  process.env.AUTH_VERIFY_EMAIL_RATE_LIMIT_MAX = '200'
  process.env.AZURE_STORAGE_CONNECTION_STRING = 'UseDevelopmentStorage=true'

  const buildApp = require('../src/app')
  app = await buildApp({ logger: false })

  const noopLog = { debug () {}, info () {}, warn () {}, error () {} }
  const fakeAlertService = {
    createDeviceEventAlert: async (deviceId, userId, evt) => { alertCalls.push(evt) },
    resolveDeviceOfflineAlert: async () => {},
    createDeviceOfflineAlert: async () => {},
    evaluateTelemetry: async () => {}
  }
  service = new MqttIngestionService(app.mongo.db, noopLog, fakeAlertService)
})

after(async () => {
  if (service) service.stop()
  if (app) await app.close()
  if (mongod) await mongod.stop()
})

// ─── Helpers ─────────────────────────────────────────────────────────────────

let seq = 0

async function createVerifiedUser (email, role = 'user') {
  const passwordHash = await bcrypt.hash('TestPass!1', 4)
  const result = await app.mongo.db.collection('users').insertOne({
    email,
    password_hash: passwordHash,
    role,
    email_verified: true,
    email_verified_at: new Date(),
    created_at: new Date(),
    updated_at: new Date()
  })
  return result.insertedId
}

async function loginAs (email) {
  const response = await app.inject({ method: 'POST', url: '/auth/login', payload: { email, password: 'TestPass!1' } })
  assert.equal(response.statusCode, 200, `Login failed for ${email}`)
  return response.json().access_token
}

/** Creates an owned, MAC-bound device and returns { id, token, doc }. */
async function setupOwnedDevice ({ status = null } = {}) {
  seq += 1
  const adminEmail = `admin-heater-${seq}@example.com`
  const userEmail = `user-heater-${seq}@example.com`
  await createVerifiedUser(adminEmail, 'admin')
  await createVerifiedUser(userEmail, 'user')
  const adminToken = await loginAs(adminEmail)
  const token = await loginAs(userEmail)

  const issued = await app.inject({
    method: 'POST',
    url: '/admin/devices',
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { device_type: 'GAD-CLIMATE-01', key_type: 'bundled' }
  })
  assert.equal(issued.statusCode, 201)
  const device = issued.json()

  const claim = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${token}` },
    payload: { pairing_code: device.pairing_code }
  })
  assert.equal(claim.statusCode, 200)

  const mac = `AA:BB:CC:EE:${String(seq).padStart(2, '0')}:01`
  await app.mongo.db.collection('devices').updateOne(
    { _id: new ObjectId(device.id) },
    { $set: { mac_address: mac, bound_at: new Date() } }
  )

  if (status) {
    await app.mongo.db.collection('device_status').updateOne(
      { device_id: new ObjectId(device.id) },
      { $set: { device_id: new ObjectId(device.id), updated_at: new Date(), last_seen_at: new Date(), ...status } },
      { upsert: true }
    )
  }

  const doc = await app.mongo.db.collection('devices').findOne({ _id: new ObjectId(device.id) })
  return { id: device.id, token, doc }
}

function envelope (params, extra = {}) {
  return {
    cmdId: `cmd-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    issuedAt: Date.now(),
    ttlMs: 30000,
    params,
    ...extra
  }
}

const REPORTED_HEATER = {
  mode: 'off', onBelowC: 20, offAboveC: 25, relayOn: false, reason: 'not-evaluated', temperatureC: 21.5, reported_at: new Date()
}

// ─── set-heater route ────────────────────────────────────────────────────────

describe('POST /devices/:id/commands/set-heater', () => {
  test('sends command and logs it for an online device with a relay', async () => {
    const { id, token } = await setupOwnedDevice({ status: { online: true, heater: REPORTED_HEATER } })
    const payload = envelope({ mode: 'auto', onBelowC: 20, offAboveC: 25 })

    const res = await app.inject({
      method: 'POST',
      url: `/devices/${id}/commands/set-heater`,
      headers: { authorization: `Bearer ${token}` },
      payload
    })

    assert.equal(res.statusCode, 202)
    assert.equal(res.json().status, 'sent')
    assert.deepEqual(res.json().params, { mode: 'auto', onBelowC: 20, offAboveC: 25 })

    const log = await app.mongo.db.collection('command_log').findOne({ cmdId: payload.cmdId })
    assert.equal(log.command_type, 'set-heater')
    assert.deepEqual(log.params, { mode: 'auto', onBelowC: 20, offAboveC: 25 })
  })

  test('returns 503 DEVICE_OFFLINE when device is offline', async () => {
    const { id, token } = await setupOwnedDevice({ status: { online: false, heater: REPORTED_HEATER } })
    const res = await app.inject({
      method: 'POST',
      url: `/devices/${id}/commands/set-heater`,
      headers: { authorization: `Bearer ${token}` },
      payload: envelope({ mode: 'auto' })
    })
    assert.equal(res.statusCode, 503)
    assert.equal(res.json().error.code, 'DEVICE_OFFLINE')
  })

  test('returns 409 HEATER_NOT_SUPPORTED when status has no heater', async () => {
    const { id, token } = await setupOwnedDevice({ status: { online: true } })
    const res = await app.inject({
      method: 'POST',
      url: `/devices/${id}/commands/set-heater`,
      headers: { authorization: `Bearer ${token}` },
      payload: envelope({ mode: 'on' })
    })
    assert.equal(res.statusCode, 409)
    assert.equal(res.json().error.code, 'HEATER_NOT_SUPPORTED')
  })

  test('rejects thresholds outside firmware limits', async () => {
    const { id, token } = await setupOwnedDevice({ status: { online: true, heater: REPORTED_HEATER } })
    for (const params of [{ onBelowC: 4.5 }, { offAboveC: 40.5 }]) {
      const res = await app.inject({
        method: 'POST',
        url: `/devices/${id}/commands/set-heater`,
        headers: { authorization: `Bearer ${token}` },
        payload: envelope(params)
      })
      assert.equal(res.statusCode, 400, JSON.stringify(params))
      assert.equal(res.json().error.code, 'HEATER_THRESHOLD_OUT_OF_RANGE')
    }
  })

  test('rejects hysteresis below 0.5 °C, also against the current device value', async () => {
    const { id, token } = await setupOwnedDevice({ status: { online: true, heater: REPORTED_HEATER } })

    const both = await app.inject({
      method: 'POST',
      url: `/devices/${id}/commands/set-heater`,
      headers: { authorization: `Bearer ${token}` },
      payload: envelope({ onBelowC: 22, offAboveC: 22.3 })
    })
    assert.equal(both.statusCode, 400)
    assert.equal(both.json().error.code, 'INVALID_HEATER_HYSTERESIS')

    // device currently has offAboveC 25 → onBelowC 24.8 leaves only 0.2 °C
    const partial = await app.inject({
      method: 'POST',
      url: `/devices/${id}/commands/set-heater`,
      headers: { authorization: `Bearer ${token}` },
      payload: envelope({ onBelowC: 24.8 })
    })
    assert.equal(partial.statusCode, 400)
    assert.equal(partial.json().error.code, 'INVALID_HEATER_HYSTERESIS')
  })

  test('rejects invalid mode and empty params', async () => {
    const { id, token } = await setupOwnedDevice({ status: { online: true, heater: REPORTED_HEATER } })

    const badMode = await app.inject({
      method: 'POST',
      url: `/devices/${id}/commands/set-heater`,
      headers: { authorization: `Bearer ${token}` },
      payload: envelope({ mode: 'boost' })
    })
    assert.equal(badMode.statusCode, 400)

    const empty = await app.inject({
      method: 'POST',
      url: `/devices/${id}/commands/set-heater`,
      headers: { authorization: `Bearer ${token}` },
      payload: envelope({})
    })
    assert.equal(empty.statusCode, 400)
    assert.equal(empty.json().error.code, 'EMPTY_HEATER_PARAMS')
  })

  test('returns 404 for a device owned by someone else', async () => {
    const { id } = await setupOwnedDevice({ status: { online: true, heater: REPORTED_HEATER } })
    const other = await setupOwnedDevice()
    const res = await app.inject({
      method: 'POST',
      url: `/devices/${id}/commands/set-heater`,
      headers: { authorization: `Bearer ${other.token}` },
      payload: envelope({ mode: 'auto' })
    })
    assert.equal(res.statusCode, 404)
  })
})

// ─── set-accessory-port route ────────────────────────────────────────────────

describe('POST /devices/:id/commands/set-accessory-port', () => {
  test('sends command for a CoreS3 that reports accessoryPort', async () => {
    const { id, token } = await setupOwnedDevice({
      status: { online: true, hardware_type: 'core_s3', accessory_port: { pin: 17, use: 'none' } }
    })
    const payload = envelope({ use: 'relay' })
    const res = await app.inject({
      method: 'POST',
      url: `/devices/${id}/commands/set-accessory-port`,
      headers: { authorization: `Bearer ${token}` },
      payload
    })
    assert.equal(res.statusCode, 202)
    assert.deepEqual(res.json().params, { use: 'relay' })
    const log = await app.mongo.db.collection('command_log').findOne({ cmdId: payload.cmdId })
    assert.equal(log.command_type, 'set-accessory-port')
  })

  test('returns 400 for devices without a shared port', async () => {
    const { id, token } = await setupOwnedDevice({ status: { online: true, hardware_type: 'atoms3_lite', heater: REPORTED_HEATER } })
    const res = await app.inject({
      method: 'POST',
      url: `/devices/${id}/commands/set-accessory-port`,
      headers: { authorization: `Bearer ${token}` },
      payload: envelope({ use: 'relay' })
    })
    assert.equal(res.statusCode, 400)
    assert.equal(res.json().error.code, 'ACCESSORY_PORT_NOT_APPLICABLE')
  })

  test('returns 503 when the device is offline', async () => {
    const { id, token } = await setupOwnedDevice({ status: { online: false, accessory_port: { pin: 17, use: 'rgb' } } })
    const res = await app.inject({
      method: 'POST',
      url: `/devices/${id}/commands/set-accessory-port`,
      headers: { authorization: `Bearer ${token}` },
      payload: envelope({ use: 'relay' })
    })
    assert.equal(res.statusCode, 503)
    assert.equal(res.json().error.code, 'DEVICE_OFFLINE')
  })

  test('rejects an unknown use value', async () => {
    const { id, token } = await setupOwnedDevice({ status: { online: true, accessory_port: { pin: 17, use: 'rgb' } } })
    const res = await app.inject({
      method: 'POST',
      url: `/devices/${id}/commands/set-accessory-port`,
      headers: { authorization: `Bearer ${token}` },
      payload: envelope({ use: 'fan' })
    })
    assert.equal(res.statusCode, 400)
  })
})

// ─── Ingestion ───────────────────────────────────────────────────────────────

describe('status ingestion', () => {
  test('persists heater, accessoryPort and hardware type; keeps them on offline status', async () => {
    const { doc } = await setupOwnedDevice()
    await service.handleStatus(doc, JSON.stringify({
      state: 'online',
      deviceType: 'core_s3',
      heater: { mode: 'auto', onBelowC: 20, offAboveC: 25, relayOn: true, reason: 'below-threshold', temperatureC: 19.4 },
      accessoryPort: { pin: 17, use: 'relay' }
    }))

    let status = await app.mongo.db.collection('device_status').findOne({ device_id: doc._id })
    assert.equal(status.hardware_type, 'core_s3')
    assert.equal(status.heater.mode, 'auto')
    assert.equal(status.heater.relayOn, true)
    assert.equal(status.heater.reason, 'below-threshold')
    assert.equal(status.heater.temperatureC, 19.4)
    assert.deepEqual({ pin: status.accessory_port.pin, use: status.accessory_port.use }, { pin: 17, use: 'relay' })

    await service.handleStatus(doc, JSON.stringify({ state: 'offline', reason: 'reconfigure' }))
    status = await app.mongo.db.collection('device_status').findOne({ device_id: doc._id })
    assert.equal(status.online, false)
    assert.equal(status.heater.mode, 'auto', 'heater kept on offline status')
    assert.equal(status.accessory_port.use, 'relay', 'accessory port kept on offline status')
  })

  test('fills an unset device_type from the reported hardware, keeps a typed one', async () => {
    const { doc } = await setupOwnedDevice()
    await app.mongo.db.collection('devices').updateOne({ _id: doc._id }, { $set: { device_type: 'Unknown' } })
    const unset = { ...doc, device_type: 'Unknown' }
    await service.handleStatus(unset, JSON.stringify({ state: 'online', deviceType: 'atoms3_lite' }))
    let row = await app.mongo.db.collection('devices').findOne({ _id: doc._id })
    assert.equal(row.device_type, 'atoms3_lite')

    const typed = await setupOwnedDevice()
    await service.handleStatus(typed.doc, JSON.stringify({ state: 'online', deviceType: 'core_s3' }))
    row = await app.mongo.db.collection('devices').findOne({ _id: typed.doc._id })
    assert.equal(row.device_type, 'GAD-CLIMATE-01', 'a type set by an admin is not overwritten')
  })

  test('clears heater when an online status no longer reports it', async () => {
    const { doc } = await setupOwnedDevice()
    await service.handleStatus(doc, JSON.stringify({
      state: 'online',
      heater: { mode: 'off', onBelowC: 20, offAboveC: 25, relayOn: false, reason: 'not-evaluated', temperatureC: null },
      accessoryPort: { pin: 17, use: 'relay' }
    }))
    await service.handleStatus(doc, JSON.stringify({ state: 'online', accessoryPort: { pin: 17, use: 'rgb' } }))

    const status = await app.mongo.db.collection('device_status').findOne({ device_id: doc._id })
    assert.equal(status.heater, undefined)
    assert.equal(status.accessory_port.use, 'rgb')
  })

  test('ignores garbage heater / accessoryPort payloads', async () => {
    const { doc } = await setupOwnedDevice()
    await service.handleStatus(doc, JSON.stringify({
      state: 'online',
      deviceType: 'toaster',
      heater: { mode: 'turbo', relayOn: 'yes' },
      accessoryPort: { pin: 17, use: 'fan' }
    }))
    const status = await app.mongo.db.collection('device_status').findOne({ device_id: doc._id })
    assert.equal(status.online, true)
    assert.equal(status.heater, undefined)
    assert.equal(status.accessory_port, undefined)
    assert.equal(status.hardware_type, undefined)
  })

  test('GET /devices/:id exposes heater, accessory port and hardware type', async () => {
    const { id, token, doc } = await setupOwnedDevice()
    await service.handleStatus(doc, JSON.stringify({
      state: 'online',
      deviceType: 'core_s3',
      heater: { mode: 'auto', onBelowC: 20, offAboveC: 25, relayOn: false, reason: 'above-threshold', temperatureC: 25.6 },
      accessoryPort: { pin: 17, use: 'relay' }
    }))

    const res = await app.inject({ method: 'GET', url: `/devices/${id}`, headers: { authorization: `Bearer ${token}` } })
    assert.equal(res.statusCode, 200)
    const body = res.json()
    assert.equal(body.hardware_type, 'core_s3')
    assert.equal(body.capabilities.heater.supported, true)
    assert.equal(body.capabilities.heater.mode, 'auto')
    assert.equal(body.capabilities.heater.relayOn, false)
    assert.equal(body.capabilities.heater.reason, 'above-threshold')
    assert.equal(body.capabilities.heater.temperatureC, 25.6)
    assert.equal(body.capabilities.accessoryPort.use, 'relay')

    const list = await app.inject({ method: 'GET', url: '/devices', headers: { authorization: `Bearer ${token}` } })
    const item = list.json().find((d) => d.id === id)
    assert.equal(item.capabilities.accessoryPort.use, 'relay')
    assert.equal(item.capabilities.heater.supported, true)
  })
})

describe('cmd/ack sync', () => {
  test('set-heater ok ack stores the applied config in capabilities and status', async () => {
    const { doc } = await setupOwnedDevice({ status: { online: true, heater: REPORTED_HEATER } })
    const cmdId = `ack-heater-${Date.now()}`
    await app.mongo.db.collection('command_log').insertOne({
      cmdId, device_id: doc._id, command_type: 'set-heater', status: 'sent', params: { mode: 'auto', onBelowC: 21, offAboveC: 24 }
    })

    await service.handleCmdAck(doc, JSON.stringify({
      cmdId,
      status: 'ok',
      result: { mode: 'auto', onBelowC: 21, offAboveC: 24, relayOn: true, reason: 'below-threshold', temperatureC: 20.2 }
    }))

    const device = await app.mongo.db.collection('devices').findOne({ _id: doc._id })
    assert.equal(device.capabilities.heater.mode, 'auto')
    assert.equal(device.capabilities.heater.onBelowC, 21)
    assert.equal(device.capabilities.heater.offAboveC, 24)
    assert.ok(device.capabilities.heater.appliedAt)

    const status = await app.mongo.db.collection('device_status').findOne({ device_id: doc._id })
    assert.equal(status.heater.relayOn, true)
    assert.equal(status.heater.temperatureC, 20.2)
  })

  test('rejected set-heater ack does not touch capabilities', async () => {
    const { doc } = await setupOwnedDevice({ status: { online: true } })
    const cmdId = `ack-heater-rej-${Date.now()}`
    await app.mongo.db.collection('command_log').insertOne({
      cmdId, device_id: doc._id, command_type: 'set-heater', status: 'sent', params: { mode: 'auto' }
    })
    await service.handleCmdAck(doc, JSON.stringify({ cmdId, status: 'rejected', error: { code: 'heater_not_supported' } }))

    const device = await app.mongo.db.collection('devices').findOne({ _id: doc._id })
    assert.equal(device.capabilities?.heater, undefined)
    const log = await app.mongo.db.collection('command_log').findOne({ cmdId })
    assert.equal(log.ack_status, 'rejected')
    assert.equal(log.error.code, 'heater_not_supported')
  })

  test('set-accessory-port ok ack stores the selected use', async () => {
    const { doc } = await setupOwnedDevice({ status: { online: true, accessory_port: { pin: 17, use: 'none' } } })
    const cmdId = `ack-port-${Date.now()}`
    await app.mongo.db.collection('command_log').insertOne({
      cmdId, device_id: doc._id, command_type: 'set-accessory-port', status: 'sent', params: { use: 'relay' }
    })
    await service.handleCmdAck(doc, JSON.stringify({ cmdId, status: 'ok', result: { use: 'relay', rebooting: true } }))

    const device = await app.mongo.db.collection('devices').findOne({ _id: doc._id })
    assert.equal(device.capabilities.accessoryPort.use, 'relay')
    const status = await app.mongo.db.collection('device_status').findOne({ device_id: doc._id })
    assert.equal(status.accessory_port.use, 'relay')
  })
})

describe('heater events', () => {
  test('heater events reach the alert service; hard-max is forced to warning', async () => {
    const { doc } = await setupOwnedDevice()
    const before = alertCalls.length

    await service.handleEvents(doc, JSON.stringify({
      msgId: `evt-on-${Date.now()}`,
      type: 'heater-on',
      severity: 'info',
      message: 'Heater switched on',
      details: { reason: 'below-threshold', mode: 'auto', temperatureC: 19.4 }
    }))
    // A routine cycle is passed on as heater-relay, which is off by default
    // in the alert rules (see alerts-f2 tests).
    assert.equal(alertCalls.length, before + 1)
    assert.equal(alertCalls.at(-1).severity, 'info')

    await service.handleEvents(doc, JSON.stringify({
      msgId: `evt-off-${Date.now()}`,
      type: 'heater-off',
      severity: 'info',
      message: 'Heater switched off',
      details: { reason: 'hard-max', mode: 'auto', temperatureC: 42.1 }
    }))
    assert.equal(alertCalls.length, before + 2)
    assert.equal(alertCalls.at(-1).type, 'heater-off')
    assert.equal(alertCalls.at(-1).severity, 'warning', 'safety cut-off is forced to warning')

    const stored = await app.mongo.db.collection('device_events').find({ device_id: doc._id }).toArray()
    assert.equal(stored.length, 2)
    const types = stored.flatMap((d) => d.events.map((e) => e.type)).sort()
    assert.deepEqual(types, ['heater-off', 'heater-on'])
  })
})

describe('RGB targeting and heater event list', () => {
  test('GET /devices?rgb=enabled excludes a CoreS3 whose port is not RGB', async () => {
    const { id, token } = await setupOwnedDevice({ status: { online: true, accessory_port: { pin: 17, use: 'relay' } } })
    await app.mongo.db.collection('devices').updateOne(
      { _id: new ObjectId(id) },
      { $set: { 'capabilities.lighting.rgbStatus': 'enabled' } }
    )

    let res = await app.inject({ method: 'GET', url: '/devices?rgb=enabled', headers: { authorization: `Bearer ${token}` } })
    assert.equal(res.statusCode, 200)
    assert.equal(res.json().some((d) => d.id === id), false)

    await app.mongo.db.collection('device_status').updateOne(
      { device_id: new ObjectId(id) },
      { $set: { 'accessory_port.use': 'rgb' } }
    )
    res = await app.inject({ method: 'GET', url: '/devices?rgb=enabled', headers: { authorization: `Bearer ${token}` } })
    assert.equal(res.json().some((d) => d.id === id), true)
  })

  test('GET /devices/:id/heater/events returns heater events newest first', async () => {
    const { id, token, doc } = await setupOwnedDevice()
    await service.handleEvents(doc, JSON.stringify({
      msgId: `list-on-${Date.now()}`,
      ts: Date.now() - 60000,
      type: 'heater-on',
      severity: 'info',
      details: { reason: 'below-threshold', mode: 'auto', temperatureC: 19.4 }
    }))
    await service.handleEvents(doc, JSON.stringify({
      msgId: `list-off-${Date.now()}`,
      ts: Date.now(),
      type: 'heater-off',
      severity: 'warning',
      details: { reason: 'no-sensor', mode: 'auto', temperatureC: null }
    }))

    const res = await app.inject({ method: 'GET', url: `/devices/${id}/heater/events`, headers: { authorization: `Bearer ${token}` } })
    assert.equal(res.statusCode, 200)
    const { items } = res.json()
    assert.equal(items.length, 2)
    assert.equal(items[0].type, 'heater-off')
    assert.equal(items[0].reason, 'no-sensor')
    assert.equal(items[0].temperatureC, null)
    assert.equal(items[1].type, 'heater-on')
    assert.equal(items[1].temperatureC, 19.4)
  })

  test('GET /devices/:id/heater/events includes applied setting changes with who made them', async () => {
    const { id, token, doc } = await setupOwnedDevice({ status: { online: true, heater: REPORTED_HEATER } })

    const env = envelope({ mode: 'auto', onBelowC: 21, offAboveC: 26 })
    const res = await app.inject({ method: 'POST', url: `/devices/${id}/commands/set-heater`, headers: { authorization: `Bearer ${token}` }, payload: env })
    assert.equal(res.statusCode, 202)
    await service.handleCmdAck(doc, JSON.stringify({
      cmdId: env.cmdId, status: 'ok', ts: Date.now(),
      result: { mode: 'auto', onBelowC: 21, offAboveC: 26, relayOn: false, reason: 'in-band', temperatureC: 22 }
    }))

    // A rejected change is not activity.
    const rejected = envelope({ mode: 'on' })
    await app.inject({ method: 'POST', url: `/devices/${id}/commands/set-heater`, headers: { authorization: `Bearer ${token}` }, payload: rejected })
    await service.handleCmdAck(doc, JSON.stringify({ cmdId: rejected.cmdId, status: 'rejected', error: { code: 'invalid_mode' } }))

    const list = await app.inject({ method: 'GET', url: `/devices/${id}/heater/events`, headers: { authorization: `Bearer ${token}` } })
    assert.equal(list.statusCode, 200)
    const configs = list.json().items.filter((i) => i.type === 'heater-config')
    assert.equal(configs.length, 1)
    assert.equal(configs[0].mode, 'auto')
    assert.equal(configs[0].onBelowC, 21)
    assert.equal(configs[0].offAboveC, 26)
    assert.match(configs[0].by, /^user-heater-\d+@example\.com$/)
  })
})
