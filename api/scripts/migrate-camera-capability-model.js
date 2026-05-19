'use strict'

const path = require('path')
const { isDeepStrictEqual } = require('node:util')
const { MongoClient } = require('mongodb')

require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') })

function isObject (value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function mergeCameraCapability (existingCapability, legacyCamera, rootDevice) {
  const current = isObject(existingCapability) ? existingCapability : {}
  const legacy = isObject(legacyCamera) ? legacyCamera : {}

  const quality = isObject(current.quality)
    ? current.quality
    : (isObject(legacy.quality) ? legacy.quality : null)

  return {
    slug: current.slug ?? legacy.slug ?? null,
    name: current.name ?? legacy.name ?? rootDevice?.label ?? 'Camera',
    mac: current.mac ?? legacy.mac ?? null,
    status: current.status ?? legacy.status ?? (rootDevice?.owner_id ? 'offline' : 'unclaimed'),
    pairing_code: current.pairing_code ?? legacy.pairing_code ?? rootDevice?.pairing_code ?? null,
    api_key_id: current.api_key_id ?? legacy.api_key_id ?? rootDevice?.api_key_id ?? null,
    owner_id: current.owner_id ?? legacy.owner_id ?? rootDevice?.owner_id ?? null,
    claimed_at: current.claimed_at ?? legacy.claimed_at ?? rootDevice?.claimed_at ?? null,
    created_at: current.created_at ?? legacy.created_at ?? rootDevice?.created_at ?? null,
    updated_at: current.updated_at ?? legacy.updated_at ?? rootDevice?.last_seen_at ?? rootDevice?.created_at ?? null,
    ...(quality ? { quality } : {})
  }
}

async function main () {
  if (!process.env.MONGO_URI || !process.env.MONGO_DB) {
    console.error('MONGO_URI and MONGO_DB must be set in environment/.env')
    process.exit(1)
  }

  const client = new MongoClient(process.env.MONGO_URI)

  const stats = {
    scanned: 0,
    migratedCapability: 0,
    unsetLegacyCamera: 0,
    skipped: 0,
    errors: 0
  }

  try {
    await client.connect()
    const db = client.db(process.env.MONGO_DB)
    const devices = db.collection('devices')

    const cursor = devices.find(
      {
        $or: [
          { camera: { $exists: true } },
          { 'capabilities.camera': { $exists: true } }
        ]
      },
      {
        projection: {
          _id: 1,
          label: 1,
          pairing_code: 1,
          owner_id: 1,
          claimed_at: 1,
          created_at: 1,
          last_seen_at: 1,
          api_key_id: 1,
          camera: 1,
          capabilities: 1
        }
      }
    )

    for await (const device of cursor) {
      stats.scanned += 1

      try {
        const hasLegacy = Object.prototype.hasOwnProperty.call(device, 'camera')
        const nextCameraCapability = mergeCameraCapability(device.capabilities?.camera, device.camera, device)
        const currentCameraCapability = isObject(device.capabilities?.camera) ? device.capabilities.camera : null

        const setOps = {}
        const unsetOps = {}

        if (!isDeepStrictEqual(currentCameraCapability, nextCameraCapability)) {
          setOps['capabilities.camera'] = nextCameraCapability
        }

        if (hasLegacy) {
          unsetOps.camera = ''
        }

        if (Object.keys(setOps).length === 0 && Object.keys(unsetOps).length === 0) {
          stats.skipped += 1
          continue
        }

        const update = {}
        if (Object.keys(setOps).length > 0) {
          update.$set = setOps
        }
        if (Object.keys(unsetOps).length > 0) {
          update.$unset = unsetOps
        }

        await devices.updateOne({ _id: device._id }, update)

        if (Object.keys(setOps).length > 0) stats.migratedCapability += 1
        if (Object.keys(unsetOps).length > 0) stats.unsetLegacyCamera += 1
      } catch (err) {
        stats.errors += 1
        console.error(`[device:${String(device._id)}] ${err.message}`)
      }
    }

    console.log('Camera capability migration completed.')
    console.log(JSON.stringify(stats, null, 2))
  } finally {
    await client.close()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
