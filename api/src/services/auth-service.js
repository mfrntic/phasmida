'use strict'

const crypto = require('node:crypto')
const bcrypt = require('bcryptjs')
const { ObjectId } = require('mongodb')

const SALT_ROUNDS = 12

function normalizeEmail (email) {
  return String(email || '').trim().toLowerCase()
}

function hashVerificationToken (token) {
  return crypto.createHash('sha256').update(token).digest('hex')
}

function buildAuthService (fastify) {
  const users = () => fastify.mongo.db.collection('users')

  async function createUser ({ email, password, role = 'user', active = true, emailVerified = false }) {
    const now = new Date()
    const normalizedEmail = normalizeEmail(email)
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS)

    const doc = {
      email: normalizedEmail,
      password_hash: passwordHash,
      role,
      active,
      display_name: null,
      locale: 'en',
      timezone: 'Europe/Zagreb',
      phone: null,
      avatar_url: null,
      subscriptionTier: 'free',
      plan_updated_at: now,
      plan_expires_at: null,
      api_keys_quota_override: null,
      email_verified: emailVerified,
      email_verified_at: emailVerified ? now : null,
      created_at: now,
      updated_at: now
    }

    const result = await users().insertOne(doc)

    return {
      _id: result.insertedId,
      email: normalizedEmail,
      role,
      active,
      email_verified: emailVerified
    }
  }

  async function verifyCredentials (email, password) {
    const normalizedEmail = normalizeEmail(email)
    const user = await users().findOne({ email: normalizedEmail })

    if (!user) return null

    const valid = await bcrypt.compare(password, user.password_hash)
    return valid ? user : null
  }

  async function markEmailVerified (userId) {
    const now = new Date()
    await users().updateOne(
      { _id: new ObjectId(userId) },
      {
        $set: {
          email_verified: true,
          email_verified_at: now,
          updated_at: now
        }
      }
    )
  }

  function signAccessToken (user) {
    return fastify.jwt.sign(
      {
        sub: String(user._id),
        email: user.email,
        role: user.role
      },
      {
        expiresIn: fastify.config.JWT_EXPIRES_IN
      }
    )
  }

  return {
    normalizeEmail,
    hashVerificationToken,
    createUser,
    verifyCredentials,
    markEmailVerified,
    signAccessToken
  }
}

module.exports = {
  buildAuthService,
  normalizeEmail,
  hashVerificationToken
}
