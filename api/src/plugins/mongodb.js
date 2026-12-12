'use strict'

const { migrateAlertsV2 } = require('../services/alerts/migrate')
const fp = require('fastify-plugin')
const { MongoClient, ObjectId } = require('mongodb')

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
  await db.collection('devices').createIndex(
    { api_key_id: 1 },
    { unique: true, partialFilterExpression: { api_key_id: { $type: 'objectId' } } }
  )
  await db.collection('devices').createIndex({ pairing_code: 1 }, { unique: true, sparse: true })
  await db.collection('devices').createIndex(
    { mac_address: 1 },
    { unique: true, partialFilterExpression: { mac_address: { $type: 'string' } } }
  )
  await db.collection('devices').createIndex({ owner_id: 1 })
  await db.collection('devices').createIndex({ owner_id: 1, biosystem_id: 1 })

  const apiKeysExists = await db.listCollections({ name: 'api_keys' }).toArray()
  if (apiKeysExists.length === 0) {
    await db.createCollection('api_keys')
    log.info('Created collection: api_keys')
  } else {
    log.debug('Collection api_keys already exists, skipping creation')
  }
  await db.collection('api_keys').createIndex({ api_key: 1 }, { unique: true })
  await db.collection('api_keys').createIndex({ status: 1 })
  await db.collection('api_keys').createIndex({ bound_device_id: 1 })
  await db.collection('api_keys').createIndex({ owner_user_id: 1 })

  // Backfill devices.api_key_id from canonical api_keys records for legacy rows.
  const devicesWithoutApiKeyId = await db.collection('devices')
    .find(
      {
        $or: [{ api_key_id: { $exists: false } }, { api_key_id: null }]
      },
      { projection: { _id: 1, api_key: 1 } }
    )
    .toArray()

  if (devicesWithoutApiKeyId.length > 0) {
    const deviceIds = devicesWithoutApiKeyId.map((item) => item._id)
    const keyDocs = await db.collection('api_keys')
      .find(
        {
          $or: [
            { bound_device_id: { $in: deviceIds } },
            { api_key: { $in: Array.from(new Set(devicesWithoutApiKeyId.map((item) => item.api_key).filter(Boolean))) } }
          ]
        },
        { projection: { _id: 1, api_key: 1, bound_device_id: 1 } }
      )
      .toArray()
    const keyIdByDeviceId = new Map(keyDocs.filter((item) => item.bound_device_id).map((item) => [String(item.bound_device_id), item._id]))
    const keyIdByValue = new Map(keyDocs.filter((item) => item.api_key).map((item) => [item.api_key, item._id]))

    const ops = devicesWithoutApiKeyId
      .map((item) => {
        const keyId = keyIdByDeviceId.get(String(item._id)) || keyIdByValue.get(item.api_key)
        if (!keyId || !ObjectId.isValid(keyId)) return null
        return {
          updateOne: {
            filter: { _id: item._id, $or: [{ api_key_id: { $exists: false } }, { api_key_id: null }] },
            update: { $set: { api_key_id: keyId } }
          }
        }
      })
      .filter(Boolean)

    if (ops.length > 0) {
      const result = await db.collection('devices').bulkWrite(ops, { ordered: false })
      if (result.modifiedCount > 0) {
        log.info({ modifiedCount: result.modifiedCount }, 'Backfilled devices.api_key_id from api_keys')
      }
    }
  }

  try {
    await db.collection('devices').dropIndex('api_key_1')
    log.info('Dropped legacy index: devices.api_key_1')
  } catch (err) {
    if (err && err.codeName !== 'IndexNotFound') {
      throw err
    }
  }

  const cleanupLegacyApiKeyField = await db.collection('devices').updateMany(
    { api_key: { $exists: true } },
    { $unset: { api_key: '' } }
  )
  if (cleanupLegacyApiKeyField.modifiedCount > 0) {
    log.info({ modifiedCount: cleanupLegacyApiKeyField.modifiedCount }, 'Removed legacy devices.api_key field')
  }


  await ensureCollection(db, log, 'api_key_audit_log')
  await db.collection('api_key_audit_log').createIndex({ api_key_id: 1, at: -1 })
  await db.collection('api_key_audit_log').createIndex({ actor_user_id: 1, at: -1 })

  // Camera capability data is stored under devices.capabilities.camera.
  await db.collection('devices').createIndex(
    { 'capabilities.camera.slug': 1 },
    { unique: true, partialFilterExpression: { 'capabilities.camera.slug': { $type: 'string' } } }
  )
  await db.collection('devices').createIndex(
    { 'capabilities.camera.mac': 1 },
    { unique: true, partialFilterExpression: { 'capabilities.camera.mac': { $type: 'string' } } }
  )
  await db.collection('devices').createIndex(
    { 'capabilities.camera.api_key_id': 1 },
    { unique: true, partialFilterExpression: { 'capabilities.camera.api_key_id': { $type: 'objectId' } } }
  )
  await db.collection('devices').createIndex(
    { 'capabilities.camera.owner_id': 1 },
    { sparse: true }
  )
  await db.collection('devices').createIndex(
    { 'capabilities.camera.created_at': -1 },
    { sparse: true }
  )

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

  // Phasmida is free: every account is on the single 'free' tier. Older
  // documents may still carry 'hobby' / 'pro' / 'advanced' from the paid-plan
  // era, so normalize them once.
  const backfillPlanFree = await db.collection('users').updateMany(
    { subscriptionTier: { $ne: 'free' } },
    { $set: { subscriptionTier: 'free' } }
  )
  if (backfillPlanFree.modifiedCount > 0) {
    log.info({ modifiedCount: backfillPlanFree.modifiedCount }, "Backfilled users.subscriptionTier to 'free'")
  }
  await db.collection('users').updateMany(
    { api_keys_quota_override: { $exists: false } },
    { $set: { api_keys_quota_override: null } }
  )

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
  const backfillBiosystemParent = await db.collection('bioactive_systems').updateMany(
    { parent_id: { $exists: false } },
    { $set: { parent_id: null } }
  )
  if (backfillBiosystemParent.modifiedCount > 0) {
    log.info({ modifiedCount: backfillBiosystemParent.modifiedCount }, 'Backfilled bioactive_systems.parent_id default value')
  }
  await db.collection('bioactive_systems').createIndex({ owner_id: 1, updated_at: -1 })
  await db.collection('bioactive_systems').createIndex({ owner_id: 1, order_index: 1, created_at: 1 })
  await db.collection('bioactive_systems').createIndex({ owner_id: 1, parent_id: 1, order_index: 1, created_at: 1 })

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
  await db.collection('alerts').createIndex({ deviceId: 1, type: 1, detail: 1, at: -1 })
  await ensureCollection(db, log, 'probe_alert_mutes')
  await db.collection('probe_alert_mutes').createIndex({ deviceId: 1, detail: 1 }, { unique: true })
  await db.collection('probe_alert_mutes').createIndex({ until: 1 }, { expireAfterSeconds: 0 })

  // Probe connect/disconnect events used to create one alert each, so a
  // flapping sensor left hundreds behind. "Connected" is not an alert at all;
  // collapse open "disconnected" alerts to the newest one per device + probe.
  const probeConnectedCleanup = await db.collection('alerts').deleteMany({ type: 'probe-connected' })
  if (probeConnectedCleanup.deletedCount > 0) {
    log.info({ deletedCount: probeConnectedCleanup.deletedCount }, 'Removed probe-connected alerts')
  }
  const disconnectGroups = await db.collection('alerts').aggregate([
    { $match: { type: 'probe-disconnected' } },
    { $sort: { at: -1 } },
    { $group: { _id: { deviceId: '$deviceId', detail: '$detail' }, keep: { $first: '$_id' }, ids: { $push: '$_id' }, count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } }
  ]).toArray()
  for (const group of disconnectGroups) {
    await db.collection('alerts').updateOne({ _id: group.keep }, { $set: { occurrences: group.count } })
    await db.collection('alerts').deleteMany({ _id: { $in: group.ids.filter((id) => !id.equals(group.keep)) } })
  }
  if (disconnectGroups.length > 0) {
    log.info({ groups: disconnectGroups.length }, 'Collapsed duplicate probe-disconnected alerts')
  }

  // Alerts v2: typed alerts, user rules per scope, admin type settings.
  await db.collection('alert_rules').createIndex({ userId: 1, type: 1 })
  await db.collection('alerts').createIndex({ userId: 1, resolvedAt: 1, lastAt: -1 })
  await db.collection('alerts').createIndex({ dedupeKey: 1, resolvedAt: 1 })
  await db.collection('alerts').createIndex({ userId: 1, category: 1, lastAt: -1 })
  await ensureCollection(db, log, 'alert_type_settings')
  await migrateAlertsV2(db, log)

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

  // OTA firmware updates (spec-ota-firmware-update.md §9)
  await db.collection('device_status').createIndex({ fw_target: 1, fw_version: 1 })

  await ensureCollection(db, log, 'firmware_releases')
  await db.collection('firmware_releases').createIndex({ fw_target: 1, version: 1 }, { unique: true })
  await db.collection('firmware_releases').createIndex({ fw_target: 1, created_at: -1 })

  await ensureCollection(db, log, 'firmware_rollouts')
  await db.collection('firmware_rollouts').createIndex({ state: 1, created_at: -1 })
  await db.collection('firmware_rollouts').createIndex({ release_id: 1 })

  await ensureCollection(db, log, 'firmware_rollout_devices')
  await db.collection('firmware_rollout_devices').createIndex({ rollout_id: 1, batch: 1, state: 1 })
  await db.collection('firmware_rollout_devices').createIndex({ device_id: 1, queued_at: -1 })
  await db.collection('firmware_rollout_devices').createIndex({ cmd_ids: 1 })
  await db.collection('firmware_rollout_devices').createIndex({ state: 1, deadline_at: 1 })
  // At most one update in progress per device, across all rollouts.
  await db.collection('firmware_rollout_devices').createIndex(
    { device_id: 1 },
    { unique: true, partialFilterExpression: { active: true }, name: 'device_id_active_unique' }
  )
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
