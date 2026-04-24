'use strict'

const fp = require('fastify-plugin')
const { MongoClient } = require('mongodb')

module.exports = fp(
  async function mongodbPlugin (fastify) {
    const client = new MongoClient(fastify.config.MONGO_URI)

    await client.connect()

    const db = client.db(fastify.config.MONGO_DB)

    fastify.decorate('mongo', { client, db })

    fastify.addHook('onClose', async () => {
      await client.close()
    })
  },
  { name: 'phasmida-mongodb', dependencies: ['phasmida-env'] }
)
