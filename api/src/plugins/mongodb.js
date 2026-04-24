'use strict'

const fp = require('fastify-plugin')
const { MongoClient } = require('mongodb')

async function ensureCollections (db, log) {
  const existing = await db.listCollections({ name: 'test_entries' }).toArray()
  if (existing.length === 0) {
    await db.createCollection('test_entries', {
      timeseries: {
        timeField: 'timestamp',
        metaField: 'meta',
        granularity: 'seconds'
      }
    })
    log.info('Created time-series collection: test_entries')
  } else {
    log.debug('Collection test_entries already exists, skipping creation')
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
