'use strict'

const fp = require('fastify-plugin')
const { createClimateRollupWorker } = require('../services/climate-rollup-service')

// Keeps the hourly climate rollups (climate_hourly) up to date and backfills history.
async function climateWorkerPlugin (fastify) {
  if (fastify.config.CLIMATE_ROLLUP_ENABLED === false || process.env.NODE_ENV === 'test') {
    fastify.log.info('climate rollup worker disabled')
    return
  }

  const worker = createClimateRollupWorker({ db: fastify.mongo.db, log: fastify.log })
  fastify.decorate('climateWorker', worker)
  await worker.start()
  fastify.addHook('onClose', async () => {
    await worker.stop()
  })
}

module.exports = fp(climateWorkerPlugin, {
  name: 'phasmida-climate-worker',
  dependencies: ['phasmida-mongodb', 'phasmida-env']
})
