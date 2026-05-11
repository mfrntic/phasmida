'use strict'

// One-time migration: copy all claimed device.api_key into device_api_keys
// so that /users/me/api-keys reflects the real state for users who already
// paired devices before the per-user key issuance feature shipped.

const path = require('path')
const crypto = require('node:crypto')
const { MongoClient, ObjectId } = require('mongodb')
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') })

async function main () {
  if (!process.env.MONGO_URI || !process.env.MONGO_DB) {
    console.error('MONGO_URI and MONGO_DB must be set in environment/.env')
    process.exit(1)
  }
  const client = new MongoClient(process.env.MONGO_URI)
  await client.connect()
  const db = client.db(process.env.MONGO_DB)

  const ownedDevices = await db.collection('devices')
    .find({
      api_key: { $type: 'string' },
      owner_id: { $exists: true, $ne: null }
    })
    .project({
      api_key: 1,
      status: 1,
      label: 1,
      device_type: 1,
      notes: 1,
      owner_id: 1,
      mac_address: 1,
      bound_at: 1,
      created_at: 1,
      updated_at: 1
    })
    .toArray()

  if (ownedDevices.length === 0) {
    console.log('No claimed devices to migrate.')
    await client.close()
    return
  }

  const ops = ownedDevices.map((d) => {
    const apiKey = d.api_key
    const isRevoked = d.status === 'revoked'
    return {
      updateOne: {
        filter: { api_key: apiKey },
        update: {
          $setOnInsert: {
            api_key: apiKey,
            api_key_hash: crypto.createHash('sha256').update(String(apiKey)).digest('hex'),
            api_key_suffix: String(apiKey).slice(-6),
            status: isRevoked ? 'revoked' : 'active',
            label: d.label || d.device_type || 'Migrated device key',
            device_type: d.device_type || null,
            notes: d.notes || null,
            owner_user_id: d.owner_id,
            bound_device_id: d._id,
            bound_mac_address: d.mac_address || null,
            last_bound_at: d.bound_at || null,
            first_seen_at: d.created_at || null,
            created_at: d.created_at || new Date(),
            created_by: 'migration',
            source: 'migrated_from_device',
            revoked_at: isRevoked ? (d.updated_at || new Date()) : null,
            revoked_by: null
          }
        },
        upsert: true
      }
    }
  })
  const res = await db.collection('device_api_keys').bulkWrite(ops, { ordered: false })
  console.log(`Migrated ${res.upsertedCount || 0} device_api_keys from ${ownedDevices.length} claimed devices.`)
  await client.close()
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Migration failed:', err)
    process.exit(1)
  })
}
