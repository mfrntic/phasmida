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

describe('pairing code comes with the API key', () => {
  let userToken

  before(async () => {
    await app.mongo.db.collection('users').insertOne({
      email: 'user-enroll@example.com',
      password_hash: await bcrypt.hash('TestPass!1', 4),
      role: 'user',
      email_verified: true,
      created_at: new Date(),
      updated_at: new Date()
    })
    const login = await app.inject({ method: 'POST', url: '/auth/login', payload: { email: 'user-enroll@example.com', password: 'TestPass!1' } })
    userToken = login.json().access_token
  })

  function asUser (method, url, payload) {
    return app.inject({ method, url, payload, headers: { authorization: `Bearer ${userToken}` } })
  }

  test('a new user key has a pairing code; keyless firmware enrolls with it', async () => {
    const created = await asUser('POST', '/users/me/api-keys', { label: 'Atom on the desk', device_type: 'atoms3_lite' })
    assert.equal(created.statusCode, 201, created.body)
    const { api_key: apiKey, key } = created.json()
    assert.match(key.pairing_code, /^[A-Z2-9]{8}$/)
    assert.ok(key.bound_device_id)
    assert.equal(key.bound_mac_address, null)
    assert.equal(key.enrolled_at, null)

    const device = await app.mongo.db.collection('devices').findOne({ pairing_code: key.pairing_code })
    assert.equal(String(device._id), key.bound_device_id)
    assert.equal(device.mac_address, null)
    assert.ok(device.owner_id, 'the device belongs to the key owner')

    const res = await enroll({ mac: 'aabbcc200001', pairingCode: key.pairing_code, fwTarget: 'atoms3_lite_portabc' })
    assert.equal(res.statusCode, 200, res.body)
    assert.equal(res.json().apiKey, apiKey)
    assert.equal(res.json().deviceId, key.bound_device_id)

    const list = await asUser('GET', '/users/me/api-keys')
    const row = list.json().items.find((k) => k.id === key.id)
    assert.equal(row.pairing_code, key.pairing_code)
    assert.equal(row.bound_mac_address, 'AA:BB:CC:20:00:01')
    assert.ok(row.enrolled_at)

    const mine = await asUser('GET', '/devices')
    assert.equal(mine.statusCode, 200, mine.body)
    const listed = mine.json().find((d) => String(d.id) === key.bound_device_id)
    assert.ok(listed, 'the device is listed for its owner')
    assert.ok(listed.enrolled_at)

    // The first MQTT connect finds this record instead of creating another.
    const auth = await mqttAuth('aabbcc200001', apiKey)
    assert.equal(auth.statusCode, 200, auth.body)
    assert.equal(await app.mongo.db.collection('devices').countDocuments({ api_key_id: device.api_key_id }), 1)
  })

  test('an older key without a device gets its pairing code on request', async () => {
    const created = await asUser('POST', '/users/me/api-keys', { label: 'Older key' })
    const { key } = created.json()
    // Simulate a key created before pairing codes came with the key.
    await app.mongo.db.collection('devices').deleteOne({ _id: new ObjectId(key.bound_device_id) })
    await app.mongo.db.collection('api_keys').updateOne({ _id: new ObjectId(key.id) }, { $set: { bound_device_id: null } })

    const first = await asUser('POST', `/users/me/api-keys/${key.id}/pairing-code`)
    assert.equal(first.statusCode, 200, first.body)
    assert.match(first.json().pairing_code, /^[A-Z2-9]{8}$/)
    const again = await asUser('POST', `/users/me/api-keys/${key.id}/pairing-code`)
    assert.equal(again.json().pairing_code, first.json().pairing_code, 'idempotent')

    await asUser('POST', `/users/me/api-keys/${key.id}/revoke`)
    const revoked = await asUser('POST', `/users/me/api-keys/${key.id}/pairing-code`)
    assert.equal(revoked.statusCode, 409)
  })

  test('admin: pairing code per key, a new code only before pairing, search by device id', async () => {
    const asAdmin = (method, url) => app.inject({ method, url, headers: { authorization: `Bearer ${adminToken}` } })
    const created = await asUser('POST', '/users/me/api-keys', { label: 'Admin view' })
    const { key } = created.json()

    const got = await asAdmin('POST', `/admin/api-keys/${key.id}/pairing-code`)
    assert.equal(got.statusCode, 200, got.body)
    assert.equal(got.json().pairing_code, key.pairing_code)

    const found = await asAdmin('GET', `/admin/api-keys?q=${key.bound_device_id}`)
    assert.equal(found.statusCode, 200, found.body)
    assert.deepEqual(found.json().items.map((k) => k.id), [key.id])

    const fresh = await asAdmin('PATCH', `/admin/devices/${key.bound_device_id}/pairing-code`)
    assert.equal(fresh.statusCode, 200, fresh.body)
    assert.notEqual(fresh.json().pairing_code, key.pairing_code)

    const res = await enroll({ mac: 'aabbcc300001', pairingCode: fresh.json().pairing_code, fwTarget: 'atoms3_lite' })
    assert.equal(res.statusCode, 200, res.body)
    const paired = await asAdmin('PATCH', `/admin/devices/${key.bound_device_id}/pairing-code`)
    assert.equal(paired.statusCode, 409)
    assert.equal(paired.json().error.code, 'DEVICE_ALREADY_PAIRED')
  })
})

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
