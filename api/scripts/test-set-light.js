'use strict'

/**
 * Testna skripta za set-light MQTT komandu.
 *
 * Spaja se na broker kao backend, šalje set-light komande na uređaj (simulator),
 * čeka ACK i prikazuje rezultate.
 *
 * Preduvjet: simulator mora biti pokrenut paralelno:
 *   node scripts/simulate-device.js 1cdbd4ba8ea4 <api_key> [broker_url]
 *
 * Korištenje:
 *   node scripts/test-set-light.js [test-key]
 *   node scripts/test-set-light.js --list
 *
 */

const mqtt = require('mqtt')
const { randomUUID } = require('node:crypto')
const readline = require('node:readline')

const slug = '1cdbd4ba8ea4'
const brokerUrl = 'mqtt://api.phasmida.eu:1883'
const backendPassword = '9ijn4RFV'
const selectedTestKey = process.argv[2]

const cmdTopic = `phasmida/${slug}/cmd`
const ackTopic = `phasmida/${slug}/cmd/ack`
const ACK_TIMEOUT_MS = 5000

// ── ANSI boje za output ──────────────────────────────────────────────────────
const C = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  bold: '\x1b[1m',
  dim: '\x1b[2m'
}

function pass (msg) { console.log(`  ${C.green}✓${C.reset} ${msg}`) }
function fail (msg) { console.log(`  ${C.red}✗${C.reset} ${msg}`) }
function info (msg) { console.log(`  ${C.dim}→${C.reset} ${msg}`) }

// ── Test case definicije ─────────────────────────────────────────────────────
const TEST_CASES = [
  {
    key: 'ok-instant-orange',
    name: 'Instant boja (narančasta, puna svjetlina)',
    params: { targetColor: '#FF6200', brightness: 255, fadeMs: 0, holdMs: 0 },
    expectStatus: 'ok'
  },
  {
    key: 'ok-fade-blue-hold',
    name: 'Fade na plavu (3s) s hold timerom (60s)',
    params: { targetColor: '#0055FF', brightness: 200, fadeMs: 3000, holdMs: 60000 },
    expectStatus: 'ok'
  },
  {
    key: 'ok-min-brightness',
    name: 'Minimalna svjetlina (1)',
    params: { targetColor: '#FFFFFF', brightness: 1, fadeMs: 0, holdMs: 0 },
    expectStatus: 'ok'
  },
  {
    key: 'ok-off-instant',
    name: 'Ugasi strip (crna, brightness 0)',
    params: { targetColor: '#000000', brightness: 0, fadeMs: 0, holdMs: 0 },
    expectStatus: 'ok'
  },
  {
    key: 'ok-off-fade',
    name: 'Fade do gašenja (2s)',
    params: { targetColor: '#000000', brightness: 0, fadeMs: 2000, holdMs: 0 },
    expectStatus: 'ok'
  },
  {
    key: 'ok-lowercase-hex',
    name: 'Lowercase hex — treba biti prihvaćeno',
    params: { targetColor: '#ff6200', brightness: 128, fadeMs: 0, holdMs: 0 },
    expectStatus: 'ok'
  },
  {
    key: 'ok-max-fade',
    name: 'Maksimalni fadeMs (600000ms)',
    params: { targetColor: '#00FF88', brightness: 180, fadeMs: 600000, holdMs: 0 },
    expectStatus: 'ok'
  },

  // ── Negativni slučajevi (rejections) ──────────────────────────────────────
  {
    key: 'reject-missing-color',
    name: '[REJECT] Nedostaje targetColor',
    params: { brightness: 200, fadeMs: 0, holdMs: 0 },
    expectStatus: 'rejected',
    expectErrorCode: 'invalid_color'
  },
  {
    key: 'reject-color-no-hash',
    name: '[REJECT] Nevažeći targetColor (bez #)',
    params: { targetColor: 'FF6200', brightness: 200, fadeMs: 0, holdMs: 0 },
    expectStatus: 'rejected',
    expectErrorCode: 'invalid_color'
  },
  {
    key: 'reject-color-short',
    name: '[REJECT] Nevažeći targetColor (prekratko)',
    params: { targetColor: '#FFF', brightness: 200, fadeMs: 0, holdMs: 0 },
    expectStatus: 'rejected',
    expectErrorCode: 'invalid_color'
  },
  {
    key: 'reject-brightness-256',
    name: '[REJECT] brightness izvan raspona (256)',
    params: { targetColor: '#FF6200', brightness: 256, fadeMs: 0, holdMs: 0 },
    expectStatus: 'rejected',
    expectErrorCode: 'invalid_brightness'
  },
  {
    key: 'reject-brightness-negative',
    name: '[REJECT] brightness negativan (-1)',
    params: { targetColor: '#FF6200', brightness: -1, fadeMs: 0, holdMs: 0 },
    expectStatus: 'rejected',
    expectErrorCode: 'invalid_brightness'
  },
  {
    key: 'reject-fade-too-high',
    name: '[REJECT] fadeMs prekoračuje max (600001)',
    params: { targetColor: '#FF6200', brightness: 200, fadeMs: 600001, holdMs: 0 },
    expectStatus: 'rejected',
    expectErrorCode: 'invalid_fade_ms'
  }
]

function listTests () {
  console.log('Dostupni test-keyevi:')
  TEST_CASES.forEach(tc => {
    console.log(`  - ${tc.key}  |  ${tc.name}`)
  })
}

if (selectedTestKey === '--list') {
  listTests()
  process.exit(0)
}

function resolveSelectedTests () {
  if (!selectedTestKey) {
    return TEST_CASES
  }

  const testCase = TEST_CASES.find(tc => tc.key === selectedTestKey)
  if (testCase) {
    return [testCase]
  }

  console.error(`Nepoznat test-key: ${selectedTestKey}`)
  listTests()
  process.exit(1)
}

function waitForAnyKey (message) {
  return new Promise(resolve => {
    const prompt = message || 'Pritisni bilo koju tipku za nastavak...'

    // Fallback za okruženja bez TTY podrške: Enter
    if (!process.stdin.isTTY) {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
      rl.question(`${prompt} (Enter) `, () => {
        rl.close()
        resolve()
      })
      return
    }

    process.stdout.write(`${prompt} `)
    readline.emitKeypressEvents(process.stdin)
    process.stdin.setRawMode(true)
    process.stdin.resume()

    const onKeypress = () => {
      process.stdin.setRawMode(false)
      process.stdin.pause()
      process.stdin.removeListener('keypress', onKeypress)
      process.stdout.write('\n')
      resolve()
    }

    process.stdin.once('keypress', onKeypress)
  })
}

// ── MQTT klijent ─────────────────────────────────────────────────────────────
const connectOpts = {
  clientId: `phasmida-backend-test-${randomUUID().slice(0, 8)}`,
  clean: true,
  connectTimeout: 10000
}

if (backendPassword) {
  connectOpts.username = 'phasmida'
  connectOpts.password = backendPassword
}

const client = mqtt.connect(brokerUrl, connectOpts)

// Mapa: cmdId → { resolve, reject, timer }
const pendingAcks = new Map()

client.on('message', (topic, message) => {
  if (topic !== ackTopic) return

  let ack
  try {
    ack = JSON.parse(message.toString())
  } catch {
    console.error(`${C.red}Primljen non-JSON ACK${C.reset}`)
    return
  }

  const pending = pendingAcks.get(ack.cmdId)
  if (!pending) return  // ACK koji nas ne zanima (npr. od prethodnog runa)

  clearTimeout(pending.timer)
  pendingAcks.delete(ack.cmdId)
  pending.resolve(ack)
})

client.on('error', err => {
  console.error(`${C.red}MQTT greška: ${err.message}${C.reset}`)
  process.exit(1)
})

// ── Pomoćne funkcije ─────────────────────────────────────────────────────────

function sendCommand (params) {
  const cmd = {
    cmdId: randomUUID(),
    type: 'set-light',
    issuedAt: Date.now(),
    ttlMs: 30000,
    params
  }

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingAcks.delete(cmd.cmdId)
      reject(new Error('ACK timeout'))
    }, ACK_TIMEOUT_MS)

    pendingAcks.set(cmd.cmdId, { resolve, reject, timer })

    client.publish(cmdTopic, JSON.stringify(cmd), { qos: 1 }, err => {
      if (err) {
        clearTimeout(timer)
        pendingAcks.delete(cmd.cmdId)
        reject(err)
      }
    })
  })
}

function checkAck (ack, testCase) {
  const errors = []

  if (ack.status !== testCase.expectStatus) {
    errors.push(`status: očekivano "${testCase.expectStatus}", dobiveno "${ack.status}"`)
  }

  if (testCase.expectStatus === 'ok') {
    if (!ack.result) {
      errors.push('nedostaje "result" u ACK-u')
    } else {
      const r = ack.result
      if (r.activeColor?.toLowerCase() !== testCase.params.targetColor?.toLowerCase()) {
        errors.push(`activeColor: očekivano "${testCase.params.targetColor}", dobiveno "${r.activeColor}"`)
      }
      if (r.brightness !== testCase.params.brightness) {
        errors.push(`brightness: očekivano ${testCase.params.brightness}, dobiveno ${r.brightness}`)
      }
      if (r.fadeMs !== (testCase.params.fadeMs ?? 0)) {
        errors.push(`fadeMs: očekivano ${testCase.params.fadeMs ?? 0}, dobiveno ${r.fadeMs}`)
      }
      if (r.holdMs !== (testCase.params.holdMs ?? 0)) {
        errors.push(`holdMs: očekivano ${testCase.params.holdMs ?? 0}, dobiveno ${r.holdMs}`)
      }
    }
  }

  if (testCase.expectStatus === 'rejected' && testCase.expectErrorCode) {
    if (ack.error?.code !== testCase.expectErrorCode) {
      errors.push(`error.code: očekivano "${testCase.expectErrorCode}", dobiveno "${ack.error?.code}"`)
    }
  }

  return errors
}

// ── Glavni test runner ───────────────────────────────────────────────────────

async function runTests () {
  const testsToRun = resolveSelectedTests()
  let passed = 0
  let failed = 0

  console.log(`\n${C.bold}${C.cyan}═══ set-light test suite ═══${C.reset}`)
  console.log(`${C.dim}Uređaj: ${slug}  Broker: ${brokerUrl}${C.reset}\n`)

  for (const tc of testsToRun) {
    console.log(`${C.bold}${tc.name}${C.reset}`)
    info(`params: ${JSON.stringify(tc.params)}`)
    info(`očekivani status: ${tc.expectStatus}`)
    if (tc.expectStatus === 'ok') {
      info('očekivano: ACK s result poljem i istim parametrima')
    } else {
      info(`očekivano: error.code = ${tc.expectErrorCode}`)
    }

    await waitForAnyKey('Pritisni bilo koju tipku za izvršenje testa...')

    try {
      const ack = await sendCommand(tc.params)
      info(`ACK: ${JSON.stringify(ack)}`)

      const errors = checkAck(ack, tc)
      if (errors.length === 0) {
        pass('PROŠLO')
        passed++
      } else {
        errors.forEach(e => fail(e))
        failed++
      }
    } catch (err) {
      fail(`GREŠKA: ${err.message}`)
      failed++
    }

    if (tc !== testsToRun[testsToRun.length - 1]) {
      await waitForAnyKey('Pritisni bilo koju tipku za sljedeći test...')
    }

    console.log()
  }

  // ── Sažetak ────────────────────────────────────────────────────────────────
  console.log(`${C.bold}═══ Rezultati ═══${C.reset}`)
  if (passed > 0) console.log(`  ${C.green}Prošlo:  ${passed}${C.reset}`)
  if (failed > 0) console.log(`  ${C.red}Palo:    ${failed}${C.reset}`)
  console.log(`  Ukupno: ${passed + failed}\n`)

  client.end(true, () => {
    process.exit(failed > 0 ? 1 : 0)
  })
}

client.once('connect', async () => {
  console.log(`${C.dim}Spojeno na broker${C.reset}`)

  client.subscribe(ackTopic, { qos: 1 }, err => {
    if (err) {
      console.error(`Ne mogu subscribati na ${ackTopic}: ${err.message}`)
      process.exit(1)
    }
    runTests().catch(err => {
      console.error('Neoočekivana greška:', err)
      client.end(true, () => process.exit(1))
    })
  })
})
