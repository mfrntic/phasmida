'use strict'

const crypto = require('node:crypto')
const { ObjectId } = require('mongodb')
const { getMaxApiKeys } = require('./plan-catalog')
const { createDeviceForApiKey } = require('./device-bootstrap')

const API_KEY_BYTES = 32 // 32 bytes → 64 hex chars (matches existing admin device flow)

function generateApiKey () {
  return crypto.randomBytes(API_KEY_BYTES).toString('hex')
}

function toUserView (doc) {
  if (!doc) return null
  return {
    id: String(doc._id),
    api_key: doc.api_key || null,
    label: doc.label || null,
    status: doc.status,
    device_type: doc.device_type || null,
    notes: doc.notes || null,
    created_at: doc.created_at || null,
    revoked_at: doc.revoked_at || null,
    bound_device_id: doc.bound_device_id ? String(doc.bound_device_id) : null,
    bound_device_label: doc.bound_device_label || null,
    bound_device_status: doc.bound_device_status || null,
    bound_device_type: doc.bound_device_type || null,
    bound_fw_target: doc.bound_fw_target || null,
    bound_hardware_type: doc.bound_hardware_type || null,
    pairing_code: doc.pairing_code || null,
    bound_mac_address: doc.bound_mac_address || null,
    enrolled_at: doc.enrolled_at || null,
    last_seen_at: doc.last_seen_at || null
  }
}

// The key's device record as the views show it: its pairing code and whether
// the hardware has enrolled / connected yet.
function withBoundDevice (doc, boundDevice) {
  return {
    ...doc,
    bound_device_label: boundDevice?.label || null,
    bound_device_status: boundDevice?.status || null,
    bound_device_type: boundDevice?.device_type || null,
    bound_fw_target: boundDevice?.fw_target || null,
    bound_hardware_type: boundDevice?.hardware_type || null,
    pairing_code: boundDevice?.pairing_code || null,
    bound_mac_address: boundDevice?.mac_address || null,
    enrolled_at: boundDevice?.enrolled_at || null,
    last_seen_at: boundDevice?.last_seen_at || null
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
  const keys = () => fastify.mongo.db.collection('api_keys')
  const devices = () => fastify.mongo.db.collection('devices')
  const users = () => fastify.mongo.db.collection('users')
  const audit = () => fastify.mongo.db.collection('api_key_audit_log')

  async function getBoundDeviceMap (docs) {
    const deviceIds = Array.from(new Set(
      docs
        .map((doc) => doc.bound_device_id)
        .filter(Boolean)
        .map((id) => String(id))
    ))

    if (deviceIds.length === 0) return new Map()

    const rows = await devices().find(
      { _id: { $in: deviceIds.map((id) => new ObjectId(id)) } },
      { projection: { label: 1, status: 1, device_type: 1, pairing_code: 1, mac_address: 1, enrolled_at: 1, last_seen_at: 1 } }
    ).toArray()

    // What the hardware itself reports (model), next to the stored type.
    const statusRows = await fastify.mongo.db.collection('device_status').find(
      { device_id: { $in: rows.map((row) => row._id) } },
      { projection: { device_id: 1, fw_target: 1, hardware_type: 1 } }
    ).toArray()
    const statusById = new Map(statusRows.map((row) => [String(row.device_id), row]))

    return new Map(rows.map((row) => {
      const status = statusById.get(String(row._id))
      return [String(row._id), { ...row, fw_target: status?.fw_target || null, hardware_type: status?.hardware_type || null }]
    }))
  }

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
    const boundDeviceMap = await getBoundDeviceMap(docs)
    return docs.map((doc) => {
      const boundDevice = doc.bound_device_id
        ? boundDeviceMap.get(String(doc.bound_device_id))
        : null

      return toUserView(withBoundDevice(doc, boundDevice))
    })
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

    // Fair-use limit check (only when key is owned by a user)
    if (ownerUserId && !bypassQuota) {
      // Always re-fetch the owner's user doc so a per-user override is honored.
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
        const err = new Error('API key limit reached')
        err.code = 'API_KEY_LIMIT_REACHED'
        err.details = { current, limit }
        throw err
      }
    }

    const now = new Date()
    const apiKey = generateApiKey()
    const doc = {
      api_key: apiKey,
      status: 'active',
      label: label || null,
      device_type: deviceType,
      notes,
      created_at: now,
      created_by: createdBy,
      owner_user_id: ownerUserId ? new ObjectId(ownerUserId) : null,
      bound_device_id: null,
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

  // A key's device record that hardware has never used (no MAC bound) is
  // only the holder of its pairing code: it goes with the key. Returns false
  // when the key stays linked (the record is in use, or is not that one).
  async function releaseUnusedDevice (keyDoc) {
    if (!keyDoc.bound_device_id) return true
    const res = await devices().deleteOne({
      _id: keyDoc.bound_device_id,
      api_key_id: keyDoc._id,
      $or: [{ mac_address: null }, { mac_address: { $exists: false } }]
    })
    return res.deletedCount === 1
  }

  async function deleteKeyByIdAdmin (id) {
    if (!ObjectId.isValid(id)) return false
    const objectId = new ObjectId(id)
    const existing = await keys().findOne({ _id: objectId }, { projection: { _id: 1, bound_device_id: 1 } })
    if (!existing) return false
    await releaseUnusedDevice(existing)

    await keys().deleteOne({ _id: objectId })
    await audit().deleteMany({ api_key_id: objectId })
    return true
  }

  async function deleteKeyByIdForUser (id, userId) {
    if (!ObjectId.isValid(id) || !ObjectId.isValid(userId)) {
      return { ok: false, reason: 'not_found' }
    }

    const objectId = new ObjectId(id)
    const ownerObjectId = new ObjectId(userId)
    const doc = await keys().findOne({ _id: objectId, owner_user_id: ownerObjectId })
    if (!doc) {
      return { ok: false, reason: 'not_found' }
    }
    if (doc.status !== 'revoked') {
      return { ok: false, reason: 'not_revoked' }
    }
    if (!(await releaseUnusedDevice(doc))) {
      return { ok: false, reason: 'still_linked' }
    }

    await keys().deleteOne({ _id: objectId, owner_user_id: ownerObjectId })
    await audit().deleteMany({ api_key_id: objectId })
    return { ok: true }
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
        const matchingOwners = await users()
          .find({ email: regex }, { projection: { _id: 1 } })
          .limit(200)
          .toArray()
        filter.$or = [
          { label: regex },
          { notes: regex },
          { api_key: regex },
          { device_type: regex }
        ]
        // Deep links from the Devices page pass the device (or key) id.
        if (/^[0-9a-f]{24}$/i.test(safe)) {
          filter.$or.push({ _id: new ObjectId(safe) }, { bound_device_id: new ObjectId(safe) })
        }
        if (matchingOwners.length > 0) {
          filter.$or.push({ owner_user_id: { $in: matchingOwners.map((u) => u._id) } })
        }
      }
    }

    const cursor = keys().find(filter).sort({ created_at: -1 }).skip(offset).limit(limit)
    const docs = await cursor.toArray()
    const boundDeviceMap = await getBoundDeviceMap(docs)
    const ownerIds = Array.from(new Set(
      docs.map((d) => d.owner_user_id).filter(Boolean).map(String)
    )).map((id) => new ObjectId(id))

    const owners = ownerIds.length > 0
      ? await users().find({ _id: { $in: ownerIds } }, { projection: { email: 1 } }).toArray()
      : []
    const ownerMap = new Map(owners.map((o) => [String(o._id), o]))

    const total = await keys().countDocuments(filter)
    return {
      items: docs.map((doc) => {
        const boundDevice = doc.bound_device_id
          ? boundDeviceMap.get(String(doc.bound_device_id))
          : null

        return toAdminView(withBoundDevice(doc, boundDevice), ownerMap.get(String(doc.owner_user_id)))
      }),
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
    const boundDeviceMap = await getBoundDeviceMap(docs)
    const owner = await users().findOne(
      { _id: new ObjectId(userId) },
      { projection: { email: 1 } }
    )
    return docs.map((doc) => {
      const boundDevice = doc.bound_device_id
        ? boundDeviceMap.get(String(doc.bound_device_id))
        : null

      return toAdminView(withBoundDevice(doc, boundDevice), owner)
    })
  }

  /**
   * Makes sure an active key has its device record (and so a pairing code).
   * Returns the key view fields of that device.
   */
  async function ensureDeviceForKey (keyDoc) {
    if (!keyDoc || keyDoc.status !== 'active') return null
    const device = await createDeviceForApiKey({
      devicesCollection: devices(),
      apiKeysCollection: keys(),
      keyEntry: keyDoc
    })
    keyDoc.bound_device_id = device._id
    return withBoundDevice(keyDoc, device)
  }

  return {
    ensureDeviceForKey,
    countActiveForUser,
    listForUser,
    getByIdForUser,
    getByIdAdmin,
    createKey,
    revokeKey,
    deleteKeyByIdAdmin,
    deleteKeyByIdForUser,
    listAdmin,
    listForUserAdmin,
    toUserView,
    toAdminView,
    generateApiKey
  }
}

module.exports = {
  buildApiKeyService,
  generateApiKey
}
