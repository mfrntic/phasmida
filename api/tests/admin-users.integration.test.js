'use strict'

const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const bcrypt = require('bcryptjs')
const { MongoMemoryServer } = require('mongodb-memory-server')

let mongod
let app

before(async () => {
  mongod = await MongoMemoryServer.create()

  process.env.PORT = '3002'
  process.env.NODE_ENV = 'test'
  process.env.MONGO_URI = mongod.getUri()
  process.env.MONGO_DB = 'phasmida_admin_users_test'
  process.env.SERVICE_NAME = 'phasmida-api'
  process.env.VERSION = '0.1.0'
  process.env.JWT_SECRET = 'test-super-secret-jwt-key-789'
  process.env.MQTT_BACKEND_PASSWORD = 'test-mqtt-backend-password-789'
  process.env.MQTT_BROKER_URL = 'mqtt://127.0.0.1:11883'
  process.env.JWT_EXPIRES_IN = '1h'
  process.env.EMAIL_VERIFICATION_TOKEN_TTL_MINUTES = '60'
  process.env.AUTH_EXPOSE_VERIFICATION_TOKEN = 'true'
  process.env.AUTH_LOGIN_RATE_LIMIT_MAX = '300'
  process.env.AUTH_VERIFY_EMAIL_RATE_LIMIT_MAX = '300'

  const buildApp = require('../src/app')
  app = await buildApp({ logger: false })
})

after(async () => {
  if (app) await app.close()
  if (mongod) await mongod.stop()
})

async function createUser ({ email, role = 'user', emailVerified = true, active = true }) {
  const passwordHash = await bcrypt.hash('TestPass!1', 12)
  const now = new Date()

  const result = await app.mongo.db.collection('users').insertOne({
    email,
    password_hash: passwordHash,
    role,
    active,
    email_verified: emailVerified,
    email_verified_at: emailVerified ? now : null,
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

test('GET /admin/users enforces auth and admin role', async () => {
  await createUser({ email: 'admin-users-auth-admin@example.com', role: 'admin' })
  await createUser({ email: 'admin-users-auth-user@example.com', role: 'user' })

  const userToken = await loginAs('admin-users-auth-user@example.com')

  const noToken = await app.inject({ method: 'GET', url: '/admin/users' })
  assert.equal(noToken.statusCode, 401)

  const withUserToken = await app.inject({
    method: 'GET',
    url: '/admin/users',
    headers: { authorization: `Bearer ${userToken}` }
  })
  assert.equal(withUserToken.statusCode, 403)
  assert.equal(withUserToken.json().error.code, 'INSUFFICIENT_ROLE')
})

test('GET /admin/users supports filters and pagination', async () => {
  await createUser({ email: 'admin-users-list-admin@example.com', role: 'admin' })
  await createUser({ email: 'alice.filter@example.com', role: 'user', emailVerified: true, active: true })
  await createUser({ email: 'bob.filter@example.com', role: 'user', emailVerified: false, active: false })
  await createUser({ email: 'carol.filter@example.com', role: 'admin', emailVerified: true, active: true })

  const adminToken = await loginAs('admin-users-list-admin@example.com')

  const filtered = await app.inject({
    method: 'GET',
    url: '/admin/users?role=user&status=inactive&email_verified=false&limit=10&offset=0&q=bob',
    headers: { authorization: `Bearer ${adminToken}` }
  })

  assert.equal(filtered.statusCode, 200)
  const body = filtered.json()
  assert.equal(Array.isArray(body.data), true)
  assert.equal(body.total, 1)
  assert.equal(body.limit, 10)
  assert.equal(body.offset, 0)
  assert.equal(body.data[0].email, 'bob.filter@example.com')
  assert.equal(body.data[0].status, 'inactive')
  assert.equal(body.data[0].email_verified, false)
})

test('POST /admin/users creates account with requested flags', async () => {
  await createUser({ email: 'admin-users-create-admin@example.com', role: 'admin' })
  const adminToken = await loginAs('admin-users-create-admin@example.com')

  const created = await app.inject({
    method: 'POST',
    url: '/admin/users',
    headers: { authorization: `Bearer ${adminToken}` },
    payload: {
      email: 'admin-users-create-target@example.com',
      password: 'AnotherPass!2',
      role: 'admin',
      status: 'inactive',
      email_verified: true
    }
  })

  assert.equal(created.statusCode, 201)
  const body = created.json()
  assert.equal(body.email, 'admin-users-create-target@example.com')
  assert.equal(body.role, 'admin')
  assert.equal(body.status, 'inactive')
  assert.equal(body.email_verified, true)
})

test('PATCH /admin/users/:id updates editable account fields', async () => {
  await createUser({ email: 'admin-users-update-admin@example.com', role: 'admin' })
  const targetId = await createUser({
    email: 'admin-users-update-target@example.com',
    role: 'user',
    emailVerified: false,
    active: true
  })

  const adminToken = await loginAs('admin-users-update-admin@example.com')

  const updated = await app.inject({
    method: 'PATCH',
    url: `/admin/users/${targetId}`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: {
      email: 'admin-users-update-target-renamed@example.com',
      role: 'admin',
      status: 'inactive',
      email_verified: true
    }
  })

  assert.equal(updated.statusCode, 200)
  const body = updated.json()
  assert.equal(body.email, 'admin-users-update-target-renamed@example.com')
  assert.equal(body.role, 'admin')
  assert.equal(body.status, 'inactive')
  assert.equal(body.email_verified, true)
})

test('DELETE /admin/users/:id removes target user and blocks self-delete', async () => {
  const adminId = await createUser({ email: 'admin-users-delete-admin@example.com', role: 'admin' })
  const targetId = await createUser({ email: 'admin-users-delete-target@example.com', role: 'user' })

  const adminToken = await loginAs('admin-users-delete-admin@example.com')

  const deleted = await app.inject({
    method: 'DELETE',
    url: `/admin/users/${targetId}`,
    headers: { authorization: `Bearer ${adminToken}` }
  })

  assert.equal(deleted.statusCode, 200)
  assert.equal(deleted.json().success, true)

  const removed = await app.mongo.db.collection('users').findOne({ _id: targetId })
  assert.equal(removed, null)

  const selfDelete = await app.inject({
    method: 'DELETE',
    url: `/admin/users/${adminId}`,
    headers: { authorization: `Bearer ${adminToken}` }
  })

  assert.equal(selfDelete.statusCode, 400)
  assert.equal(selfDelete.json().error.code, 'CANNOT_DELETE_SELF')
})

test('PATCH /admin/users/:id/role updates target role and blocks self role change', async () => {
  await createUser({ email: 'admin-users-role-admin@example.com', role: 'admin' })
  const targetId = await createUser({ email: 'admin-users-role-target@example.com', role: 'user' })

  const adminToken = await loginAs('admin-users-role-admin@example.com')

  const promote = await app.inject({
    method: 'PATCH',
    url: `/admin/users/${targetId}/role`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { role: 'admin' }
  })

  assert.equal(promote.statusCode, 200)
  assert.equal(promote.json().role, 'admin')

  const me = await app.mongo.db.collection('users').findOne({ email: 'admin-users-role-admin@example.com' })
  const selfChange = await app.inject({
    method: 'PATCH',
    url: `/admin/users/${me._id}/role`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { role: 'user' }
  })

  assert.equal(selfChange.statusCode, 400)
  assert.equal(selfChange.json().error.code, 'CANNOT_CHANGE_OWN_ROLE')
})

test('PATCH /admin/users/:id/status deactivates/activates user and blocks self deactivate', async () => {
  await createUser({ email: 'admin-users-status-admin@example.com', role: 'admin' })
  const targetId = await createUser({ email: 'admin-users-status-target@example.com', role: 'user', active: true })

  const adminToken = await loginAs('admin-users-status-admin@example.com')

  const deactivate = await app.inject({
    method: 'PATCH',
    url: `/admin/users/${targetId}/status`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { status: 'inactive' }
  })

  assert.equal(deactivate.statusCode, 200)
  assert.equal(deactivate.json().status, 'inactive')

  const blockedLogin = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email: 'admin-users-status-target@example.com', password: 'TestPass!1' }
  })
  assert.equal(blockedLogin.statusCode, 403)
  assert.equal(blockedLogin.json().error.code, 'ACCOUNT_DISABLED')

  const activate = await app.inject({
    method: 'PATCH',
    url: `/admin/users/${targetId}/status`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { status: 'active' }
  })

  assert.equal(activate.statusCode, 200)
  assert.equal(activate.json().status, 'active')

  const okLogin = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email: 'admin-users-status-target@example.com', password: 'TestPass!1' }
  })
  assert.equal(okLogin.statusCode, 200)

  const me = await app.mongo.db.collection('users').findOne({ email: 'admin-users-status-admin@example.com' })
  const selfDeactivate = await app.inject({
    method: 'PATCH',
    url: `/admin/users/${me._id}/status`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { status: 'inactive' }
  })

  assert.equal(selfDeactivate.statusCode, 400)
  assert.equal(selfDeactivate.json().error.code, 'CANNOT_DEACTIVATE_SELF')
})

test('POST /admin/users/:id/resend-verification handles verified and unverified users', async () => {
  await createUser({ email: 'admin-users-resend-admin@example.com', role: 'admin' })
  const unverifiedId = await createUser({
    email: 'admin-users-resend-unverified@example.com',
    role: 'user',
    emailVerified: false,
    active: true
  })
  const verifiedId = await createUser({
    email: 'admin-users-resend-verified@example.com',
    role: 'user',
    emailVerified: true,
    active: true
  })

  const adminToken = await loginAs('admin-users-resend-admin@example.com')

  const resend = await app.inject({
    method: 'POST',
    url: `/admin/users/${unverifiedId}/resend-verification`,
    headers: { authorization: `Bearer ${adminToken}` }
  })

  assert.equal(resend.statusCode, 200)
  assert.equal(resend.json().success, true)
  assert.ok(resend.json().verification_token)

  const alreadyVerified = await app.inject({
    method: 'POST',
    url: `/admin/users/${verifiedId}/resend-verification`,
    headers: { authorization: `Bearer ${adminToken}` }
  })

  assert.equal(alreadyVerified.statusCode, 200)
  assert.equal(alreadyVerified.json().delivery, 'already_verified')
})
