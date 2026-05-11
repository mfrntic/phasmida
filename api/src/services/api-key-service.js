'use strict'

const crypto = require('node:crypto')
const { ObjectId } = require('mongodb')
const { getMaxApiKeys, normalizePlanId } = require('./plan-catalog')

const API_KEY_BYTES = 32 // 32 bytes → 64 hex chars (matches existing admin device flow)

function generateApiKey () {
  return crypto.randomBytes(API_KEY_BYTES).toString('hex')
}

function hashApiKey (apiKey) {
  return crypto.createHash('sha256').update(String(apiKey)).digest('hex')
}

function suffixOf (apiKey) {
  return String(apiKey).slice(-6)
}

function toUserView (doc) {
  if (!doc) return null
  return {
    id: String(doc._id),
    label: doc.label || null,
    status: doc.status,
    api_key_suffix: doc.api_key_suffix || suffixOf(doc.api_key || ''),
    device_type: doc.device_type || null,
    notes: doc.notes || null,
    created_at: doc.created_at || null,
    revoked_at: doc.revoked_at || null,
    bound_device_id: doc.bound_device_id ? String(doc.bound_device_id) : null,
    bound_mac_address: doc.bound_mac_address || null,
    last_bound_at: doc.last_bound_at || null,
    first_seen_at: doc.first_seen_at || null
  }
}

function toAdminView (doc, owner) {
  if (!doc) return null
  return {
    ...toUserView(doc),
    owner_user_id: doc.owner_user_id ? String(doc.owner_user_id) : null,
    owner_email: owner ? owner.email : null,
    created_by: doc.created_by || 'admin',
    revoked_by: doc.revoked_by ? String(doc.revoked_by) : null
  }
}

function buildApiKeyService (fastify) {
  const keys = () => fastify.mongo.db.collection('device_api_keys')
  const users = () => fastify.mongo.db.collection('users')
  const audit = () => fastify.mongo.db.collection('api_key_audit_log')

  async function countActiveForUser (userId) {
    return keys().countDocuments({
      owner_user_id: new ObjectId(userId),
      status: 'active'
    })
  }

  async function listForUser (userId) {
    const docs = await keys()
      .find({ owner_user_id: new ObjectId(userId) })
      .sort({ created_at: -1 })
      .toArray()
    return docs.map(toUserView)
  }

  async function getByIdForUser (id, userId) {
    if (!ObjectId.isValid(id)) return null
    const doc = await keys().findOne({
      _id: new ObjectId(id),
      owner_user_id: new ObjectId(userId)
    })
    return doc
  }

  async function getByIdAdmin (id) {
    if (!ObjectId.isValid(id)) return null
    return keys().findOne({ _id: new ObjectId(id) })
  }

  async function logAudit ({ apiKeyId, actorUserId, action, metadata }) {
    await audit().insertOne({
      api_key_id: apiKeyId ? new ObjectId(apiKeyId) : null,
      actor_user_id: actorUserId ? new ObjectId(actorUserId) : null,
      action,
      at: new Date(),
      metadata: metadata || null
    })
  }

  /**
   * Create an API key.
   * @param {object} opts
   * @param {object} opts.user        - Full user doc (for plan / quota override)
   * @param {string} opts.label
   * @param {string} [opts.deviceType]
   * @param {string} [opts.notes]
   * @param {'user'|'admin'|'system'} [opts.createdBy]
   * @param {ObjectId|string|null} [opts.ownerUserId]   - When admin issues for another user
   * @param {ObjectId|string} [opts.actorUserId]        - Whose action is logged
   * @param {boolean} [opts.bypassQuota]                - Admin override
   */
  async function createKey (opts) {
    const {
      user,
      label,
      deviceType = null,
      notes = null,
      createdBy = 'user',
      ownerUserId = user ? user._id : null,
      actorUserId = user ? user._id : null,
      bypassQuota = false
    } = opts

    // Quota check (only when key is owned by a user)
    if (ownerUserId && !bypassQuota) {
      // Always re-fetch the owner's user doc so override / plan changes are honored.
      const ownerDoc = String(ownerUserId) === String(user?._id)
        ? user
        : await users().findOne({ _id: new ObjectId(ownerUserId) })
      if (!ownerDoc) {
        const err = new Error('Owner user not found')
        err.code = 'OWNER_NOT_FOUND'
        throw err
      }
      const limit = getMaxApiKeys(ownerDoc)
      const current = await countActiveForUser(ownerUserId)
      if (current >= limit) {
        const err = new Error('Plan quota exceeded')
        err.code = 'PLAN_QUOTA_EXCEEDED'
        err.details = {
          plan: normalizePlanId(ownerDoc.subscriptionTier),
          current,
          limit
        }
        throw err
      }
    }

    const now = new Date()
    const apiKey = generateApiKey()
    const doc = {
      api_key: apiKey,
      api_key_hash: hashApiKey(apiKey),
      api_key_suffix: suffixOf(apiKey),
      status: 'active',
      label: label || null,
      device_type: deviceType,
      notes,
      created_at: now,
      created_by: createdBy,
      owner_user_id: ownerUserId ? new ObjectId(ownerUserId) : null,
      first_seen_at: null,
      bound_mac_address: null,
      bound_device_id: null,
      last_bound_at: null,
      revoked_at: null,
      revoked_by: null
    }
    const result = await keys().insertOne(doc)
    doc._id = result.insertedId

    await logAudit({
      apiKeyId: doc._id,
      actorUserId: actorUserId || null,
      action: 'created',
      metadata: { created_by: createdBy, owner_user_id: doc.owner_user_id ? String(doc.owner_user_id) : null }
    })

    return { doc, plain_api_key: apiKey }
  }

  async function revokeKey ({ apiKeyDoc, actorUserId }) {
    if (!apiKeyDoc) return null
    if (apiKeyDoc.status === 'revoked') return apiKeyDoc

    const now = new Date()
    const result = await keys().findOneAndUpdate(
      { _id: apiKeyDoc._id, status: 'active' },
      {
        $set: {
          status: 'revoked',
          revoked_at: now,
          revoked_by: actorUserId ? new ObjectId(actorUserId) : null
        }
      },
      { returnDocument: 'after' }
    )
    const updated = (result && result.value) || result || apiKeyDoc

    // Cascade revoke to the bound device so MQTT auth (which checks
    // devices.status) actually denies the device after the user revokes
    // its API key.
    if (apiKeyDoc.bound_device_id) {
      await fastify.mongo.db.collection('devices').updateOne(
        { _id: apiKeyDoc.bound_device_id, status: { $ne: 'revoked' } },
        { $set: { status: 'revoked', updated_at: now } }
      )
    }

    await logAudit({
      apiKeyId: apiKeyDoc._id,
      actorUserId: actorUserId || null,
      action: 'revoked'
    })

    return updated
  }

  async function listAdmin ({ q, status, ownerUserId, createdBy, limit = 25, offset = 0 }) {
    const filter = {}
    if (status) filter.status = status
    if (ownerUserId && ObjectId.isValid(ownerUserId)) {
      filter.owner_user_id = new ObjectId(ownerUserId)
    }
    if (createdBy) filter.created_by = createdBy
    if (q) {
      const safe = String(q).trim()
      if (safe.length > 0) {
        const regex = new RegExp(safe.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
        filter.$or = [
          { label: regex },
          { api_key_suffix: regex },
          { notes: regex }
        ]
      }
    }

    const cursor = keys().find(filter).sort({ created_at: -1 }).skip(offset).limit(limit)
    const docs = await cursor.toArray()
    const ownerIds = Array.from(new Set(
      docs.map((d) => d.owner_user_id).filter(Boolean).map(String)
    )).map((id) => new ObjectId(id))

    const owners = ownerIds.length > 0
      ? await users().find({ _id: { $in: ownerIds } }, { projection: { email: 1 } }).toArray()
      : []
    const ownerMap = new Map(owners.map((o) => [String(o._id), o]))

    const total = await keys().countDocuments(filter)
    return {
      items: docs.map((d) => toAdminView(d, ownerMap.get(String(d.owner_user_id)))),
      total,
      limit,
      offset
    }
  }

  async function listForUserAdmin (userId) {
    if (!ObjectId.isValid(userId)) return []
    const docs = await keys()
      .find({ owner_user_id: new ObjectId(userId) })
      .sort({ created_at: -1 })
      .toArray()
    const owner = await users().findOne(
      { _id: new ObjectId(userId) },
      { projection: { email: 1 } }
    )
    return docs.map((d) => toAdminView(d, owner))
  }

  return {
    countActiveForUser,
    listForUser,
    getByIdForUser,
    getByIdAdmin,
    createKey,
    revokeKey,
    listAdmin,
    listForUserAdmin,
    toUserView,
    toAdminView,
    hashApiKey,
    generateApiKey,
    suffixOf
  }
}

module.exports = {
  buildApiKeyService,
  generateApiKey,
  hashApiKey,
  suffixOf
}
