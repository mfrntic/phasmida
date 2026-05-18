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

async function findOrAutoRegisterDevice ({
  devicesCollection,
  apiKeysCollection,
  apiKey,
  usernameSlug,
  logger,
  defaultDeviceType = 'GAD-CLIMATE-01',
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
      const result = await devicesCollection.insertOne({
        api_key_id: keyEntry._id,
        pairing_code: pairingCode,
        status: 'active',
        device_type: keyEntry.device_type || defaultDeviceType,
        key_type: keyEntry.key_type || 'bundled',
        mac_address: macAddress,
        bound_at: now,
        owner_id: keyEntry.owner_user_id || null,
        claimed_at: keyEntry.owner_user_id ? now : null,
        label: keyEntry.label ?? null,
        notes: keyEntry.notes ?? defaultNotes,
        hide_inactive_units: true,
        created_at: now,
        last_seen_at: now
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

module.exports = {
  findOrAutoRegisterDevice
}
