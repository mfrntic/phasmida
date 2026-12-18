'use strict'

const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const bcrypt = require('bcryptjs')
const { MongoMemoryServer } = require('mongodb-memory-server')

let mongod
let app

const SCENE_YAML = `version: 1
name: Test Scene
timezone: UTC
mode: fixed
schedule:
  - at: "07:00"
    set:
      color: "#112233"
      brightness: 42
      fadeMs: 1000
  - at: "21:00"
    set:
      color: "#000000"
      brightness: 0
      fadeMs: 2000
`

before(async () => {
  mongod = await MongoMemoryServer.create()

  process.env.PORT = '3011'
  process.env.NODE_ENV = 'test'
  process.env.MONGO_URI = mongod.getUri()
  process.env.MONGO_DB = 'phasmida_scenes_test'
  process.env.SERVICE_NAME = 'phasmida-api'
  process.env.VERSION = '0.1.0'
  process.env.JWT_SECRET = 'test-super-secret-jwt-key-scenes'
  process.env.MQTT_BACKEND_PASSWORD = 'test-mqtt-backend-password-scenes'
  process.env.MQTT_BROKER_URL = 'mqtt://127.0.0.1:11883'
  process.env.AZURE_STORAGE_CONNECTION_STRING = 'UseDevelopmentStorage=true'
  process.env.JWT_EXPIRES_IN = '1h'
  process.env.EMAIL_VERIFICATION_TOKEN_TTL_MINUTES = '60'
  process.env.AUTH_EXPOSE_VERIFICATION_TOKEN = 'true'
  process.env.AUTH_LOGIN_RATE_LIMIT_MAX = '200'
  process.env.AUTH_VERIFY_EMAIL_RATE_LIMIT_MAX = '200'
  process.env.SCENES_ENABLED = 'false'

  const buildApp = require('../src/app')
  app = await buildApp({ logger: false })
})

after(async () => {
  if (app) await app.close()
  if (mongod) await mongod.stop()
})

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

test('scene flow: create version activate assign and fetch compiled', async () => {
  await createVerifiedUser('scenes-admin@example.com', 'admin')
  await createVerifiedUser('scenes-user@example.com', 'user')

  const adminToken = await loginAs('scenes-admin@example.com')
  const userToken = await loginAs('scenes-user@example.com')

  const device = await issueDevice(adminToken)
  const claim = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })
  assert.equal(claim.statusCode, 200)

  const createScene = await app.inject({
    method: 'POST',
    url: '/scenes',
    headers: { authorization: `Bearer ${userToken}` },
    payload: {
      name: 'Morning Scene',
      timezone: 'UTC'
    }
  })
  assert.equal(createScene.statusCode, 201)
  const sceneId = createScene.json().id
  assert.ok(sceneId)

  const addVersion = await app.inject({
    method: 'POST',
    url: `/scenes/${sceneId}/versions`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: { yamlSource: SCENE_YAML }
  })
  assert.equal(addVersion.statusCode, 201)
  assert.equal(addVersion.json().compileStatus, 'ok')
  assert.equal(addVersion.json().version, 1)
  assert.equal(addVersion.json().compiledPlan.mode, 'fixed')

  const activate = await app.inject({
    method: 'POST',
    url: `/scenes/${sceneId}/activate-version/1`,
    headers: { authorization: `Bearer ${userToken}` }
  })
  assert.equal(activate.statusCode, 200)
  assert.equal(activate.json().activeVersion, 1)

  const assign = await app.inject({
    method: 'POST',
    url: `/devices/${device.id}/scene-assignment`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: {
      sceneId,
      enabled: true,
      sceneVersionPolicy: 'follow_active'
    }
  })
  assert.equal(assign.statusCode, 200)
  assert.equal(assign.json().sceneVersion, 1)

  const compiled = await app.inject({
    method: 'GET',
    url: `/scenes/${sceneId}/compiled`,
    headers: { authorization: `Bearer ${userToken}` }
  })
  assert.equal(compiled.statusCode, 200)
  assert.equal(compiled.json().sceneVersion, 1)
  assert.equal(compiled.json().compiledPlan.mode, 'fixed')
  assert.ok(Array.isArray(compiled.json().compiledPlan.segments))
  assert.ok(compiled.json().compiledPlan.segments.length >= 1)
})

test('manual compile endpoint compiles selected date and stores plan', async () => {
  await createVerifiedUser('scenes-user-compile@example.com', 'user')
  const userToken = await loginAs('scenes-user-compile@example.com')

  const createScene = await app.inject({
    method: 'POST',
    url: '/scenes',
    headers: { authorization: `Bearer ${userToken}` },
    payload: {
      name: 'Manual Compile Scene',
      timezone: 'UTC'
    }
  })
  assert.equal(createScene.statusCode, 201)
  const sceneId = createScene.json().id

  const addVersion = await app.inject({
    method: 'POST',
    url: `/scenes/${sceneId}/versions`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: { yamlSource: SCENE_YAML }
  })
  assert.equal(addVersion.statusCode, 201)

  const activate = await app.inject({
    method: 'POST',
    url: `/scenes/${sceneId}/activate-version/1`,
    headers: { authorization: `Bearer ${userToken}` }
  })
  assert.equal(activate.statusCode, 200)

  const targetDate = '2026-05-09'
  const compile = await app.inject({
    method: 'POST',
    url: `/scenes/${sceneId}/compile?date=${targetDate}`,
    headers: { authorization: `Bearer ${userToken}` }
  })

  assert.equal(compile.statusCode, 200)
  assert.equal(compile.json().compileStatus, 'ok')
  assert.equal(compile.json().effectiveDate, targetDate)
  assert.equal(compile.json().sceneVersion, 1)

  const compiled = await app.inject({
    method: 'GET',
    url: `/scenes/${sceneId}/compiled?date=${targetDate}`,
    headers: { authorization: `Bearer ${userToken}` }
  })
  assert.equal(compiled.statusCode, 200)
  assert.equal(compiled.json().effectiveDate, targetDate)
  assert.equal(compiled.json().compiledPlan.mode, 'fixed')
})

test('admin scenes list includes compiled preview points of the latest version', async () => {
  await createVerifiedUser('scenes-preview-admin@example.com', 'admin')
  const adminToken = await loginAs('scenes-preview-admin@example.com')

  const createScene = await app.inject({
    method: 'POST',
    url: '/scenes',
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { name: 'Preview Scene', timezone: 'UTC', scope: 'global' }
  })
  assert.equal(createScene.statusCode, 201)
  const sceneId = createScene.json().id

  const addVersion = await app.inject({
    method: 'POST',
    url: `/scenes/${sceneId}/versions`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { yamlSource: SCENE_YAML }
  })
  assert.equal(addVersion.statusCode, 201)

  const list = await app.inject({
    method: 'GET',
    url: '/admin/scenes?q=Preview%20Scene',
    headers: { authorization: `Bearer ${adminToken}` }
  })
  assert.equal(list.statusCode, 200)
  const scene = list.json().data.find((item) => item.id === sceneId)
  assert.ok(scene)
  assert.equal(scene.previewVersion, 1)
  assert.deepEqual(scene.preview, [
    { minute: 420, order: 1, color: '#112233', brightness: 42 },
    { minute: 1260, order: 2, color: '#000000', brightness: 0 }
  ])
})

test('device lighting location: set, read with today\'s sun times, clear', async () => {
  await createVerifiedUser('loc-admin@example.com', 'admin')
  await createVerifiedUser('loc-user@example.com', 'user')
  const adminToken = await loginAs('loc-admin@example.com')
  const userToken = await loginAs('loc-user@example.com')

  const device = await issueDevice(adminToken)
  const claim = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })
  assert.equal(claim.statusCode, 200)
  const deviceId = device.id
  const url = `/devices/${deviceId}/capabilities/lighting/settings`
  const headers = { authorization: `Bearer ${userToken}` }

  const initial = await app.inject({ method: 'GET', url, headers })
  assert.equal(initial.statusCode, 200)
  assert.equal(initial.json().location, null)
  assert.equal(initial.json().sunToday, null)

  const set = await app.inject({ method: 'PATCH', url, headers, payload: { location: { lat: 43.508, lon: 16.44, label: 'Split' } } })
  assert.equal(set.statusCode, 200)
  assert.deepEqual(set.json().location, { lat: 43.508, lon: 16.44, label: 'Split' })
  assert.equal(set.json().brightnessMultiplier, 1)
  assert.match(set.json().sunToday.sunrise, /^\d{2}:\d{2}$/)
  assert.equal(set.json().sunToday.timezone, 'Europe/Zagreb')

  const read = await app.inject({ method: 'GET', url, headers })
  assert.deepEqual(read.json().location, { lat: 43.508, lon: 16.44, label: 'Split' })

  // Brightness alone leaves the location alone.
  const brightness = await app.inject({ method: 'PATCH', url, headers, payload: { brightnessMultiplier: 0.5 } })
  assert.equal(brightness.statusCode, 200)
  assert.equal(brightness.json().location.label, 'Split')

  const invalid = await app.inject({ method: 'PATCH', url, headers, payload: { location: { lat: 120, lon: 0 } } })
  assert.equal(invalid.statusCode, 400)
  const empty = await app.inject({ method: 'PATCH', url, headers, payload: {} })
  assert.equal(empty.statusCode, 400)

  const cleared = await app.inject({ method: 'PATCH', url, headers, payload: { location: null } })
  assert.equal(cleared.statusCode, 200)
  assert.equal(cleared.json().location, null)

  assert.equal(read.json().followSun, false)
  const follow = await app.inject({ method: 'PATCH', url, headers, payload: { followSun: true } })
  assert.equal(follow.statusCode, 200)
  assert.equal(follow.json().followSun, true)
  assert.equal(follow.json().brightnessMultiplier, 0.5)

  // A fixed scene's compiled plan for this device comes back stretched to the sun.
  const createScene = await app.inject({ method: 'POST', url: '/scenes', headers, payload: { name: 'Fixed Day', timezone: 'Europe/Zagreb' } })
  const sceneId = createScene.json().id
  const fixedYaml = SCENE_YAML.replace('timezone: UTC', 'timezone: Europe/Zagreb')
  await app.inject({ method: 'POST', url: `/scenes/${sceneId}/versions`, headers, payload: { yamlSource: fixedYaml } })
  const shared = await app.inject({ method: 'GET', url: `/scenes/${sceneId}/compiled?version=1`, headers })
  assert.equal(shared.statusCode, 200)
  assert.equal(shared.json().compiledPlan.followSun, undefined)
  const forDevice = await app.inject({ method: 'GET', url: `/scenes/${sceneId}/compiled?version=1&deviceId=${deviceId}`, headers })
  assert.equal(forDevice.statusCode, 200)
  assert.equal(forDevice.json().compiledPlan.followSun.location.source, 'timezone')

  const otherDevice = await app.inject({ method: 'GET', url: `/scenes/${sceneId}/compiled?deviceId=000000000000000000000000`, headers })
  assert.equal(otherDevice.statusCode, 404)
})
