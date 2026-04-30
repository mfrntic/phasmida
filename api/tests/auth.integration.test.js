'use strict'

const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const bcrypt = require('bcryptjs')
const nodemailer = require('nodemailer')
const { MongoMemoryServer } = require('mongodb-memory-server')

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
  process.env.EMAIL_VERIFICATION_TOKEN_TTL_MINUTES = '60'
  process.env.AUTH_EXPOSE_VERIFICATION_TOKEN = 'true'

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

test('swagger ui and OpenAPI json are exposed', async () => {
  const docsResponse = await app.inject({
    method: 'GET',
    url: '/swagger/'
  })

  assert.equal(docsResponse.statusCode, 200)
  assert.match(docsResponse.headers['content-type'], /text\/html/)

  const specResponse = await app.inject({
    method: 'GET',
    url: '/swagger/json'
  })

  assert.equal(specResponse.statusCode, 200)
  assert.equal(specResponse.json().openapi, '3.0.3')
})

test('register succeeds even when verification email delivery fails', async () => {
  const originalCreateTransport = nodemailer.createTransport
  let localApp

  nodemailer.createTransport = () => ({
    async sendMail () {
      throw new Error('SMTP down')
    }
  })

  process.env.SMTP_HOST = 'smtp.example.com'
  process.env.SMTP_USER = 'user'
  process.env.SMTP_PASS = 'pass'
  process.env.EMAIL_FROM = 'noreply@example.com'

  try {
    const buildApp = require('../src/app')
    localApp = await buildApp({ logger: false })

    const response = await localApp.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: 'smtp-fail@example.com',
        password: 'Secur3Pass!'
      }
    })

    assert.equal(response.statusCode, 201)
    assert.equal(response.json().delivery, 'email_failed')
  } finally {
    if (localApp) {
      await localApp.close()
    }

    nodemailer.createTransport = originalCreateTransport
    delete process.env.SMTP_HOST
    delete process.env.SMTP_USER
    delete process.env.SMTP_PASS
    delete process.env.EMAIL_FROM
  }
})

test('register blocks duplicate email', async () => {
  const first = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: 'user@example.com',
      password: 'Secur3Pass!'
    }
  })

  assert.equal(first.statusCode, 201)

  const second = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: 'user@example.com',
      password: 'Secur3Pass!'
    }
  })

  assert.equal(second.statusCode, 409)
  assert.equal(second.json().error.code, 'EMAIL_ALREADY_EXISTS')
})

test('register rejects invalid email format', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: 'not-an-email',
      password: 'Secur3Pass!'
    }
  })

  assert.equal(response.statusCode, 400)
})

test('auth endpoints enforce rate limits on login and verify-email', async () => {
  let localApp

  process.env.AUTH_LOGIN_RATE_LIMIT_MAX = '2'
  process.env.AUTH_LOGIN_RATE_LIMIT_WINDOW_MS = '60000'
  process.env.AUTH_VERIFY_EMAIL_RATE_LIMIT_MAX = '2'
  process.env.AUTH_VERIFY_EMAIL_RATE_LIMIT_WINDOW_MS = '60000'

  try {
    const buildApp = require('../src/app')
    localApp = await buildApp({ logger: false })

    for (let i = 0; i < 2; i += 1) {
      const loginAttempt = await localApp.inject({
        method: 'POST',
        url: '/auth/login',
        payload: {
          email: 'nobody@example.com',
          password: 'wrong'
        }
      })

      assert.equal(loginAttempt.statusCode, 401)
    }

    const limitedLoginAttempt = await localApp.inject({
      method: 'POST',
      url: '/auth/login',
      payload: {
        email: 'nobody@example.com',
        password: 'wrong'
      }
    })

    assert.equal(limitedLoginAttempt.statusCode, 429)

    for (let i = 0; i < 2; i += 1) {
      const verifyAttempt = await localApp.inject({
        method: 'GET',
        url: '/auth/verify-email?token=invalid-token'
      })

      assert.equal(verifyAttempt.statusCode, 400)
    }

    const limitedVerifyAttempt = await localApp.inject({
      method: 'GET',
      url: '/auth/verify-email?token=invalid-token'
    })

    assert.equal(limitedVerifyAttempt.statusCode, 429)
  } finally {
    if (localApp) {
      await localApp.close()
    }

    delete process.env.AUTH_LOGIN_RATE_LIMIT_MAX
    delete process.env.AUTH_LOGIN_RATE_LIMIT_WINDOW_MS
    delete process.env.AUTH_VERIFY_EMAIL_RATE_LIMIT_MAX
    delete process.env.AUTH_VERIFY_EMAIL_RATE_LIMIT_WINDOW_MS
  }
})

test('login requires verified email, then succeeds after verification', async () => {
  const register = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: 'verify@example.com',
      password: 'Secur3Pass!'
    }
  })

  assert.equal(register.statusCode, 201)
  const registerBody = register.json()
  assert.ok(registerBody.verification_token)

  const preVerifyLogin = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: {
      email: 'verify@example.com',
      password: 'Secur3Pass!'
    }
  })

  assert.equal(preVerifyLogin.statusCode, 403)
  assert.equal(preVerifyLogin.json().error.code, 'EMAIL_NOT_VERIFIED')

  const verify = await app.inject({
    method: 'GET',
    url: `/auth/verify-email?token=${registerBody.verification_token}`
  })

  assert.equal(verify.statusCode, 200)

  const reusedToken = await app.inject({
    method: 'GET',
    url: `/auth/verify-email?token=${registerBody.verification_token}`
  })

  assert.equal(reusedToken.statusCode, 400)
  assert.equal(reusedToken.json().error.code, 'TOKEN_ALREADY_USED')

  const login = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: {
      email: 'verify@example.com',
      password: 'Secur3Pass!'
    }
  })

  assert.equal(login.statusCode, 200)
  assert.ok(login.json().access_token)
})

test('verify-email returns TOKEN_EXPIRED when token is expired', async () => {
  const register = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: 'expired@example.com',
      password: 'Secur3Pass!'
    }
  })

  assert.equal(register.statusCode, 201)
  const token = register.json().verification_token
  assert.ok(token)

  const crypto = require('node:crypto')
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex')

  await app.mongo.db.collection('email_verification_tokens').updateOne(
    { token_hash: tokenHash },
    { $set: { expires_at: new Date(Date.now() - 1000) } }
  )

  const verify = await app.inject({
    method: 'GET',
    url: `/auth/verify-email?token=${token}`
  })

  assert.equal(verify.statusCode, 400)
  assert.equal(verify.json().error.code, 'TOKEN_EXPIRED')
})

test('login rejects invalid email format', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: {
      email: 'still-not-an-email',
      password: 'whatever'
    }
  })

  assert.equal(response.statusCode, 400)
})

test('admin endpoints enforce jwt and role', async () => {
  const users = app.mongo.db.collection('users')
  const passwordHash = await bcrypt.hash('AdminPass!1', 12)

  await users.insertOne({
    email: 'admin@example.com',
    password_hash: passwordHash,
    role: 'admin',
    email_verified: true,
    email_verified_at: new Date(),
    created_at: new Date(),
    updated_at: new Date()
  })

  const regularRegister = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: 'basic@example.com',
      password: 'Secur3Pass!'
    }
  })
  const regularToken = regularRegister.json().verification_token
  await app.inject({ method: 'GET', url: `/auth/verify-email?token=${regularToken}` })
  const regularLogin = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: {
      email: 'basic@example.com',
      password: 'Secur3Pass!'
    }
  })

  const adminLogin = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: {
      email: 'admin@example.com',
      password: 'AdminPass!1'
    }
  })

  const noToken = await app.inject({ method: 'GET', url: '/admin/devices' })
  assert.equal(noToken.statusCode, 401)

  const userToken = regularLogin.json().access_token
  const userRoleAttempt = await app.inject({
    method: 'GET',
    url: '/admin/devices',
    headers: {
      authorization: `Bearer ${userToken}`
    }
  })
  assert.equal(userRoleAttempt.statusCode, 403)
  assert.equal(userRoleAttempt.json().error.code, 'INSUFFICIENT_ROLE')

  const adminToken = adminLogin.json().access_token
  const adminAttempt = await app.inject({
    method: 'GET',
    url: '/admin/devices',
    headers: {
      authorization: `Bearer ${adminToken}`
    }
  })

  assert.equal(adminAttempt.statusCode, 200)

  const createDevice = await app.inject({
    method: 'POST',
    url: '/admin/devices',
    headers: {
      authorization: `Bearer ${adminToken}`
    },
    payload: {
      device_type: 'GAD-CLIMATE-01',
      key_type: 'bundled'
    }
  })

  assert.equal(createDevice.statusCode, 201)
  const created = createDevice.json()

  const listDevices = await app.inject({
    method: 'GET',
    url: '/admin/devices',
    headers: {
      authorization: `Bearer ${adminToken}`
    }
  })

  assert.equal(listDevices.statusCode, 200)
  const listed = listDevices.json()
  assert.ok(Array.isArray(listed))
  assert.match(listed[0].api_key, /^[a-f0-9]{64}$/)

  const detail = await app.inject({
    method: 'GET',
    url: `/admin/devices/${created.id}`,
    headers: {
      authorization: `Bearer ${adminToken}`
    }
  })

  assert.equal(detail.statusCode, 200)
  assert.match(detail.json().api_key, /^[a-f0-9]{64}$/)
})
