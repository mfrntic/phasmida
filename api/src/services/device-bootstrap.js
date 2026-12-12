'use strict'

const crypto = require('node:crypto')

const PAIRING_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function slugToDisplayUpper (slug) {
  if (typeof slug !== 'string' || !/^[0-9a-f]{12}$/i.test(slug)) return null
  return slug.toLowerCase().match(/.{1,2}/g).join(':').toUpperCase()
}

function generatePairingCode () {
  let value = ''
  for (let i = 0; i < 8; i++) {
    value += PAIRING_CODE_ALPHABET[crypto.randomInt(0, PAIRING_CODE_ALPHABET.length)]
  }
  return value
}

function buildDefaultLightingCapabilities () {
  return {
    rgbStatus: 'unknown',
    brightnessMultiplier: 1,
    verifiedAt: null,
    verifiedBy: null,
    verificationMethod: null,
    lastAttemptAt: null,
    lastSessionId: null
  }
}

function buildCameraCapability ({ slug, pairingCode, apiKeyId, ownerId, claimedAt, label, now }) {
  return {
    slug,
    mac: slug,
    api_key_id: apiKeyId,
    pairing_code: pairingCode,
    owner_id: ownerId || null,
    claimed_at: claimedAt || null,
    status: ownerId ? 'offline' : 'unclaimed',
    name: label || 'Camera',
    created_at: now,
    updated_at: now
  }
}

async function findOrAutoRegisterDevice ({
  devicesCollection,
  apiKeysCollection,
  apiKey,
  usernameSlug,
  logger,
  defaultDeviceType = 'Unknown',
  defaultNotes = 'Auto-registered on first connect'
}) {
  const keyEntry = await apiKeysCollection.findOne({ api_key: apiKey, status: 'active' })
  if (!keyEntry) {
    return { ok: false, reason: 'invalid_or_inactive_api_key' }
  }

  const existingById = await devicesCollection.findOne({ api_key_id: keyEntry._id })
  if (existingById) {
    return { ok: true, keyEntry, device: existingById, autoRegistered: false }
  }

  const macAddress = slugToDisplayUpper(usernameSlug)
  if (!macAddress) {
    return { ok: false, reason: 'invalid_slug_format' }
  }

  const macOwner = await devicesCollection.findOne({ mac_address: macAddress })
  if (macOwner) {
    logger?.warn({
      apiKeySuffix: typeof apiKey === 'string' ? apiKey.slice(-6) : null,
      username: usernameSlug,
      existingDeviceId: macOwner._id
    }, 'Auto-register denied: MAC already bound to another device')

    return {
      ok: false,
      reason: 'mac_already_bound_to_another_device',
      existingDeviceId: String(macOwner._id)
    }
  }

  const now = new Date()

  for (let attempt = 0; attempt < 8; attempt++) {
    const pairingCode = generatePairingCode()
    try {
      const deviceType = keyEntry.device_type || defaultDeviceType
      const keyType = keyEntry.key_type || 'bundled'
      const ownerId = keyEntry.owner_user_id || null
      const claimedAt = ownerId ? now : null
      const isCameraDevice = String(deviceType).toLowerCase() === 'camera'

      const doc = {
        pairing_code: pairingCode,
        status: 'active',
        device_type: deviceType,
        key_type: keyType,
        mac_address: macAddress,
        bound_at: now,
        owner_id: ownerId,
        claimed_at: claimedAt,
        label: keyEntry.label ?? null,
        notes: keyEntry.notes ?? defaultNotes,
        hide_inactive_units: true,
        created_at: now,
        last_seen_at: now,
        biosystem_id: null,
        capabilities: {
          lighting: buildDefaultLightingCapabilities()
        },
        api_key_id: keyEntry._id
      }

      if (isCameraDevice) {
        doc.capabilities.camera = buildCameraCapability({
          slug: usernameSlug,
          pairingCode,
          apiKeyId: keyEntry._id,
          ownerId,
          claimedAt,
          label: keyEntry.label ?? null,
          now
        })
      }

      const result = await devicesCollection.insertOne({
        ...doc
      })

      await apiKeysCollection.updateOne(
        { _id: keyEntry._id },
        {
          $set: {
            bound_device_id: result.insertedId
          }
        }
      )

      logger?.info({
        apiKeySuffix: typeof apiKey === 'string' ? apiKey.slice(-6) : null,
        username: usernameSlug,
        deviceId: result.insertedId,
        ownerLinked: Boolean(keyEntry.owner_user_id)
      }, 'Auto-registered device from active API key')

      const created = await devicesCollection.findOne({ _id: result.insertedId })
      return { ok: true, keyEntry, device: created, autoRegistered: true }
    } catch (error) {
      if (error?.code !== 11000) throw error

      const raceWinner = await devicesCollection.findOne({ api_key_id: keyEntry._id })
      if (raceWinner) {
        return { ok: true, keyEntry, device: raceWinner, autoRegistered: false }
      }
    }
  }

  return { ok: false, reason: 'auto_registration_exhausted' }
}

/**
 * Creates the device record of an API key up front, so its pairing code exists
 * before the device has ever connected: keyless firmware enrolls with that code
 * (POST /devices/enroll), and the first enroll or MQTT connect binds the MAC.
 * Idempotent: returns the device already linked to the key, if any.
 */
async function createDeviceForApiKey ({
  devicesCollection,
  apiKeysCollection,
  keyEntry,
  notes = 'Created with its API key',
  now = new Date()
}) {
  const existing = await devicesCollection.findOne({ api_key_id: keyEntry._id })
  if (existing) return existing

  const ownerId = keyEntry.owner_user_id || null
  for (let attempt = 0; attempt < 8; attempt++) {
    const doc = {
      pairing_code: generatePairingCode(),
      status: 'active',
      device_type: keyEntry.device_type || 'Unknown',
      key_type: keyEntry.key_type || 'bundled',
      mac_address: null,
      bound_at: null,
      owner_id: ownerId,
      claimed_at: ownerId ? now : null,
      label: keyEntry.label ?? null,
      notes,
      hide_inactive_units: true,
      created_at: now,
      last_seen_at: null,
      biosystem_id: null,
      capabilities: {
        lighting: buildDefaultLightingCapabilities()
      },
      api_key_id: keyEntry._id
    }
    try {
      const result = await devicesCollection.insertOne(doc)
      await apiKeysCollection.updateOne({ _id: keyEntry._id }, { $set: { bound_device_id: result.insertedId } })
      return { ...doc, _id: result.insertedId }
    } catch (error) {
      if (error?.code !== 11000) throw error
      // Either another request created it first, or the pairing code collided.
      const raceWinner = await devicesCollection.findOne({ api_key_id: keyEntry._id })
      if (raceWinner) return raceWinner
    }
  }
  throw new Error('Unable to generate a unique pairing code')
}

module.exports = {
  createDeviceForApiKey,
  findOrAutoRegisterDevice,
  slugToDisplayUpper
}
