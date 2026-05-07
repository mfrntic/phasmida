'use strict'

const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { MongoMemoryServer } = require('mongodb-memory-server')

let mongod
let app

async function registerVerifyAndLogin (email, password) {
  const register = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: { email, password }
  })

  assert.equal(register.statusCode, 201)
  const token = register.json().verification_token
  assert.ok(token)

  const verify = await app.inject({
    method: 'GET',
    url: `/auth/verify-email?token=${encodeURIComponent(token)}`
  })
  assert.equal(verify.statusCode, 200)

  const login = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email, password }
  })

  assert.equal(login.statusCode, 200)
  const accessToken = login.json().access_token
  assert.ok(accessToken)

  return accessToken
}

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
  if (app) await app.close()
  if (mongod) await mongod.stop()
})

test('users/me returns authenticated profile', async () => {
  const token = await registerVerifyAndLogin('profile-read@example.com', 'Secur3Pass!')

  const response = await app.inject({
    method: 'GET',
    url: '/users/me',
    headers: { authorization: `Bearer ${token}` }
  })

  assert.equal(response.statusCode, 200)
  const body = response.json()
  assert.equal(body.email, 'profile-read@example.com')
  assert.equal(body.locale, 'en')
  assert.equal(body.subscriptionTier, 'free')
})

test('users/me patch updates editable profile fields', async () => {
  const token = await registerVerifyAndLogin('profile-edit@example.com', 'Secur3Pass!')

  const response = await app.inject({
    method: 'PATCH',
    url: '/users/me',
    headers: { authorization: `Bearer ${token}` },
    payload: {
      display_name: 'Profile User',
      locale: 'hr',
      timezone: 'Europe/Zagreb',
      phone: '+38512345678'
    }
  })

  assert.equal(response.statusCode, 200)
  const body = response.json()
  assert.equal(body.display_name, 'Profile User')
  assert.equal(body.locale, 'hr')
  assert.equal(body.phone, '+38512345678')
})

test('users/me/change-password rejects wrong current password', async () => {
  const token = await registerVerifyAndLogin('profile-pass-fail@example.com', 'Secur3Pass!')

  const response = await app.inject({
    method: 'POST',
    url: '/users/me/change-password',
    headers: { authorization: `Bearer ${token}` },
    payload: {
      current_password: 'WrongPass!',
      new_password: 'N3wSecurePass!'
    }
  })

  assert.equal(response.statusCode, 400)
  assert.equal(response.json().error.code, 'INVALID_CURRENT_PASSWORD')
})

test('users/me/change-password updates password and allows login with new password', async () => {
  const email = 'profile-pass-ok@example.com'
  const oldPassword = 'Secur3Pass!'
  const newPassword = 'N3wSecurePass!'
  const token = await registerVerifyAndLogin(email, oldPassword)

  const changeResponse = await app.inject({
    method: 'POST',
    url: '/users/me/change-password',
    headers: { authorization: `Bearer ${token}` },
    payload: {
      current_password: oldPassword,
      new_password: newPassword
    }
  })

  assert.equal(changeResponse.statusCode, 200)

  const oldLogin = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email, password: oldPassword }
  })
  assert.equal(oldLogin.statusCode, 401)

  const newLogin = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email, password: newPassword }
  })
  assert.equal(newLogin.statusCode, 200)
})

test('users/me/avatar stores image and returns self-hosted URL', async () => {
  const token = await registerVerifyAndLogin('profile-avatar@example.com', 'Secur3Pass!')
  const smallPngDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7nP9sAAAAASUVORK5CYII='

  const response = await app.inject({
    method: 'POST',
    url: '/users/me/avatar',
    headers: { authorization: `Bearer ${token}` },
    payload: {
      image_data_url: smallPngDataUrl
    }
  })

  assert.equal(response.statusCode, 200)
  const avatarUrl = response.json().avatar_url
  assert.ok(avatarUrl)
  assert.ok(avatarUrl.startsWith('/users/public/avatars/'))

  const avatarResponse = await app.inject({
    method: 'GET',
    url: avatarUrl
  })

  assert.equal(avatarResponse.statusCode, 200)
  assert.match(avatarResponse.headers['content-type'] || '', /image\/png/i)
  assert.ok((avatarResponse.body || '').length > 0)
})
