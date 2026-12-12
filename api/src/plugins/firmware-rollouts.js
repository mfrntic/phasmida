'use strict'

const fp = require('fastify-plugin')
const { FirmwareReleaseService } = require('../services/firmware/release-service')
const { FirmwareRolloutService } = require('../services/firmware/rollout-service')
const portalUpdates = require('../services/portal-updates')

/**
 * OTA release registry + rollout worker. The worker only sends commands for
 * rollouts an admin created; nothing is sent on startup by itself.
 */
async function firmwareRolloutsPlugin (fastify) {
  const releases = new FirmwareReleaseService({
    db: fastify.mongo.db,
    config: fastify.config,
    log: fastify.log
  })

  const rollouts = new FirmwareRolloutService({
    db: fastify.mongo.db,
    log: fastify.log,
    portalUpdates,
    alertService: fastify.alertService || null,
    // Same as the command routes: fire and forget. While the client reconnects
    // mqtt.js keeps the QoS 1 message queued; the command carries its own TTL
    // and an unacked send is retried with a fresh cmdId by the worker.
    publish: (topic, payload) => {
      fastify.mqttClient.publish(topic, payload, { qos: 1, retain: false }, (err) => {
        if (err) fastify.log.warn({ err, topic }, 'firmware-update publish not confirmed by broker')
      })
    }
  })

  fastify.decorate('firmwareReleases', releases)
  fastify.decorate('firmwareRollouts', rollouts)
  fastify.mqttIngestion?.setFirmwareTracker(rollouts)

  if (!releases.canVerifySignatures) {
    fastify.log.warn('OTA_SIGNING_PUBKEY_PEM is not set: release signatures are not checked at registration (devices still verify them)')
  }

  const tickMs = Number(fastify.config.OTA_ROLLOUT_TICK_MS)
  if (Number.isFinite(tickMs) && tickMs > 0) {
    let running = false
    const timer = setInterval(async () => {
      if (running) return
      running = true
      try {
        await rollouts.tick()
      } catch (err) {
        fastify.log.error({ err }, 'firmware rollout tick failed')
      } finally {
        running = false
      }
    }, tickMs)
    timer.unref()
    fastify.addHook('onClose', async () => clearInterval(timer))
  }
}

module.exports = fp(firmwareRolloutsPlugin, {
  name: 'phasmida-firmware-rollouts',
  dependencies: ['phasmida-mongodb', 'phasmida-mqtt-client', 'phasmida-env']
})
