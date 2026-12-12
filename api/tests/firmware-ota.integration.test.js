'use strict'

const { test, describe, before, after, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const http = require('node:http')
const bcrypt = require('bcryptjs')
const { MongoMemoryServer } = require('mongodb-memory-server')
const { ObjectId } = require('mongodb')
const MqttIngestionService = require('../src/services/mqtt-ingestion-service')

let mongod
let app
let ingestion
let adminToken
let signingKey
const published = []
const alertCalls = []

// Same manifest as tools/ota_sign.py in the firmware repo.
function sign ({ fwTarget, version, size, sha256 }) {
  const manifest = `phasmida-ota-v1|${fwTarget}|${version}|${size}|${sha256}`
  return crypto.sign('sha256', Buffer.from(manifest), signingKey).toString('base64')
}

function releaseFields (fwTarget, version, extra = {}) {
  const sha256 = crypto.createHash('sha256').update(`${fwTarget}-${version}`).digest('hex')
  const fields = { fwTarget, version, url: `https://fw.example.test/${fwTarget}/${version}/firmware.bin`, size: 1330688, sha256, ...extra }
  return { ...fields, signature: sign(fields), channel: 'stable' }
}

before(async () => {
  mongod = await MongoMemoryServer.create()
  const pair = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  signingKey = pair.privateKey

  process.env.PORT = '3001'
  process.env.NODE_ENV = 'test'
  process.env.MONGO_URI = mongod.getUri()
  process.env.MONGO_DB = 'phasmida_ota_test'
  process.env.SERVICE_NAME = 'phasmida-api'
  process.env.VERSION = '0.1.0'
  process.env.JWT_SECRET = 'test-super-secret-jwt-key-ota'
  process.env.MQTT_BACKEND_PASSWORD = 'test-mqtt-backend-password-ota'
  process.env.MQTT_BROKER_URL = 'mqtt://127.0.0.1:11883'
  process.env.JWT_EXPIRES_IN = '1h'
  process.env.EMAIL_VERIFICATION_TOKEN_TTL_MINUTES = '60'
  process.env.AUTH_EXPOSE_VERIFICATION_TOKEN = 'true'
  process.env.AUTH_LOGIN_RATE_LIMIT_MAX = '500'
  process.env.AUTH_VERIFY_EMAIL_RATE_LIMIT_MAX = '500'
  process.env.AZURE_STORAGE_CONNECTION_STRING = 'UseDevelopmentStorage=true'
  process.env.OTA_SIGNING_PUBKEY_PEM = pair.publicKey.export({ type: 'spki', format: 'pem' }).replace(/\n/g, '\\n')
  process.env.OTA_ROLLOUT_TICK_MS = '0'
  process.env.OTA_IMAGE_BASE_URL = 'https://api.phasmida.test'
  process.env.OTA_IMAGE_MAX_BYTES = '65536'
  process.env.SCENES_ENABLED = 'false'
  process.env.CLIMATE_ROLLUP_ENABLED = 'false'

  const buildApp = require('../src/app')
  app = await buildApp({ logger: false })

  // Never touch a broker: capture what would be published.
  app.firmwareRollouts.publish = (topic, payload) => { published.push({ topic, payload: JSON.parse(payload) }) }

  const noopLog = { debug () {}, info () {}, warn () {}, error () {} }
  const fakeAlertService = {
    createDeviceEventAlert: async (deviceId, userId, evt) => { alertCalls.push(evt) },
    resolveDeviceOfflineAlert: async () => {},
    createDeviceOfflineAlert: async () => {},
    evaluateTelemetry: async () => {}
  }
  ingestion = new MqttIngestionService(app.mongo.db, noopLog, fakeAlertService)
  ingestion.setFirmwareTracker(app.firmwareRollouts)

  await createVerifiedUser('admin-ota@example.com', 'admin')
  adminToken = await loginAs('admin-ota@example.com')
})

after(async () => {
  if (ingestion) ingestion.stop()
  if (app) await app.close()
  if (mongod) await mongod.stop()
})

beforeEach(() => {
  published.length = 0
  alertCalls.length = 0
  app.firmwareRollouts.now = () => Date.now()
})

// ─── Helpers ─────────────────────────────────────────────────────────────────

let seq = 0

async function createVerifiedUser (email, role = 'user') {
  const passwordHash = await bcrypt.hash('TestPass!1', 4)
  const result = await app.mongo.db.collection('users').insertOne({
    email, password_hash: passwordHash, role, email_verified: true, email_verified_at: new Date(), created_at: new Date(), updated_at: new Date()
  })
  return result.insertedId
}

async function loginAs (email) {
  const response = await app.inject({ method: 'POST', url: '/auth/login', payload: { email, password: 'TestPass!1' } })
  assert.equal(response.statusCode, 200, `Login failed for ${email}`)
  return response.json().access_token
}

function asAdmin (method, url, payload) {
  return app.inject({ method, url, headers: { authorization: `Bearer ${adminToken}` }, payload })
}

/** Owned, MAC-bound device that reported `fw` in an online status (unless online=false). */
async function setupDevice ({ fwTarget = 'core_s3', fwVersion = '1.0.0', online = true } = {}) {
  seq += 1
  const userEmail = `user-ota-${seq}@example.com`
  await createVerifiedUser(userEmail, 'user')
  const token = await loginAs(userEmail)

  const issued = await asAdmin('POST', '/admin/devices', { device_type: 'GAD-CLIMATE-01', key_type: 'bundled' })
  assert.equal(issued.statusCode, 201)
  const device = issued.json()
  const claim = await app.inject({ method: 'POST', url: '/devices/claim', headers: { authorization: `Bearer ${token}` }, payload: { pairing_code: device.pairing_code } })
  assert.equal(claim.statusCode, 200)

  const hex = seq.toString(16).padStart(4, '0')
  const mac = `AA:BB:CC:DD:${hex.slice(0, 2)}:${hex.slice(2)}`.toUpperCase()
  await app.mongo.db.collection('devices').updateOne({ _id: new ObjectId(device.id) }, { $set: { mac_address: mac, bound_at: new Date() } })
  const doc = await app.mongo.db.collection('devices').findOne({ _id: new ObjectId(device.id) })
  const slug = mac.replace(/:/g, '').toLowerCase()

  await ingestion.handleStatus(doc, JSON.stringify({ state: 'online', ts: Date.now(), fwVersion, fwTarget, fwBuild: `${fwVersion}+gabc123` }))
  if (!online) await ingestion.handleStatus(doc, JSON.stringify({ state: 'offline', reason: 'unexpected' }))
  return { id: device.id, token, doc, slug }
}

let versionSeq = 0
/** Registers a release with a unique version above 1.0.0 unless given. */
async function registerRelease (fwTarget, version = null, extra = {}) {
  versionSeq += 1
  const res = await asAdmin('POST', '/admin/firmware/releases', releaseFields(fwTarget, version || `2.${versionSeq}.0`, extra))
  assert.equal(res.statusCode, 201, res.body)
  return res.json()
}

const entryFor = (deviceId) => app.mongo.db.collection('firmware_rollout_devices').findOne({ device_id: new ObjectId(deviceId) }, { sort: { queued_at: -1 } })
const lastCommand = () => published[published.length - 1]?.payload

async function ack (doc, cmdId, body) {
  await ingestion.handleCmdAck(doc, JSON.stringify({ cmdId, ts: Date.now(), ...body }))
}

async function event (doc, type, details, message = details.phase || details.result) {
  await ingestion.handleEvents(doc, JSON.stringify({ apiVersion: 1, msgId: crypto.randomUUID(), ts: Date.now(), type, severity: 'info', message, details }))
}

// ─── Status ──────────────────────────────────────────────────────────────────

describe('status firmware fields', () => {
  test('online status stores fwVersion, fwTarget and fwBuild and the device API returns them', async () => {
    const { id, token, doc } = await setupDevice({ fwTarget: 'atoms3_lite_portabc', fwVersion: '1.1.0' })
    const row = await app.mongo.db.collection('device_status').findOne({ device_id: doc._id })
    assert.equal(row.fw_version, '1.1.0')
    assert.equal(row.fw_target, 'atoms3_lite_portabc')
    assert.equal(row.fw_build, '1.1.0+gabc123')

    const res = await app.inject({ method: 'GET', url: `/devices/${id}`, headers: { authorization: `Bearer ${token}` } })
    assert.equal(res.statusCode, 200)
    assert.equal(res.json().firmware.target, 'atoms3_lite_portabc')
    assert.equal(res.json().firmware.version, '1.1.0')
  })

  test('an online status without fwTarget keeps the last reported target', async () => {
    const { doc } = await setupDevice({ fwTarget: 'core_s3' })
    await ingestion.handleStatus(doc, JSON.stringify({ state: 'online', fwVersion: '1.0.1' }))
    const row = await app.mongo.db.collection('device_status').findOne({ device_id: doc._id })
    assert.equal(row.fw_target, 'core_s3')
    assert.equal(row.fw_version, '1.0.1')
  })
})

// ─── Releases ────────────────────────────────────────────────────────────────

describe('release registry', () => {
  test('registers a signed release and verifies the signature with the configured public key', async () => {
    const release = await registerRelease('core_s3', '9.0.0')
    assert.equal(release.signatureVerified, true)
    assert.equal(release.revoked, false)
    assert.equal(release.channel, 'stable')
  })

  test('rejects a signature made for another version (relabelled image)', async () => {
    const fields = releaseFields('core_s3', '9.0.1')
    fields.signature = sign({ ...fields, version: '9.0.2' })
    const res = await asAdmin('POST', '/admin/firmware/releases', fields)
    assert.equal(res.statusCode, 400)
    assert.equal(res.json().error.code, 'SIGNATURE_INVALID')
  })

  test('rejects a duplicate version for the same target', async () => {
    await registerRelease('atoms3_lite', '9.1.0')
    const res = await asAdmin('POST', '/admin/firmware/releases', releaseFields('atoms3_lite', '9.1.0'))
    assert.equal(res.statusCode, 409)
    assert.equal(res.json().error.code, 'RELEASE_EXISTS')
  })

  test('rejects http URLs, oversized images and bad versions', async () => {
    for (const [extra, version] of [
      [{ url: 'http://fw.example.test/x.bin' }, '9.2.0'],
      [{ size: 0x340000 + 1 }, '9.2.1'],
      [{}, '9.2']
    ]) {
      const res = await asAdmin('POST', '/admin/firmware/releases', releaseFields('atoms3_lite', version, extra))
      assert.equal(res.statusCode, 400, res.body)
    }
  })

  test('verifyDownload checks size and sha256 of the hosted image', async () => {
    const image = crypto.randomBytes(4096)
    const server = http.createServer((req, res) => res.end(image))
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const url = `http://127.0.0.1:${server.address().port}/firmware.bin`
    app.firmwareReleases.allowHttp = true
    try {
      const good = { fwTarget: 'core_s3', version: '9.3.0', url, size: image.length, sha256: crypto.createHash('sha256').update(image).digest('hex') }
      const ok = await asAdmin('POST', '/admin/firmware/releases', { ...good, signature: sign(good), verifyDownload: true })
      assert.equal(ok.statusCode, 201, ok.body)
      assert.ok(ok.json().downloadVerifiedAt)

      const bad = { ...good, version: '9.3.1', sha256: 'a'.repeat(64) }
      const res = await asAdmin('POST', '/admin/firmware/releases', { ...bad, signature: sign(bad), verifyDownload: true })
      assert.equal(res.statusCode, 400)
      assert.equal(res.json().error.code, 'IMAGE_SHA256_MISMATCH')
    } finally {
      app.firmwareReleases.allowHttp = false
      server.close()
    }
  })

  test('non-admins cannot register releases', async () => {
    const { token } = await setupDevice()
    const res = await app.inject({ method: 'POST', url: '/admin/firmware/releases', headers: { authorization: `Bearer ${token}` }, payload: releaseFields('core_s3', '9.4.0') })
    assert.equal(res.statusCode, 403)
  })
})

// ─── Single device update ────────────────────────────────────────────────────

describe('image upload', () => {
  function fakeImage (bytes = 4096, seed = 'img') {
    const buf = crypto.createHash('sha512').update(seed).digest()
    const out = Buffer.alloc(bytes)
    for (let i = 0; i < bytes; i++) out[i] = buf[i % buf.length] ^ (i & 0xff)
    out[0] = 0xE9
    return out
  }

  function upload (query, body, { token = adminToken, contentType = 'application/octet-stream' } = {}) {
    return app.inject({
      method: 'POST',
      url: `/admin/firmware/releases/upload?${new URLSearchParams(query)}`,
      headers: { authorization: `Bearer ${token}`, 'content-type': contentType },
      payload: body
    })
  }

  function signedQuery (fwTarget, version, image, extra = {}) {
    const sha256 = crypto.createHash('sha256').update(image).digest('hex')
    return { fwTarget, version, signature: sign({ fwTarget, version, size: image.length, sha256 }), channel: 'beta', ...extra }
  }

  test('stores the image, computes size and sha256 and serves it publicly with Content-Length', async () => {
    const image = fakeImage(5000, 'a')
    const res = await upload(signedQuery('atoms3_lite', '3.0.0', image, { notes: 'uploaded' }), image)
    assert.equal(res.statusCode, 201, res.body)
    const release = res.json()
    assert.equal(release.size, 5000)
    assert.equal(release.sha256, crypto.createHash('sha256').update(image).digest('hex'))
    assert.equal(release.signatureVerified, true)
    assert.equal(release.hosted, true)
    assert.equal(release.channel, 'beta')
    assert.match(release.url, /^https:\/\/api\.phasmida\.test\/firmware\/images\/[0-9a-f]{24}\/atoms3_lite-3\.0\.0\.bin$/)

    const path = new URL(release.url).pathname
    const dl = await app.inject({ method: 'GET', url: path })
    assert.equal(dl.statusCode, 200)
    assert.equal(dl.headers['content-length'], '5000')
    assert.equal(dl.headers['content-type'], 'application/octet-stream')
    assert.ok(dl.rawPayload.equals(image))

    const wrongName = await app.inject({ method: 'GET', url: path.replace('3.0.0.bin', '9.9.9.bin') })
    assert.equal(wrongName.statusCode, 404)
  })

  test('an uploaded release can be sent like any other', async () => {
    const image = fakeImage(3000, 'b')
    const res = await upload(signedQuery('core_s3', '3.1.0', image), image)
    assert.equal(res.statusCode, 201, res.body)
    const { id } = await setupDevice({ fwTarget: 'core_s3', fwVersion: '1.0.0' })
    const send = await asAdmin('POST', '/admin/firmware/rollouts', { releaseId: res.json().id, selection: { mode: 'single', deviceIds: [id] } })
    assert.equal(send.statusCode, 201, send.body)
    await app.firmwareRollouts.tick()
    const cmd = published.find((p) => p.payload.type === 'firmware-update')
    assert.ok(cmd, 'firmware-update published')
    assert.equal(cmd.payload.params.url, res.json().url)
    assert.equal(cmd.payload.params.size, 3000)
  })

  test('rejects a signature that does not match the uploaded bytes', async () => {
    const image = fakeImage(2000, 'c')
    const other = fakeImage(2000, 'd')
    const res = await upload(signedQuery('core_s3', '3.2.0', other), image)
    assert.equal(res.statusCode, 400)
    assert.equal(res.json().error.code, 'SIGNATURE_INVALID')
    const files = await app.mongo.db.collection('firmware_images.files').countDocuments({ 'metadata.version': '3.2.0' })
    assert.equal(files, 0, 'nothing stored for a rejected upload')
  })

  test('rejects non-ESP32 images, duplicates, too large bodies and non-admins', async () => {
    const notApp = fakeImage(1000, 'e')
    notApp[0] = 0x00
    const bad = await upload(signedQuery('core_s3', '3.3.0', notApp), notApp)
    assert.equal(bad.statusCode, 400)
    assert.equal(bad.json().error.code, 'INVALID_IMAGE')

    const image = fakeImage(1000, 'f')
    assert.equal((await upload(signedQuery('core_s3', '3.4.0', image), image)).statusCode, 201)
    const dup = await upload(signedQuery('core_s3', '3.4.0', image), image)
    assert.equal(dup.statusCode, 409)
    assert.equal(await app.mongo.db.collection('firmware_images.files').countDocuments({ 'metadata.version': '3.4.0' }), 1)

    const big = fakeImage(70000, 'g')
    assert.equal((await upload(signedQuery('core_s3', '3.5.0', big), big)).statusCode, 413)

    await createVerifiedUser('user-upload@example.com', 'user')
    const userToken = await loginAs('user-upload@example.com')
    const image2 = fakeImage(1000, 'h')
    assert.equal((await upload(signedQuery('core_s3', '3.6.0', image2), image2, { token: userToken })).statusCode, 403)

    const json = await upload(signedQuery('core_s3', '3.7.0', image2), JSON.stringify({ a: 1 }), { contentType: 'application/json' })
    assert.equal(json.statusCode, 415)
  })

  test('a revoked release is no longer served', async () => {
    const image = fakeImage(1500, 'i')
    const res = await upload(signedQuery('timer_camera_f', '7.4.0', image), image)
    assert.equal(res.statusCode, 201, res.body)
    const revoke = await asAdmin('POST', `/admin/firmware/releases/${res.json().id}/revoke`, { reason: 'test' })
    assert.equal(revoke.statusCode, 200)
    const dl = await app.inject({ method: 'GET', url: new URL(res.json().url).pathname })
    assert.equal(dl.statusCode, 410)
  })

  test('config reports that uploads are available', async () => {
    const res = await asAdmin('GET', '/admin/firmware/config')
    assert.equal(res.json().imageUpload, true)
    assert.equal(res.json().imageMaxBytes, 65536)
    assert.equal(res.json().targets.find((t) => t.name === 'timer_camera_f').slotBytes, 0x1E0000)
  })
})

describe('single device update', () => {
  test('sends firmware-update per spec §4 and follows ack, progress and result', async () => {
    const { id, doc, slug, token } = await setupDevice({ fwTarget: 'atoms3_lite_portabc', fwVersion: '1.0.3' })
    const release = await registerRelease('atoms3_lite_portabc')

    const res = await asAdmin('POST', `/devices/${id}/firmware/update`, { releaseId: release.id })
    assert.equal(res.statusCode, 202, res.body)
    assert.equal(res.json().update.state, 'sent')

    assert.equal(published.length, 1)
    assert.equal(published[0].topic, `phasmida/${slug}/cmd`)
    const cmd = lastCommand()
    assert.equal(cmd.type, 'firmware-update')
    assert.equal(cmd.ttlMs, 300000)
    assert.ok(Math.abs(cmd.issuedAt - Date.now()) < 5000)
    assert.deepEqual(cmd.params, {
      fwTarget: 'atoms3_lite_portabc',
      version: release.version,
      url: release.url,
      size: release.size,
      sha256: release.sha256,
      signature: release.signature
    })
    const logged = await app.mongo.db.collection('command_log').findOne({ cmdId: cmd.cmdId })
    assert.equal(logged.command_type, 'firmware-update')

    await ack(doc, cmd.cmdId, { status: 'ok', result: { state: 'accepted', fromVersion: '1.0.3', toVersion: release.version } })
    assert.equal((await entryFor(id)).state, 'accepted')

    await event(doc, 'ota-progress', { cmdId: cmd.cmdId, phase: 'downloading', percent: 40, bytes: 532275, total: 1330688 })
    let entry = await entryFor(id)
    assert.equal(entry.state, 'downloading')
    assert.equal(entry.progress.percent, 40)

    await event(doc, 'ota-result', { cmdId: cmd.cmdId, result: 'success', fromVersion: '1.0.3', toVersion: release.version, durationMs: 48210 })
    entry = await entryFor(id)
    assert.equal(entry.state, 'success')
    assert.equal(entry.active, false)
    // Progress never alerts; success goes to the alert service as an
    // informational "Firmware updated" record (the user's rules decide).
    assert.equal(alertCalls.length, 1, 'only the result reaches the alert service')
    assert.equal(alertCalls[0].severity, 'info')

    // Owner sees state and history but cannot update.
    const view = await app.inject({ method: 'GET', url: `/devices/${id}/firmware`, headers: { authorization: `Bearer ${token}` } })
    assert.equal(view.statusCode, 200)
    assert.equal(view.json().canUpdate, false)
    assert.deepEqual(view.json().releases, [])
    assert.equal(view.json().history[0].state, 'success')
    const denied = await app.inject({ method: 'POST', url: `/devices/${id}/firmware/update`, headers: { authorization: `Bearer ${token}` }, payload: { releaseId: release.id } })
    assert.equal(denied.statusCode, 403)
  })

  test('never offers or sends an image for another target (atoms3_lite vs atoms3_lite_portabc)', async () => {
    const { id } = await setupDevice({ fwTarget: 'atoms3_lite', fwVersion: '1.0.0' })
    const release = await registerRelease('atoms3_lite_portabc')

    const view = await asAdmin('GET', `/devices/${id}/firmware`)
    assert.ok(view.json().releases.every((r) => r.fwTarget === 'atoms3_lite'))

    const res = await asAdmin('POST', `/devices/${id}/firmware/update`, { releaseId: release.id })
    assert.equal(res.statusCode, 409)
    assert.equal(res.json().error.code, 'TARGET_MISMATCH')
    assert.equal(published.length, 0)
  })

  test('same or older version needs force, which is then sent', async () => {
    const { id } = await setupDevice({ fwTarget: 'core_s3', fwVersion: '3.0.0' })
    const release = await registerRelease('core_s3', '2.99.0')

    const res = await asAdmin('POST', `/devices/${id}/firmware/update`, { releaseId: release.id })
    assert.equal(res.statusCode, 409)
    assert.equal(res.json().error.code, 'NOT_NEWER')

    const forced = await asAdmin('POST', `/devices/${id}/firmware/update`, { releaseId: release.id, force: true })
    assert.equal(forced.statusCode, 202)
    assert.equal(lastCommand().params.force, true)
  })

  test('one update at a time per device', async () => {
    const { id } = await setupDevice({ fwTarget: 'core_s3' })
    const a = await registerRelease('core_s3')
    const b = await registerRelease('core_s3')
    assert.equal((await asAdmin('POST', `/devices/${id}/firmware/update`, { releaseId: a.id })).statusCode, 202)
    const res = await asAdmin('POST', `/devices/${id}/firmware/update`, { releaseId: b.id })
    assert.equal(res.statusCode, 409)
    assert.equal(res.json().error.code, 'UPDATE_IN_PROGRESS')
  })

  test('rejection ack marks the device failed with the device error code', async () => {
    const { id, doc } = await setupDevice({ fwTarget: 'core_s3' })
    const release = await registerRelease('core_s3')
    await asAdmin('POST', `/devices/${id}/firmware/update`, { releaseId: release.id })
    await ack(doc, lastCommand().cmdId, { status: 'rejected', error: { code: 'clock_not_synced', message: 'Clock not synced' } })
    const entry = await entryFor(id)
    assert.equal(entry.state, 'failed')
    assert.equal(entry.error.code, 'clock_not_synced')
  })

  test('rolled-back result from the old image', async () => {
    const { id, doc } = await setupDevice({ fwTarget: 'core_s3' })
    const release = await registerRelease('core_s3')
    await asAdmin('POST', `/devices/${id}/firmware/update`, { releaseId: release.id })
    const { cmdId } = lastCommand()
    await ack(doc, cmdId, { status: 'ok', result: { state: 'accepted' } })
    await event(doc, 'ota-progress', { cmdId, phase: 'rebooting', percent: 100 })
    // Old image reconnects first: same old version, not a success.
    await ingestion.handleStatus(doc, JSON.stringify({ state: 'online', fwVersion: '1.0.0', fwTarget: 'core_s3' }))
    assert.equal((await entryFor(id)).state, 'downloading')
    await event(doc, 'ota-result', { cmdId, result: 'rolled-back' })
    assert.equal((await entryFor(id)).state, 'rolled-back')
    assert.equal(alertCalls.length, 1)
    assert.match(alertCalls[0].message, /rolled back/)
  })

  test('new fwVersion in status counts as success when no ota-result comes', async () => {
    const { id, doc } = await setupDevice({ fwTarget: 'core_s3', fwVersion: '1.0.0' })
    const release = await registerRelease('core_s3')
    await asAdmin('POST', `/devices/${id}/firmware/update`, { releaseId: release.id })
    await ack(doc, lastCommand().cmdId, { status: 'ok', result: { state: 'accepted' } })
    await ingestion.handleStatus(doc, JSON.stringify({ state: 'online', fwVersion: release.version, fwTarget: 'core_s3' }))
    const entry = await entryFor(id)
    assert.equal(entry.state, 'success')
    assert.equal(entry.result_source, 'status')
  })

  test('times out 10 minutes after accepted, and a late result still wins', async () => {
    const { id, doc } = await setupDevice({ fwTarget: 'core_s3' })
    const release = await registerRelease('core_s3')
    await asAdmin('POST', `/devices/${id}/firmware/update`, { releaseId: release.id })
    const { cmdId } = lastCommand()
    await ack(doc, cmdId, { status: 'ok', result: { state: 'accepted' } })

    app.firmwareRollouts.now = () => Date.now() + 9 * 60 * 1000
    await app.firmwareRollouts.tick()
    assert.equal((await entryFor(id)).state, 'accepted')

    app.firmwareRollouts.now = () => Date.now() + 11 * 60 * 1000
    await app.firmwareRollouts.tick()
    assert.equal((await entryFor(id)).state, 'timeout')

    app.firmwareRollouts.now = () => Date.now()
    await event(doc, 'ota-result', { cmdId, result: 'success' })
    assert.equal((await entryFor(id)).state, 'success')
  })

  test('offline device stays queued and gets a fresh command when it comes online', async () => {
    const { id, doc } = await setupDevice({ fwTarget: 'core_s3', online: false })
    const release = await registerRelease('core_s3')
    const res = await asAdmin('POST', `/devices/${id}/firmware/update`, { releaseId: release.id })
    assert.equal(res.statusCode, 202)
    assert.equal(res.json().update.state, 'queued')
    assert.equal(published.length, 0)

    await ingestion.handleStatus(doc, JSON.stringify({ state: 'online', fwVersion: '1.0.0', fwTarget: 'core_s3' }))
    assert.equal(published.length, 1)
    const first = lastCommand()
    assert.equal((await entryFor(id)).state, 'sent')

    // No ack within ttl + grace: the worker requeues and resends with a new cmdId and issuedAt.
    const later = Date.now() + 6 * 60 * 1000
    app.firmwareRollouts.now = () => later
    await app.firmwareRollouts.tick()
    assert.equal(published.length, 2)
    const second = lastCommand()
    assert.notEqual(second.cmdId, first.cmdId)
    assert.equal(second.issuedAt, later)

    // An ack for the stale command does not move the entry.
    await ack(doc, first.cmdId, { status: 'ok', result: { state: 'accepted' } })
    assert.equal((await entryFor(id)).state, 'sent')
  })

  test('a queued update can be cancelled before it is sent', async () => {
    const { id } = await setupDevice({ fwTarget: 'core_s3', online: false })
    const release = await registerRelease('core_s3')
    await asAdmin('POST', `/devices/${id}/firmware/update`, { releaseId: release.id })
    const res = await asAdmin('POST', `/devices/${id}/firmware/cancel`)
    assert.equal(res.statusCode, 200)
    assert.equal(res.json().update.state, 'cancelled')
  })
})

// ─── Rollouts ────────────────────────────────────────────────────────────────

describe('rollouts', () => {
  test('canary batch failure pauses the rollout; resume moves to the next batch', async () => {
    const devices = []
    for (let i = 0; i < 3; i++) devices.push(await setupDevice({ fwTarget: 'timer_camera_f', fwVersion: '1.3.0' }))
    const other = await setupDevice({ fwTarget: 'core_s3' })
    const release = await registerRelease('timer_camera_f', '1.4.0', { size: 1145157 })

    const res = await asAdmin('POST', '/admin/firmware/rollouts', {
      releaseId: release.id,
      selection: { mode: 'list', deviceIds: [...devices.map((d) => d.id), other.id] },
      canary: true,
      batchSize: 2,
      failureThresholdPct: 20
    })
    assert.equal(res.statusCode, 201, res.body)
    const rollout = res.json()
    assert.equal(rollout.batchCount, 2)
    assert.equal(rollout.total, 3)
    assert.deepEqual(rollout.excluded.map((e) => e.reason), ['target_mismatch'])
    assert.equal(published.length, 1, 'only the canary is sent')

    const canary = devices.find((d) => published[0].topic.includes(d.slug))
    await ack(canary.doc, lastCommand().cmdId, { status: 'ok', result: { state: 'accepted' } })
    await event(canary.doc, 'ota-result', { cmdId: lastCommand().cmdId, result: 'failed', error: 'sha256_mismatch' })

    let detail = (await asAdmin('GET', `/admin/firmware/rollouts/${rollout.id}`)).json()
    assert.equal(detail.state, 'paused')
    assert.equal(detail.pausedReason, 'failure_threshold')
    assert.equal(detail.halt.failed, 1)
    assert.equal(published.length, 1)

    const resumed = await asAdmin('POST', `/admin/firmware/rollouts/${rollout.id}/resume`)
    assert.equal(resumed.statusCode, 200)
    assert.equal(published.length, 3, 'second batch of two is sent')

    for (const d of devices.filter((x) => x !== canary)) {
      const cmd = published.find((p) => p.topic.includes(d.slug)).payload
      await ack(d.doc, cmd.cmdId, { status: 'ok', result: { state: 'accepted' } })
      await event(d.doc, 'ota-result', { cmdId: cmd.cmdId, result: 'success' })
    }
    detail = (await asAdmin('GET', `/admin/firmware/rollouts/${rollout.id}`)).json()
    assert.equal(detail.state, 'completed')
    assert.deepEqual(detail.counts, { failed: 1, success: 2 })
  })

  test('all-of-target selection, pause and stop', async () => {
    const a = await setupDevice({ fwTarget: 'atoms3_lite', fwVersion: '1.0.0' })
    const b = await setupDevice({ fwTarget: 'atoms3_lite', fwVersion: '1.0.0', online: false })
    const release = await registerRelease('atoms3_lite', '5.0.0')

    const res = await asAdmin('POST', '/admin/firmware/rollouts', { releaseId: release.id, selection: { mode: 'all' } })
    assert.equal(res.statusCode, 201, res.body)
    const rollout = res.json()
    assert.ok(rollout.total >= 2)
    assert.ok(published.some((p) => p.topic.includes(a.slug)))
    assert.ok(!published.some((p) => p.topic.includes(b.slug)))

    assert.equal((await asAdmin('POST', `/admin/firmware/rollouts/${rollout.id}/pause`)).json().state, 'paused')
    // Paused: coming online does not send.
    await ingestion.handleStatus(b.doc, JSON.stringify({ state: 'online', fwVersion: '1.0.0', fwTarget: 'atoms3_lite' }))
    assert.ok(!published.some((p) => p.topic.includes(b.slug)))

    const stopped = (await asAdmin('POST', `/admin/firmware/rollouts/${rollout.id}/stop`)).json()
    assert.equal(stopped.state, 'stopped')
    assert.equal((await entryFor(b.id)).state, 'cancelled')
    assert.equal((await entryFor(a.id)).state, 'sent', 'what was sent is still followed')
  })

  test('revoked release cannot be sent and stops its open rollouts', async () => {
    const online = await setupDevice({ fwTarget: 'core_s3' })
    const offline = await setupDevice({ fwTarget: 'core_s3', online: false })
    const release = await registerRelease('core_s3')
    const created = await asAdmin('POST', '/admin/firmware/rollouts', { releaseId: release.id, selection: { mode: 'list', deviceIds: [offline.id] } })
    assert.equal(created.statusCode, 201)

    const revoked = await asAdmin('POST', `/admin/firmware/releases/${release.id}/revoke`, { reason: 'bricks relays' })
    assert.equal(revoked.statusCode, 200)
    assert.equal(revoked.json().stoppedRollouts, 1)
    assert.equal((await entryFor(offline.id)).state, 'cancelled')

    const res = await asAdmin('POST', `/devices/${online.id}/firmware/update`, { releaseId: release.id })
    assert.equal(res.statusCode, 409)
    assert.equal(res.json().error.code, 'RELEASE_REVOKED')

    const view = (await asAdmin('GET', `/devices/${online.id}/firmware`)).json()
    assert.ok(!view.releases.some((r) => r.id === release.id))
  })

  test('fleet view groups versions per target', async () => {
    await setupDevice({ fwTarget: 'atoms3_lite_portabc', fwVersion: '7.0.0' })
    await setupDevice({ fwTarget: 'atoms3_lite_portabc', fwVersion: '7.0.0', online: false })
    const res = await asAdmin('GET', '/admin/firmware/fleet')
    assert.equal(res.statusCode, 200)
    const target = res.json().targets.find((t) => t.fwTarget === 'atoms3_lite_portabc')
    const v7 = target.versions.find((v) => v.version === '7.0.0')
    assert.equal(v7.count, 2)
    assert.equal(v7.online, 1)
  })
})
