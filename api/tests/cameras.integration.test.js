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

  process.env.PORT = '3003'
  process.env.NODE_ENV = 'test'
  process.env.MONGO_URI = mongod.getUri()
  process.env.MONGO_DB = 'phasmida_cameras_test'
  process.env.SERVICE_NAME = 'phasmida-api'
  process.env.VERSION = '0.1.0'
  process.env.JWT_SECRET = 'test-super-secret-jwt-key-123'
  process.env.MQTT_BACKEND_PASSWORD = 'test-mqtt-backend-password-123'
  process.env.MQTT_BROKER_URL = 'mqtt://127.0.0.1:11883'
  process.env.JWT_EXPIRES_IN = '1h'
  process.env.EMAIL_VERIFICATION_TOKEN_TTL_MINUTES = '60'
  process.env.AUTH_EXPOSE_VERIFICATION_TOKEN = 'true'
  process.env.AUTH_LOGIN_RATE_LIMIT_MAX = '300'
  process.env.AUTH_VERIFY_EMAIL_RATE_LIMIT_MAX = '300'
  process.env.AZURE_STORAGE_CONNECTION_STRING = 'UseDevelopmentStorage=true'

  const buildApp = require('../src/app')
  app = await buildApp({ logger: false })
})

after(async () => {
  if (app) await app.close()
  if (mongod) await mongod.stop()
})

async function createUser ({ email, role = 'user' }) {
  const passwordHash = await bcrypt.hash('TestPass!1', 12)
  const now = new Date()

  const result = await app.mongo.db.collection('users').insertOne({
    email,
    password_hash: passwordHash,
    role,
    active: true,
    email_verified: true,
    email_verified_at: now,
    created_at: now,
    updated_at: now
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
    payload: {
      device_type: 'GAD-CLIMATE-01',
      key_type: 'bundled'
    }
  })

  assert.equal(response.statusCode, 201)
  return response.json()
}

test('admin camera routes enforce auth and role', async () => {
  await createUser({ email: 'camera-admin-auth@example.com', role: 'admin' })
  await createUser({ email: 'camera-user-auth@example.com', role: 'user' })

  const adminToken = await loginAs('camera-admin-auth@example.com')
  const userToken = await loginAs('camera-user-auth@example.com')

  const noToken = await app.inject({ method: 'GET', url: '/admin/cameras' })
  assert.equal(noToken.statusCode, 401)

  const withUserToken = await app.inject({
    method: 'GET',
    url: '/admin/cameras',
    headers: { authorization: `Bearer ${userToken}` }
  })
  assert.equal(withUserToken.statusCode, 403)
  assert.equal(withUserToken.json().error.code, 'INSUFFICIENT_ROLE')

  const withAdminToken = await app.inject({
    method: 'GET',
    url: '/admin/cameras',
    headers: { authorization: `Bearer ${adminToken}` }
  })
  assert.equal(withAdminToken.statusCode, 200)
})

test('POST /admin/cameras creates unclaimed camera with pairing code', async () => {
  await createUser({ email: 'camera-admin-create@example.com', role: 'admin' })
  const adminToken = await loginAs('camera-admin-create@example.com')

  const created = await app.inject({
    method: 'POST',
    url: '/admin/cameras',
    headers: { authorization: `Bearer ${adminToken}` },
    payload: {
      name: 'Terrarium kamera'
    }
  })

  assert.equal(created.statusCode, 201)
  const camera = created.json()
  assert.ok(camera.id)
  assert.ok(camera.apiKey)
  assert.ok(camera.pairingCode)
  assert.equal(camera.name, 'Terrarium kamera')
  assert.equal(camera.status, 'unclaimed')
  assert.equal(camera.mac, undefined) // MAC not set until claimed
  assert.equal(camera.slug, undefined) // Slug not set until claimed

  const listed = await app.inject({
    method: 'GET',
    url: '/admin/cameras',
    headers: { authorization: `Bearer ${adminToken}` }
  })

  assert.equal(listed.statusCode, 200)
  const body = listed.json()
  assert.equal(body.total, 1)
  assert.equal(body.data.length, 1)
  assert.equal(body.data[0].name, 'Terrarium kamera')
  assert.equal(Object.hasOwn(body.data[0], 'apiKey'), false)
})

test('PATCH /admin/cameras/:id links camera and enriches device detail', async () => {
  await createUser({ email: 'camera-admin-link@example.com', role: 'admin' })
  await createUser({ email: 'camera-owner-link@example.com', role: 'user' })

  const adminToken = await loginAs('camera-admin-link@example.com')
  const userToken = await loginAs('camera-owner-link@example.com')

  const device = await issueDevice(adminToken)

  const claim = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })
  assert.equal(claim.statusCode, 200)

  const cameraCreate = await app.inject({
    method: 'POST',
    url: '/admin/cameras',
    headers: { authorization: `Bearer ${adminToken}` },
    payload: {
      name: 'Bio camera'
    }
  })
  assert.equal(cameraCreate.statusCode, 201)
  const cameraUnclaimed = cameraCreate.json()

  // User claims the camera
  const cameraClaimed = await app.inject({
    method: 'POST',
    url: '/cameras/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: {
      pairingCode: cameraUnclaimed.pairingCode,
      mac: 'aa:bb:cc:dd:ee:02'
    }
  })
  assert.equal(cameraClaimed.statusCode, 200)
  const camera = cameraClaimed.json()

  const linked = await app.inject({
    method: 'PATCH',
    url: `/admin/cameras/${camera.id}`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { linkedDeviceId: device.id }
  })

  assert.equal(linked.statusCode, 200)
  const linkedBody = linked.json()
  assert.equal(linkedBody.linkedDeviceId, device.id)

  const detail = await app.inject({
    method: 'GET',
    url: `/devices/${device.id}`,
    headers: { authorization: `Bearer ${userToken}` }
  })

  assert.equal(detail.statusCode, 200)
  const deviceDetail = detail.json()
  assert.ok(deviceDetail.linkedCamera)
  assert.equal(deviceDetail.linkedCamera.id, camera.id)
  assert.equal(deviceDetail.linkedCamera.name, 'Bio camera')
  assert.equal(deviceDetail.linkedCamera.status, 'offline')
})

test('DELETE /admin/cameras/:id blocks linked camera and allows unlink then delete', async () => {
  await createUser({ email: 'camera-admin-delete@example.com', role: 'admin' })
  await createUser({ email: 'camera-owner-delete@example.com', role: 'user' })

  const adminToken = await loginAs('camera-admin-delete@example.com')
  const userToken = await loginAs('camera-owner-delete@example.com')

  const device = await issueDevice(adminToken)
  const claim = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })
  assert.equal(claim.statusCode, 200)

  const cameraCreate = await app.inject({
    method: 'POST',
    url: '/admin/cameras',
    headers: { authorization: `Bearer ${adminToken}` },
    payload: {
      name: 'Delete camera'
    }
  })
  assert.equal(cameraCreate.statusCode, 201)
  const cameraUnclaimed = cameraCreate.json()

  // User claims the camera
  const cameraClaimed = await app.inject({
    method: 'POST',
    url: '/cameras/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: {
      pairingCode: cameraUnclaimed.pairingCode,
      mac: 'aa:bb:cc:dd:ee:03'
    }
  })
  assert.equal(cameraClaimed.statusCode, 200)
  const camera = cameraClaimed.json()

  const linked = await app.inject({
    method: 'PATCH',
    url: `/admin/cameras/${camera.id}`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { linkedDeviceId: device.id }
  })
  assert.equal(linked.statusCode, 200)

  const blockedDelete = await app.inject({
    method: 'DELETE',
    url: `/admin/cameras/${camera.id}`,
    headers: { authorization: `Bearer ${adminToken}` }
  })
  assert.equal(blockedDelete.statusCode, 409)
  assert.equal(blockedDelete.json().error.code, 'CAMERA_LINKED')

  const unlinked = await app.inject({
    method: 'PATCH',
    url: `/admin/cameras/${camera.id}`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { linkedDeviceId: null }
  })
  assert.equal(unlinked.statusCode, 200)
  assert.equal(unlinked.json().linkedDeviceId, null)

  const deleted = await app.inject({
    method: 'DELETE',
    url: `/admin/cameras/${camera.id}`,
    headers: { authorization: `Bearer ${adminToken}` }
  })
  assert.equal(deleted.statusCode, 200)
  assert.equal(deleted.json().success, true)

  const row = await app.mongo.db.collection('cameras').findOne({ _id: new ObjectId(camera.id) })
  assert.equal(row, null)
})

test('POST /cameras/claim claims camera with valid pairing code and MAC', async () => {
  await createUser({ email: 'camera-claim-admin@example.com', role: 'admin' })
  await createUser({ email: 'camera-claim-user@example.com', role: 'user' })

  const adminToken = await loginAs('camera-claim-admin@example.com')
  const userToken = await loginAs('camera-claim-user@example.com')

  // Admin creates unclaimed camera
  const created = await app.inject({
    method: 'POST',
    url: '/admin/cameras',
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { name: 'Claim test camera' }
  })
  assert.equal(created.statusCode, 201)
  const unclaimed = created.json()
  assert.ok(unclaimed.pairingCode)
  assert.equal(unclaimed.status, 'unclaimed')
  assert.equal(unclaimed.mac, undefined)

  // User claims with pairing code and MAC
  const claimed = await app.inject({
    method: 'POST',
    url: '/cameras/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: {
      pairingCode: unclaimed.pairingCode,
      mac: 'aa:bb:cc:dd:ee:f0'
    }
  })
  assert.equal(claimed.statusCode, 200)
  const claimedCamera = claimed.json()
  assert.equal(claimedCamera.id, unclaimed.id)
  assert.equal(claimedCamera.mac, 'aabbccddeef0')
  assert.equal(claimedCamera.slug, 'aabbccddeef0')
  assert.equal(claimedCamera.status, 'offline')
  assert.ok(claimedCamera.claimedAt)
})

test('POST /cameras/claim fails with invalid pairing code', async () => {
  await createUser({ email: 'camera-claim-invalid-code@example.com', role: 'user' })
  const userToken = await loginAs('camera-claim-invalid-code@example.com')

  const result = await app.inject({
    method: 'POST',
    url: '/cameras/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: {
      pairingCode: 'ZZZZZZZZ',
      mac: 'aa:bb:cc:dd:ee:f1'
    }
  })

  assert.equal(result.statusCode, 404)
  assert.equal(result.json().error.code, 'PAIRING_CODE_NOT_FOUND')
})

test('POST /cameras/claim prevents duplicate MAC registration', async () => {
  await createUser({ email: 'camera-claim-admin-dup@example.com', role: 'admin' })
  await createUser({ email: 'camera-claim-user-1@example.com', role: 'user' })
  await createUser({ email: 'camera-claim-user-2@example.com', role: 'user' })

  const adminToken = await loginAs('camera-claim-admin-dup@example.com')
  const user1Token = await loginAs('camera-claim-user-1@example.com')
  const user2Token = await loginAs('camera-claim-user-2@example.com')

  // Admin creates two unclaimed cameras
  const camera1 = await app.inject({
    method: 'POST',
    url: '/admin/cameras',
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { name: 'Claim dup camera 1' }
  })
  const camera2 = await app.inject({
    method: 'POST',
    url: '/admin/cameras',
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { name: 'Claim dup camera 2' }
  })
  assert.equal(camera1.statusCode, 201)
  assert.equal(camera2.statusCode, 201)

  const cam1Data = camera1.json()
  const cam2Data = camera2.json()

  // User 1 claims with MAC
  const claim1 = await app.inject({
    method: 'POST',
    url: '/cameras/claim',
    headers: { authorization: `Bearer ${user1Token}` },
    payload: { pairingCode: cam1Data.pairingCode, mac: 'aa:bb:cc:dd:ee:f2' }
  })
  assert.equal(claim1.statusCode, 200)

  // User 2 attempts to claim different camera with same MAC - should fail
  const claim2 = await app.inject({
    method: 'POST',
    url: '/cameras/claim',
    headers: { authorization: `Bearer ${user2Token}` },
    payload: { pairingCode: cam2Data.pairingCode, mac: 'aa:bb:cc:dd:ee:f2' }
  })
  assert.equal(claim2.statusCode, 409)
  assert.equal(claim2.json().error.code, 'MAC_ALREADY_REGISTERED')
})

