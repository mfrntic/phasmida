'use strict'

const fp = require('fastify-plugin')
const {
  DEFAULT_REFRESH_BEFORE_MS,
  DEFAULT_TICK_MS,
  createSceneWorker
} = require('../services/scenes/worker')

function isEnabledFlag (value) {
  if (value === true) return true
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase()
    return normalized === 'true' || normalized === '1' || normalized === 'yes' || normalized === 'on'
  }
  if (typeof value === 'number') return value === 1
  return false
}

async function sceneWorkerPlugin (fastify) {
  const enabled = isEnabledFlag(fastify.config.SCENES_ENABLED)

  if (!enabled) {
    fastify.decorate('sceneWorker', {
      trigger: async () => {},
      getStatus: () => ({
        enabled: false,
        running: false,
        tick_in_progress: false,
        tick_ms: null,
        refresh_before_ms: null,
        last_tick_at: null,
        last_error: null
      }),
      stop: async () => {}
    })
    fastify.log.info('scene worker disabled by configuration')
    return
  }

  const tickMs = Number.isFinite(fastify.config.SCENES_TICK_MS) && fastify.config.SCENES_TICK_MS > 0
    ? fastify.config.SCENES_TICK_MS
    : DEFAULT_TICK_MS

  const refreshBeforeMs = Number.isFinite(fastify.config.SCENES_REFRESH_BEFORE_MS) && fastify.config.SCENES_REFRESH_BEFORE_MS > 0
    ? fastify.config.SCENES_REFRESH_BEFORE_MS
    : DEFAULT_REFRESH_BEFORE_MS

  const worker = createSceneWorker({
    db: fastify.mongo.db,
    mqttClient: fastify.mqttClient,
    log: fastify.log,
    alertService: fastify.alertService || null,
    tickMs,
    refreshBeforeMs
  })

  fastify.decorate('sceneWorker', worker)

  await worker.start()

  fastify.addHook('onClose', async () => {
    await worker.stop()
  })
}

module.exports = fp(sceneWorkerPlugin, {
  name: 'phasmida-scene-worker',
  dependencies: ['phasmida-mongodb', 'phasmida-mqtt-client', 'phasmida-env']
})
