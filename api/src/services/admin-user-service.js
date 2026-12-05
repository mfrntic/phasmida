'use strict'

const { ObjectId } = require('mongodb')
const { normalizeEmail } = require('./auth-service')
const { normalizePlanId } = require('./plan-catalog')

function escapeRegExp (value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function toUserView (user) {
  return {
    id: user._id,
    email: user.email,
    role: user.role,
    status: user.active === false ? 'inactive' : 'active',
    email_verified: Boolean(user.email_verified),
    email_verified_at: user.email_verified_at ?? null,
    plan: normalizePlanId(user.subscriptionTier),
    api_keys_quota_override: Number.isInteger(user.api_keys_quota_override) ? user.api_keys_quota_override : null,
    plan_expires_at: user.plan_expires_at ?? null,
    created_at: user.created_at,
    updated_at: user.updated_at
  }
}

function buildAdminUserService (fastify) {
  const users = () => fastify.mongo.db.collection('users')

  async function listUsers ({ q, role, status, email_verified, limit = 25, offset = 0 }) {
    const filter = {}

    if (q) {
      const query = normalizeEmail(q)
      filter.email = { $regex: escapeRegExp(query), $options: 'i' }
    }

    if (role) {
      filter.role = role
    }

    if (status === 'active') {
      filter.$or = [{ active: true }, { active: { $exists: false } }]
    } else if (status === 'inactive') {
      filter.active = false
    }

    if (typeof email_verified === 'boolean') {
      filter.email_verified = email_verified
    }

    const [data, total] = await Promise.all([
      users()
        .find(filter)
        .sort({ created_at: -1 })
        .skip(offset)
        .limit(limit)
        .toArray(),
      users().countDocuments(filter)
    ])

    return {
      data: data.map(toUserView),
      total,
      limit,
      offset
    }
  }

  async function getUserById (id) {
    const user = await users().findOne({ _id: id })
    return user ? toUserView(user) : null
  }

  async function updateRole ({ id, role }) {
    const now = new Date()
    const result = await users().findOneAndUpdate(
      { _id: id },
      {
        $set: {
          role,
          updated_at: now
        }
      },
      { returnDocument: 'after' }
    )

    return result ? toUserView(result) : null
  }

  async function updateStatus ({ id, active }) {
    const now = new Date()
    const result = await users().findOneAndUpdate(
      { _id: id },
      {
        $set: {
          active,
          updated_at: now
        }
      },
      { returnDocument: 'after' }
    )

    return result ? toUserView(result) : null
  }

  async function updateUser ({ id, email, role, status, email_verified }) {
    const now = new Date()
    const set = { updated_at: now }

    if (typeof email === 'string') {
      set.email = normalizeEmail(email)
    }

    if (typeof role === 'string') {
      set.role = role
    }

    if (typeof status === 'string') {
      set.active = status === 'active'
    }

    if (typeof email_verified === 'boolean') {
      set.email_verified = email_verified
      set.email_verified_at = email_verified ? now : null
    }

    const result = await users().findOneAndUpdate(
      { _id: id },
      { $set: set },
      { returnDocument: 'after' }
    )

    return result ? toUserView(result) : null
  }

  async function deleteUser ({ id }) {
    const result = await users().findOneAndDelete({ _id: id })
    return Boolean(result)
  }

  async function getRawUserById (id) {
    return users().findOne({ _id: id })
  }

  return {
    listUsers,
    getUserById,
    getRawUserById,
    updateRole,
    updateStatus,
    updateUser,
    deleteUser
  }
}

function parseUserObjectId (raw) {
  if (!ObjectId.isValid(raw)) return null
  return new ObjectId(raw)
}

module.exports = {
  buildAdminUserService,
  parseUserObjectId
}
