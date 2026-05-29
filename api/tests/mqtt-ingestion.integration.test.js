'use strict'

const { test, describe, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { MongoMemoryServer } = require('mongodb-memory-server')
const { MongoClient, ObjectId } = require('mongodb')
const MqttIngestionService = require('../src/services/mqtt-ingestion-service')

let mongod
let mongoClient
let db
let service
let deviceDoc

const DEVICE_ID = new ObjectId()
const MAC = 'AA:BB:CC:DD:EE:FF'

before(async () => {
  mongod = await MongoMemoryServer.create()
  mongoClient = new MongoClient(mongod.getUri())
  await mongoClient.connect()
  db = mongoClient.db('phasmida_ingestion_test')

  // Create collections + indexes matching mongodb.js
  await db.createCollection('telemetry', {
    timeseries: { timeField: 'timestamp', metaField: 'meta', granularity: 'seconds' }
  })
  await db.createCollection('device_status')
  await db.collection('device_status').createIndex({ device_id: 1 }, { unique: true })
  await db.createCollection('device_events')
  await db.collection('device_events').createIndex({ device_id: 1, ts: -1 })
  await db.createCollection('command_log')
  await db.collection('command_log').createIndex({ cmdId: 1 }, { unique: true })
  await db.collection('command_log').createIndex({ device_id: 1 })
  await db.createCollection('devices')

  deviceDoc = {
    _id: DEVICE_ID,
    mac_address: MAC,
    status: 'active'
  }
  await db.collection('devices').insertOne(deviceDoc)

  const noopLog = {
    debug: () => {},
    info: () => {},
    warn: () => {},
    error: () => {}
  }
  service = new MqttIngestionService(db, noopLog)
})

after(async () => {
  if (service) service.stop()
  if (mongoClient) await mongoClient.close()
  if (mongod) await mongod.stop()
})

// ── telemetry ───────────────────────────────────────────────────────────────

describe('handleTelemetry', () => {
  test('stores valid telemetry payload', async () => {
    const payload = JSON.stringify({
      msgId: 'msg-001',
      ts: '2026-04-30T10:00:00.000Z',
      measurements: [
        { metric: 'temperature', value: 22.5 },
        { metric: 'humidity', value: 55 }
      ]
    })

    await service.handleTelemetry(deviceDoc, payload, Buffer.byteLength(payload))

    const docs = await db.collection('telemetry').find({}).toArray()
    assert.equal(docs.length, 1)
    assert.equal(docs[0].temperature, 22.5)
    assert.equal(docs[0].humidity, 55)
    assert.deepEqual(docs[0].meta.device_id, DEVICE_ID)
  })

  test('deduplicates telemetry with same msgId within 5 minutes', async () => {
    await db.collection('telemetry').deleteMany({})

    const payload = JSON.stringify({
      msgId: 'msg-dup',
      measurements: [{ metric: 'temperature', value: 25 }]
    })

    await service.handleTelemetry(deviceDoc, payload, Buffer.byteLength(payload))
    await service.handleTelemetry(deviceDoc, payload, Buffer.byteLength(payload))

    const docs = await db.collection('telemetry').find({}).toArray()
    assert.equal(docs.length, 1, 'duplicate should not be stored')
  })

  test('discards payload with duplicate metric in measurements', async () => {
    await db.collection('telemetry').deleteMany({})

    const payload = JSON.stringify({
      msgId: 'msg-dupmetric',
      measurements: [
        { metric: 'temperature', value: 22 },
        { metric: 'temperature', value: 23 }
      ]
    })

    await service.handleTelemetry(deviceDoc, payload, Buffer.byteLength(payload))

    const docs = await db.collection('telemetry').find({}).toArray()
    assert.equal(docs.length, 0, 'duplicate metric payload should be discarded')
  })

  test('discards payload larger than 8192 bytes', async () => {
    await db.collection('telemetry').deleteMany({})

    const big = 'x'.repeat(8193)
    await service.handleTelemetry(deviceDoc, big, 8193)

    const docs = await db.collection('telemetry').find({}).toArray()
    assert.equal(docs.length, 0)
  })

  test('discards invalid JSON', async () => {
    await db.collection('telemetry').deleteMany({})

    await service.handleTelemetry(deviceDoc, 'not-json', 9)

    const docs = await db.collection('telemetry').find({}).toArray()
    assert.equal(docs.length, 0)
  })

  test('stores telemetry without msgId (no dedup key)', async () => {
    await db.collection('telemetry').deleteMany({})

    const payload = JSON.stringify({
      measurements: [{ metric: 'pressure', value: 1013 }]
    })

    await service.handleTelemetry(deviceDoc, payload, Buffer.byteLength(payload))
    await service.handleTelemetry(deviceDoc, payload, Buffer.byteLength(payload))

    const docs = await db.collection('telemetry').find({}).toArray()
    assert.equal(docs.length, 2, 'without msgId both inserts should go through')
  })
})

// ── status ──────────────────────────────────────────────────────────────────

describe('handleStatus', () => {
  test('upserts online status', async () => {
    const payload = JSON.stringify({
      state: 'online',
      ts: '2026-04-30T10:05:00.000Z',
      fwVersion: '1.2.3',
      ip: '192.168.1.10'
    })

    await service.handleStatus(deviceDoc, payload)

    const doc = await db.collection('device_status').findOne({ device_id: DEVICE_ID })
    assert.ok(doc)
    assert.equal(doc.online, true)
    assert.equal(doc.fw_version, '1.2.3')
    assert.equal(doc.ip, '192.168.1.10')
  })

  test('upserts offline (graceful) status', async () => {
    const payload = JSON.stringify({
      state: 'offline',
      ts: '2026-04-30T10:10:00.000Z',
      reason: 'shutdown'
    })

    await service.handleStatus(deviceDoc, payload)

    const doc = await db.collection('device_status').findOne({ device_id: DEVICE_ID })
    assert.equal(doc.online, false)
    assert.equal(doc.offline_reason, 'shutdown')
    assert.ok(doc.last_offline_at)
  })

  test('updates same document for same device (upsert, not insert)', async () => {
    await service.handleStatus(deviceDoc, JSON.stringify({ state: 'online' }))
    await service.handleStatus(deviceDoc, JSON.stringify({ state: 'offline' }))

    const count = await db.collection('device_status').countDocuments({ device_id: DEVICE_ID })
    assert.equal(count, 1, 'should always be exactly one document per device')
  })

  test('discards invalid JSON', async () => {
    const before = await db.collection('device_status').findOne({ device_id: DEVICE_ID })
    await service.handleStatus(deviceDoc, 'bad-json')
    const after = await db.collection('device_status').findOne({ device_id: DEVICE_ID })
    assert.deepEqual(before.updated_at, after.updated_at)
  })
})

// ── events ──────────────────────────────────────────────────────────────────

describe('handleEvents', () => {
  test('stores valid events payload', async () => {
    const payload = JSON.stringify({
      msgId: 'evt-001',
      ts: '2026-04-30T10:15:00.000Z',
      events: [{ type: 'alarm', code: 'HIGH_TEMP' }]
    })

    await service.handleEvents(deviceDoc, payload)

    const docs = await db.collection('device_events').find({ device_id: DEVICE_ID }).toArray()
    assert.equal(docs.length, 1)
    assert.equal(docs[0].events[0].type, 'alarm')
  })

  test('deduplicates events with same msgId', async () => {
    await db.collection('device_events').deleteMany({ device_id: DEVICE_ID })

    const payload = JSON.stringify({
      msgId: 'evt-dup',
      events: [{ type: 'info', code: 'BOOT' }]
    })

    await service.handleEvents(deviceDoc, payload)
    await service.handleEvents(deviceDoc, payload)

    const count = await db.collection('device_events').countDocuments({ device_id: DEVICE_ID })
    assert.equal(count, 1)
  })

  test('discards invalid JSON', async () => {
    await db.collection('device_events').deleteMany({ device_id: DEVICE_ID })
    await service.handleEvents(deviceDoc, 'not-json')
    const count = await db.collection('device_events').countDocuments({ device_id: DEVICE_ID })
    assert.equal(count, 0)
  })

  test('discards payload without events array', async () => {
    await db.collection('device_events').deleteMany({ device_id: DEVICE_ID })
    await service.handleEvents(deviceDoc, JSON.stringify({ msgId: 'x', ts: new Date() }))
    const count = await db.collection('device_events').countDocuments({ device_id: DEVICE_ID })
    assert.equal(count, 0)
  })

  test('updates device capability to enabled on rgb verification confirmed result', async () => {
    await db.collection('devices').updateOne(
      { _id: DEVICE_ID },
      {
        $set: {
          'capabilities.lighting.rgbStatus': 'pending_verification',
          'capabilities.lighting.lastSessionId': 'rgbv_evt_1',
          'capabilities.lighting.lastAttemptAt': new Date()
        }
      }
    )

    const payload = JSON.stringify({
      msgId: 'evt-rgb-confirmed',
      type: 'rgb-verification-result',
      sessionId: 'rgbv_evt_1',
      result: 'confirmed'
    })

    await service.handleEvents(deviceDoc, payload)

    const updatedDevice = await db.collection('devices').findOne({ _id: DEVICE_ID })
    assert.equal(updatedDevice.capabilities?.lighting?.rgbStatus, 'enabled')
    assert.equal(updatedDevice.capabilities?.lighting?.lastSessionId, null)
    assert.equal(updatedDevice.capabilities?.lighting?.verificationMethod, 'soft-hotplug')
    assert.ok(updatedDevice.capabilities?.lighting?.verifiedAt)
  })

  test('updates device capability to disabled on rgb verification rejected result', async () => {
    await db.collection('devices').updateOne(
      { _id: DEVICE_ID },
      {
        $set: {
          'capabilities.lighting.rgbStatus': 'pending_verification',
          'capabilities.lighting.lastSessionId': 'rgbv_evt_2',
          'capabilities.lighting.lastAttemptAt': new Date()
        }
      }
    )

    const payload = JSON.stringify({
      msgId: 'evt-rgb-rejected',
      type: 'rgb-verification-result',
      sessionId: 'rgbv_evt_2',
      result: 'rejected'
    })

    await service.handleEvents(deviceDoc, payload)

    const updatedDevice = await db.collection('devices').findOne({ _id: DEVICE_ID })
    assert.equal(updatedDevice.capabilities?.lighting?.rgbStatus, 'disabled')
    assert.equal(updatedDevice.capabilities?.lighting?.lastSessionId, null)
  })

  test('updates device capability to unknown on rgb verification timeout result', async () => {
    await db.collection('devices').updateOne(
      { _id: DEVICE_ID },
      {
        $set: {
          'capabilities.lighting.rgbStatus': 'pending_verification',
          'capabilities.lighting.lastSessionId': 'rgbv_evt_3',
          'capabilities.lighting.lastAttemptAt': new Date()
        }
      }
    )

    const payload = JSON.stringify({
      msgId: 'evt-rgb-timeout',
      type: 'rgb-verification-result',
      sessionId: 'rgbv_evt_3',
      result: 'timeout'
    })

    await service.handleEvents(deviceDoc, payload)

    const updatedDevice = await db.collection('devices').findOne({ _id: DEVICE_ID })
    assert.equal(updatedDevice.capabilities?.lighting?.rgbStatus, 'unknown')
    assert.equal(updatedDevice.capabilities?.lighting?.lastSessionId, null)
  })

  test('ignores rgb verification event when session id does not match active session', async () => {
    await db.collection('devices').updateOne(
      { _id: DEVICE_ID },
      {
        $set: {
          'capabilities.lighting.rgbStatus': 'pending_verification',
          'capabilities.lighting.lastSessionId': 'rgbv_expected',
          'capabilities.lighting.lastAttemptAt': new Date()
        }
      }
    )

    const payload = JSON.stringify({
      msgId: 'evt-rgb-mismatch',
      type: 'rgb-verification-result',
      sessionId: 'rgbv_other',
      result: 'confirmed'
    })

    await service.handleEvents(deviceDoc, payload)

    const updatedDevice = await db.collection('devices').findOne({ _id: DEVICE_ID })
    assert.equal(updatedDevice.capabilities?.lighting?.rgbStatus, 'pending_verification')
    assert.equal(updatedDevice.capabilities?.lighting?.lastSessionId, 'rgbv_expected')
  })
})

// ── cmd/ack ──────────────────────────────────────────────────────────────────

describe('handleCmdAck', () => {
  test('upserts command_log with acked_at', async () => {
    const cmdId = 'cmd-' + Date.now()
    const payload = JSON.stringify({
      cmdId,
      status: 'ok',
      ts: '2026-04-30T10:20:00.000Z'
    })

    await service.handleCmdAck(deviceDoc, payload)

    const doc = await db.collection('command_log').findOne({ cmdId })
    assert.ok(doc)
    assert.equal(doc.ack_status, 'ok')
    assert.ok(doc.acked_at)
    assert.deepEqual(doc.device_id, DEVICE_ID)
  })

  test('discards ack without cmdId', async () => {
    const payload = JSON.stringify({ status: 'ok' })
    await service.handleCmdAck(deviceDoc, payload)
    // no error thrown — this is a discard-and-log scenario
  })

  test('discards invalid JSON', async () => {
    await service.handleCmdAck(deviceDoc, 'bad')
    // no error thrown
  })

  test('persists camera orientation ack result to device document', async () => {
    const cmdId = 'cmd-orientation-' + Date.now()
    await db.collection('command_log').insertOne({
      device_id: DEVICE_ID,
      cmdId,
      command_type: 'set-camera-orientation',
      status: 'sent',
      issued_at: new Date()
    })

    const payload = JSON.stringify({
      cmdId,
      status: 'ok',
      ts: '2026-04-30T10:20:00.000Z',
      result: {
        rotation: 180,
        vflip: 1,
        hmirror: 1,
        appliedAt: 1778149200000
      }
    })

    await service.handleCmdAck(deviceDoc, payload)

    const updatedDevice = await db.collection('devices').findOne({ _id: DEVICE_ID })
    assert.equal(updatedDevice.capabilities?.camera?.orientation?.rotation, 180)
    assert.equal(updatedDevice.capabilities?.camera?.orientation?.vflip, 1)
    assert.equal(updatedDevice.capabilities?.camera?.orientation?.hmirror, 1)
    assert.ok(updatedDevice.capabilities?.camera?.orientation?.appliedAt)
  })
})
