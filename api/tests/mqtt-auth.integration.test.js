'use strict'

const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { MongoMemoryServer } = require('mongodb-memory-server')
const { ObjectId } = require('mongodb')

let mongod
let app
let activeApiKey

before(async () => {
  mongod = await MongoMemoryServer.create()

  process.env.PORT = '3002'
  process.env.NODE_ENV = 'test'
  process.env.MONGO_URI = mongod.getUri()
  process.env.MONGO_DB = 'phasmida_mqtt_auth_test'
  process.env.SERVICE_NAME = 'phasmida-api'
  process.env.VERSION = '0.1.0'
  process.env.JWT_SECRET = 'test-super-secret-jwt-key-789'
  process.env.MQTT_BACKEND_PASSWORD = 'test-mqtt-backend-password-789'
  process.env.MQTT_BROKER_URL = 'mqtt://127.0.0.1:11883'
  process.env.JWT_EXPIRES_IN = '1h'
  process.env.AZURE_STORAGE_CONNECTION_STRING = 'UseDevelopmentStorage=true'

  const buildApp = require('../src/app')
  app = await buildApp({ logger: false })

  activeApiKey = 'a'.repeat(64)
  const revokedApiKey = 'b'.repeat(64)

  const now = new Date()
  const keyRows = await app.mongo.db.collection('api_keys').insertMany([
    {
      api_key: activeApiKey,
      status: 'active',
      device_type: 'GAD-CLIMATE-01',
      key_type: 'bundled',
      label: null,
      notes: null,
      created_at: now,
      created_by: 'system',
      owner_user_id: null,
      bound_device_id: null,
      revoked_at: null,
      revoked_by: null
    },
    {
      api_key: revokedApiKey,
      status: 'revoked',
      device_type: 'GAD-CLIMATE-01',
      key_type: 'bundled',
      label: null,
      notes: null,
      created_at: now,
      created_by: 'system',
      owner_user_id: null,
      bound_device_id: null,
      revoked_at: now,
      revoked_by: null
    }
  ])

  const activeKeyId = keyRows.insertedIds[0]
  const revokedKeyId = keyRows.insertedIds[1]

  const activeDeviceId = new ObjectId()
  const revokedDeviceId = new ObjectId()

  await app.mongo.db.collection('devices').insertMany([
    {
      _id: activeDeviceId,
      api_key_id: activeKeyId,
      pairing_code: 'ABCD2345',
      status: 'active',
      device_type: 'GAD-CLIMATE-01',
      key_type: 'bundled',
      mac_address: 'AA:BB:CC:DD:EE:FF',
      bound_at: new Date(),
      owner_id: null,
      claimed_at: null,
      label: null,
      notes: null,
      created_at: new Date(),
      last_seen_at: null
    },
    {
      _id: revokedDeviceId,
      api_key_id: revokedKeyId,
      pairing_code: 'EFGH6789',
      status: 'revoked',
      device_type: 'GAD-CLIMATE-01',
      key_type: 'bundled',
      mac_address: '11:22:33:44:55:66',
      bound_at: new Date(),
      owner_id: null,
      claimed_at: null,
      label: null,
      notes: null,
      created_at: new Date(),
      last_seen_at: null
    }
  ])

  await app.mongo.db.collection('api_keys').updateMany(
    { _id: { $in: [activeKeyId, revokedKeyId] } },
    [
      {
        $set: {
          bound_device_id: {
            $cond: [
              { $eq: ['$_id', activeKeyId] },
              activeDeviceId,
              revokedDeviceId
            ]
          }
        }
      }
    ]
  )
})

after(async () => {
  if (app) await app.close()
  if (mongod) await mongod.stop()
})

test('POST /internal/mqtt-auth/user allows active device with valid key', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/internal/mqtt-auth/user',
    payload: {
      username: 'aabbccddeeff',
      password: activeApiKey,
      clientid: 'phasmida-aabbccddeeff'
    }
  })

  assert.equal(response.statusCode, 200)
})

test('POST /internal/mqtt-auth/user denies revoked device', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/internal/mqtt-auth/user',
    payload: {
      username: '112233445566',
      password: 'b'.repeat(64),
      clientid: 'phasmida-112233445566'
    }
  })

  assert.equal(response.statusCode, 403)
})

test('POST /internal/mqtt-auth/user allows backend user with matching password', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/internal/mqtt-auth/user',
    payload: {
      username: 'phasmida',
      password: 'test-mqtt-backend-password-789',
      clientid: 'phasmida-backend-instance'
    }
  })

  assert.equal(response.statusCode, 200)
})

test('POST /internal/mqtt-auth/user denies backend user with wrong password', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/internal/mqtt-auth/user',
    payload: {
      username: 'phasmida',
      password: 'wrong-password',
      clientid: 'phasmida-backend-instance'
    }
  })

  assert.equal(response.statusCode, 403)
})

test('POST /internal/mqtt-auth/user denies invalid slug username', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/internal/mqtt-auth/user',
    payload: {
      username: 'AA:BB:CC:DD:EE:FF',
      password: activeApiKey,
      clientid: 'phasmida-aabbccddeeff'
    }
  })

  assert.equal(response.statusCode, 403)
})

test('POST /internal/mqtt-auth/user denies unknown API key that is not in device or key registry', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/internal/mqtt-auth/user',
    payload: {
      username: 'abcdefabcdef',
      password: 'f'.repeat(64),
      clientid: 'phasmida-abcdefabcdef'
    }
  })

  assert.equal(response.statusCode, 403)
})

test('POST /internal/mqtt-auth/user auto-registers device when API key exists in key registry', async () => {
  const registryApiKey = 'd'.repeat(64)
  await app.mongo.db.collection('api_keys').insertOne({
    api_key: registryApiKey,
    status: 'active',
    device_type: 'GAD-CLIMATE-01',
    key_type: 'bundled',
    label: 'Factory key device',
    notes: 'Factory imported key',
    created_at: new Date()
  })

  const response = await app.inject({
    method: 'POST',
    url: '/internal/mqtt-auth/user',
    payload: {
      username: '123456abcdef',
      password: registryApiKey,
      clientid: 'phasmida-123456abcdef'
    }
  })

  assert.equal(response.statusCode, 200)

  const keyEntry = await app.mongo.db.collection('api_keys').findOne({ api_key: registryApiKey })
  const persisted = await app.mongo.db.collection('devices').findOne({ api_key_id: keyEntry._id })
  assert.ok(persisted, 'device should be created from registry key')
  assert.equal(persisted.mac_address, '12:34:56:AB:CD:EF')
  assert.equal(persisted.label, 'Factory key device')

  assert.ok(keyEntry.bound_device_id, 'registry key should be linked to created device')
  assert.equal(String(persisted.api_key_id), String(keyEntry._id), 'device should reference key entry by api_key_id')
})

test('POST /internal/mqtt-auth/user denies registry key with revoked status', async () => {
  const revokedRegistryKey = 'e'.repeat(64)
  await app.mongo.db.collection('api_keys').insertOne({
    api_key: revokedRegistryKey,
    status: 'revoked',
    device_type: 'GAD-CLIMATE-01',
    key_type: 'bundled',
    created_at: new Date()
  })

  const response = await app.inject({
    method: 'POST',
    url: '/internal/mqtt-auth/user',
    payload: {
      username: 'aaaaaaaaaaab',
      password: revokedRegistryKey,
      clientid: 'phasmida-aaaaaaaaaaab'
    }
  })

  assert.equal(response.statusCode, 403)
  const revokedKeyEntry = await app.mongo.db.collection('api_keys').findOne({ api_key: revokedRegistryKey })
  const persisted = await app.mongo.db.collection('devices').findOne({ api_key_id: revokedKeyEntry._id })
  assert.equal(persisted, null, 'no device should be created from revoked key')
})

test('POST /internal/mqtt-auth/user denies auto-register when MAC already bound to another device', async () => {
  const collidingRegistryKey = 'f'.repeat(64)
  await app.mongo.db.collection('api_keys').insertOne({
    api_key: collidingRegistryKey,
    status: 'active',
    device_type: 'GAD-CLIMATE-01',
    key_type: 'bundled',
    created_at: new Date()
  })

  // MAC AA:BB:CC:DD:EE:FF is already taken by the seeded activeApiKey device.
  const response = await app.inject({
    method: 'POST',
    url: '/internal/mqtt-auth/user',
    payload: {
      username: 'aabbccddeeff',
      password: collidingRegistryKey,
      clientid: 'phasmida-aabbccddeeff'
    }
  })

  assert.equal(response.statusCode, 403)
  const collidingKeyEntry = await app.mongo.db.collection('api_keys').findOne({ api_key: collidingRegistryKey })
  const persisted = await app.mongo.db.collection('devices').findOne({ api_key_id: collidingKeyEntry._id })
  assert.equal(persisted, null, 'no device should be created when MAC is already bound')
})

test('POST /internal/mqtt-auth/user binds MAC on first connect when mac_address is null', async () => {
  const unboundApiKey = 'c'.repeat(64)
  const now = new Date()
  const keyInsert = await app.mongo.db.collection('api_keys').insertOne({
    api_key: unboundApiKey,
    status: 'active',
    device_type: 'GAD-CLIMATE-01',
    key_type: 'bundled',
    label: null,
    notes: null,
    created_at: now,
    created_by: 'system',
    owner_user_id: null,
    bound_device_id: null,
    revoked_at: null,
    revoked_by: null
  })
  const unboundKeyId = keyInsert.insertedId

  const deviceInsert = await app.mongo.db.collection('devices').insertOne({
    api_key_id: unboundKeyId,
    pairing_code: 'IJKL2345',
    status: 'active',
    device_type: 'GAD-CLIMATE-01',
    key_type: 'bundled',
    mac_address: null,
    bound_at: null,
    owner_id: null,
    claimed_at: null,
    label: null,
    notes: null,
    created_at: new Date(),
    last_seen_at: null
  })
  await app.mongo.db.collection('api_keys').updateOne(
    { _id: unboundKeyId },
    { $set: { bound_device_id: deviceInsert.insertedId } }
  )

  const response = await app.inject({
    method: 'POST',
    url: '/internal/mqtt-auth/user',
    payload: {
      username: '7788aabbccdd',
      password: unboundApiKey,
      clientid: 'phasmida-7788aabbccdd'
    }
  })

  assert.equal(response.statusCode, 200)

  const persisted = await app.mongo.db.collection('devices').findOne({ api_key_id: unboundKeyId })
  assert.equal(persisted.mac_address, '77:88:AA:BB:CC:DD')
  assert.ok(persisted.bound_at instanceof Date, 'bound_at should be a Date after first bind')

  const keyEntry = await app.mongo.db.collection('api_keys').findOne({ api_key: unboundApiKey })
  assert.equal(String(persisted.api_key_id), String(keyEntry._id), 'device should remain linked to canonical key id')

  // Second connect with the same MAC should still pass.
  const second = await app.inject({
    method: 'POST',
    url: '/internal/mqtt-auth/user',
    payload: {
      username: '7788aabbccdd',
      password: unboundApiKey,
      clientid: 'phasmida-7788aabbccdd'
    }
  })
  assert.equal(second.statusCode, 200)

  // Same key from a different MAC is rejected (anti-cloning).
  const conflict = await app.inject({
    method: 'POST',
    url: '/internal/mqtt-auth/user',
    payload: {
      username: '999999999999',
      password: unboundApiKey,
      clientid: 'phasmida-999999999999'
    }
  })
  assert.equal(conflict.statusCode, 403)
})

test('POST /internal/mqtt-auth/user denies bound device when slug does not match stored MAC', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/internal/mqtt-auth/user',
    payload: {
      username: '000000000000',
      password: activeApiKey,
      clientid: 'phasmida-000000000000'
    }
  })

  assert.equal(response.statusCode, 403)
})

test('POST /internal/mqtt-auth/acl allows device publish to own telemetry topic', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/internal/mqtt-auth/acl',
    payload: {
      username: 'aabbccddeeff',
      clientid: 'phasmida-aabbccddeeff',
      topic: 'phasmida/aabbccddeeff/telemetry',
      acc: 2
    }
  })

  assert.equal(response.statusCode, 200)
})

test('POST /internal/mqtt-auth/acl allows device subscribe (acc=4) to own cmd topic', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/internal/mqtt-auth/acl',
    payload: {
      username: 'aabbccddeeff',
      clientid: 'phasmida-aabbccddeeff',
      topic: 'phasmida/aabbccddeeff/cmd',
      acc: 4
    }
  })

  assert.equal(response.statusCode, 200)
})

test('POST /internal/mqtt-auth/acl denies device publish to other device topic', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/internal/mqtt-auth/acl',
    payload: {
      username: 'aabbccddeeff',
      clientid: 'phasmida-aabbccddeeff',
      topic: 'phasmida/ffffffffffff/telemetry',
      acc: 2
    }
  })

  assert.equal(response.statusCode, 403)
})

test('POST /internal/mqtt-auth/acl allows backend publish to status topic', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/internal/mqtt-auth/acl',
    payload: {
      username: 'phasmida',
      clientid: 'phasmida-backend-instance',
      topic: 'phasmida/aabbccddeeff/status',
      acc: 2
    }
  })

  assert.equal(response.statusCode, 200)
})

test('POST /internal/mqtt-auth/acl allows backend subscribe (acc=4) to uplink topics', async () => {
  const topics = ['telemetry', 'status', 'events', 'cmd/ack']
  for (const tail of topics) {
    const response = await app.inject({
      method: 'POST',
      url: '/internal/mqtt-auth/acl',
      payload: {
        username: 'phasmida',
        clientid: 'phasmida-backend-instance',
        topic: `phasmida/+/${tail}`,
        acc: 4
      }
    })
    assert.equal(response.statusCode, 200, `expected 200 for acc=4 on topic phasmida/+/${tail}`)
  }
})

test('POST /internal/mqtt-auth/acl denies topic outside phasmida prefix', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/internal/mqtt-auth/acl',
    payload: {
      username: 'phasmida',
      clientid: 'phasmida-backend-instance',
      topic: 'other/topic',
      acc: 1
    }
  })

  assert.equal(response.statusCode, 403)
})

test('POST /internal/mqtt-auth/* denies access from non-internal remote address', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/internal/mqtt-auth/user',
    remoteAddress: '203.0.113.10',
    payload: {
      username: 'aabbccddeeff',
      password: activeApiKey,
      clientid: 'phasmida-aabbccddeeff'
    }
  })

  assert.equal(response.statusCode, 403)
})

test('POST /internal/mqtt-auth/user allows request from internal IPv6 ULA remote address', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/internal/mqtt-auth/user',
    remoteAddress: 'fd97:5b30:ea5d::2',
    payload: {
      username: 'phasmida',
      password: 'test-mqtt-backend-password-789',
      clientid: 'phasmida-backend-instance'
    }
  })

  assert.equal(response.statusCode, 200)
})

test('MQTT_BACKEND_PASSWORD shorter than 8 chars fails app boot', async () => {
  let localApp

  process.env.MQTT_BACKEND_PASSWORD = 'short7!'

  try {
    const buildApp = require('../src/app')
    await assert.rejects(async () => {
      localApp = await buildApp({ logger: false })
    })
  } finally {
    if (localApp) {
      await localApp.close()
    }
    process.env.MQTT_BACKEND_PASSWORD = 'test-mqtt-backend-password-789'
  }
})

test('/internal/mqtt-auth routes are hidden from OpenAPI spec', async () => {
  const response = await app.inject({
    method: 'GET',
    url: '/swagger/json'
  })

  assert.equal(response.statusCode, 200)
  const spec = response.json()
  assert.equal(Object.keys(spec.paths).some(path => path.startsWith('/internal/mqtt-auth')), false)
})
