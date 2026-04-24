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

async function ensureCollections (db, log) {
  await ensureTimeSeriesCollection(db, log, 'test_entries')
  await ensureTimeSeriesCollection(db, log, 'telemetry')

  const devicesExists = await db.listCollections({ name: 'devices' }).toArray()
  if (devicesExists.length === 0) {
    await db.createCollection('devices')
    await db.collection('devices').createIndex({ api_key: 1 }, { unique: true })
    log.info('Created collection: devices (with unique index on api_key)')
  } else {
    log.debug('Collection devices already exists, skipping creation')
  }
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
