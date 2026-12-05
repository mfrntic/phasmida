'use strict'

const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const bcrypt = require('bcryptjs')
const { ObjectId } = require('mongodb')
const { MongoMemoryServer } = require('mongodb-memory-server')

let mongod
let app

before(async () => {
  mongod = await MongoMemoryServer.create()

  process.env.PORT = '3013'
  process.env.NODE_ENV = 'test'
  process.env.MONGO_URI = mongod.getUri()
  process.env.MONGO_DB = 'phasmida_apikeys_test'
  process.env.SERVICE_NAME = 'phasmida-api'
  process.env.VERSION = '0.1.0'
  process.env.JWT_SECRET = 'test-super-secret-jwt-key-apikeys'
  process.env.MQTT_BACKEND_PASSWORD = 'test-mqtt-backend-password-apikeys'
  process.env.MQTT_BROKER_URL = 'mqtt://127.0.0.1:11883'
  process.env.JWT_EXPIRES_IN = '1h'
  process.env.EMAIL_VERIFICATION_TOKEN_TTL_MINUTES = '60'
  process.env.AUTH_EXPOSE_VERIFICATION_TOKEN = 'true'
  process.env.AUTH_LOGIN_RATE_LIMIT_MAX = '500'
  process.env.AZURE_STORAGE_CONNECTION_STRING = 'UseDevelopmentStorage=true'

  const buildApp = require('../src/app')
  app = await buildApp({ logger: false })
})

after(async () => {
  if (app) await app.close()
  if (mongod) await mongod.stop()
})

test('Fresh runtime does not create legacy device_api_keys collection', async () => {
  const collections = await app.mongo.db.listCollections({}, { nameOnly: true }).toArray()
  const names = new Set(collections.map((c) => c.name))
  assert.equal(names.has('api_keys'), true)
  assert.equal(names.has('device_api_keys'), false)
})

async function createUser ({ email, role = 'user', plan = 'free', quotaOverride = null }) {
  const passwordHash = await bcrypt.hash('TestPass!1', 12)
  const now = new Date()
  const result = await app.mongo.db.collection('users').insertOne({
    email,
    password_hash: passwordHash,
    role,
    active: true,
    email_verified: true,
    email_verified_at: now,
    subscriptionTier: plan,
    plan_updated_at: now,
    plan_expires_at: null,
    api_keys_quota_override: quotaOverride,
    created_at: now,
    updated_at: now
  })
  return result.insertedId
}

async function loginAs (email) {
  const res = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email, password: 'TestPass!1' }
  })
  assert.equal(res.statusCode, 200, `Login failed for ${email}`)
  return res.json().access_token
}

// ----------------------------------------------------------------------------
// /users/me/api-keys
// ----------------------------------------------------------------------------

test('GET /users/me/api-keys returns the fair-use limit', async () => {
  await createUser({ email: 'free-list@example.com', plan: 'free' })
  const token = await loginAs('free-list@example.com')
  const res = await app.inject({
    method: 'GET',
    url: '/users/me/api-keys',
    headers: { authorization: `Bearer ${token}` }
  })
  assert.equal(res.statusCode, 200)
  const body = res.json()
  assert.equal(body.plan, undefined)
  assert.equal(body.limit, 20)
  assert.equal(body.active_count, 0)
  assert.deepEqual(body.items, [])
})

test('POST /users/me/api-keys creates a key and returns plaintext once', async () => {
  await createUser({ email: 'free-create@example.com', plan: 'free' })
  const token = await loginAs('free-create@example.com')
  const res = await app.inject({
    method: 'POST',
    url: '/users/me/api-keys',
    headers: { authorization: `Bearer ${token}` },
    payload: { label: 'My Box' }
  })
  assert.equal(res.statusCode, 201)
  const body = res.json()
  assert.match(body.api_key, /^[0-9a-f]{64}$/)
  assert.equal(body.key.status, 'active')
  assert.equal(body.key.label, 'My Box')

  const list = await app.inject({
    method: 'GET',
    url: '/users/me/api-keys',
    headers: { authorization: `Bearer ${token}` }
  })
  const lb = list.json()
  assert.equal(lb.active_count, 1)
  assert.equal(lb.items.length, 1)
  assert.match(lb.items[0].api_key, /^[0-9a-f]{64}$/)
})

test('POST /users/me/api-keys enforces the per-user limit', async () => {
  await createUser({ email: 'free-quota@example.com', quotaOverride: 1 })
  const token = await loginAs('free-quota@example.com')
  const first = await app.inject({
    method: 'POST',
    url: '/users/me/api-keys',
    headers: { authorization: `Bearer ${token}` },
    payload: { label: 'first' }
  })
  assert.equal(first.statusCode, 201)
  const second = await app.inject({
    method: 'POST',
    url: '/users/me/api-keys',
    headers: { authorization: `Bearer ${token}` },
    payload: { label: 'second' }
  })
  assert.equal(second.statusCode, 403)
  const body = second.json()
  assert.equal(body.error.code, 'API_KEY_LIMIT_REACHED')
  assert.equal(body.error.details.limit, 1)
  assert.equal(body.error.details.current, 1)
})

test('POST /users/me/api-keys allows up to 20 keys by default (fair use)', async () => {
  await createUser({ email: 'hobby-quota@example.com', plan: 'hobby' })
  const token = await loginAs('hobby-quota@example.com')
  for (let i = 0; i < 20; i++) {
    const res = await app.inject({
      method: 'POST',
      url: '/users/me/api-keys',
      headers: { authorization: `Bearer ${token}` },
      payload: { label: `k${i}` }
    })
    assert.equal(res.statusCode, 201, `key #${i + 1} should succeed`)
  }
  const over = await app.inject({
    method: 'POST',
    url: '/users/me/api-keys',
    headers: { authorization: `Bearer ${token}` },
    payload: { label: 'k21' }
  })
  assert.equal(over.statusCode, 403)
  assert.equal(over.json().error.details.limit, 20)
})

test('POST /users/me/api-keys/:id/revoke marks key revoked and frees quota', async () => {
  await createUser({ email: 'free-revoke@example.com', plan: 'free' })
  const token = await loginAs('free-revoke@example.com')
  const created = await app.inject({
    method: 'POST',
    url: '/users/me/api-keys',
    headers: { authorization: `Bearer ${token}` },
    payload: { label: 'k1' }
  })
  const id = created.json().key.id
  const rev = await app.inject({
    method: 'POST',
    url: `/users/me/api-keys/${id}/revoke`,
    headers: { authorization: `Bearer ${token}` }
  })
  assert.equal(rev.statusCode, 200)
  assert.equal(rev.json().status, 'revoked')

  // After revoke, can create new one again
  const second = await app.inject({
    method: 'POST',
    url: '/users/me/api-keys',
    headers: { authorization: `Bearer ${token}` },
    payload: { label: 'k2' }
  })
  assert.equal(second.statusCode, 201)
})

test('DELETE /users/me/api-keys/:id allows deleting only revoked and unlinked keys', async () => {
  await createUser({ email: 'free-delete-own@example.com', plan: 'hobby' })
  const token = await loginAs('free-delete-own@example.com')

  const created = await app.inject({
    method: 'POST',
    url: '/users/me/api-keys',
    headers: { authorization: `Bearer ${token}` },
    payload: { label: 'delete-me' }
  })
  assert.equal(created.statusCode, 201)
  const id = created.json().key.id

  const denyActive = await app.inject({
    method: 'DELETE',
    url: `/users/me/api-keys/${id}`,
    headers: { authorization: `Bearer ${token}` }
  })
  assert.equal(denyActive.statusCode, 409)

  const revoked = await app.inject({
    method: 'POST',
    url: `/users/me/api-keys/${id}/revoke`,
    headers: { authorization: `Bearer ${token}` }
  })
  assert.equal(revoked.statusCode, 200)

  const deleted = await app.inject({
    method: 'DELETE',
    url: `/users/me/api-keys/${id}`,
    headers: { authorization: `Bearer ${token}` }
  })
  assert.equal(deleted.statusCode, 200)
  assert.equal(deleted.json().success, true)

  const list = await app.inject({
    method: 'GET',
    url: '/users/me/api-keys',
    headers: { authorization: `Bearer ${token}` }
  })
  assert.equal(list.statusCode, 200)
  assert.equal(list.json().items.find((item) => item.id === id), undefined)
})

test('DELETE /users/me/api-keys/:id denies deleting linked revoked key and others keys', async () => {
  const ownerId = await createUser({ email: 'owner-delete-check@example.com', plan: 'hobby' })
  await createUser({ email: 'other-delete-check@example.com', plan: 'hobby' })
  const ownerTok = await loginAs('owner-delete-check@example.com')
  const otherTok = await loginAs('other-delete-check@example.com')

  const created = await app.inject({
    method: 'POST',
    url: '/users/me/api-keys',
    headers: { authorization: `Bearer ${ownerTok}` },
    payload: { label: 'linked-case' }
  })
  assert.equal(created.statusCode, 201)
  const id = created.json().key.id

  const revoked = await app.inject({
    method: 'POST',
    url: `/users/me/api-keys/${id}/revoke`,
    headers: { authorization: `Bearer ${ownerTok}` }
  })
  assert.equal(revoked.statusCode, 200)

  await app.mongo.db.collection('api_keys').updateOne(
    { _id: new ObjectId(id) },
    { $set: { bound_device_id: new ObjectId() } }
  )

  const denyLinked = await app.inject({
    method: 'DELETE',
    url: `/users/me/api-keys/${id}`,
    headers: { authorization: `Bearer ${ownerTok}` }
  })
  assert.equal(denyLinked.statusCode, 409)

  const denyOther = await app.inject({
    method: 'DELETE',
    url: `/users/me/api-keys/${id}`,
    headers: { authorization: `Bearer ${otherTok}` }
  })
  assert.equal(denyOther.statusCode, 404)
})

test('User cannot revoke another user key (404)', async () => {
  await createUser({ email: 'owner@example.com', plan: 'hobby' })
  await createUser({ email: 'attacker@example.com', plan: 'hobby' })
  const ownerTok = await loginAs('owner@example.com')
  const attackerTok = await loginAs('attacker@example.com')
  const created = await app.inject({
    method: 'POST',
    url: '/users/me/api-keys',
    headers: { authorization: `Bearer ${ownerTok}` },
    payload: { label: 'mine' }
  })
  const id = created.json().key.id
  const denied = await app.inject({
    method: 'POST',
    url: `/users/me/api-keys/${id}/revoke`,
    headers: { authorization: `Bearer ${attackerTok}` }
  })
  assert.equal(denied.statusCode, 404)
})

test('api_keys_quota_override overrides the default limit', async () => {
  await createUser({ email: 'override@example.com', plan: 'free', quotaOverride: 3 })
  const token = await loginAs('override@example.com')
  for (let i = 0; i < 3; i++) {
    const r = await app.inject({
      method: 'POST',
      url: '/users/me/api-keys',
      headers: { authorization: `Bearer ${token}` },
      payload: { label: `o${i}` }
    })
    assert.equal(r.statusCode, 201)
  }
  const over = await app.inject({
    method: 'POST',
    url: '/users/me/api-keys',
    headers: { authorization: `Bearer ${token}` },
    payload: { label: 'o4' }
  })
  assert.equal(over.statusCode, 403)
})

// ----------------------------------------------------------------------------
// /admin/api-keys
// ----------------------------------------------------------------------------

test('Admin can list, issue (for user), and revoke any key', async () => {
  await createUser({ email: 'admin-keys@example.com', role: 'admin' })
  const ownerId = await createUser({ email: 'admin-issued-target@example.com', plan: 'hobby' })
  const adminTok = await loginAs('admin-keys@example.com')

  const issue = await app.inject({
    method: 'POST',
    url: '/admin/api-keys',
    headers: { authorization: `Bearer ${adminTok}` },
    payload: { label: 'admin-for-user', owner_user_id: String(ownerId) }
  })
  assert.equal(issue.statusCode, 201)
  const issued = issue.json()
  assert.match(issued.api_key, /^[0-9a-f]{64}$/)
  assert.equal(issued.key.owner_email, 'admin-issued-target@example.com')
  assert.equal(issued.key.created_by, 'admin')

  const list = await app.inject({
    method: 'GET',
    url: `/admin/api-keys?owner_user_id=${ownerId}`,
    headers: { authorization: `Bearer ${adminTok}` }
  })
  assert.equal(list.statusCode, 200)
  assert.equal(list.json().items.length, 1)

  const rev = await app.inject({
    method: 'POST',
    url: `/admin/api-keys/${issued.key.id}/revoke`,
    headers: { authorization: `Bearer ${adminTok}` }
  })
  assert.equal(rev.statusCode, 200)
  assert.equal(rev.json().status, 'revoked')

  const del = await app.inject({
    method: 'DELETE',
    url: `/admin/api-keys/${issued.key.id}`,
    headers: { authorization: `Bearer ${adminTok}` }
  })
  assert.equal(del.statusCode, 200)
  assert.equal(del.json().success, true)

  const listAfterDelete = await app.inject({
    method: 'GET',
    url: `/admin/api-keys?owner_user_id=${ownerId}`,
    headers: { authorization: `Bearer ${adminTok}` }
  })
  assert.equal(listAfterDelete.statusCode, 200)
  assert.equal(listAfterDelete.json().items.length, 0)
})

test('Admin can issue system key without owner', async () => {
  await createUser({ email: 'admin-sys@example.com', role: 'admin' })
  const adminTok = await loginAs('admin-sys@example.com')
  const res = await app.inject({
    method: 'POST',
    url: '/admin/api-keys',
    headers: { authorization: `Bearer ${adminTok}` },
    payload: { label: 'factory-batch-1' }
  })
  assert.equal(res.statusCode, 201)
  assert.equal(res.json().key.owner_user_id, null)
  assert.equal(res.json().key.created_by, 'system')
})

test('Admin issuing for user respects quota; bypass_quota overrides', async () => {
  await createUser({ email: 'admin-bp@example.com', role: 'admin' })
  const ownerId = await createUser({ email: 'tight-free@example.com', quotaOverride: 1 })
  const adminTok = await loginAs('admin-bp@example.com')

  // Fill the single allowed slot
  const ok = await app.inject({
    method: 'POST',
    url: '/admin/api-keys',
    headers: { authorization: `Bearer ${adminTok}` },
    payload: { label: 'first', owner_user_id: String(ownerId) }
  })
  assert.equal(ok.statusCode, 201)

  const denied = await app.inject({
    method: 'POST',
    url: '/admin/api-keys',
    headers: { authorization: `Bearer ${adminTok}` },
    payload: { label: 'second', owner_user_id: String(ownerId) }
  })
  assert.equal(denied.statusCode, 403)

  const bypass = await app.inject({
    method: 'POST',
    url: '/admin/api-keys',
    headers: { authorization: `Bearer ${adminTok}` },
    payload: { label: 'second', owner_user_id: String(ownerId), bypass_quota: true }
  })
  assert.equal(bypass.statusCode, 201)
})

test('PATCH /admin/users/:id/limits raises the API key limit for one user', async () => {
  await createUser({ email: 'admin-plan@example.com', role: 'admin' })
  const targetId = await createUser({ email: 'plan-target@example.com', quotaOverride: 1 })
  const adminTok = await loginAs('admin-plan@example.com')

  const raise = await app.inject({
    method: 'PATCH',
    url: `/admin/users/${targetId}/limits`,
    headers: { authorization: `Bearer ${adminTok}` },
    payload: { api_keys_quota_override: 4 }
  })
  assert.equal(raise.statusCode, 200)
  assert.equal(raise.json().api_keys_quota_override, 4)
  assert.equal(raise.json().api_keys_limit, 4)

  const userTok = await loginAs('plan-target@example.com')
  for (let i = 0; i < 4; i++) {
    const r = await app.inject({
      method: 'POST',
      url: '/users/me/api-keys',
      headers: { authorization: `Bearer ${userTok}` },
      payload: { label: `pk${i}` }
    })
    assert.equal(r.statusCode, 201, `pk${i}`)
  }

  const reset = await app.inject({
    method: 'PATCH',
    url: `/admin/users/${targetId}/limits`,
    headers: { authorization: `Bearer ${adminTok}` },
    payload: { api_keys_quota_override: null }
  })
  assert.equal(reset.statusCode, 200)
  assert.equal(reset.json().api_keys_limit, 20)

  const oldRoute = await app.inject({
    method: 'PATCH',
    url: `/admin/users/${targetId}/plan`,
    headers: { authorization: `Bearer ${adminTok}` },
    payload: { plan: 'pro' }
  })
  assert.equal(oldRoute.statusCode, 404)
})

test('Non-admin cannot access /admin/api-keys', async () => {
  await createUser({ email: 'plain@example.com', plan: 'free' })
  await createUser({ email: 'admin-delete-seed@example.com', role: 'admin' })
  const adminTok = await loginAs('admin-delete-seed@example.com')
  const issued = await app.inject({
    method: 'POST',
    url: '/admin/api-keys',
    headers: { authorization: `Bearer ${adminTok}` },
    payload: { label: 'seed-forbidden-check' }
  })
  assert.equal(issued.statusCode, 201)

  const tok = await loginAs('plain@example.com')
  const res = await app.inject({
    method: 'GET',
    url: '/admin/api-keys',
    headers: { authorization: `Bearer ${tok}` }
  })
  assert.equal(res.statusCode, 403)

  const delForbidden = await app.inject({
    method: 'DELETE',
    url: `/admin/api-keys/${issued.json().key.id}`,
    headers: { authorization: `Bearer ${tok}` }
  })
  assert.equal(delForbidden.statusCode, 403)
})

test('GET /admin/users/:id/api-keys returns user-scoped list', async () => {
  await createUser({ email: 'admin-scoped@example.com', role: 'admin' })
  const ownerId = await createUser({ email: 'scoped-owner@example.com', plan: 'hobby' })
  const adminTok = await loginAs('admin-scoped@example.com')

  await app.inject({
    method: 'POST',
    url: '/admin/api-keys',
    headers: { authorization: `Bearer ${adminTok}` },
    payload: { label: 'a', owner_user_id: String(ownerId) }
  })
  await app.inject({
    method: 'POST',
    url: '/admin/api-keys',
    headers: { authorization: `Bearer ${adminTok}` },
    payload: { label: 'b', owner_user_id: String(ownerId) }
  })

  const res = await app.inject({
    method: 'GET',
    url: `/admin/users/${ownerId}/api-keys`,
    headers: { authorization: `Bearer ${adminTok}` }
  })
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().items.length, 2)
})
