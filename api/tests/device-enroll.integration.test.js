'use strict'

const { test, describe, before, after } = require('node:test')
const assert = require('node:assert/strict')
const bcrypt = require('bcryptjs')
const { MongoMemoryServer } = require('mongodb-memory-server')
const { ObjectId } = require('mongodb')

let mongod
let app
let adminToken

before(async () => {
  mongod = await MongoMemoryServer.create()

  process.env.PORT = '3001'
  process.env.NODE_ENV = 'test'
  process.env.MONGO_URI = mongod.getUri()
  process.env.MONGO_DB = 'phasmida_enroll_test'
  process.env.SERVICE_NAME = 'phasmida-api'
  process.env.VERSION = '0.1.0'
  process.env.JWT_SECRET = 'test-super-secret-jwt-key-enroll'
  process.env.MQTT_BACKEND_PASSWORD = 'test-mqtt-backend-password-enroll'
  process.env.MQTT_BROKER_URL = 'mqtt://127.0.0.1:11883'
  process.env.JWT_EXPIRES_IN = '1h'
  process.env.AUTH_LOGIN_RATE_LIMIT_MAX = '200'
  process.env.AZURE_STORAGE_CONNECTION_STRING = 'UseDevelopmentStorage=true'
  process.env.DEVICE_ENROLL_RATE_LIMIT_MAX = '20'
  process.env.OTA_ROLLOUT_TICK_MS = '0'
  process.env.SCENES_ENABLED = 'false'
  process.env.CLIMATE_ROLLUP_ENABLED = 'false'

  const buildApp = require('../src/app')
  app = await buildApp({ logger: false })

  await app.mongo.db.collection('users').insertOne({
    email: 'admin-enroll@example.com',
    password_hash: await bcrypt.hash('TestPass!1', 4),
    role: 'admin',
    email_verified: true,
    created_at: new Date(),
    updated_at: new Date()
  })
  const login = await app.inject({ method: 'POST', url: '/auth/login', payload: { email: 'admin-enroll@example.com', password: 'TestPass!1' } })
  adminToken = login.json().access_token
})

after(async () => {
  if (app) await app.close()
  if (mongod) await mongod.stop()
})

async function provision () {
  const res = await app.inject({
    method: 'POST',
    url: '/admin/devices',
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { device_type: 'GAD-CLIMATE-01', key_type: 'bundled' }
  })
  assert.equal(res.statusCode, 201, res.body)
  const device = res.json()
  const doc = await app.mongo.db.collection('devices').findOne({ _id: new ObjectId(device.id) })
  const key = await app.mongo.db.collection('api_keys').findOne({ _id: doc.api_key_id })
  return { id: device.id, pairingCode: device.pairing_code, apiKey: key.api_key }
}

function enroll (payload) {
  return app.inject({ method: 'POST', url: '/devices/enroll', payload })
}

function mqttAuth (username, password) {
  return app.inject({ method: 'POST', url: '/internal/mqtt-auth/user', payload: { username, password, clientid: `phasmida-${username}` } })
}

describe('POST /devices/enroll', () => {
  test('binds the MAC on first enrollment and returns the key the broker accepts', async () => {
    const { id, pairingCode, apiKey } = await provision()
    const res = await enroll({ mac: 'AA:BB:CC:10:00:01', pairingCode, fwTarget: 'atoms3_lite_portabc', fwVersion: '1.2.0' })
    assert.equal(res.statusCode, 200, res.body)
    assert.deepEqual(res.json(), { deviceId: id, apiKey, mqttUsername: 'aabbcc100001', boundNow: true })

    const doc = await app.mongo.db.collection('devices').findOne({ _id: new ObjectId(id) })
    assert.equal(doc.mac_address, 'AA:BB:CC:10:00:01')
    assert.equal(doc.enroll_count, 1)
    assert.equal(doc.last_enroll.fw_target, 'atoms3_lite_portabc')
    const audit = await app.mongo.db.collection('api_key_audit_log').findOne({ device_id: doc._id, action: 'enrolled' })
    assert.ok(audit)

    assert.equal((await mqttAuth('aabbcc100001', res.json().apiKey)).statusCode, 200)
  })

  test('re-enrollment from the same MAC (after factory reset) returns the same key', async () => {
    const { pairingCode, apiKey } = await provision()
    assert.equal((await enroll({ mac: 'aabbcc100002', pairingCode })).statusCode, 200)
    const again = await enroll({ mac: 'aabbcc100002', pairingCode: pairingCode.toLowerCase() })
    assert.equal(again.statusCode, 200)
    assert.equal(again.json().apiKey, apiKey)
    assert.equal(again.json().boundNow, false)
  })

  test('works for a device already bound by its first MQTT connect', async () => {
    const { pairingCode, apiKey } = await provision()
    assert.equal((await mqttAuth('aabbcc100003', apiKey)).statusCode, 200)
    const res = await enroll({ mac: 'aabbcc100003', pairingCode })
    assert.equal(res.statusCode, 200)
    assert.equal(res.json().apiKey, apiKey)
  })

  test('another MAC cannot take the key of a bound device', async () => {
    const { pairingCode } = await provision()
    await enroll({ mac: 'aabbcc100004', pairingCode })
    const res = await enroll({ mac: 'aabbcc1000ff', pairingCode })
    assert.equal(res.statusCode, 409)
    assert.equal(res.json().error.code, 'MAC_MISMATCH')
    assert.equal(res.json().apiKey, undefined)
  })

  test('a MAC already bound to another device record is refused', async () => {
    const first = await provision()
    const second = await provision()
    await enroll({ mac: 'aabbcc100005', pairingCode: first.pairingCode })
    const res = await enroll({ mac: 'aabbcc100005', pairingCode: second.pairingCode })
    assert.equal(res.statusCode, 409)
    assert.equal(res.json().error.code, 'MAC_IN_USE')
  })

  test('revoked device, unknown code and malformed input', async () => {
    const { id, pairingCode } = await provision()
    await app.inject({ method: 'PATCH', url: `/admin/devices/${id}/revoke`, headers: { authorization: `Bearer ${adminToken}` } })
    const revoked = await enroll({ mac: 'aabbcc100006', pairingCode })
    assert.equal(revoked.statusCode, 403)

    assert.equal((await enroll({ mac: 'aabbcc100007', pairingCode: 'ZZZZZZZZ' })).statusCode, 404)
    assert.equal((await enroll({ mac: 'not-a-mac-addr', pairingCode: 'ZZZZZZZZ' })).statusCode, 400)
    assert.equal((await enroll({ mac: 'aabbcc100007', pairingCode: 'O0O0O0O0' })).statusCode, 400)
  })

  test('is rate-limited per IP', async () => {
    let limited = false
    for (let i = 0; i < 25 && !limited; i++) {
      const res = await enroll({ mac: 'aabbcc100008', pairingCode: 'ZZZZZZZZ' })
      limited = res.statusCode === 429
    }
    assert.ok(limited, 'expected a 429 within 25 attempts')
  })
})
