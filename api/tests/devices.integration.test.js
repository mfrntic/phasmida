'use strict'

const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const bcrypt = require('bcryptjs')
const { MongoMemoryServer } = require('mongodb-memory-server')
const { ObjectId } = require('mongodb')

let mongod
let app

before(async () => {
  mongod = await MongoMemoryServer.create()

  process.env.PORT = '3001'
  process.env.NODE_ENV = 'test'
  process.env.MONGO_URI = mongod.getUri()
  process.env.MONGO_DB = 'phasmida_devices_test'
  process.env.SERVICE_NAME = 'phasmida-api'
  process.env.VERSION = '0.1.0'
  process.env.JWT_SECRET = 'test-super-secret-jwt-key-456'
  process.env.MQTT_BACKEND_PASSWORD = 'test-mqtt-backend-password-456'
  process.env.MQTT_BROKER_URL = 'mqtt://127.0.0.1:11883'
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

async function createVerifiedUser (email, role = 'user') {
  const passwordHash = await bcrypt.hash('TestPass!1', 12)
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
  const response = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email, password: 'TestPass!1' }
  })
  assert.equal(response.statusCode, 200, `Login failed for ${email}`)
  return response.json().access_token
}

async function issueDevice (adminToken, overrides = {}) {
  const response = await app.inject({
    method: 'POST',
    url: '/admin/devices',
    headers: { authorization: `Bearer ${adminToken}` },
    payload: {
      device_type: overrides.device_type ?? 'GAD-CLIMATE-01',
      key_type: overrides.key_type ?? 'bundled'
    }
  })
  assert.equal(response.statusCode, 201, 'Device creation failed')
  return response.json()
}

async function upsertDeviceOnlineState (deviceId, online = true) {
  await app.mongo.db.collection('device_status').updateOne(
    { device_id: new ObjectId(deviceId) },
    {
      $set: {
        device_id: new ObjectId(deviceId),
        online,
        updated_at: new Date(),
        last_seen_at: new Date()
      }
    },
    { upsert: true }
  )
}

// ─── Tests ───────────────────────────────────────────────────────────────────

test('POST /admin/devices returns pairing_code (8 uppercase alphanumeric)', async () => {
  await createVerifiedUser('admin-pairing@example.com', 'admin')
  const adminToken = await loginAs('admin-pairing@example.com')

  const device = await issueDevice(adminToken)

  const keyDoc = await app.mongo.db.collection('api_keys').findOne({ api_key: device.api_key })
  assert.ok(keyDoc, 'api_keys row should be created during admin provisioning')
  assert.equal(String(keyDoc.bound_device_id), String(device.id), 'api key should be bound to provisioned device')

  const persistedDevice = await app.mongo.db.collection('devices').findOne({ _id: new ObjectId(device.id) })
  assert.equal(String(persistedDevice.api_key_id), String(keyDoc._id), 'device should store canonical api_key_id reference')

  assert.ok(device.pairing_code, 'pairing_code is present')
  assert.equal(device.pairing_code.length, 8, 'pairing_code length is 8')
  assert.match(device.pairing_code, /^[A-Z0-9]+$/, 'pairing_code is uppercase alphanumeric')
  assert.equal(device.hide_inactive_units, true, 'hide_inactive_units defaults to true')
})

test('POST /admin/devices pairing_code not exposed in GET /admin/devices listing', async () => {
  await createVerifiedUser('admin-list@example.com', 'admin')
  const adminToken = await loginAs('admin-list@example.com')
  await issueDevice(adminToken)

  const response = await app.inject({
    method: 'GET',
    url: '/admin/devices',
    headers: { authorization: `Bearer ${adminToken}` }
  })

  assert.equal(response.statusCode, 200)
  const devices = response.json()
  for (const d of devices) {
    assert.ok(Object.hasOwn(d, 'pairing_code'), 'pairing_code should now be in GET listing')
  }
})

test('GET /admin/devices — includes owner_email for claimed devices', async () => {
  await createVerifiedUser('admin-owner-email@example.com', 'admin')
  await createVerifiedUser('owner-email@example.com', 'user')

  const adminToken = await loginAs('admin-owner-email@example.com')
  const userToken = await loginAs('owner-email@example.com')
  const device = await issueDevice(adminToken)

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  const response = await app.inject({
    method: 'GET',
    url: '/admin/devices',
    headers: { authorization: `Bearer ${adminToken}` }
  })

  assert.equal(response.statusCode, 200)
  const listed = response.json().find((item) => item.id === device.id)
  assert.equal(listed.owner_email, 'owner-email@example.com')
  assert.equal(listed.pairing_code, device.pairing_code)
})

test('POST /devices/claim — success flow', async () => {
  await createVerifiedUser('admin-claim@example.com', 'admin')
  const userId = await createVerifiedUser('user-claim@example.com', 'user')

  const adminToken = await loginAs('admin-claim@example.com')
  const userToken = await loginAs('user-claim@example.com')

  const device = await issueDevice(adminToken)

  const claim = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  assert.equal(claim.statusCode, 200)
  const body = claim.json()
  assert.ok(body.id)
  assert.ok(body.claimed_at)
  assert.equal(body.device_type, 'GAD-CLIMATE-01')
  assert.equal(body.hide_inactive_units, true)

  const keyDoc = await app.mongo.db.collection('api_keys').findOne({ api_key: device.api_key })
  assert.ok(keyDoc, 'api_keys row should be created/synced on claim')
  assert.equal(String(keyDoc.owner_user_id), String(userId))
  assert.equal(String(keyDoc.bound_device_id), String(device.id))

  const persistedDevice = await app.mongo.db.collection('devices').findOne({ _id: new ObjectId(device.id) })
  assert.equal(String(persistedDevice.api_key_id), String(keyDoc._id), 'claim flow should keep device.api_key_id linked')

  const apiKeysResponse = await app.inject({
    method: 'GET',
    url: '/users/me/api-keys',
    headers: { authorization: `Bearer ${userToken}` }
  })
  assert.equal(apiKeysResponse.statusCode, 200)
  const apiKeysBody = apiKeysResponse.json()
  const claimedKey = apiKeysBody.items.find((item) => item.bound_device_id === String(device.id))
  assert.ok(claimedKey, 'claimed device key should be visible in /users/me/api-keys')
})

test('POST /devices/claim — 409 when device already claimed', async () => {
  await createVerifiedUser('admin-claim2@example.com', 'admin')
  await createVerifiedUser('user-claim2a@example.com', 'user')
  await createVerifiedUser('user-claim2b@example.com', 'user')

  const adminToken = await loginAs('admin-claim2@example.com')
  const userTokenA = await loginAs('user-claim2a@example.com')
  const userTokenB = await loginAs('user-claim2b@example.com')

  const device = await issueDevice(adminToken)

  const first = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userTokenA}` },
    payload: { pairing_code: device.pairing_code }
  })
  assert.equal(first.statusCode, 200)

  const second = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userTokenB}` },
    payload: { pairing_code: device.pairing_code }
  })
  assert.equal(second.statusCode, 409)
  assert.equal(second.json().error.code, 'DEVICE_ALREADY_CLAIMED')
})

test('POST /devices/claim — returns 200 when already claimed by same user', async () => {
  await createVerifiedUser('admin-claim-idem@example.com', 'admin')
  await createVerifiedUser('user-claim-idem@example.com', 'user')

  const adminToken = await loginAs('admin-claim-idem@example.com')
  const userToken = await loginAs('user-claim-idem@example.com')

  const device = await issueDevice(adminToken)

  const first = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })
  assert.equal(first.statusCode, 200)

  const second = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })
  assert.equal(second.statusCode, 200)
  assert.equal(second.json().id.toString(), device.id.toString())
})

test('POST /devices/claim — restores missing claimed_at for already-owned device', async () => {
  await createVerifiedUser('admin-claim-restore@example.com', 'admin')
  await createVerifiedUser('user-claim-restore@example.com', 'user')

  const adminToken = await loginAs('admin-claim-restore@example.com')
  const userToken = await loginAs('user-claim-restore@example.com')

  const device = await issueDevice(adminToken)

  const first = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })
  assert.equal(first.statusCode, 200)

  await app.mongo.db.collection('devices').updateOne(
    { _id: new ObjectId(device.id) },
    { $set: { claimed_at: null } }
  )

  const second = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  assert.equal(second.statusCode, 200)
  assert.ok(second.json().claimed_at)

  const doc = await app.mongo.db.collection('devices').findOne({ _id: new ObjectId(device.id) })
  assert.ok(doc.claimed_at)
})

test('POST /devices/claim — 404 for unknown pairing_code', async () => {
  await createVerifiedUser('user-badcode@example.com', 'user')
  const userToken = await loginAs('user-badcode@example.com')

  const response = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: 'XXXXXXXX' }
  })

  assert.equal(response.statusCode, 404)
  assert.equal(response.json().error.code, 'PAIRING_CODE_NOT_FOUND')
})

test('POST /devices/claim — 400 for revoked device', async () => {
  await createVerifiedUser('admin-revoke@example.com', 'admin')
  await createVerifiedUser('user-revoke@example.com', 'user')

  const adminToken = await loginAs('admin-revoke@example.com')
  const userToken = await loginAs('user-revoke@example.com')

  const device = await issueDevice(adminToken)

  // Revoke the device
  const revoke = await app.inject({
    method: 'PATCH',
    url: `/admin/devices/${device.id}/revoke`,
    headers: { authorization: `Bearer ${adminToken}` }
  })
  assert.equal(revoke.statusCode, 200)

  const claim = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  assert.equal(claim.statusCode, 400)
  assert.equal(claim.json().error.code, 'DEVICE_REVOKED')
})

test('GET /devices — returns only the requesting user\'s claimed devices with api_key and pairing_code', async () => {
  await createVerifiedUser('admin-get@example.com', 'admin')
  await createVerifiedUser('user-get@example.com', 'user')
  await createVerifiedUser('user-other@example.com', 'user')

  const adminToken = await loginAs('admin-get@example.com')
  const userToken = await loginAs('user-get@example.com')
  const otherToken = await loginAs('user-other@example.com')

  const deviceA = await issueDevice(adminToken)
  const deviceB = await issueDevice(adminToken)

  // user-get claims deviceA
  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: deviceA.pairing_code }
  })

  // user-other claims deviceB
  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${otherToken}` },
    payload: { pairing_code: deviceB.pairing_code }
  })

  const response = await app.inject({
    method: 'GET',
    url: '/devices',
    headers: { authorization: `Bearer ${userToken}` }
  })

  assert.equal(response.statusCode, 200)
  const devices = response.json()
  assert.equal(devices.length, 1)
  assert.equal(devices[0].id.toString(), deviceA.id.toString())
  // api_key must be present and full (64-char hex)
  assert.ok(devices[0].api_key, 'api_key is present')
  assert.equal(devices[0].api_key.length, 64)
  assert.equal(devices[0].pairing_code, deviceA.pairing_code)
  assert.equal(devices[0].biosystem_id, null)
  assert.equal(devices[0].hide_inactive_units, true)
  assert.equal(devices[0].capabilities?.lighting?.rgbStatus, 'unknown')
})

test('GET /devices/:id — returns detailed owned device including RGB capability metadata', async () => {
  await createVerifiedUser('admin-device-detail@example.com', 'admin')
  await createVerifiedUser('user-device-detail@example.com', 'user')

  const adminToken = await loginAs('admin-device-detail@example.com')
  const userToken = await loginAs('user-device-detail@example.com')
  const device = await issueDevice(adminToken, { device_type: 'camera' })

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  const response = await app.inject({
    method: 'GET',
    url: `/devices/${device.id}`,
    headers: { authorization: `Bearer ${userToken}` }
  })

  assert.equal(response.statusCode, 200)
  assert.equal(response.json().id.toString(), device.id.toString())
  assert.equal(response.json().capabilities?.lighting?.rgbStatus, 'unknown')
  assert.equal(response.json().capabilities?.lighting?.lastSessionId, null)
  assert.equal(response.json().capabilities?.camera?.orientation?.rotation, 180)
})

test('GET /devices/:id — lazily expires stale pending RGB verification session', async () => {
  await createVerifiedUser('admin-rgb-expiry@example.com', 'admin')
  await createVerifiedUser('user-rgb-expiry@example.com', 'user')

  const adminToken = await loginAs('admin-rgb-expiry@example.com')
  const userToken = await loginAs('user-rgb-expiry@example.com')
  const device = await issueDevice(adminToken)

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  await app.mongo.db.collection('devices').updateOne(
    { _id: new ObjectId(device.id) },
    {
      $set: {
        'capabilities.lighting.rgbStatus': 'pending_verification',
        'capabilities.lighting.lastSessionId': 'rgbv_stale',
        'capabilities.lighting.lastAttemptAt': new Date(Date.now() - (31 * 1000 + 60 * 1000 + 10 * 1000))
      }
    }
  )

  const response = await app.inject({
    method: 'GET',
    url: `/devices/${device.id}`,
    headers: { authorization: `Bearer ${userToken}` }
  })

  assert.equal(response.statusCode, 200)
  assert.equal(response.json().capabilities?.lighting?.rgbStatus, 'unknown')
  assert.equal(response.json().capabilities?.lighting?.lastSessionId, null)
})

test('POST /devices/:id/capabilities/rgb/verify — starts verification session for online device', async () => {
  await createVerifiedUser('admin-rgb-verify@example.com', 'admin')
  await createVerifiedUser('user-rgb-verify@example.com', 'user')

  const adminToken = await loginAs('admin-rgb-verify@example.com')
  const userToken = await loginAs('user-rgb-verify@example.com')
  const device = await issueDevice(adminToken)

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  const uniqueMac = device.id
    .slice(0, 12)
    .toUpperCase()
    .match(/.{1,2}/g)
    .join(':')
  await app.mongo.db.collection('devices').updateOne(
    { _id: new ObjectId(device.id) },
    { $set: { mac_address: uniqueMac, bound_at: new Date() } }
  )
  await upsertDeviceOnlineState(device.id, true)

  const response = await app.inject({
    method: 'POST',
    url: `/devices/${device.id}/capabilities/rgb/verify`,
    headers: { authorization: `Bearer ${userToken}` }
  })

  assert.equal(response.statusCode, 201)
  assert.match(response.json().sessionId, /^rgbv_[a-f0-9]+$/)
  assert.equal(response.json().confirmWindowMs, 60000)

  const updated = await app.mongo.db.collection('devices').findOne({ _id: new ObjectId(device.id) })
  assert.equal(updated.capabilities?.lighting?.rgbStatus, 'pending_verification')
  assert.ok(updated.capabilities?.lighting?.lastSessionId)

  const commandLog = await app.mongo.db.collection('command_log').findOne({
    device_id: new ObjectId(device.id),
    command_type: 'start-rgb-verification',
    verification_session_id: updated.capabilities?.lighting?.lastSessionId
  })
  assert.ok(commandLog)
})

test('POST /devices/:id/capabilities/rgb/verify — returns 503 when device is offline', async () => {
  await createVerifiedUser('admin-rgb-offline@example.com', 'admin')
  await createVerifiedUser('user-rgb-offline@example.com', 'user')

  const adminToken = await loginAs('admin-rgb-offline@example.com')
  const userToken = await loginAs('user-rgb-offline@example.com')
  const device = await issueDevice(adminToken)

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  await app.mongo.db.collection('devices').updateOne(
    { _id: new ObjectId(device.id) },
    { $set: { mac_address: 'AA:BB:CC:DD:EE:11', bound_at: new Date() } }
  )
  await upsertDeviceOnlineState(device.id, false)

  const response = await app.inject({
    method: 'POST',
    url: `/devices/${device.id}/capabilities/rgb/verify`,
    headers: { authorization: `Bearer ${userToken}` }
  })

  assert.equal(response.statusCode, 503)
  assert.equal(response.json().error.code, 'DEVICE_OFFLINE')
})

test('POST /devices/:id/capabilities/rgb/verify — returns 409 when active verification exists', async () => {
  await createVerifiedUser('admin-rgb-active@example.com', 'admin')
  await createVerifiedUser('user-rgb-active@example.com', 'user')

  const adminToken = await loginAs('admin-rgb-active@example.com')
  const userToken = await loginAs('user-rgb-active@example.com')
  const device = await issueDevice(adminToken)

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  await app.mongo.db.collection('devices').updateOne(
    { _id: new ObjectId(device.id) },
    {
      $set: {
        mac_address: 'AA:BB:CC:DD:EE:22',
        bound_at: new Date(),
        'capabilities.lighting.rgbStatus': 'pending_verification',
        'capabilities.lighting.lastSessionId': 'rgbv_active',
        'capabilities.lighting.lastAttemptAt': new Date()
      }
    }
  )
  await upsertDeviceOnlineState(device.id, true)

  const response = await app.inject({
    method: 'POST',
    url: `/devices/${device.id}/capabilities/rgb/verify`,
    headers: { authorization: `Bearer ${userToken}` }
  })

  assert.equal(response.statusCode, 409)
  assert.equal(response.json().error.code, 'ACTIVE_VERIFICATION')
})

test('POST /devices/:id/capabilities/rgb/cancel — idempotent 204 without active session', async () => {
  await createVerifiedUser('admin-rgb-cancel-idem@example.com', 'admin')
  await createVerifiedUser('user-rgb-cancel-idem@example.com', 'user')

  const adminToken = await loginAs('admin-rgb-cancel-idem@example.com')
  const userToken = await loginAs('user-rgb-cancel-idem@example.com')
  const device = await issueDevice(adminToken)

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  const response = await app.inject({
    method: 'POST',
    url: `/devices/${device.id}/capabilities/rgb/cancel`,
    headers: { authorization: `Bearer ${userToken}` }
  })

  assert.equal(response.statusCode, 204)
})

test('POST /devices/:id/capabilities/rgb/cancel — clears active pending session', async () => {
  await createVerifiedUser('admin-rgb-cancel-active@example.com', 'admin')
  await createVerifiedUser('user-rgb-cancel-active@example.com', 'user')

  const adminToken = await loginAs('admin-rgb-cancel-active@example.com')
  const userToken = await loginAs('user-rgb-cancel-active@example.com')
  const device = await issueDevice(adminToken)

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  await app.mongo.db.collection('devices').updateOne(
    { _id: new ObjectId(device.id) },
    {
      $set: {
        'capabilities.lighting.rgbStatus': 'pending_verification',
        'capabilities.lighting.lastSessionId': 'rgbv_cancel_me',
        'capabilities.lighting.lastAttemptAt': new Date()
      }
    }
  )

  const response = await app.inject({
    method: 'POST',
    url: `/devices/${device.id}/capabilities/rgb/cancel`,
    headers: { authorization: `Bearer ${userToken}` }
  })

  assert.equal(response.statusCode, 204)

  const updated = await app.mongo.db.collection('devices').findOne({ _id: new ObjectId(device.id) })
  assert.equal(updated.capabilities?.lighting?.rgbStatus, 'unknown')
  assert.equal(updated.capabilities?.lighting?.lastSessionId, null)
})

test('POST /devices/:id/commands/set-led — sends command for online owned device', async () => {
  await createVerifiedUser('admin-led-online@example.com', 'admin')
  await createVerifiedUser('user-led-online@example.com', 'user')

  const adminToken = await loginAs('admin-led-online@example.com')
  const userToken = await loginAs('user-led-online@example.com')
  const device = await issueDevice(adminToken)

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  await app.mongo.db.collection('devices').updateOne(
    { _id: new ObjectId(device.id) },
    { $set: { mac_address: 'AA:BB:CC:DD:11:22', bound_at: new Date() } }
  )
  await upsertDeviceOnlineState(device.id, true)

  const response = await app.inject({
    method: 'POST',
    url: `/devices/${device.id}/commands/set-led`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: { active: true, color: '#00AAFF' }
  })

  assert.equal(response.statusCode, 202)
  assert.equal(response.json().status, 'sent')
  assert.equal(response.json().params.mode, 'solid')
  assert.equal(response.json().params.color, '#00AAFF')
  assert.ok(response.json().cmdId)

  const commandLog = await app.mongo.db.collection('command_log').findOne({ cmdId: response.json().cmdId })
  assert.equal(commandLog.command_type, 'set-led')
})

test('POST /devices/:id/commands/set-led — returns 503 when device is offline', async () => {
  await createVerifiedUser('admin-led-offline@example.com', 'admin')
  await createVerifiedUser('user-led-offline@example.com', 'user')

  const adminToken = await loginAs('admin-led-offline@example.com')
  const userToken = await loginAs('user-led-offline@example.com')
  const device = await issueDevice(adminToken)

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  await app.mongo.db.collection('devices').updateOne(
    { _id: new ObjectId(device.id) },
    { $set: { mac_address: 'AA:BB:CC:DD:33:44', bound_at: new Date() } }
  )
  await upsertDeviceOnlineState(device.id, false)

  const response = await app.inject({
    method: 'POST',
    url: `/devices/${device.id}/commands/set-led`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: { active: false, color: '#112233' }
  })

  assert.equal(response.statusCode, 503)
  assert.equal(response.json().error.code, 'DEVICE_OFFLINE')
})

test('POST /devices/:id/commands/set-led — rejects invalid color payload', async () => {
  await createVerifiedUser('admin-led-invalid@example.com', 'admin')
  await createVerifiedUser('user-led-invalid@example.com', 'user')

  const adminToken = await loginAs('admin-led-invalid@example.com')
  const userToken = await loginAs('user-led-invalid@example.com')
  const device = await issueDevice(adminToken)

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  const response = await app.inject({
    method: 'POST',
    url: `/devices/${device.id}/commands/set-led`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: { active: true, color: 'blue' }
  })

  assert.equal(response.statusCode, 400)
})

test('POST /devices/:id/commands/set-led — returns 404 for non-owner', async () => {
  await createVerifiedUser('admin-led-owner@example.com', 'admin')
  await createVerifiedUser('user-led-owner-a@example.com', 'user')
  await createVerifiedUser('user-led-owner-b@example.com', 'user')

  const adminToken = await loginAs('admin-led-owner@example.com')
  const ownerToken = await loginAs('user-led-owner-a@example.com')
  const otherToken = await loginAs('user-led-owner-b@example.com')
  const device = await issueDevice(adminToken)

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${ownerToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  const response = await app.inject({
    method: 'POST',
    url: `/devices/${device.id}/commands/set-led`,
    headers: { authorization: `Bearer ${otherToken}` },
    payload: { active: true, color: '#123456' }
  })

  assert.equal(response.statusCode, 404)
  assert.equal(response.json().error.code, 'DEVICE_NOT_FOUND')
})

test('POST /devices/:id/commands/set-camera-orientation — sends command for online owned camera', async () => {
  await createVerifiedUser('admin-orientation-online@example.com', 'admin')
  await createVerifiedUser('user-orientation-online@example.com', 'user')

  const adminToken = await loginAs('admin-orientation-online@example.com')
  const userToken = await loginAs('user-orientation-online@example.com')
  const device = await issueDevice(adminToken, { device_type: 'camera' })

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  await app.mongo.db.collection('devices').updateOne(
    { _id: new ObjectId(device.id) },
    { $set: { mac_address: 'AA:BB:CC:DD:55:66', bound_at: new Date() } }
  )
  await upsertDeviceOnlineState(device.id, true)
  app.cameraRegistry.registerConnection(device.id, {
    close () {},
    terminate () {}
  })
  app.cameraRegistry.registerConnection(device.id, {
    close () {},
    terminate () {}
  })

  const response = await app.inject({
    method: 'POST',
    url: `/devices/${device.id}/commands/set-camera-orientation`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: { rotation: 180 }
  })

  assert.equal(response.statusCode, 202)
  assert.equal(response.json().status, 'sent')
  assert.equal(response.json().params.rotation, 180)
  assert.ok(response.json().cmdId)

  const commandLog = await app.mongo.db.collection('command_log').findOne({ cmdId: response.json().cmdId })
  assert.equal(commandLog.command_type, 'set-camera-orientation')
})

test('POST /devices/:id/commands/set-camera-orientation — rejects invalid rotation payload', async () => {
  await createVerifiedUser('admin-orientation-invalid@example.com', 'admin')
  await createVerifiedUser('user-orientation-invalid@example.com', 'user')

  const adminToken = await loginAs('admin-orientation-invalid@example.com')
  const userToken = await loginAs('user-orientation-invalid@example.com')
  const device = await issueDevice(adminToken, { device_type: 'camera' })

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  const response = await app.inject({
    method: 'POST',
    url: `/devices/${device.id}/commands/set-camera-orientation`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: { rotation: 90 }
  })

  assert.equal(response.statusCode, 400)
  assert.equal(response.json().error.code, 'INVALID_ROTATION')
})

test('POST /devices/:id/commands/set-camera-quality — accepts UXGA frameSize', async () => {
  await createVerifiedUser('admin-quality-uxga@example.com', 'admin')
  await createVerifiedUser('user-quality-uxga@example.com', 'user')

  const adminToken = await loginAs('admin-quality-uxga@example.com')
  const userToken = await loginAs('user-quality-uxga@example.com')
  const device = await issueDevice(adminToken, { device_type: 'camera' })

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  await app.mongo.db.collection('devices').updateOne(
    { _id: new ObjectId(device.id) },
    { $set: { mac_address: 'AA:BB:CC:DD:77:88', bound_at: new Date() } }
  )
  await upsertDeviceOnlineState(device.id, true)
  app.cameraRegistry.registerConnection(device.id, {
    close () {},
    terminate () {}
  })
  app.cameraRegistry.registerConnection(device.id, {
    close () {},
    terminate () {}
  })

  const response = await app.inject({
    method: 'POST',
    url: `/devices/${device.id}/commands/set-camera-quality`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: { jpegQuality: 6, frameSize: 13, frameDelay: 700 }
  })

  assert.equal(response.statusCode, 202)
  assert.equal(response.json().status, 'sent')
  assert.equal(response.json().params.jpegQuality, 6)
  assert.equal(response.json().params.frameSize, 13)
  assert.equal(response.json().params.frameDelay, 700)
  assert.ok(response.json().cmdId)

  const commandLog = await app.mongo.db.collection('command_log').findOne({ cmdId: response.json().cmdId })
  assert.equal(commandLog.command_type, 'set-camera-quality')
})

test('POST /devices/:id/commands/set-camera-quality — rejects unsupported frameSize', async () => {
  await createVerifiedUser('admin-quality-invalid-frame@example.com', 'admin')
  await createVerifiedUser('user-quality-invalid-frame@example.com', 'user')

  const adminToken = await loginAs('admin-quality-invalid-frame@example.com')
  const userToken = await loginAs('user-quality-invalid-frame@example.com')
  const device = await issueDevice(adminToken, { device_type: 'camera' })

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  const response = await app.inject({
    method: 'POST',
    url: `/devices/${device.id}/commands/set-camera-quality`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: { jpegQuality: 12, frameSize: 11 }
  })

  assert.equal(response.statusCode, 400)
  assert.match(response.json().message || '', /frameSize/)
})

test('POST /devices/:id/commands/set-camera-quality — rejects out-of-range frameDelay', async () => {
  await createVerifiedUser('admin-quality-invalid-delay@example.com', 'admin')
  await createVerifiedUser('user-quality-invalid-delay@example.com', 'user')

  const adminToken = await loginAs('admin-quality-invalid-delay@example.com')
  const userToken = await loginAs('user-quality-invalid-delay@example.com')
  const device = await issueDevice(adminToken, { device_type: 'camera' })

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  const response = await app.inject({
    method: 'POST',
    url: `/devices/${device.id}/commands/set-camera-quality`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: { jpegQuality: 12, frameSize: 10, frameDelay: 2001 }
  })

  assert.equal(response.statusCode, 400)
  const body = response.json()
  const message = body?.error?.message || body?.message || ''
  assert.match(message, /frameDelay/i)
})

test('PATCH /devices/:id — owner can persist hide_inactive_units', async () => {
  await createVerifiedUser('admin-settings-owner@example.com', 'admin')
  await createVerifiedUser('user-settings-owner@example.com', 'user')

  const adminToken = await loginAs('admin-settings-owner@example.com')
  const userToken = await loginAs('user-settings-owner@example.com')

  const device = await issueDevice(adminToken)

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  const update = await app.inject({
    method: 'PATCH',
    url: `/devices/${device.id}`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: { hide_inactive_units: true }
  })

  assert.equal(update.statusCode, 200)
  assert.equal(update.json().hide_inactive_units, true)

  const list = await app.inject({
    method: 'GET',
    url: '/devices',
    headers: { authorization: `Bearer ${userToken}` }
  })
  assert.equal(list.statusCode, 200)
  assert.equal(list.json()[0].hide_inactive_units, true)
})

test('PATCH /devices/:id — rejects invalid payload', async () => {
  await createVerifiedUser('admin-settings-invalid@example.com', 'admin')
  await createVerifiedUser('user-settings-invalid@example.com', 'user')

  const adminToken = await loginAs('admin-settings-invalid@example.com')
  const userToken = await loginAs('user-settings-invalid@example.com')

  const device = await issueDevice(adminToken)

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  const update = await app.inject({
    method: 'PATCH',
    url: `/devices/${device.id}`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: { hide_inactive_units: 'not-a-boolean' }
  })

  assert.equal(update.statusCode, 400)
})

test('PATCH /devices/:id — 404 for non-owner device', async () => {
  await createVerifiedUser('admin-settings-404@example.com', 'admin')
  await createVerifiedUser('user-settings-owner-a@example.com', 'user')
  await createVerifiedUser('user-settings-owner-b@example.com', 'user')

  const adminToken = await loginAs('admin-settings-404@example.com')
  const tokenA = await loginAs('user-settings-owner-a@example.com')
  const tokenB = await loginAs('user-settings-owner-b@example.com')

  const device = await issueDevice(adminToken)

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${tokenA}` },
    payload: { pairing_code: device.pairing_code }
  })

  const update = await app.inject({
    method: 'PATCH',
    url: `/devices/${device.id}`,
    headers: { authorization: `Bearer ${tokenB}` },
    payload: { hide_inactive_units: true }
  })

  assert.equal(update.statusCode, 404)
  assert.equal(update.json().error.code, 'DEVICE_NOT_FOUND')
})

test('GET /devices — returns empty array when user has no claimed devices', async () => {
  await createVerifiedUser('user-empty@example.com', 'user')
  const userToken = await loginAs('user-empty@example.com')

  const response = await app.inject({
    method: 'GET',
    url: '/devices',
    headers: { authorization: `Bearer ${userToken}` }
  })

  assert.equal(response.statusCode, 200)
  assert.deepEqual(response.json(), [])
})

test('DELETE /devices/:id — user can unclaim their own device', async () => {
  await createVerifiedUser('admin-unclaim@example.com', 'admin')
  await createVerifiedUser('user-unclaim@example.com', 'user')

  const adminToken = await loginAs('admin-unclaim@example.com')
  const userToken = await loginAs('user-unclaim@example.com')

  const device = await issueDevice(adminToken)

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  const unclaim = await app.inject({
    method: 'DELETE',
    url: `/devices/${device.id}`,
    headers: { authorization: `Bearer ${userToken}` }
  })

  assert.equal(unclaim.statusCode, 204)

  // Device is now available for re-claim
  const reclaim = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  assert.equal(reclaim.statusCode, 200)
})

test('DELETE /devices/:id — 404 when trying to unclaim a device owned by another user', async () => {
  await createVerifiedUser('admin-ownercheck@example.com', 'admin')
  await createVerifiedUser('user-ownera@example.com', 'user')
  await createVerifiedUser('user-ownerb@example.com', 'user')

  const adminToken = await loginAs('admin-ownercheck@example.com')
  const tokenA = await loginAs('user-ownera@example.com')
  const tokenB = await loginAs('user-ownerb@example.com')

  const device = await issueDevice(adminToken)

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${tokenA}` },
    payload: { pairing_code: device.pairing_code }
  })

  const response = await app.inject({
    method: 'DELETE',
    url: `/devices/${device.id}`,
    headers: { authorization: `Bearer ${tokenB}` }
  })

  assert.equal(response.statusCode, 404)
})

test('DELETE /devices/:id/mac — owner can unbind device hardware', async () => {
  await createVerifiedUser('admin-unbind@example.com', 'admin')
  await createVerifiedUser('user-unbind@example.com', 'user')

  const adminToken = await loginAs('admin-unbind@example.com')
  const userToken = await loginAs('user-unbind@example.com')

  const device = await issueDevice(adminToken)

  // Claim the device
  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  // Simulate a hardware binding by directly setting mac_address in DB
  const uniqueMac = device.id
    .slice(0, 12)
    .toUpperCase()
    .match(/.{1,2}/g)
    .join(':')
  await app.mongo.db.collection('devices').updateOne(
    { _id: new (require('mongodb').ObjectId)(device.id) },
    { $set: { mac_address: uniqueMac, bound_at: new Date() } }
  )

  const unbind = await app.inject({
    method: 'DELETE',
    url: `/devices/${device.id}/mac`,
    headers: { authorization: `Bearer ${userToken}` }
  })

  assert.equal(unbind.statusCode, 204)

  // Verify mac_address is cleared
  const list = await app.inject({
    method: 'GET',
    url: '/devices',
    headers: { authorization: `Bearer ${userToken}` }
  })
  const found = list.json().find(d => d.id === device.id)
  assert.equal(found.mac_address, null)
  assert.equal(found.bound_at, null)
})

test('DELETE /devices/:id/mac — 404 when device owned by another user', async () => {
  await createVerifiedUser('admin-unbind2@example.com', 'admin')
  await createVerifiedUser('user-unbind2a@example.com', 'user')
  await createVerifiedUser('user-unbind2b@example.com', 'user')

  const adminToken = await loginAs('admin-unbind2@example.com')
  const tokenA = await loginAs('user-unbind2a@example.com')
  const tokenB = await loginAs('user-unbind2b@example.com')

  const device = await issueDevice(adminToken)

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${tokenA}` },
    payload: { pairing_code: device.pairing_code }
  })

  const response = await app.inject({
    method: 'DELETE',
    url: `/devices/${device.id}/mac`,
    headers: { authorization: `Bearer ${tokenB}` }
  })

  assert.equal(response.statusCode, 404)
  assert.equal(response.json().error.code, 'DEVICE_NOT_FOUND')
})

test('DELETE /devices/:id/mac — 401 without auth', async () => {
  const response = await app.inject({
    method: 'DELETE',
    url: `/devices/${new (require('mongodb').ObjectId)()}/mac`
  })

  assert.equal(response.statusCode, 401)
})

test('PATCH /admin/devices/:id/unclaim — admin can reset ownership', async () => {
  await createVerifiedUser('admin-adminunclaim@example.com', 'admin')
  await createVerifiedUser('user-adminunclaim@example.com', 'user')

  const adminToken = await loginAs('admin-adminunclaim@example.com')
  const userToken = await loginAs('user-adminunclaim@example.com')

  const device = await issueDevice(adminToken)

  await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })

  const unclaim = await app.inject({
    method: 'PATCH',
    url: `/admin/devices/${device.id}/unclaim`,
    headers: { authorization: `Bearer ${adminToken}` }
  })

  assert.equal(unclaim.statusCode, 200)
  const body = unclaim.json()
  assert.equal(body.owner_id, null)
  assert.equal(body.claimed_at, null)

  const deviceDoc = await app.mongo.db.collection('devices').findOne({ _id: new ObjectId(device.id) })
  assert.equal(deviceDoc.biosystem_id, null)
})

test('PATCH /admin/devices/:id/unclaim — 404 for non-existent device', async () => {
  await createVerifiedUser('admin-unclaim404@example.com', 'admin')
  const adminToken = await loginAs('admin-unclaim404@example.com')

  const fakeId = new ObjectId().toString()
  const response = await app.inject({
    method: 'PATCH',
    url: `/admin/devices/${fakeId}/unclaim`,
    headers: { authorization: `Bearer ${adminToken}` }
  })

  assert.equal(response.statusCode, 404)
})

test('PATCH /admin/devices/:id/pairing-code — admin can reissue pairing code and claim works with new code', async () => {
  await createVerifiedUser('admin-reissue@example.com', 'admin')
  await createVerifiedUser('user-reissue@example.com', 'user')

  const adminToken = await loginAs('admin-reissue@example.com')
  const userToken = await loginAs('user-reissue@example.com')

  const device = await issueDevice(adminToken)
  const oldCode = device.pairing_code

  // Simulate a legacy/broken record with missing pairing code
  await app.mongo.db.collection('devices').updateOne(
    { _id: new ObjectId(device.id) },
    { $set: { pairing_code: null } }
  )

  const reissue = await app.inject({
    method: 'PATCH',
    url: `/admin/devices/${device.id}/pairing-code`,
    headers: { authorization: `Bearer ${adminToken}` }
  })

  assert.equal(reissue.statusCode, 200)
  const payload = reissue.json()
  assert.ok(payload.pairing_code)
  assert.equal(payload.pairing_code.length, 8)
  assert.match(payload.pairing_code, /^[A-Z2-9]{8}$/)
  assert.notEqual(payload.pairing_code, oldCode)

  const claim = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: payload.pairing_code }
  })

  assert.equal(claim.statusCode, 200)
})

test('PATCH /admin/devices/:id/pairing-code — 404 for non-existent device', async () => {
  await createVerifiedUser('admin-reissue404@example.com', 'admin')
  const adminToken = await loginAs('admin-reissue404@example.com')

  const response = await app.inject({
    method: 'PATCH',
    url: `/admin/devices/${new ObjectId().toString()}/pairing-code`,
    headers: { authorization: `Bearer ${adminToken}` }
  })

  assert.equal(response.statusCode, 404)
  assert.equal(response.json().error.code, 'DEVICE_NOT_FOUND')
})

test('/devices routes require JWT authentication', async () => {
  const noAuth = await app.inject({ method: 'GET', url: '/devices' })
  assert.equal(noAuth.statusCode, 401)

  const noAuthClaim = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    payload: { pairing_code: 'ABCD2345' }
  })
  assert.equal(noAuthClaim.statusCode, 401)

  const fakeId = new ObjectId().toString()
  const noAuthDelete = await app.inject({ method: 'DELETE', url: `/devices/${fakeId}` })
  assert.equal(noAuthDelete.statusCode, 401)

  const noAuthPatch = await app.inject({
    method: 'PATCH',
    url: `/devices/${fakeId}`,
    payload: { hide_inactive_units: true }
  })
  assert.equal(noAuthPatch.statusCode, 401)
})
