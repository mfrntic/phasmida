'use strict'

const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const bcrypt = require('bcryptjs')
const WebSocket = require('ws')
const { ObjectId } = require('mongodb')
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

async function createUnclaimedCamera (adminToken, { name }) {
  const response = await app.inject({
    method: 'POST',
    url: '/admin/cameras',
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { name }
  })

  assert.equal(response.statusCode, 201)
  return response.json()
}

async function claimCamera (userToken, { pairingCode }) {
  const response = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: pairingCode }
  })

  assert.equal(response.statusCode, 200)
  return response.json()
}

async function createClaimedCamera (adminToken, userToken, { name, mac }) {
  const unclaimed = await createUnclaimedCamera(adminToken, { name })
  const claimed = await claimCamera(userToken, { pairingCode: unclaimed.pairingCode })
  const slug = mac ? mac.replace(/[^a-fA-F0-9]/g, '').toLowerCase() : null

  return {
    ...unclaimed,
    ...claimed,
    apiKey: unclaimed.apiKey,
    pairingCode: unclaimed.pairingCode,
    slug
  }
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

async function waitForCameraOnline (cameraId) {
  const registryOnline = await waitFor(() => {
    return app.cameraRegistry.getCameraStatus(cameraId) === 'online'
  })
  assert.equal(registryOnline, true)
}

async function waitForCameraOffline (cameraId) {
  const registryOffline = await waitFor(() => {
    return app.cameraRegistry.getCameraStatus(cameraId) === 'offline'
  })
  assert.equal(registryOffline, true)
}

async function waitForLatestFrame (cameraId) {
  const hasFrame = await waitFor(() => {
    return Boolean(app.cameraRegistry.getCameraState(cameraId)?.frame)
  })
  assert.equal(hasFrame, true)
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

  const camera = await createClaimedCamera(adminToken, ownerToken, {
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

  const camera = await createClaimedCamera(adminToken, adminToken, {
    name: 'Unauthorized ws camera',
    mac: 'aa:bb:cc:dd:ef:12'
  })

  const closeCode = await connectCameraWsExpectUnauthorized({
    slug: camera.slug,
    apiKey: 'invalid-api-key'
  })

  assert.equal(closeCode, 4401)
})

test('camera websocket auto-registers a device for active user-created API key', async () => {
  const ownerId = await createUser({ email: 'camera-stream-owner-auto-register@example.com', role: 'user' })
  const apiKey = '1'.repeat(64)
  const slug = '3c8a1fd7851c'
  const now = new Date()

  const keyInsert = await app.mongo.db.collection('api_keys').insertOne({
    api_key: apiKey,
    status: 'active',
    label: 'Auto generated key',
    device_type: null,
    notes: null,
    created_at: now,
    created_by: 'user',
    owner_user_id: ownerId,
    bound_device_id: null,
    revoked_at: null,
    revoked_by: null
  })

  const ws = await connectCameraWs({ slug, apiKey })

  const deviceReady = await waitFor(async () => {
    const row = await app.mongo.db.collection('devices').findOne({ api_key_id: keyInsert.insertedId })
    return Boolean(row)
  }, { timeoutMs: 3000, intervalMs: 30 })
  assert.equal(deviceReady, true, 'device auto-registration did not finish in time')

  const device = await app.mongo.db.collection('devices').findOne({ api_key_id: keyInsert.insertedId })
  assert.ok(device, 'device should be auto-registered from active API key')
  assert.equal(String(device.owner_id), String(ownerId), 'auto-registered device should inherit owner from API key')
  assert.equal(device.status, 'active')
  assert.equal(device.mac_address, '3C:8A:1F:D7:85:1C')

  const cameraReady = await waitFor(async () => {
    const row = await app.mongo.db.collection('cameras').findOne({ apiKeyId: keyInsert.insertedId })
    return Boolean(row)
  }, { timeoutMs: 3000, intervalMs: 30 })
  assert.equal(cameraReady, true, 'camera bootstrap did not finish in time')

  const camera = await app.mongo.db.collection('cameras').findOne({ apiKeyId: keyInsert.insertedId })
  assert.ok(camera, 'camera should be created/upserted on websocket connect')
  assert.ok(['offline', 'online'].includes(camera.status), 'camera status should be initialized by websocket lifecycle')
  assert.equal(String(camera.ownerId), String(ownerId))

  const keyAfter = await app.mongo.db.collection('api_keys').findOne({ _id: keyInsert.insertedId })
  assert.equal(String(keyAfter.bound_device_id), String(device._id), 'api key should be linked to auto-registered device')

  await waitForCameraOnline(camera._id)
  await waitForClose(ws)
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

  const camera = await createClaimedCamera(adminToken, ownerToken, {
    name: 'Streaming happy path camera',
    mac: 'aa:bb:cc:dd:ef:13'
  })
  await linkCamera(adminToken, camera.id, device.id)

  const ws = await connectCameraWs({ slug: camera.slug, apiKey: camera.apiKey })
  await waitForCameraOnline(camera.id)

  const frame = Buffer.from([0xff, 0xd8, 0xff, 0xd9])
  ws.send(frame)

  await waitForLatestFrame(camera.id)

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

test('mjpeg stream endpoint returns multipart response with jpeg frame payload', async () => {
  await createUser({ email: 'camera-stream-admin-mjpeg@example.com', role: 'admin' })
  await createUser({ email: 'camera-stream-owner-mjpeg@example.com', role: 'user' })

  const adminToken = await loginAs('camera-stream-admin-mjpeg@example.com')
  const ownerToken = await loginAs('camera-stream-owner-mjpeg@example.com')

  const device = await issueDevice(adminToken)
  const claim = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${ownerToken}` },
    payload: { pairing_code: device.pairing_code }
  })
  assert.equal(claim.statusCode, 200)

  const camera = await createClaimedCamera(adminToken, ownerToken, {
    name: 'Streaming mjpeg camera',
    mac: 'aa:bb:cc:dd:ef:14'
  })
  await linkCamera(adminToken, camera.id, device.id)

  const ws = await connectCameraWs({ slug: camera.slug, apiKey: camera.apiKey })
  await waitForCameraOnline(camera.id)

  const frame = Buffer.from([0xff, 0xd8, 0xff, 0xd9])
  ws.send(frame)
  await waitForLatestFrame(camera.id)

  const tokenRes = await app.inject({
    method: 'POST',
    url: `/cameras/${camera.id}/stream-token`,
    headers: { authorization: `Bearer ${ownerToken}` }
  })
  assert.equal(tokenRes.statusCode, 200)

  const { token } = tokenRes.json()
  const response = await fetch(`${baseHttpUrl}/cameras/stream/${token}`)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type') || '', /^multipart\/x-mixed-replace; boundary=phasmidaframe/)

  const reader = response.body.getReader()
  const firstChunk = await Promise.race([
    reader.read(),
    waitMs(2000).then(() => {
      throw new Error('Timed out waiting for first MJPEG chunk')
    })
  ])

  assert.equal(firstChunk.done, false)
  const chunkBuffer = Buffer.from(firstChunk.value)
  assert.match(chunkBuffer.toString('latin1'), /--phasmidaframe\r\nContent-Type: image\/jpeg\r\nContent-Length: 4\r\n\r\n/)
  assert.equal(chunkBuffer.includes(frame), true)

  await reader.cancel()
  await waitForClose(ws)
})

test('camera disconnect flips stream token endpoint back to CAMERA_OFFLINE', async () => {
  await createUser({ email: 'camera-stream-admin-offline@example.com', role: 'admin' })
  await createUser({ email: 'camera-stream-owner-offline@example.com', role: 'user' })

  const adminToken = await loginAs('camera-stream-admin-offline@example.com')
  const ownerToken = await loginAs('camera-stream-owner-offline@example.com')

  const device = await issueDevice(adminToken)
  const claim = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${ownerToken}` },
    payload: { pairing_code: device.pairing_code }
  })
  assert.equal(claim.statusCode, 200)

  const camera = await createClaimedCamera(adminToken, ownerToken, {
    name: 'Streaming offline transition camera',
    mac: 'aa:bb:cc:dd:ef:15'
  })
  await linkCamera(adminToken, camera.id, device.id)

  const ws = await connectCameraWs({ slug: camera.slug, apiKey: camera.apiKey })
  await waitForCameraOnline(camera.id)

  const tokenWhileOnline = await app.inject({
    method: 'POST',
    url: `/cameras/${camera.id}/stream-token`,
    headers: { authorization: `Bearer ${ownerToken}` }
  })
  assert.equal(tokenWhileOnline.statusCode, 200)

  await waitForClose(ws)
  await waitForCameraOffline(camera.id)

  const tokenWhileOffline = await app.inject({
    method: 'POST',
    url: `/cameras/${camera.id}/stream-token`,
    headers: { authorization: `Bearer ${ownerToken}` }
  })
  assert.equal(tokenWhileOffline.statusCode, 503)
  assert.equal(tokenWhileOffline.json().error.code, 'CAMERA_OFFLINE')
})

test('camera unexpected disconnect creates offline alert and reconnect resolves it', async () => {
  await createUser({ email: 'camera-stream-admin-alert-recovery@example.com', role: 'admin' })
  await createUser({ email: 'camera-stream-owner-alert-recovery@example.com', role: 'user' })

  const adminToken = await loginAs('camera-stream-admin-alert-recovery@example.com')
  const ownerToken = await loginAs('camera-stream-owner-alert-recovery@example.com')

  const camera = await createClaimedCamera(adminToken, ownerToken, {
    name: 'Alert recovery camera',
    mac: 'aa:bb:cc:dd:ef:21'
  })

  const ws = await connectCameraWs({ slug: camera.slug, apiKey: camera.apiKey })
  await waitForCameraOnline(camera.id)

  // Force an abrupt disconnect to simulate unexpected offline transition.
  await new Promise(resolve => {
    ws.once('close', () => resolve())
    ws.terminate()
  })
  await waitForCameraOffline(camera.id)

  const cameraObjectId = new ObjectId(camera.id)

  const unresolvedCreated = await waitFor(async () => {
    const unresolved = await app.mongo.db.collection('alerts').countDocuments({
      deviceId: cameraObjectId,
      type: 'device-offline',
      resolvedAt: null
    })
    return unresolved >= 1
  }, { timeoutMs: 3000, intervalMs: 30 })
  assert.equal(unresolvedCreated, true)

  const wsReconnect = await connectCameraWs({ slug: camera.slug, apiKey: camera.apiKey })
  await waitForCameraOnline(camera.id)

  const resolvedAfterReconnect = await waitFor(async () => {
    const unresolved = await app.mongo.db.collection('alerts').countDocuments({
      deviceId: cameraObjectId,
      type: 'device-offline',
      resolvedAt: null
    })
    const resolved = await app.mongo.db.collection('alerts').countDocuments({
      deviceId: cameraObjectId,
      type: 'device-offline',
      resolvedAt: { $ne: null }
    })
    return unresolved === 0 && resolved >= 1
  }, { timeoutMs: 3000, intervalMs: 30 })
  assert.equal(resolvedAfterReconnect, true)

  await waitForClose(wsReconnect)
})

test('snapshot endpoint returns 401 for invalid token', async () => {
  const snapshot = await app.inject({
    method: 'GET',
    url: '/cameras/snapshot/not-a-valid-token'
  })

  assert.equal(snapshot.statusCode, 401)
  assert.equal(snapshot.json().error.code, 'INVALID_TOKEN')
})

test('camera websocket rejects unclaimed camera with close code 4403', async () => {
  await createUser({ email: 'camera-stream-admin-unclaimed@example.com', role: 'admin' })
  const adminToken = await loginAs('camera-stream-admin-unclaimed@example.com')

  const camera = await createUnclaimedCamera(adminToken, { name: 'Unclaimed WS test camera' })

  // Manually set a test slug in database for testing (simulate legacy data)
  // In real scenario, unclaimed cameras have no slug
  const testSlug = 'test-unclaimed-' + Date.now()
  await app.mongo.db.collection('cameras').updateOne(
    { _id: new ObjectId(camera.id) },
    { $set: { slug: testSlug } }
  )

  // Attempt to connect websocket to unclaimed camera
  const closeCode = await connectCameraWsExpectUnauthorized({
    slug: testSlug,
    apiKey: camera.apiKey
  })

  assert.equal(closeCode, 4403)
})
