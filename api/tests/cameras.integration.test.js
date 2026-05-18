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
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: {
      pairing_code: cameraUnclaimed.pairingCode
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
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: {
      pairing_code: cameraUnclaimed.pairingCode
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

