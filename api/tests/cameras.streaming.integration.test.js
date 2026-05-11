'use strict'

const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const bcrypt = require('bcryptjs')
const WebSocket = require('ws')
const { MongoMemoryServer } = require('mongodb-memory-server')

let mongod
let app
let baseHttpUrl
let baseWsUrl

before(async () => {
  mongod = await MongoMemoryServer.create()

  process.env.PORT = '3004'
  process.env.NODE_ENV = 'test'
  process.env.MONGO_URI = mongod.getUri()
  process.env.MONGO_DB = 'phasmida_cameras_streaming_test'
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
  await app.listen({ host: '127.0.0.1', port: 0 })

  const address = app.server.address()
  baseHttpUrl = `http://127.0.0.1:${address.port}`
  baseWsUrl = `ws://127.0.0.1:${address.port}`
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

async function createCamera (adminToken, { name, mac }) {
  const response = await app.inject({
    method: 'POST',
    url: '/admin/cameras',
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { name, mac }
  })

  assert.equal(response.statusCode, 201)
  return response.json()
}

async function linkCamera (adminToken, cameraId, linkedDeviceId) {
  const response = await app.inject({
    method: 'PATCH',
    url: `/admin/cameras/${cameraId}`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { linkedDeviceId }
  })

  assert.equal(response.statusCode, 200)
  return response.json()
}

function connectCameraWs ({ slug, apiKey }) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${baseWsUrl}/ws/camera/${slug}?apiKey=${apiKey}`)

    ws.once('open', () => resolve(ws))
    ws.once('error', reject)
  })
}

function connectCameraWsExpectUnauthorized ({ slug, apiKey }) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${baseWsUrl}/ws/camera/${slug}?apiKey=${apiKey}`)
    let closed = false

    ws.once('close', code => {
      closed = true
      resolve(code)
    })
    ws.once('error', reject)

    setTimeout(() => {
      if (!closed) {
        try {
          ws.terminate()
        } catch {}
        reject(new Error('Expected unauthorized websocket close did not occur in time'))
      }
    }, 2000)
  })
}

function waitMs (ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function waitFor (predicate, { timeoutMs = 2000, intervalMs = 25 } = {}) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (await predicate()) return true
    await waitMs(intervalMs)
  }
  return false
}

function waitForClose (ws) {
  return new Promise(resolve => {
    ws.once('close', () => resolve())
    ws.close()
  })
}

test('POST /cameras/:id/stream-token requires auth and ownership', async () => {
  await createUser({ email: 'camera-stream-admin-auth@example.com', role: 'admin' })
  await createUser({ email: 'camera-stream-owner@example.com', role: 'user' })
  await createUser({ email: 'camera-stream-foreign@example.com', role: 'user' })

  const adminToken = await loginAs('camera-stream-admin-auth@example.com')
  const ownerToken = await loginAs('camera-stream-owner@example.com')
  const foreignToken = await loginAs('camera-stream-foreign@example.com')

  const device = await issueDevice(adminToken)
  const claim = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${ownerToken}` },
    payload: { pairing_code: device.pairing_code }
  })
  assert.equal(claim.statusCode, 200)

  const camera = await createCamera(adminToken, {
    name: 'Stream token camera auth',
    mac: 'aa:bb:cc:dd:ef:11'
  })
  await linkCamera(adminToken, camera.id, device.id)

  const noAuth = await app.inject({
    method: 'POST',
    url: `/cameras/${camera.id}/stream-token`
  })
  assert.equal(noAuth.statusCode, 401)

  const foreignUser = await app.inject({
    method: 'POST',
    url: `/cameras/${camera.id}/stream-token`,
    headers: { authorization: `Bearer ${foreignToken}` }
  })
  assert.equal(foreignUser.statusCode, 403)
  assert.equal(foreignUser.json().error.code, 'UNAUTHORIZED')

  const ownerButOffline = await app.inject({
    method: 'POST',
    url: `/cameras/${camera.id}/stream-token`,
    headers: { authorization: `Bearer ${ownerToken}` }
  })
  assert.equal(ownerButOffline.statusCode, 503)
  assert.equal(ownerButOffline.json().error.code, 'CAMERA_OFFLINE')
})

test('camera websocket rejects invalid api key with close code 4401', async () => {
  await createUser({ email: 'camera-stream-admin-unauth@example.com', role: 'admin' })
  const adminToken = await loginAs('camera-stream-admin-unauth@example.com')

  const camera = await createCamera(adminToken, {
    name: 'Unauthorized ws camera',
    mac: 'aa:bb:cc:dd:ef:12'
  })

  const closeCode = await connectCameraWsExpectUnauthorized({
    slug: camera.slug,
    apiKey: 'invalid-api-key'
  })

  assert.equal(closeCode, 4401)
})

test('valid websocket ingest enables stream token and snapshot', async () => {
  await createUser({ email: 'camera-stream-admin-success@example.com', role: 'admin' })
  await createUser({ email: 'camera-stream-owner-success@example.com', role: 'user' })

  const adminToken = await loginAs('camera-stream-admin-success@example.com')
  const ownerToken = await loginAs('camera-stream-owner-success@example.com')

  const device = await issueDevice(adminToken)
  const claim = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${ownerToken}` },
    payload: { pairing_code: device.pairing_code }
  })
  assert.equal(claim.statusCode, 200)

  const camera = await createCamera(adminToken, {
    name: 'Streaming happy path camera',
    mac: 'aa:bb:cc:dd:ef:13'
  })
  await linkCamera(adminToken, camera.id, device.id)

  const ws = await connectCameraWs({ slug: camera.slug, apiKey: camera.apiKey })
  const registryOnline = await waitFor(() => {
    return app.cameraRegistry.getCameraStatus(camera.id) === 'online'
  })
  assert.equal(registryOnline, true)

  const frame = Buffer.from([0xff, 0xd8, 0xff, 0xd9])
  ws.send(frame)

  await waitMs(100)

  const tokenRes = await app.inject({
    method: 'POST',
    url: `/cameras/${camera.id}/stream-token`,
    headers: { authorization: `Bearer ${ownerToken}` }
  })
  assert.equal(tokenRes.statusCode, 200)

  const tokenBody = tokenRes.json()
  assert.ok(tokenBody.token)
  assert.ok(tokenBody.expiresAt)

  const snapshot = await app.inject({
    method: 'GET',
    url: `/cameras/snapshot/${tokenBody.token}`
  })

  assert.equal(snapshot.statusCode, 200)
  assert.equal(snapshot.headers['content-type'], 'image/jpeg')
  assert.deepEqual(snapshot.rawPayload, frame)

  await waitForClose(ws)
})

test('snapshot endpoint returns 401 for invalid token', async () => {
  const snapshot = await app.inject({
    method: 'GET',
    url: '/cameras/snapshot/not-a-valid-token'
  })

  assert.equal(snapshot.statusCode, 401)
  assert.equal(snapshot.json().error.code, 'INVALID_TOKEN')
})
