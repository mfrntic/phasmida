'use strict'

/**
 * Simulira IoT uređaj koji se spaja na MQTT broker i šalje poruke.
 *
 * Korištenje:
 *   node scripts/simulate-device.js <mac_slug> <api_key> [broker_url]
 *
 * Primjer:
 *   node scripts/simulate-device.js aabbccddeeff myApiKey123 mqtt://localhost:1883
 *
 * Env varijable (alternativa argumentima):
 *   DEVICE_MAC_SLUG, DEVICE_API_KEY, MQTT_BROKER_URL
 */

const mqtt = require('mqtt')
const { randomUUID } = require('node:crypto')

const slug = process.argv[2] || process.env.DEVICE_MAC_SLUG
const apiKey = process.argv[3] || process.env.DEVICE_API_KEY
const brokerUrl = process.argv[4] || process.env.MQTT_BROKER_URL || 'mqtt://localhost:1883'

if (!slug || !apiKey) {
  console.error('Korištenje: node simulate-device.js <mac_slug> <api_key> [broker_url]')
  console.error('Primjer:   node simulate-device.js aabbccddeeff myApiKey123 mqtt://localhost:1883')
  process.exit(1)
}

const macDisplay = slug.match(/.{1,2}/g).join(':').toUpperCase()
const clientId = `phasmida-${slug}`

const topics = {
  telemetry: `phasmida/${slug}/telemetry`,
  status: `phasmida/${slug}/status`,
  events: `phasmida/${slug}/events`,
  cmdAck: `phasmida/${slug}/cmd/ack`,
  cmd: `phasmida/${slug}/cmd`
}

console.log(`[simulator] Spajam se na ${brokerUrl} kao ${slug}...`)

const client = mqtt.connect(brokerUrl, {
  clientId,
  username: slug,
  password: apiKey,
  clean: true,
  reconnectPeriod: 5000,
  connectTimeout: 10000,
  will: {
    topic: topics.status,
    payload: JSON.stringify({ state: 'offline', ts: 0, reason: 'unexpected' }),
    qos: 1,
    retain: true
  }
})

client.on('connect', () => {
  console.log('[simulator] Spojeno!')

  // Publish online status
  client.publish(topics.status, JSON.stringify({
    state: 'online',
    ts: Date.now(),
    fwVersion: '1.0.0-sim',
    ip: '127.0.0.1'
  }), { qos: 1, retain: true }, err => {
    if (err) console.error('[simulator] Greška pri slanju statusa:', err.message)
    else console.log('[simulator] Status ONLINE objavljen')
  })

  // Subscribe na komande
  client.subscribe(topics.cmd, { qos: 1 }, (err) => {
    if (err) console.error('[simulator] Greška pri subscribe na cmd:', err.message)
    else console.log(`[simulator] Pretplaćen na ${topics.cmd}`)
  })

  // Periodično slanje telemetrije (svake 10s)
  const telemetryInterval = setInterval(() => {
    const payload = {
      apiVersion: 1,
      msgId: randomUUID(),
      macaddress: macDisplay,
      sensorType: 'simulator',
      timestampMs: Date.now(),
      measurements: [
        { metric: 'temperature', value: +(18 + Math.random() * 10).toFixed(1), unit: 'C' },
        { metric: 'humidity', value: +(40 + Math.random() * 30).toFixed(1), unit: 'percent' }
      ]
    }
    client.publish(topics.telemetry, JSON.stringify(payload), { qos: 1 }, err => {
      if (err) console.error('[simulator] Greška pri slanju telemetrije:', err.message)
      else console.log('[simulator] Telemetrija objavljena:', JSON.stringify(payload.measurements))
    })
  }, 10000)

  // Jedan test event odmah
  setTimeout(() => {
    const payload = {
      apiVersion: 1,
      msgId: randomUUID(),
      macaddress: macDisplay,
      ts: Date.now(),
      type: 'simulator-start',
      severity: 'info',
      message: 'Simulator started',
      details: { pid: process.pid }
    }
    client.publish(topics.events, JSON.stringify(payload), { qos: 1 }, err => {
      if (err) console.error('[simulator] Greška pri slanju eventa:', err.message)
      else console.log('[simulator] Event objavljen')
    })
  }, 1000)

  // Cleanup pri izlasku
  const shutdown = () => {
    console.log('\n[simulator] Gasim se, šaljem offline status...')
    clearInterval(telemetryInterval)
    client.publish(topics.status, JSON.stringify({
      state: 'offline',
      ts: Date.now(),
      reason: 'shutdown'
    }), { qos: 1, retain: true }, () => {
      client.end(true, () => process.exit(0))
    })
  }

  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
})

client.on('message', (topic, message) => {
  if (topic === topics.cmd) {
    let cmd
    try {
      cmd = JSON.parse(message.toString())
    } catch {
      console.error('[simulator] Primljena nevalidna komanda (nije JSON)')
      return
    }

    console.log('[simulator] Primljena komanda:', JSON.stringify(cmd))

    // Simuliraj izvršenje (uvijek uspješno, s kratkim kašnjenjem)
    setTimeout(() => {
      const ack = {
        cmdId: cmd.cmdId,
        status: 'ok',
        ts: Date.now()
      }
      client.publish(topics.cmdAck, JSON.stringify(ack), { qos: 1 }, err => {
        if (err) console.error('[simulator] Greška pri slanju ack-a:', err.message)
        else console.log('[simulator] ACK poslan za cmdId:', cmd.cmdId)
      })
    }, 500)
  }
})

client.on('reconnect', () => console.log('[simulator] Reconnecting...'))
client.on('offline', () => console.log('[simulator] Offline'))
client.on('error', err => console.error('[simulator] Greška:', err.message))
