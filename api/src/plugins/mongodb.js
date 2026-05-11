'use strict'

const fp = require('fastify-plugin')
const { MongoClient } = require('mongodb')

async function ensureTimeSeriesCollection (db, log, name) {
  const existing = await db.listCollections({ name }).toArray()

  if (existing.length === 0) {
    await db.createCollection(name, {
      timeseries: {
        timeField: 'timestamp',
        metaField: 'meta',
        granularity: 'seconds'
      }
    })
    log.info(`Created time-series collection: ${name}`)
    return
  }

  const options = existing[0].options || {}
  if (!options.timeseries) {
    log.warn(
      { collection: name },
      'Collection exists but is not time-series. Recreate it to use time-series features.'
    )
    return
  }

  log.debug(`Collection ${name} already exists as time-series, skipping creation`)
}

async function ensureCollection (db, log, name) {
  const existing = await db.listCollections({ name }).toArray()
  if (existing.length === 0) {
    await db.createCollection(name)
    log.info(`Created collection: ${name}`)
  } else {
    log.debug(`Collection ${name} already exists, skipping creation`)
  }
}

async function ensureCollections (db, log) { 
  await ensureTimeSeriesCollection(db, log, 'telemetry')

  // Add telemetry indexes for probe listing, latest-per-probe, and range queries
  await db.collection('telemetry').createIndex({ 'meta.device_id': 1, 'meta.probe': 1, 'meta.received_at': -1, _id: -1 })
  await db.collection('telemetry').createIndex({ 'meta.device_id': 1, timestamp: -1, _id: -1 })
  await db.collection('telemetry').createIndex({ 'meta.device_id': 1, 'meta.probe': 1, timestamp: -1, _id: -1 })

  const devicesExists = await db.listCollections({ name: 'devices' }).toArray()
  if (devicesExists.length === 0) {
    await db.createCollection('devices')
    log.info('Created collection: devices')
  } else {
    log.debug('Collection devices already exists, skipping creation')
  }
  await db.collection('devices').createIndex({ api_key: 1 }, { unique: true })
  await db.collection('devices').createIndex({ pairing_code: 1 }, { unique: true, sparse: true })
  await db.collection('devices').createIndex({ owner_id: 1 })
  await db.collection('devices').createIndex({ owner_id: 1, biosystem_id: 1 })

  const camerasExists = await db.listCollections({ name: 'cameras' }).toArray()
  if (camerasExists.length === 0) {
    await db.createCollection('cameras')
    log.info('Created collection: cameras')
  } else {
    log.debug('Collection cameras already exists, skipping creation')
  }
  await db.collection('cameras').createIndex({ apiKeyHash: 1 }, { unique: true })
  await db.collection('cameras').createIndex({ slug: 1 }, { unique: true })
  await db.collection('cameras').createIndex({ mac: 1 }, { unique: true })
  await db.collection('cameras').createIndex(
    { linkedDeviceId: 1 },
    { unique: true, partialFilterExpression: { linkedDeviceId: { $type: 'objectId' } } }
  )
  await db.collection('cameras').createIndex({ ownerId: 1 })
  await db.collection('cameras').createIndex({ createdAt: -1 })

  const backfillDeviceSettings = await db.collection('devices').updateMany(
    { hide_inactive_units: { $exists: false } },
    { $set: { hide_inactive_units: true } }
  )
  if (backfillDeviceSettings.modifiedCount > 0) {
    log.info({ modifiedCount: backfillDeviceSettings.modifiedCount }, 'Backfilled devices.hide_inactive_units default value')
  }

  const backfillClaimedAt = await db.collection('devices').updateMany(
    {
      owner_id: { $ne: null },
      $or: [
        { claimed_at: { $exists: false } },
        { claimed_at: null }
      ]
    },
    [
      {
        $set: {
          claimed_at: { $ifNull: ['$created_at', '$$NOW'] }
        }
      }
    ]
  )
  if (backfillClaimedAt.modifiedCount > 0) {
    log.info({ modifiedCount: backfillClaimedAt.modifiedCount }, 'Backfilled devices.claimed_at for owned records')
  }

  const usersExists = await db.listCollections({ name: 'users' }).toArray()
  if (usersExists.length === 0) {
    await db.createCollection('users')
    log.info('Created collection: users')
  }
  await db.collection('users').createIndex({ email: 1 }, { unique: true })

  const verificationTokensExists = await db.listCollections({ name: 'email_verification_tokens' }).toArray()
  if (verificationTokensExists.length === 0) {
    await db.createCollection('email_verification_tokens')
    log.info('Created collection: email_verification_tokens')
  }

  await db.collection('email_verification_tokens').createIndex(
    { token_hash: 1 },
    { unique: true }
  )
  await db.collection('email_verification_tokens').createIndex(
    { expires_at: 1 },
    { expireAfterSeconds: 0 }
  )

  await ensureCollection(db, log, 'device_status')
  await db.collection('device_status').createIndex({ device_id: 1 }, { unique: true })

  await ensureCollection(db, log, 'device_events')
  await db.collection('device_events').createIndex({ device_id: 1, ts: -1 })

  await ensureCollection(db, log, 'command_log')
  await db.collection('command_log').createIndex({ cmdId: 1 }, { unique: true })
  await db.collection('command_log').createIndex({ device_id: 1 })

  await ensureCollection(db, log, 'bioactive_systems')
  await db.collection('bioactive_systems').createIndex({ owner_id: 1, updated_at: -1 })

  await ensureCollection(db, log, 'alert_rules')
  await db.collection('alert_rules').createIndex({ userId: 1 })
  await db.collection('alert_rules').createIndex({ deviceId: 1, metric: 1, enabled: 1 })
  await db.collection('alert_rules').createIndex(
    { userId: 1, deviceId: 1, metric: 1, condition: 1, systemManaged: 1 },
    { unique: true, partialFilterExpression: { systemManaged: true } }
  )

  await ensureCollection(db, log, 'alerts')
  await db.collection('alerts').createIndex({ userId: 1, at: -1 })
  await db.collection('alerts').createIndex({ deviceId: 1, ruleId: 1, resolvedAt: 1 })

  await ensureCollection(db, log, 'care_log')
  await db.collection('care_log').createIndex({ biosystem_id: 1, occurred_at: -1 })
  await db.collection('care_log').createIndex({ owner_id: 1 })

  await ensureCollection(db, log, 'scenes')
  await db.collection('scenes').createIndex({ scope: 1, updatedAt: -1 })
  await db.collection('scenes').createIndex({ ownerId: 1, updatedAt: -1 })

  await ensureCollection(db, log, 'scene_versions')
  await db.collection('scene_versions').createIndex({ sceneId: 1, version: 1 }, { unique: true })
  await db.collection('scene_versions').createIndex({ sceneId: 1, createdAt: -1 })

  await ensureCollection(db, log, 'scene_compiled_daily')
  await db.collection('scene_compiled_daily').createIndex({ sceneId: 1, sceneVersion: 1, effectiveDate: 1 }, { unique: true })
  await db.collection('scene_compiled_daily').createIndex({ effectiveDate: 1, compiledAt: -1 })

  await ensureCollection(db, log, 'scene_assignments')
  await db.collection('scene_assignments').createIndex({ deviceId: 1 }, { unique: true })
  await db.collection('scene_assignments').createIndex({ sceneId: 1, enabled: 1 })

  await ensureCollection(db, log, 'scene_runtime')
  await db.collection('scene_runtime').createIndex({ deviceId: 1 }, { unique: true })
}

module.exports = fp(
  async function mongodbPlugin (fastify) {
    const client = new MongoClient(fastify.config.MONGO_URI)

    await client.connect()

    const db = client.db(fastify.config.MONGO_DB)

    await ensureCollections(db, fastify.log)

    fastify.decorate('mongo', { client, db })

    fastify.addHook('onClose', async () => {
      await client.close()
    })
  },
  { name: 'phasmida-mongodb', dependencies: ['phasmida-env'] }
)
