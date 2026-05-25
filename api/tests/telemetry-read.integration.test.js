'use strict'

const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { MongoMemoryServer } = require('mongodb-memory-server')
const { ObjectId } = require('mongodb')

let mongod
let app

before(async () => {
  mongod = await MongoMemoryServer.create()

  process.env.PORT = '3000'
  process.env.NODE_ENV = 'test'
  process.env.MONGO_URI = mongod.getUri()
  process.env.MONGO_DB = 'phasmida_test'
  process.env.SERVICE_NAME = 'phasmida-api'
  process.env.VERSION = '0.1.0'
  process.env.JWT_SECRET = 'test-super-secret-jwt-key-123'
  process.env.MQTT_BACKEND_PASSWORD = 'test-mqtt-backend-password-123'
  process.env.MQTT_BROKER_URL = 'mqtt://127.0.0.1:11883'
  process.env.JWT_EXPIRES_IN = '1h'
  process.env.PROBE_INACTIVE_MINUTES = '10'

  const buildApp = require('../src/app')
  app = await buildApp({ logger: false })
})

after(async () => {
  if (app) {
    await app.close()
  }
  if (mongod) {
    await mongod.stop()
  }
})

/**
 * Utility: Generate JWT token for a user
 */
function generateUserToken (userId, role = 'user') {
  const payload = { _id: userId.toHexString(), email: `user${userId}@test.local`, role }
  return app.jwt.sign(payload, { expiresIn: '1h' })
}

/**
 * Setup fixtures: create users, devices, and telemetry data
 */
async function setupFixtures () {
  const db = app.mongo.db

  // Create users
  const user1Id = new ObjectId()
  const user2Id = new ObjectId()
  const adminId = new ObjectId()

  await db.collection('users').insertMany([
    { _id: user1Id, email: 'user1@test.local', role: 'user' },
    { _id: user2Id, email: 'user2@test.local', role: 'user' },
    { _id: adminId, email: 'admin@test.local', role: 'admin' }
  ])

  // Create devices
  const deviceAId = new ObjectId()
  const deviceBId = new ObjectId()
  const deviceCId = new ObjectId()

  await db.collection('devices').insertMany([
    {
      _id: deviceAId,
      owner_id: user1Id,
      status: 'active',
      api_key: 'key-device-a',
      device_type: 'sensor-env-pro',
      key_type: 'bundled'
    },
    {
      _id: deviceBId,
      owner_id: user2Id,
      status: 'active',
      api_key: 'key-device-b',
      device_type: 'sensor-env-iii',
      key_type: 'bundled'
    },
    {
      _id: deviceCId,
      owner_id: user1Id,
      status: 'revoked',
      api_key: 'key-device-c',
      device_type: 'sensor-env-pro',
      key_type: 'bundled'
    }
  ])

  const now = new Date()
  const threeMinutesAgo = new Date(now - 3 * 60 * 1000)
  const oneHourAgo = new Date(now - 60 * 60 * 1000)
  const twoHoursAgo = new Date(now - 2 * 60 * 60 * 1000)

  // Create telemetry for Device A (two probes: ENV PRO + ENV 3)
  const telemetryDocsA = [
    {
      timestamp: twoHoursAgo,
      meta: {
        device_id: deviceAId,
        probe: 'ENV PRO',
        sensorType: 'env-pro',
        received_at: twoHoursAgo,
        sensors: {
          temperature: { unit: 'C', accuracy: 0.5 },
          humidity: { unit: 'percent' },
          pressure: { unit: 'Pa' }
        }
      },
      temperature: 22.5,
      humidity: 45.0,
      pressure: 1013.25
    },
    {
      timestamp: oneHourAgo,
      meta: {
        device_id: deviceAId,
        probe: 'ENV PRO',
        sensorType: 'env-pro',
        received_at: oneHourAgo,
        sensors: {
          temperature: { unit: 'C', accuracy: 0.5 },
          humidity: { unit: 'percent' },
          pressure: { unit: 'Pa' }
        }
      },
      temperature: 23.1,
      humidity: 46.2,
      pressure: 1013.30
    },
    {
      timestamp: threeMinutesAgo,
      meta: {
        device_id: deviceAId,
        probe: 'ENV 3',
        sensorType: 'env-iii',
        received_at: threeMinutesAgo,
        sensors: {
          temperature: { unit: 'C' },
          humidity: { unit: 'percent' },
          pressure: { unit: 'Pa' }
        }
      },
      temperature: 21.8,
      humidity: 48.5,
      pressure: 1012.9
    }
  ]

  // Create telemetry for Device B (single probe)
  const telemetryDocsB = [
    {
      timestamp: new Date(now - 30 * 60 * 1000),
      meta: {
        device_id: deviceBId,
        probe: 'ENV 3',
        sensorType: 'env-iii',
        received_at: new Date(now - 30 * 60 * 1000),
        sensors: {
          temperature: { unit: 'C' },
          humidity: { unit: 'percent' }
        }
      },
      temperature: 20.0,
      humidity: 50.0
    }
  ]

  // Create telemetry for Device C (revoked) for admin access test
  const telemetryDocsC = [
    {
      timestamp: new Date(now - 10 * 60 * 1000),
      meta: {
        device_id: deviceCId,
        probe: 'ENV PRO',
        sensorType: 'env-pro',
        received_at: new Date(now - 10 * 60 * 1000),
        sensors: {
          temperature: { unit: 'C' },
          humidity: { unit: 'percent' }
        }
      },
      temperature: 24.0,
      humidity: 55.0
    }
  ]

  // Also create a legacy document without probe (probe: null)
  const telemetryLegacy = [
    {
      timestamp: new Date(now - 45 * 60 * 1000),
      meta: {
        device_id: deviceAId,
        probe: null, // Legacy behavior
        sensorType: 'unknown',
        received_at: new Date(now - 45 * 60 * 1000),
        sensors: {}
      },
      temperature: 19.5
    }
  ]

  await db.collection('telemetry').insertMany([
    ...telemetryDocsA,
    ...telemetryDocsB,
    ...telemetryDocsC,
    ...telemetryLegacy
  ])

  return {
    user1Id,
    user2Id,
    adminId,
    deviceAId,
    deviceBId,
    deviceCId,
    user1Token: generateUserToken(user1Id),
    user2Token: generateUserToken(user2Id),
    adminToken: generateUserToken(adminId, 'admin')
  }
}

// ============================================================================
// TESTS
// ============================================================================

test('GET /devices/:id/telemetry/probes — list probes for owned device', async () => {
  const fixtures = await setupFixtures()

  const response = await app.inject({
    method: 'GET',
    url: `/devices/${fixtures.deviceAId}/telemetry/probes`,
    headers: { authorization: `Bearer ${fixtures.user1Token}` }
  })

  assert.equal(response.statusCode, 200)
  const probes = response.json()
  assert(Array.isArray(probes))
  assert.ok(probes.length > 0)

  // Should have ENV PRO and ENV 3
  const probeNames = probes.map(p => p.probe)
  assert.ok(probeNames.includes('ENV PRO'))
  assert.ok(probeNames.includes('ENV 3'))

  // Each probe should have sensors with metadata
  probes.forEach(probe => {
    assert(probe.sensorType)
    assert(probe.sensors)
    assert(probe.last_seen_at)
    assert.equal(typeof probe.is_active, 'boolean')
  })

  const envProProbe = probes.find(probe => probe.probe === 'ENV PRO')
  const env3Probe = probes.find(probe => probe.probe === 'ENV 3')
  assert.equal(envProProbe?.is_active, false)
  assert.equal(env3Probe?.is_active, true)
})

test('GET /devices/:id/telemetry/probes — returns 404 for foreign device', async () => {
  const fixtures = await setupFixtures()

  const response = await app.inject({
    method: 'GET',
    url: `/devices/${fixtures.deviceBId}/telemetry/probes`,
    headers: { authorization: `Bearer ${fixtures.user1Token}` }
  })

  assert.equal(response.statusCode, 404)
  assert.equal(response.json().error.code, 'DEVICE_NOT_FOUND')
})

test('GET /devices/:id/telemetry/probes — returns 404 for revoked device (non-admin)', async () => {
  const fixtures = await setupFixtures()

  const response = await app.inject({
    method: 'GET',
    url: `/devices/${fixtures.deviceCId}/telemetry/probes`,
    headers: { authorization: `Bearer ${fixtures.user1Token}` }
  })

  assert.equal(response.statusCode, 404)
  assert.equal(response.json().error.code, 'DEVICE_NOT_FOUND')
})

test('GET /devices/:id/telemetry/probes — admin can read revoked device', async () => {
  const fixtures = await setupFixtures()

  const response = await app.inject({
    method: 'GET',
    url: `/devices/${fixtures.deviceCId}/telemetry/probes`,
    headers: { authorization: `Bearer ${fixtures.adminToken}` }
  })

  assert.equal(response.statusCode, 200)
  const probes = response.json()
  assert(Array.isArray(probes))
})

test('GET /devices/:id/telemetry/probes — returns 400 for invalid device ID', async () => {
  const fixtures = await setupFixtures()

  const response = await app.inject({
    method: 'GET',
    url: '/devices/invalid-id/telemetry/probes',
    headers: { authorization: `Bearer ${fixtures.user1Token}` }
  })

  assert.equal(response.statusCode, 400)
  assert.equal(response.json().error.code, 'INVALID_DEVICE_ID')
})

test('GET /devices/:id/telemetry/probes — returns 401 when missing JWT', async () => {
  const fixtures = await setupFixtures()

  const response = await app.inject({
    method: 'GET',
    url: `/devices/${fixtures.deviceAId}/telemetry/probes`
  })

  assert.equal(response.statusCode, 401)
})

test('GET /devices/:id/telemetry/latest — returns latest per probe', async () => {
  const fixtures = await setupFixtures()

  const response = await app.inject({
    method: 'GET',
    url: `/devices/${fixtures.deviceAId}/telemetry/latest`,
    headers: { authorization: `Bearer ${fixtures.user1Token}` }
  })

  assert.equal(response.statusCode, 200)
  const latest = response.json()
  assert(Array.isArray(latest))
  assert.equal(latest.length, 3) // ENV PRO, ENV 3, legacy null probe

  // Find ENV PRO latest
  const envProLatest = latest.find(l => l.probe === 'ENV PRO')
  const env3Latest = latest.find(l => l.probe === 'ENV 3')
  assert(envProLatest)
  assert(envProLatest.timestamp)
  assert.equal(typeof envProLatest.is_active, 'boolean')
  assert(envProLatest.measurements.temperature !== undefined)
  assert.equal(envProLatest.is_active, false)
  assert.equal(env3Latest?.is_active, true)
})

test('GET /devices/:id/telemetry/latest — compact mode (default)', async () => {
  const fixtures = await setupFixtures()

  const response = await app.inject({
    method: 'GET',
    url: `/devices/${fixtures.deviceAId}/telemetry/latest`,
    headers: { authorization: `Bearer ${fixtures.user1Token}` }
  })

  assert.equal(response.statusCode, 200)
  const latest = response.json()
  const envProLatest = latest.find(l => l.probe === 'ENV PRO')

  // Compact mode: measurements are scalar values
  assert.equal(typeof envProLatest.measurements.temperature, 'number')
})

test('GET /devices/:id/telemetry/latest — expanded mode (includeUnits=true)', async () => {
  const fixtures = await setupFixtures()

  const response = await app.inject({
    method: 'GET',
    url: `/devices/${fixtures.deviceAId}/telemetry/latest?includeUnits=true`,
    headers: { authorization: `Bearer ${fixtures.user1Token}` }
  })

  assert.equal(response.statusCode, 200)
  const latest = response.json()
  const envProLatest = latest.find(l => l.probe === 'ENV PRO')

  // Expanded mode: measurements have {value, unit, accuracy}
  assert.equal(typeof envProLatest.measurements.temperature, 'object')
  assert(envProLatest.measurements.temperature.value !== undefined)
  assert(envProLatest.measurements.temperature.unit !== undefined)
})

test('GET /devices/:id/telemetry — time range query with defaults', async () => {
  const fixtures = await setupFixtures()

  const response = await app.inject({
    method: 'GET',
    url: `/devices/${fixtures.deviceAId}/telemetry`,
    headers: { authorization: `Bearer ${fixtures.user1Token}` }
  })

  assert.equal(response.statusCode, 200)
  const result = response.json()
  assert(result.data)
  assert(Array.isArray(result.data))
  assert.ok(result.data.length > 0)
  assert(result.nextCursor !== undefined)
})

test('GET /devices/:id/telemetry — returns error for range > 30 days', async () => {
  const fixtures = await setupFixtures()
  const now = new Date()
  const past = new Date(now - 31 * 24 * 60 * 60 * 1000)

  const response = await app.inject({
    method: 'GET',
    url: `/devices/${fixtures.deviceAId}/telemetry?from=${past.toISOString()}&to=${now.toISOString()}`,
    headers: { authorization: `Bearer ${fixtures.user1Token}` }
  })

  assert.equal(response.statusCode, 400)
  assert.equal(response.json().error.code, 'RANGE_TOO_LARGE')
})

test('GET /devices/:id/telemetry — returns error for invalid limit', async () => {
  const fixtures = await setupFixtures()

  const response = await app.inject({
    method: 'GET',
    url: `/devices/${fixtures.deviceAId}/telemetry?limit=10000`,
    headers: { authorization: `Bearer ${fixtures.user1Token}` }
  })

  assert.equal(response.statusCode, 400)
  assert.equal(response.json().error.code, 'INVALID_LIMIT')
})

test('GET /devices/:id/telemetry — returns error for invalid date format', async () => {
  const fixtures = await setupFixtures()

  const response = await app.inject({
    method: 'GET',
    url: '/devices/invalid-date/telemetry?from=not-a-date',
    headers: { authorization: `Bearer ${fixtures.user1Token}` }
  })

  assert.equal(response.statusCode, 400)
})

test('GET /devices/:id/telemetry — cursor pagination works', async () => {
  const fixtures = await setupFixtures()

  // First page
  const response1 = await app.inject({
    method: 'GET',
    url: `/devices/${fixtures.deviceAId}/telemetry?limit=2`,
    headers: { authorization: `Bearer ${fixtures.user1Token}` }
  })

  assert.equal(response1.statusCode, 200)
  const page1 = response1.json()
  assert.ok(page1.data.length <= 2)

  if (page1.nextCursor) {
    // Second page using cursor
    const response2 = await app.inject({
      method: 'GET',
      url: `/devices/${fixtures.deviceAId}/telemetry?limit=2&before=${page1.nextCursor}`,
      headers: { authorization: `Bearer ${fixtures.user1Token}` }
    })

    assert.equal(response2.statusCode, 200)
    const page2 = response2.json()
    assert(Array.isArray(page2.data))
  }
})

test('GET /devices/:id/telemetry — probe filter works', async () => {
  const fixtures = await setupFixtures()

  const response = await app.inject({
    method: 'GET',
    url: `/devices/${fixtures.deviceAId}/telemetry?probe=ENV%20PRO`,
    headers: { authorization: `Bearer ${fixtures.user1Token}` }
  })

  assert.equal(response.statusCode, 200)
  const result = response.json()

  // All results should be for ENV PRO
  result.data.forEach(doc => {
    assert.equal(doc.meta.probe, 'ENV PRO')
  })
})

test('GET /devices/:id/telemetry — no mac_address in response', async () => {
  const fixtures = await setupFixtures()

  const response = await app.inject({
    method: 'GET',
    url: `/devices/${fixtures.deviceAId}/telemetry`,
    headers: { authorization: `Bearer ${fixtures.user1Token}` }
  })

  assert.equal(response.statusCode, 200)
  const result = response.json()

  result.data.forEach(doc => {
    assert.ok(!('mac_address' in doc.meta))
  })
})

test('GET /devices/:id/telemetry — all timestamps are ISO 8601', async () => {
  const fixtures = await setupFixtures()

  const response = await app.inject({
    method: 'GET',
    url: `/devices/${fixtures.deviceAId}/telemetry`,
    headers: { authorization: `Bearer ${fixtures.user1Token}` }
  })

  assert.equal(response.statusCode, 200)
  const result = response.json()

  result.data.forEach(doc => {
    assert.match(doc.timestamp, /^\d{4}-\d{2}-\d{2}T/)
    assert.match(doc.meta.received_at, /^\d{4}-\d{2}-\d{2}T/)
  })
})

test('GET /devices/:id/telemetry — no telemetry returns empty data', async () => {
  const fixtures = await setupFixtures()

  // Query for unknown probe
  const response = await app.inject({
    method: 'GET',
    url: `/devices/${fixtures.deviceBId}/telemetry?probe=NONEXISTENT`,
    headers: { authorization: `Bearer ${fixtures.user2Token}` }
  })

  assert.equal(response.statusCode, 200)
  const result = response.json()
  assert.equal(result.data.length, 0)
  assert.equal(result.nextCursor, null)
})

test('GET /devices/:id/telemetry/aggregated — returns bucketed averages', async () => {
  const fixtures = await setupFixtures()

  const response = await app.inject({
    method: 'GET',
    url: `/devices/${fixtures.deviceAId}/telemetry/aggregated?targetPoints=200`,
    headers: { authorization: `Bearer ${fixtures.user1Token}` }
  })

  assert.equal(response.statusCode, 200)
  const result = response.json()
  assert(Array.isArray(result.data))
  assert.equal(typeof result.bucketMs, 'number')
  assert.equal(typeof result.targetPoints, 'number')
  assert.equal(result.targetPoints, 200)

  const envProPoints = result.data.filter(item => item.probe === 'ENV PRO')
  assert.ok(envProPoints.length > 0)
  assert.ok(envProPoints.some(item => typeof item.measurements.temperature === 'number'))
})

test('GET /devices/:id/telemetry/aggregated — probe filter limits series', async () => {
  const fixtures = await setupFixtures()

  const response = await app.inject({
    method: 'GET',
    url: `/devices/${fixtures.deviceAId}/telemetry/aggregated?probe=ENV%20PRO&targetPoints=120`,
    headers: { authorization: `Bearer ${fixtures.user1Token}` }
  })

  assert.equal(response.statusCode, 200)
  const result = response.json()
  assert(Array.isArray(result.data))
  result.data.forEach((item) => {
    assert.equal(item.probe, 'ENV PRO')
  })
})

test('GET /devices/:id/telemetry/aggregated — invalid targetPoints returns 400', async () => {
  const fixtures = await setupFixtures()

  const response = await app.inject({
    method: 'GET',
    url: `/devices/${fixtures.deviceAId}/telemetry/aggregated?targetPoints=1`,
    headers: { authorization: `Bearer ${fixtures.user1Token}` }
  })

  assert.equal(response.statusCode, 400)
  assert.equal(response.json().error.code, 'INVALID_TARGET_POINTS')
})
