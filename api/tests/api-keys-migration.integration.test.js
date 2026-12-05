'use strict'

const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const bcrypt = require('bcryptjs')
const { MongoClient, ObjectId } = require('mongodb')
const { MongoMemoryServer } = require('mongodb-memory-server')
const { runMigration } = require('../scripts/migrate-device-api-keys')

let mongod
let app
let preSeedClient
let dbName
let ownerUserId
let preExistingApiKey
let preExistingDeviceId
let revokedDeviceApiKey
let revokedDeviceId

before(async () => {
  mongod = await MongoMemoryServer.create()
  const uri = mongod.getUri()
  dbName = 'phasmida_apikeys_migration_test'

  // Pre-seed users + devices BEFORE the app boots, so the migration runs
  // on a database that already contains legacy device.api_key rows.
  preSeedClient = new MongoClient(uri)
  await preSeedClient.connect()
  const db = preSeedClient.db(dbName)
  const passwordHash = await bcrypt.hash('TestPass!1', 12)
  const now = new Date()

  const userIns = await db.collection('users').insertOne({
    email: 'legacy-owner@example.com',
    password_hash: passwordHash,
    role: 'user',
    active: true,
    email_verified: true,
    email_verified_at: now,
    subscriptionTier: 'hobby',
    created_at: now,
    updated_at: now
  })
  ownerUserId = userIns.insertedId

  preExistingApiKey = crypto.randomBytes(32).toString('hex')
  const dev1 = await db.collection('devices').insertOne({
    api_key: preExistingApiKey,
    pairing_code: 'LEGACY-A001',
    device_type: 'sensor',
    key_type: 'static',
    status: 'active',
    mac_address: null,
    bound_at: null,
    owner_id: ownerUserId,
    biosystem_id: null,
    label: 'Living-room sensor',
    notes: null,
    hide_inactive_units: true,
    capabilities: {},
    claimed_at: now,
    last_seen_at: null,
    created_at: now,
    updated_at: now
  })
  preExistingDeviceId = dev1.insertedId

  revokedDeviceApiKey = crypto.randomBytes(32).toString('hex')
  const dev2 = await db.collection('devices').insertOne({
    api_key: revokedDeviceApiKey,
    pairing_code: 'LEGACY-A002',
    device_type: 'sensor',
    key_type: 'static',
    status: 'revoked',
    mac_address: null,
    bound_at: null,
    owner_id: ownerUserId,
    biosystem_id: null,
    label: 'Decommissioned sensor',
    notes: null,
    hide_inactive_units: true,
    capabilities: {},
    claimed_at: now,
    last_seen_at: null,
    created_at: now,
    updated_at: now
  })
  revokedDeviceId = dev2.insertedId

  // Unowned (system) device — must NOT be migrated.
  await db.collection('devices').insertOne({
    api_key: crypto.randomBytes(32).toString('hex'),
    pairing_code: 'PAIR-XYZ',
    device_type: 'sensor',
    key_type: 'static',
    status: 'active',
    mac_address: null,
    owner_id: null,
    biosystem_id: null,
    created_at: now
  })

  // Run one-time migration explicitly (no longer happens at app boot).
  await runMigration(db)

  process.env.PORT = '3014'
  process.env.NODE_ENV = 'test'
  process.env.MONGO_URI = uri
  process.env.MONGO_DB = dbName
  process.env.SERVICE_NAME = 'phasmida-api'
  process.env.VERSION = '0.1.0'
  process.env.JWT_SECRET = 'test-super-secret-jwt-key-mig'
  process.env.MQTT_BACKEND_PASSWORD = 'test-mqtt-backend-password-mig'
  process.env.MQTT_BROKER_URL = 'mqtt://127.0.0.1:11883'
  process.env.JWT_EXPIRES_IN = '1h'
  process.env.EMAIL_VERIFICATION_TOKEN_TTL_MINUTES = '60'
  process.env.AUTH_EXPOSE_VERIFICATION_TOKEN = 'true'
  process.env.AZURE_STORAGE_CONNECTION_STRING = 'UseDevelopmentStorage=true'

  const buildApp = require('../src/app')
  app = await buildApp({ logger: false })
})

after(async () => {
  if (app) await app.close()
  if (preSeedClient) await preSeedClient.close()
  if (mongod) await mongod.stop()
})

async function loginLegacyOwner () {
  const res = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email: 'legacy-owner@example.com', password: 'TestPass!1' }
  })
  assert.equal(res.statusCode, 200)
  return res.json().access_token
}

test('Migration: existing claimed devices appear under /users/me/api-keys', async () => {
  const token = await loginLegacyOwner()
  const res = await app.inject({
    method: 'GET',
    url: '/users/me/api-keys',
    headers: { authorization: `Bearer ${token}` }
  })
  assert.equal(res.statusCode, 200)
  const body = res.json()

  // Both legacy devices belong to the same owner; one active + one revoked.
  // Old 'hobby' users get the same free fair-use limit as everyone.
  assert.equal(body.limit, 20)
  // Only active count toward quota
  assert.equal(body.active_count, 1)
  assert.equal(body.items.length, 2)

  const active = body.items.find((k) => k.status === 'active')
  const revoked = body.items.find((k) => k.status === 'revoked')
  assert.ok(active, 'should include migrated active key')
  assert.ok(revoked, 'should include migrated revoked key')
  assert.equal(active.bound_device_id, String(preExistingDeviceId))
})

test('Migration is idempotent: no duplicate rows on rerun', async () => {
  const db = preSeedClient.db(dbName)
  const rerun = await runMigration(db)
  assert.equal(rerun.upsertedCount, 0)

  // Unique api_key index should guarantee no duplicate rows.
  const dak = preSeedClient.db(dbName).collection('api_keys')
  const dupes = await dak.aggregate([
    { $group: { _id: '$api_key', n: { $sum: 1 } } },
    { $match: { n: { $gt: 1 } } }
  ]).toArray()
  assert.equal(dupes.length, 0)
})

test('Unowned legacy devices are NOT migrated', async () => {
  const dak = preSeedClient.db(dbName).collection('api_keys')
  const owners = await dak.distinct('owner_user_id')
  // Only the legacy owner should appear (no nulls from the unowned device).
  assert.ok(owners.every((o) => o !== null), 'unowned device key must not be backfilled')
})

test('Revoke from /me/api-keys cascades to bound device', async () => {
  const token = await loginLegacyOwner()
  const list = await app.inject({
    method: 'GET',
    url: '/users/me/api-keys',
    headers: { authorization: `Bearer ${token}` }
  })
  const active = list.json().items.find((k) => k.status === 'active')
  assert.ok(active)

  const rev = await app.inject({
    method: 'POST',
    url: `/users/me/api-keys/${active.id}/revoke`,
    headers: { authorization: `Bearer ${token}` }
  })
  assert.equal(rev.statusCode, 200)
  assert.equal(rev.json().status, 'revoked')

  const dev = await preSeedClient.db(dbName).collection('devices').findOne({ _id: preExistingDeviceId })
  assert.equal(dev.status, 'revoked', 'bound device should be revoked when its api key is revoked')
})
