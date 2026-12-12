'use strict'

const fp = require('fastify-plugin')
const mqtt = require('mqtt')
const { randomUUID } = require('node:crypto')
const MqttIngestionService = require('../services/mqtt-ingestion-service')
const AlertService = require('../services/alert-service')
const { AlertWatchdog } = require('../services/alerts/watchdog')
const portalUpdates = require('../services/portal-updates')

const DEVICE_SLUG_RE = /^[0-9a-f]{12}$/
const SUBSCRIPTIONS = [
  'phasmida/+/telemetry',
  'phasmida/+/status',
  'phasmida/+/events',
  'phasmida/+/cmd/ack'
]

// Graceful end() waits for queued QoS 1 messages to flush. Without a broker
// connection that never happens and shutdown (app.close()) hangs forever, so
// force it when disconnected, and after a short grace period otherwise.
const END_GRACE_MS = 2000
function endClient (client) {
  return new Promise((resolve) => {
    if (!client.connected) {
      client.end(true, {}, () => resolve())
      return
    }
    const timer = setTimeout(() => client.end(true, {}, () => resolve()), END_GRACE_MS)
    timer.unref()
    client.end(false, {}, () => {
      clearTimeout(timer)
      resolve()
    })
  })
}

async function mqttClientPlugin (fastify) {
  const db = fastify.mongo.db
  const log = fastify.log
  const alertService = new AlertService(db, log, fastify.config, portalUpdates)
  const ingestion = new MqttIngestionService(db, log, alertService, portalUpdates)

  fastify.decorate('alertService', alertService)
  fastify.decorate('mqttIngestion', ingestion)

  // Time-based alerts (offline after a delay, silent device, stale probe,
  // heater on too long). Tests drive tick() directly.
  const alertWatchdog = new AlertWatchdog({ db, alertService, log })
  fastify.decorate('alertWatchdog', alertWatchdog)
  if (fastify.config.NODE_ENV !== 'test') alertWatchdog.start()
  fastify.addHook('onClose', async () => alertWatchdog.stop())

  const client = mqtt.connect(fastify.config.MQTT_BROKER_URL, {
    username: 'phasmida',
    password: fastify.config.MQTT_BACKEND_PASSWORD,
    clientId: 'phasmida-backend-' + randomUUID(),
    reconnectPeriod: 5000,
    connectTimeout: 10000
  })

  client.on('connect', () => {
    log.info('MQTT client connected to broker')
    client.subscribe(SUBSCRIPTIONS, { qos: 1 }, (err) => {
      if (err) {
        log.error({ err }, 'MQTT subscription failed')
      } else {
        log.info({ topics: SUBSCRIPTIONS }, 'MQTT subscribed to uplink topics')
      }
    })
  })

  client.on('reconnect', () => {
    log.warn('MQTT client reconnecting...')
  })

  client.on('error', (err) => {
    log.error({ err }, 'MQTT client error')
  })

  client.on('offline', () => {
    log.warn('MQTT client offline')
  })

  client.on('message', async (topic, message) => {
    try {
      await handleMessage(topic, message, db, log, ingestion)
    } catch (err) {
      log.error({ err, topic }, 'MQTT unhandled error in message handler')
    }
  })

  fastify.decorate('mqttClient', client)

  fastify.addHook('onClose', async () => {
    ingestion.stop()
    await endClient(client)
    log.info('MQTT client disconnected')
  })
}

async function handleMessage (topic, message, db, log, ingestion) {
  // topic format: phasmida/{slug}/{subtopic...}
  const parts = topic.split('/')
  if (parts.length < 3 || parts[0] !== 'phasmida') {
    log.warn({ topic }, 'MQTT received message on unexpected topic')
    return
  }

  const slug = parts[1]
  if (!DEVICE_SLUG_RE.test(slug)) {
    log.warn({ topic, slug }, 'MQTT topic slug is not valid, discarding')
    return
  }

  // Lookup device: accept normalized display format and legacy values.
  const macDisplay = slug.replace(/(.{2})(?!$)/g, '$1:').toUpperCase()
  const macDisplayLower = macDisplay.toLowerCase()
  const deviceDoc = await db.collection('devices').findOne({
    mac_address: { $in: [slug, slug.toUpperCase(), macDisplay, macDisplayLower] }
  })

  if (!deviceDoc) {
    log.warn({ topic, slug }, 'MQTT message from unknown device, discarding')
    return
  }

  const subtopic = parts.slice(2).join('/')
  const rawBytes = message.length

  if (subtopic === 'telemetry') {
    await ingestion.handleTelemetry(deviceDoc, message.toString(), rawBytes)
  } else if (subtopic === 'status') {
    await ingestion.handleStatus(deviceDoc, message.toString())
  } else if (subtopic === 'events') {
    await ingestion.handleEvents(deviceDoc, message.toString())
  } else if (subtopic === 'cmd/ack') {
    await ingestion.handleCmdAck(deviceDoc, message.toString())
  } else {
    log.warn({ topic }, 'MQTT received message on unhandled subtopic')
  }
}

module.exports = fp(mqttClientPlugin, {
  name: 'phasmida-mqtt-client',
  dependencies: ['phasmida-mongodb', 'phasmida-env']
})
