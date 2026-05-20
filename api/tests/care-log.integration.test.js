'use strict'

const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const bcrypt = require('bcryptjs')
const { MongoMemoryServer } = require('mongodb-memory-server')

let mongod
let app

before(async () => {
  mongod = await MongoMemoryServer.create()

  process.env.PORT = '3009'
  process.env.NODE_ENV = 'test'
  process.env.MONGO_URI = mongod.getUri()
  process.env.MONGO_DB = 'phasmida_carelog_test'
  process.env.SERVICE_NAME = 'phasmida-api'
  process.env.VERSION = '0.1.0'
  process.env.JWT_SECRET = 'test-super-secret-jwt-key-care'
  process.env.MQTT_BACKEND_PASSWORD = 'test-mqtt-backend-password-care'
  process.env.MQTT_BROKER_URL = 'mqtt://127.0.0.1:11889'
  process.env.JWT_EXPIRES_IN = '1h'
  process.env.EMAIL_VERIFICATION_TOKEN_TTL_MINUTES = '60'
  process.env.AUTH_EXPOSE_VERIFICATION_TOKEN = 'true'
  process.env.AUTH_LOGIN_RATE_LIMIT_MAX = '200'
  process.env.AUTH_VERIFY_EMAIL_RATE_LIMIT_MAX = '200'

  const buildApp = require('../src/app')
  app = await buildApp({ logger: false })
})

after(async () => {
  if (app) await app.close()
  if (mongod) await mongod.stop()
})

async function createVerifiedUser (email) {
  const passwordHash = await bcrypt.hash('TestPass!1', 12)
  const result = await app.mongo.db.collection('users').insertOne({
    email,
    password_hash: passwordHash,
    role: 'user',
    email_verified: true,
    email_verified_at: new Date(),
    created_at: new Date(),
    updated_at: new Date(),
  })
  return result.insertedId
}

async function loginAs (email) {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email, password: 'TestPass!1' },
  })
  assert.equal(response.statusCode, 200, `Login failed for ${email}`)
  return response.json().access_token
}

async function createBiosystem (token) {
  const res = await app.inject({
    method: 'POST',
    url: '/biosystem/',
    headers: { authorization: `Bearer ${token}` },
    payload: { label: 'Test Biosystem' },
  })
  assert.equal(res.statusCode, 201)
  return res.json().id
}

// ─────────────────────────────────────────────────────────────────────────────
// Care log CRUD
// ─────────────────────────────────────────────────────────────────────────────

test('POST /biosystem/:id/care-log — creates entry, returns 201', async () => {
  await createVerifiedUser('carelog1@test.com')
  const token = await loginAs('carelog1@test.com')
  const biosystemId = await createBiosystem(token)

  const res = await app.inject({
    method: 'POST',
    url: `/biosystem/${biosystemId}/care-log`,
    headers: { authorization: `Bearer ${token}` },
    payload: { tag: 'feed', note: 'Fed 3 crickets' },
  })

  assert.equal(res.statusCode, 201)
  const body = res.json()
  assert.ok(body.id)
  assert.equal(body.tag, 'feed')
  assert.equal(body.note, 'Fed 3 crickets')
  assert.ok(body.occurred_at)
})

test('POST /biosystem/:id/care-log — rejects invalid tag (400)', async () => {
  await createVerifiedUser('carelog2@test.com')
  const token = await loginAs('carelog2@test.com')
  const biosystemId = await createBiosystem(token)

  const res = await app.inject({
    method: 'POST',
    url: `/biosystem/${biosystemId}/care-log`,
    headers: { authorization: `Bearer ${token}` },
    payload: { tag: 'mist' },
  })

  assert.equal(res.statusCode, 400)
  assert.equal(res.json().error.code, 'INVALID_TAG')
})

test('POST /biosystem/:id/care-log — rejects note > 500 chars (400)', async () => {
  await createVerifiedUser('carelog3@test.com')
  const token = await loginAs('carelog3@test.com')
  const biosystemId = await createBiosystem(token)

  const res = await app.inject({
    method: 'POST',
    url: `/biosystem/${biosystemId}/care-log`,
    headers: { authorization: `Bearer ${token}` },
    payload: { tag: 'note', note: 'x'.repeat(501) },
  })

  assert.equal(res.statusCode, 400)
  assert.equal(res.json().error.code, 'NOTE_TOO_LONG')
})

test('POST /biosystem/:id/care-log — 404 for biosystem not owned by user', async () => {
  await createVerifiedUser('carelog4a@test.com')
  await createVerifiedUser('carelog4b@test.com')
  const tokenA = await loginAs('carelog4a@test.com')
  const tokenB = await loginAs('carelog4b@test.com')
  const biosystemId = await createBiosystem(tokenA)

  const res = await app.inject({
    method: 'POST',
    url: `/biosystem/${biosystemId}/care-log`,
    headers: { authorization: `Bearer ${tokenB}` },
    payload: { tag: 'feed' },
  })

  assert.equal(res.statusCode, 404)
})

test('GET /biosystem/:id/care-log — returns entries newest first', async () => {
  await createVerifiedUser('carelog5@test.com')
  const token = await loginAs('carelog5@test.com')
  const biosystemId = await createBiosystem(token)

  const tags = ['feed', 'clean', 'vet']
  for (const tag of tags) {
    await app.inject({
      method: 'POST',
      url: `/biosystem/${biosystemId}/care-log`,
      headers: { authorization: `Bearer ${token}` },
      payload: { tag },
    })
  }

  const res = await app.inject({
    method: 'GET',
    url: `/biosystem/${biosystemId}/care-log`,
    headers: { authorization: `Bearer ${token}` },
  })

  assert.equal(res.statusCode, 200)
  const { entries } = res.json()
  assert.equal(entries.length, 3)
  // newest first: occurred_at should be descending
  for (let i = 0; i < entries.length - 1; i++) {
    assert.ok(new Date(entries[i].occurred_at) >= new Date(entries[i + 1].occurred_at))
  }
})

test('GET /biosystem/:id/care-log — before cursor paginates correctly', async () => {
  await createVerifiedUser('carelog6@test.com')
  const token = await loginAs('carelog6@test.com')
  const biosystemId = await createBiosystem(token)

  const base = new Date('2026-01-01T12:00:00.000Z')
  for (let i = 0; i < 4; i++) {
    const occurred_at = new Date(base.getTime() + i * 60000).toISOString()
    await app.mongo.db.collection('care_log').insertOne({
      biosystem_id: (await app.mongo.db.collection('bioactive_systems').findOne({ label: 'Test Biosystem' }))
        ? undefined
        : undefined, // resolved below
      occurred_at: new Date(occurred_at),
      created_at: new Date(),
    })
  }

  // Insert directly with known biosystem_id for cursor test
  const { ObjectId } = require('mongodb')
  const bsDoc = await app.mongo.db.collection('bioactive_systems').findOne({ _id: new ObjectId(biosystemId) })
  const userDoc = await app.mongo.db.collection('users').findOne({ email: 'carelog6@test.com' })

  await app.mongo.db.collection('care_log').deleteMany({ biosystem_id: bsDoc._id })

  const timestamps = [
    new Date('2026-01-01T10:00:00.000Z'),
    new Date('2026-01-01T11:00:00.000Z'),
    new Date('2026-01-01T12:00:00.000Z'),
    new Date('2026-01-01T13:00:00.000Z'),
  ]
  for (const ts of timestamps) {
    await app.mongo.db.collection('care_log').insertOne({
      biosystem_id: bsDoc._id,
      owner_id: userDoc._id,
      tag: 'note',
      note: null,
      occurred_at: ts,
      created_at: new Date(),
    })
  }

  const cursor = new Date('2026-01-01T12:30:00.000Z').toISOString()
  const res = await app.inject({
    method: 'GET',
    url: `/biosystem/${biosystemId}/care-log?before=${encodeURIComponent(cursor)}`,
    headers: { authorization: `Bearer ${token}` },
  })

  assert.equal(res.statusCode, 200)
  const { entries } = res.json()
  assert.equal(entries.length, 3) // 10:00, 11:00, 12:00 — all < 12:30
  for (const e of entries) {
    assert.ok(new Date(e.occurred_at) < new Date(cursor))
  }
})

test('GET /biosystem/:id/care-log — 404 for unowned biosystem', async () => {
  await createVerifiedUser('carelog7a@test.com')
  await createVerifiedUser('carelog7b@test.com')
  const tokenA = await loginAs('carelog7a@test.com')
  const tokenB = await loginAs('carelog7b@test.com')
  const biosystemId = await createBiosystem(tokenA)

  const res = await app.inject({
    method: 'GET',
    url: `/biosystem/${biosystemId}/care-log`,
    headers: { authorization: `Bearer ${tokenB}` },
  })

  assert.equal(res.statusCode, 404)
})

test('DELETE /biosystem/:id/care-log/:entryId — deletes own entry, 204', async () => {
  await createVerifiedUser('carelog8@test.com')
  const token = await loginAs('carelog8@test.com')
  const biosystemId = await createBiosystem(token)

  const postRes = await app.inject({
    method: 'POST',
    url: `/biosystem/${biosystemId}/care-log`,
    headers: { authorization: `Bearer ${token}` },
    payload: { tag: 'clean' },
  })
  assert.equal(postRes.statusCode, 201)
  const entryId = postRes.json().id

  const delRes = await app.inject({
    method: 'DELETE',
    url: `/biosystem/${biosystemId}/care-log/${entryId}`,
    headers: { authorization: `Bearer ${token}` },
  })

  assert.equal(delRes.statusCode, 204)

  // Verify gone from DB
  const { ObjectId } = require('mongodb')
  const doc = await app.mongo.db.collection('care_log').findOne({ _id: new ObjectId(entryId) })
  assert.equal(doc, null)
})

test('PATCH /biosystem/:id/care-log/:entryId — updates own entry, 200', async () => {
  await createVerifiedUser('carelog8patch@test.com')
  const token = await loginAs('carelog8patch@test.com')
  const biosystemId = await createBiosystem(token)

  const postRes = await app.inject({
    method: 'POST',
    url: `/biosystem/${biosystemId}/care-log`,
    headers: { authorization: `Bearer ${token}` },
    payload: { tag: 'note', note: 'Original note' },
  })
  assert.equal(postRes.statusCode, 201)
  const entryId = postRes.json().id

  const updatedOccurredAt = new Date('2026-02-10T08:30:00.000Z').toISOString()
  const patchRes = await app.inject({
    method: 'PATCH',
    url: `/biosystem/${biosystemId}/care-log/${entryId}`,
    headers: { authorization: `Bearer ${token}` },
    payload: { tag: 'clean', note: 'Updated note', occurred_at: updatedOccurredAt },
  })

  assert.equal(patchRes.statusCode, 200)
  const body = patchRes.json()
  assert.equal(body.id, entryId)
  assert.equal(body.tag, 'clean')
  assert.equal(body.note, 'Updated note')
  assert.equal(new Date(body.occurred_at).toISOString(), updatedOccurredAt)

  const { ObjectId } = require('mongodb')
  const doc = await app.mongo.db.collection('care_log').findOne({ _id: new ObjectId(entryId) })
  assert.equal(doc.tag, 'clean')
  assert.equal(doc.note, 'Updated note')
  assert.equal(new Date(doc.occurred_at).toISOString(), updatedOccurredAt)
})

test('DELETE /biosystem/:id/care-log/:entryId — 404 for other user entry', async () => {
  await createVerifiedUser('carelog9a@test.com')
  await createVerifiedUser('carelog9b@test.com')
  const tokenA = await loginAs('carelog9a@test.com')
  const tokenB = await loginAs('carelog9b@test.com')
  const biosystemA = await createBiosystem(tokenA)
  const biosystemB = await createBiosystem(tokenB)

  const postRes = await app.inject({
    method: 'POST',
    url: `/biosystem/${biosystemA}/care-log`,
    headers: { authorization: `Bearer ${tokenA}` },
    payload: { tag: 'vet' },
  })
  const entryId = postRes.json().id

  const delRes = await app.inject({
    method: 'DELETE',
    url: `/biosystem/${biosystemB}/care-log/${entryId}`,
    headers: { authorization: `Bearer ${tokenB}` },
  })

  assert.equal(delRes.statusCode, 404)
})

test('DELETE /biosystem/:id/care-log/:entryId — 404 for non-existent entry', async () => {
  await createVerifiedUser('carelog10@test.com')
  const token = await loginAs('carelog10@test.com')
  const biosystemId = await createBiosystem(token)

  const fakeId = '000000000000000000000000'
  const res = await app.inject({
    method: 'DELETE',
    url: `/biosystem/${biosystemId}/care-log/${fakeId}`,
    headers: { authorization: `Bearer ${token}` },
  })

  assert.equal(res.statusCode, 404)
})
