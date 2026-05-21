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

  process.env.PORT = '3002'
  process.env.NODE_ENV = 'test'
  process.env.MONGO_URI = mongod.getUri()
  process.env.MONGO_DB = 'phasmida_biosystem_test'
  process.env.SERVICE_NAME = 'phasmida-api'
  process.env.VERSION = '0.1.0'
  process.env.JWT_SECRET = 'test-super-secret-jwt-key-789'
  process.env.MQTT_BACKEND_PASSWORD = 'test-mqtt-backend-password-789'
  process.env.MQTT_BROKER_URL = 'mqtt://127.0.0.1:11883'
  process.env.JWT_EXPIRES_IN = '1h'
  process.env.EMAIL_VERIFICATION_TOKEN_TTL_MINUTES = '60'
  process.env.AUTH_EXPOSE_VERIFICATION_TOKEN = 'true'
  process.env.AUTH_LOGIN_RATE_LIMIT_MAX = '200'
  process.env.AUTH_VERIFY_EMAIL_RATE_LIMIT_MAX = '200'
  process.env.AZURE_STORAGE_CONNECTION_STRING = 'DefaultEndpointsProtocol=https;AccountName=test;AccountKey=dGVzdGtleQ==;EndpointSuffix=core.windows.net'
  process.env.AZURE_STORAGE_CONTAINER = 'phasmida-test'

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

test('POST/GET /biosystem creates and lists user biosystems', async () => {
  await createVerifiedUser('biosystem-owner@example.com', 'user')
  const userToken = await loginAs('biosystem-owner@example.com')

  const create = await app.inject({
    method: 'POST',
    url: '/biosystem',
    headers: { authorization: `Bearer ${userToken}` },
    payload: {
      label: 'Living Room Habitat',
      species: 'Phyllium philippinicum',
      targets: [
        { metric: 'temperature', min: 22, max: 26, unit: '°C' },
        { metric: 'humidity', min: 65, max: 80, unit: '%' }
      ],
      biosystem_type: 'bioactive',
      description: 'Primary display system'
    }
  })

  assert.equal(create.statusCode, 201)
  const created = create.json()
  assert.ok(created.id)
  assert.equal(created.label, 'Living Room Habitat')
  assert.equal(created.name, 'Living Room Habitat')
  assert.equal(created.species, 'Phyllium philippinicum')
  const tempTarget = created.targets.find(t => t.metric === 'temperature')
  assert.equal(tempTarget.min, 22)

  const list = await app.inject({
    method: 'GET',
    url: '/biosystem',
    headers: { authorization: `Bearer ${userToken}` }
  })

  assert.equal(list.statusCode, 200)
  const items = list.json()
  assert.equal(items.length, 1)
  assert.equal(items[0].label, 'Living Room Habitat')
  assert.equal(items[0].species, 'Phyllium philippinicum')
  const humidityTarget = items[0].targets.find(t => t.metric === 'humidity')
  assert.equal(humidityTarget.max, 80)
  assert.equal(items[0].device_count, 0)
})

test('POST /biosystem validates targets shape', async () => {
  await createVerifiedUser('biosystem-invalid-targets@example.com', 'user')
  const userToken = await loginAs('biosystem-invalid-targets@example.com')

  const create = await app.inject({
    method: 'POST',
    url: '/biosystem',
    headers: { authorization: `Bearer ${userToken}` },
    payload: {
      label: 'Invalid Targets',
      targets: [
        { metric: 'temperature', min: 22 }
      ]
    }
  })

  assert.equal(create.statusCode, 400)
})

test('POST /biosystem/:id/devices assigns owned active device', async () => {
  await createVerifiedUser('admin-biosystem-assign@example.com', 'admin')
  await createVerifiedUser('biosystem-user-assign@example.com', 'user')

  const adminToken = await loginAs('admin-biosystem-assign@example.com')
  const userToken = await loginAs('biosystem-user-assign@example.com')

  const device = await issueDevice(adminToken)

  const claim = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })
  assert.equal(claim.statusCode, 200)

  const createBiosystem = await app.inject({
    method: 'POST',
    url: '/biosystem',
    headers: { authorization: `Bearer ${userToken}` },
    payload: {
      label: 'Canopy System',
      targets: [
        { metric: 'temperature', min: 22, max: 26, unit: 'C' },
        { metric: 'humidity', min: 60, max: 75, unit: '%' },
        { metric: 'co2', min: 400, max: 900, unit: 'ppm' }
      ]
    }
  })
  assert.equal(createBiosystem.statusCode, 201)
  const biosystemId = createBiosystem.json().id

  const assign = await app.inject({
    method: 'POST',
    url: `/biosystem/${biosystemId}/devices`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: { device_id: device.id }
  })

  assert.equal(assign.statusCode, 200)
  assert.equal(assign.json().biosystem_id, biosystemId)

  const listDevices = await app.inject({
    method: 'GET',
    url: '/devices',
    headers: { authorization: `Bearer ${userToken}` }
  })
  assert.equal(listDevices.statusCode, 200)
  assert.equal(listDevices.json()[0].biosystem_id, biosystemId)

  const rules = await app.mongo.db.collection('alert_rules').find({
    deviceId: new ObjectId(device.id),
    systemManaged: true
  }).sort({ metric: 1 }).toArray()

  assert.equal(rules.length, 3)
  assert.equal(rules[0].condition, 'outside_range')
  assert.equal(rules[0].metric, 'co2')
  assert.deepEqual(rules[0].threshold, { min: 400, max: 900 })
  assert.equal(rules[1].condition, 'outside_range')
  assert.equal(rules[1].metric, 'humidity')
  assert.deepEqual(rules[1].threshold, { min: 60, max: 75 })
  assert.equal(rules[2].condition, 'outside_range')
  assert.equal(rules[2].metric, 'temperature')
  assert.deepEqual(rules[2].threshold, { min: 22, max: 26 })
})

test('PATCH /biosystem/:id updates managed target rules without touching user-managed rules', async () => {
  await createVerifiedUser('admin-biosystem-sync@example.com', 'admin')
  await createVerifiedUser('biosystem-user-sync@example.com', 'user')

  const adminToken = await loginAs('admin-biosystem-sync@example.com')
  const userToken = await loginAs('biosystem-user-sync@example.com')

  const device = await issueDevice(adminToken)

  const claim = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })
  assert.equal(claim.statusCode, 200)

  const createBiosystem = await app.inject({
    method: 'POST',
    url: '/biosystem',
    headers: { authorization: `Bearer ${userToken}` },
    payload: {
      label: 'Sync System',
      targets: [
        { metric: 'temperature', min: 22, max: 26 },
        { metric: 'humidity', min: 60, max: 75 },
        { metric: 'co2', min: 400, max: 900 }
      ]
    }
  })
  const biosystemId = createBiosystem.json().id

  await app.inject({
    method: 'POST',
    url: `/biosystem/${biosystemId}/devices`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: { device_id: device.id }
  })

  const manualRuleResult = await app.mongo.db.collection('alert_rules').insertOne({
    userId: new ObjectId(claim.json().id),
    deviceId: new ObjectId(device.id),
    metric: 'humidity',
    condition: 'above',
    threshold: 90,
    severity: 'warning',
    cooldownMs: 900000,
    notifyEmail: false,
    enabled: true,
    systemManaged: false,
    createdAt: new Date(),
    updatedAt: new Date()
  })

  const patch = await app.inject({
    method: 'PATCH',
    url: `/biosystem/${biosystemId}`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: {
      targets: [
        { metric: 'humidity', min: 65, max: 80 },
        { metric: 'co2', min: 500, max: 1000 }
      ]
    }
  })
  assert.equal(patch.statusCode, 200)

  const managedRules = await app.mongo.db.collection('alert_rules').find({
    deviceId: new ObjectId(device.id),
    systemManaged: true
  }).toArray()
  assert.equal(managedRules.length, 2)
  const co2Rule = managedRules.find(rule => rule.metric === 'co2')
  const humidityRule = managedRules.find(rule => rule.metric === 'humidity')
  assert.ok(co2Rule)
  assert.ok(humidityRule)
  assert.deepEqual(humidityRule.threshold, { min: 65, max: 80 })
  assert.deepEqual(co2Rule.threshold, { min: 500, max: 1000 })

  const manualRule = await app.mongo.db.collection('alert_rules').findOne({ _id: manualRuleResult.insertedId })
  assert.ok(manualRule)
  assert.equal(manualRule.condition, 'above')
})

test('cannot assign a device owned by another user', async () => {
  await createVerifiedUser('admin-biosystem-forbidden@example.com', 'admin')
  await createVerifiedUser('biosystem-owner-a@example.com', 'user')
  await createVerifiedUser('biosystem-owner-b@example.com', 'user')

  const adminToken = await loginAs('admin-biosystem-forbidden@example.com')
  const userAToken = await loginAs('biosystem-owner-a@example.com')
  const userBToken = await loginAs('biosystem-owner-b@example.com')

  const device = await issueDevice(adminToken)

  const claimByA = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userAToken}` },
    payload: { pairing_code: device.pairing_code }
  })
  assert.equal(claimByA.statusCode, 200)

  const createBiosystemB = await app.inject({
    method: 'POST',
    url: '/biosystem',
    headers: { authorization: `Bearer ${userBToken}` },
    payload: { label: 'User B System' }
  })
  assert.equal(createBiosystemB.statusCode, 201)

  const assign = await app.inject({
    method: 'POST',
    url: `/biosystem/${createBiosystemB.json().id}/devices`,
    headers: { authorization: `Bearer ${userBToken}` },
    payload: { device_id: device.id }
  })

  assert.equal(assign.statusCode, 404)
  assert.equal(assign.json().error.code, 'DEVICE_NOT_FOUND')
})

test('DELETE /biosystem/:id cascades unassign for assigned devices', async () => {
  await createVerifiedUser('admin-biosystem-delete@example.com', 'admin')
  await createVerifiedUser('biosystem-user-delete@example.com', 'user')

  const adminToken = await loginAs('admin-biosystem-delete@example.com')
  const userToken = await loginAs('biosystem-user-delete@example.com')

  const device = await issueDevice(adminToken)

  const claim = await app.inject({
    method: 'POST',
    url: '/devices/claim',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { pairing_code: device.pairing_code }
  })
  assert.equal(claim.statusCode, 200)

  const biosystem = await app.inject({
    method: 'POST',
    url: '/biosystem',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { label: 'Delete Cascade System' }
  })
  assert.equal(biosystem.statusCode, 201)
  const biosystemId = biosystem.json().id

  const assign = await app.inject({
    method: 'POST',
    url: `/biosystem/${biosystemId}/devices`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: { device_id: device.id }
  })
  assert.equal(assign.statusCode, 200)

  const del = await app.inject({
    method: 'DELETE',
    url: `/biosystem/${biosystemId}`,
    headers: { authorization: `Bearer ${userToken}` }
  })
  assert.equal(del.statusCode, 204)

  const listDevices = await app.inject({
    method: 'GET',
    url: '/devices',
    headers: { authorization: `Bearer ${userToken}` }
  })
  assert.equal(listDevices.statusCode, 200)
  assert.equal(listDevices.json()[0].biosystem_id, null)
})

test('POST /biosystem/:id/hero-image uploads hero banner image', async () => {
  await createVerifiedUser('biosystem-hero-owner@example.com', 'user')
  const userToken = await loginAs('biosystem-hero-owner@example.com')

  const create = await app.inject({
    method: 'POST',
    url: '/biosystem',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { label: 'Banner System' }
  })
  assert.equal(create.statusCode, 201)
  const biosystemId = create.json().id

  const pngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  const heroUpload = await app.inject({
    method: 'POST',
    url: `/biosystem/${biosystemId}/hero-image`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: { image_data_url: `data:image/png;base64,${pngBase64}` }
  })

  assert.equal(heroUpload.statusCode, 200)
  const heroUrl = heroUpload.json().hero_image_url
  assert.ok(heroUrl)
  assert.ok(typeof heroUrl === 'string')

  const get = await app.inject({
    method: 'GET',
    url: `/biosystem/${biosystemId}`,
    headers: { authorization: `Bearer ${userToken}` }
  })
  assert.equal(get.statusCode, 200)
  assert.equal(get.json().hero_image_url, heroUrl)
})

test('POST /biosystem/:id/hero-image rejects invalid image formats', async () => {
  await createVerifiedUser('biosystem-hero-invalid@example.com', 'user')
  const userToken = await loginAs('biosystem-hero-invalid@example.com')

  const create = await app.inject({
    method: 'POST',
    url: '/biosystem',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { label: 'Invalid Banner' }
  })
  const biosystemId = create.json().id

  const invalidUpload = await app.inject({
    method: 'POST',
    url: `/biosystem/${biosystemId}/hero-image`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: { image_data_url: 'not-a-base64-url' }
  })
  assert.equal(invalidUpload.statusCode, 400)
  assert.equal(invalidUpload.json().error.code, 'INVALID_HERO_IMAGE')
})

test('DELETE /biosystem/:id/hero-image removes hero image', async () => {
  await createVerifiedUser('biosystem-hero-remove@example.com', 'user')
  const userToken = await loginAs('biosystem-hero-remove@example.com')

  const create = await app.inject({
    method: 'POST',
    url: '/biosystem',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { label: 'Removable Banner' }
  })
  const biosystemId = create.json().id

  const pngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  const heroUpload = await app.inject({
    method: 'POST',
    url: `/biosystem/${biosystemId}/hero-image`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: { image_data_url: `data:image/png;base64,${pngBase64}` }
  })
  assert.equal(heroUpload.statusCode, 200)

  const heroRemove = await app.inject({
    method: 'DELETE',
    url: `/biosystem/${biosystemId}/hero-image`,
    headers: { authorization: `Bearer ${userToken}` }
  })
  assert.equal(heroRemove.statusCode, 200)
  assert.equal(heroRemove.json().hero_image_url, null)

  const get = await app.inject({
    method: 'GET',
    url: `/biosystem/${biosystemId}`,
    headers: { authorization: `Bearer ${userToken}` }
  })
  assert.equal(get.statusCode, 200)
  assert.equal(get.json().hero_image_url, null)
})

test('PATCH /biosystem/:id can enable public sharing with stable slug', async () => {
  await createVerifiedUser('biosystem-share-owner@example.com', 'user')
  const userToken = await loginAs('biosystem-share-owner@example.com')

  const create = await app.inject({
    method: 'POST',
    url: '/biosystem',
    headers: { authorization: `Bearer ${userToken}` },
    payload: { label: 'Shared Forest Terrarium' }
  })
  assert.equal(create.statusCode, 201)
  const biosystemId = create.json().id

  const enablePublic = await app.inject({
    method: 'PATCH',
    url: `/biosystem/${biosystemId}`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: {
      is_public: true,
      public_author_name: 'Forest Keeper'
    }
  })

  assert.equal(enablePublic.statusCode, 200)
  const updated = enablePublic.json()
  assert.equal(updated.is_public, true)
  assert.ok(updated.public_slug)
  assert.equal(updated.public_author_name, 'Forest Keeper')
  assert.ok(updated.shared_at)

  const disablePublic = await app.inject({
    method: 'PATCH',
    url: `/biosystem/${biosystemId}`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: { is_public: false }
  })
  assert.equal(disablePublic.statusCode, 200)
  assert.equal(disablePublic.json().is_public, false)
  assert.equal(disablePublic.json().shared_at, null)
  assert.equal(disablePublic.json().public_slug, updated.public_slug)

  const reEnable = await app.inject({
    method: 'PATCH',
    url: `/biosystem/${biosystemId}`,
    headers: { authorization: `Bearer ${userToken}` },
    payload: { is_public: true }
  })
  assert.equal(reEnable.statusCode, 200)
  assert.equal(reEnable.json().public_slug, updated.public_slug)
})

test('GET /biosystem/gallery and /biosystem/gallery/:slug require auth and expose only public biosystems', async () => {
  await createVerifiedUser('biosystem-gallery-user-a@example.com', 'user')
  await createVerifiedUser('biosystem-gallery-user-b@example.com', 'user')

  const userAToken = await loginAs('biosystem-gallery-user-a@example.com')
  const userBToken = await loginAs('biosystem-gallery-user-b@example.com')

  const publicCreate = await app.inject({
    method: 'POST',
    url: '/biosystem',
    headers: { authorization: `Bearer ${userAToken}` },
    payload: { label: 'Open Canopy', description: 'Public setup' }
  })
  const privateCreate = await app.inject({
    method: 'POST',
    url: '/biosystem',
    headers: { authorization: `Bearer ${userBToken}` },
    payload: { label: 'Private Moss' }
  })

  assert.equal(publicCreate.statusCode, 201)
  assert.equal(privateCreate.statusCode, 201)

  const makePublic = await app.inject({
    method: 'PATCH',
    url: `/biosystem/${publicCreate.json().id}`,
    headers: { authorization: `Bearer ${userAToken}` },
    payload: { is_public: true, public_author_name: 'Author A' }
  })
  assert.equal(makePublic.statusCode, 200)
  const publicSlug = makePublic.json().public_slug

  const noAuthList = await app.inject({
    method: 'GET',
    url: '/biosystem/gallery'
  })
  assert.equal(noAuthList.statusCode, 401)

  const listPublic = await app.inject({
    method: 'GET',
    url: '/biosystem/gallery',
    headers: { authorization: `Bearer ${userAToken}` }
  })
  assert.equal(listPublic.statusCode, 200)

  const listPayload = listPublic.json()
  assert.ok(Array.isArray(listPayload.items))
  const found = listPayload.items.find(item => item.public_slug === publicSlug)
  assert.ok(found)
  assert.equal(found.label, 'Open Canopy')

  const detailPublic = await app.inject({
    method: 'GET',
    url: `/biosystem/gallery/${publicSlug}`,
    headers: { authorization: `Bearer ${userAToken}` }
  })
  assert.equal(detailPublic.statusCode, 200)
  assert.equal(detailPublic.json().label, 'Open Canopy')
  assert.equal(detailPublic.json().public_author_name, 'Author A')

  const privateBySlug = await app.inject({
    method: 'GET',
    url: '/biosystem/gallery/private-moss',
    headers: { authorization: `Bearer ${userAToken}` }
  })
  assert.equal(privateBySlug.statusCode, 404)
})

test('/biosystem routes require JWT authentication', async () => {
  const noAuthList = await app.inject({ method: 'GET', url: '/biosystem' })
  assert.equal(noAuthList.statusCode, 401)

  const noAuthCreate = await app.inject({
    method: 'POST',
    url: '/biosystem',
    payload: { label: 'No Auth' }
  })
  assert.equal(noAuthCreate.statusCode, 401)
})

