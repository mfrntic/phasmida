'use strict'

const { ObjectId } = require('mongodb')
const { sendError } = require('../../utils/http-errors')
const { serializeRelease } = require('../../services/firmware/release-service')
const { serializeEntry, serializeRollout, SELECTION_MODES } = require('../../services/firmware/rollout-service')
const { FW_TARGETS, FW_TARGET_NAMES, RELEASE_CHANNELS, ROLLOUT_STATES, DEFAULT_FAILURE_THRESHOLD_PCT, compareVersions } = require('../../services/firmware/constants')
const { replyServiceError } = require('./common')

/**
 * Admin OTA routes, mounted at /admin/firmware (spec-ota-firmware-update.md §9).
 * Releases are registered with an already hosted image URL and a signature
 * made by tools/ota_sign.py; the backend never holds the private key.
 */
async function firmwareAdminRoutes (fastify) {
  const adminGuard = [fastify.verifyUserJwt, fastify.requireRole('admin')]
  const releases = fastify.firmwareReleases
  const rollouts = fastify.firmwareRollouts
  const db = fastify.mongo.db
  const idParams = {
    type: 'object',
    required: ['id'],
    properties: { id: { type: 'string' } }
  }

  // GET /admin/firmware/config — what the portal needs to build its forms
  fastify.get('/config', {
    preHandler: adminGuard,
    schema: { tags: ['Firmware'], summary: 'OTA configuration', security: [{ bearerUserAuth: [] }] }
  }, async () => ({
    targets: FW_TARGET_NAMES.map((name) => ({ name, label: FW_TARGETS[name].label, slotBytes: FW_TARGETS[name].slotBytes })),
    channels: RELEASE_CHANNELS,
    selectionModes: SELECTION_MODES,
    signatureCheck: releases.canVerifySignatures,
    imageUpload: releases.canHostImages,
    imageMaxBytes: fastify.config.OTA_IMAGE_MAX_BYTES,
    allowHttpUrls: releases.allowHttp,
    defaultFailureThresholdPct: DEFAULT_FAILURE_THRESHOLD_PCT
  }))

  // GET /admin/firmware/releases
  fastify.get('/releases', {
    preHandler: adminGuard,
    schema: {
      tags: ['Firmware'],
      summary: 'List firmware releases',
      security: [{ bearerUserAuth: [] }],
      querystring: {
        type: 'object',
        properties: {
          fwTarget: { type: 'string', enum: FW_TARGET_NAMES },
          channel: { type: 'string', enum: RELEASE_CHANNELS },
          includeRevoked: { type: 'boolean', default: true }
        }
      }
    }
  }, async (request) => {
    const items = await releases.list(request.query)
    return { items: items.map(serializeRelease) }
  })

  // POST /admin/firmware/releases — register an already hosted, signed image
  fastify.post('/releases', {
    preHandler: adminGuard,
    schema: {
      tags: ['Firmware'],
      summary: 'Register a firmware release',
      description: 'Registers an image that is already hosted at `url`. `signature` is the base64 DER output of `tools/ota_sign.py sign` over `phasmida-ota-v1|<fwTarget>|<version>|<size>|<sha256>`. When OTA_SIGNING_PUBKEY_PEM is configured the signature is verified here. `verifyDownload` downloads the image once and checks size and SHA-256.',
      security: [{ bearerUserAuth: [] }],
      body: {
        type: 'object',
        required: ['fwTarget', 'version', 'url', 'size', 'sha256', 'signature'],
        additionalProperties: false,
        properties: {
          fwTarget: { type: 'string', enum: FW_TARGET_NAMES },
          version: { type: 'string', maxLength: 32 },
          url: { type: 'string', maxLength: 256 },
          size: { type: 'integer', minimum: 1 },
          sha256: { type: 'string', minLength: 64, maxLength: 64 },
          signature: { type: 'string', maxLength: 200 },
          channel: { type: 'string', enum: RELEASE_CHANNELS, default: 'dev' },
          notes: { type: 'string', maxLength: 4000 },
          verifyDownload: { type: 'boolean', default: false }
        }
      }
    }
  }, async (request, reply) => {
    try {
      const { verifyDownload, ...input } = request.body
      const release = await releases.register(input, { createdBy: request.authUser, verifyDownload })
      reply.code(201)
      return serializeRelease(release)
    } catch (err) {
      return replyServiceError(reply, err)
    }
  })

  // POST /admin/firmware/releases/upload — upload the .bin; the API hosts it
  // Raw body (application/octet-stream) so no multipart parser is needed.
  fastify.addContentTypeParser('application/octet-stream', {
    parseAs: 'buffer',
    bodyLimit: fastify.config.OTA_IMAGE_MAX_BYTES
  }, (request, body, done) => done(null, body))

  fastify.post('/releases/upload', {
    preHandler: adminGuard,
    bodyLimit: fastify.config.OTA_IMAGE_MAX_BYTES,
    schema: {
      tags: ['Firmware'],
      summary: 'Upload and register a firmware release',
      description: 'Body: the raw `firmware.bin` (`Content-Type: application/octet-stream`). Size and SHA-256 are computed by the API; `signature` is the base64 output of `tools/ota_sign.py sign` for the same file. The image is stored in MongoDB (GridFS) and served at `OTA_IMAGE_BASE_URL/firmware/images/:id/:name`.',
      security: [{ bearerUserAuth: [] }],
      querystring: {
        type: 'object',
        required: ['fwTarget', 'version', 'signature'],
        additionalProperties: false,
        properties: {
          fwTarget: { type: 'string', enum: FW_TARGET_NAMES },
          version: { type: 'string', maxLength: 32 },
          signature: { type: 'string', maxLength: 200 },
          channel: { type: 'string', enum: RELEASE_CHANNELS, default: 'dev' },
          notes: { type: 'string', maxLength: 4000 }
        }
      }
    }
  }, async (request, reply) => {
    if (!Buffer.isBuffer(request.body)) {
      return sendError(reply, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Send the image as application/octet-stream')
    }
    try {
      const release = await releases.registerUpload(request.query, request.body, { createdBy: request.authUser })
      reply.code(201)
      return serializeRelease(release)
    } catch (err) {
      return replyServiceError(reply, err)
    }
  })

  // PATCH /admin/firmware/releases/:id — channel / notes only; signed fields are immutable
  fastify.patch('/releases/:id', {
    preHandler: adminGuard,
    schema: {
      tags: ['Firmware'],
      summary: 'Update release channel or notes',
      security: [{ bearerUserAuth: [] }],
      params: idParams,
      body: {
        type: 'object',
        additionalProperties: false,
        properties: {
          channel: { type: 'string', enum: RELEASE_CHANNELS },
          notes: { type: 'string', maxLength: 4000 }
        }
      }
    }
  }, async (request, reply) => {
    try {
      return serializeRelease(await releases.update(request.params.id, request.body))
    } catch (err) {
      return replyServiceError(reply, err)
    }
  })

  // POST /admin/firmware/releases/:id/revoke — never sent again; open rollouts stop
  fastify.post('/releases/:id/revoke', {
    preHandler: adminGuard,
    schema: {
      tags: ['Firmware'],
      summary: 'Revoke a release',
      description: 'A revoked release cannot be sent. Running or paused rollouts of it are stopped; devices that already received the command are still followed.',
      security: [{ bearerUserAuth: [] }],
      params: idParams,
      body: {
        type: 'object',
        additionalProperties: false,
        properties: { reason: { type: 'string', maxLength: 500 } }
      }
    }
  }, async (request, reply) => {
    try {
      const release = await releases.revoke(request.params.id, { reason: request.body?.reason, revokedBy: request.authUser })
      const stoppedRollouts = await rollouts.stopRolloutsForRelease(release._id)
      return { ...serializeRelease(release), stoppedRollouts }
    } catch (err) {
      return replyServiceError(reply, err)
    }
  })

  // GET /admin/firmware/fleet — versions per target and every device with a reported target
  fastify.get('/fleet', {
    preHandler: adminGuard,
    schema: { tags: ['Firmware'], summary: 'Firmware versions across the fleet', security: [{ bearerUserAuth: [] }] }
  }, async () => {
    const statuses = await db.collection('device_status').find(
      { $or: [{ fw_target: { $type: 'string' } }, { fw_version: { $type: 'string' } }] },
      { projection: { device_id: 1, online: 1, fw_version: 1, fw_target: 1, fw_build: 1, fw_reported_at: 1, last_seen_at: 1 } }
    ).toArray()
    const deviceIds = statuses.map((s) => s.device_id)
    const [devices, active] = await Promise.all([
      db.collection('devices').find({ _id: { $in: deviceIds } }, { projection: { label: 1, mac_address: 1, owner_id: 1, device_type: 1, status: 1 } }).toArray(),
      db.collection('firmware_rollout_devices').find({ device_id: { $in: deviceIds }, active: true }).toArray()
    ])
    const ownerIds = [...new Set(devices.map((d) => d.owner_id).filter(Boolean).map(String))].map((id) => new ObjectId(id))
    const owners = ownerIds.length
      ? await db.collection('users').find({ _id: { $in: ownerIds } }, { projection: { email: 1 } }).toArray()
      : []
    const deviceById = new Map(devices.map((d) => [String(d._id), d]))
    const ownerEmail = new Map(owners.map((u) => [String(u._id), u.email]))
    const activeByDevice = new Map(active.map((e) => [String(e.device_id), e]))

    const targets = new Map()
    const items = []
    for (const status of statuses) {
      const device = deviceById.get(String(status.device_id))
      if (!device || device.status === 'revoked') continue
      const target = status.fw_target || 'unknown'
      if (!targets.has(target)) targets.set(target, { fwTarget: target, total: 0, online: 0, versions: new Map() })
      const t = targets.get(target)
      t.total++
      if (status.online) t.online++
      const v = status.fw_version || 'unknown'
      if (!t.versions.has(v)) t.versions.set(v, { version: v, count: 0, online: 0 })
      t.versions.get(v).count++
      if (status.online) t.versions.get(v).online++

      const entry = activeByDevice.get(String(status.device_id))
      items.push({
        id: String(device._id),
        label: device.label || null,
        macAddress: device.mac_address || null,
        deviceType: device.device_type || null,
        ownerEmail: device.owner_id ? ownerEmail.get(String(device.owner_id)) || null : null,
        online: status.online === true,
        lastSeenAt: status.last_seen_at || null,
        firmware: {
          version: status.fw_version || null,
          target: status.fw_target || null,
          build: status.fw_build || null,
          reportedAt: status.fw_reported_at || null
        },
        activeUpdate: entry ? serializeEntry(entry) : null
      })
    }

    const latest = await db.collection('firmware_releases').find({ revoked: { $ne: true } }).sort({ created_at: -1 }).toArray()
    const newestByTarget = new Map()
    for (const r of latest) {
      const cur = newestByTarget.get(r.fw_target)
      if (!cur || compareVersions(r.version, cur.version) > 0) newestByTarget.set(r.fw_target, r)
    }

    return {
      targets: [...targets.values()]
        .map((t) => ({
          fwTarget: t.fwTarget,
          total: t.total,
          online: t.online,
          latestRelease: newestByTarget.get(t.fwTarget) ? serializeRelease(newestByTarget.get(t.fwTarget)) : null,
          versions: [...t.versions.values()].sort((a, b) => (compareVersions(b.version, a.version) ?? 0))
        }))
        .sort((a, b) => a.fwTarget.localeCompare(b.fwTarget)),
      devices: items.sort((a, b) => String(a.firmware.target).localeCompare(String(b.firmware.target)) || String(a.label || a.macAddress).localeCompare(String(b.label || b.macAddress)))
    }
  })

  // GET /admin/firmware/rollouts
  fastify.get('/rollouts', {
    preHandler: adminGuard,
    schema: {
      tags: ['Firmware'],
      summary: 'List rollouts',
      security: [{ bearerUserAuth: [] }],
      querystring: {
        type: 'object',
        properties: {
          state: { type: 'string', enum: ROLLOUT_STATES },
          limit: { type: 'integer', minimum: 1, maximum: 200, default: 50 }
        }
      }
    }
  }, async (request) => {
    const filter = request.query.state ? { state: request.query.state } : {}
    const docs = await db.collection('firmware_rollouts').find(filter).sort({ created_at: -1 }).limit(request.query.limit).toArray()
    const counts = await rollouts.countsByRollout(docs.map((d) => d._id))
    const releaseDocs = await db.collection('firmware_releases').find({ _id: { $in: docs.map((d) => d.release_id) } }, { projection: { revoked: 1 } }).toArray()
    const releaseById = new Map(releaseDocs.map((r) => [String(r._id), r]))
    return { items: docs.map((d) => serializeRollout(d, counts.get(String(d._id)) || {}, releaseById.get(String(d.release_id)))) }
  })

  // POST /admin/firmware/rollouts
  fastify.post('/rollouts', {
    preHandler: adminGuard,
    schema: {
      tags: ['Firmware'],
      summary: 'Start a rollout',
      description: 'Sends a release to a selection of devices in batches. Only devices whose last reported `fwTarget` equals the release target are included; without `force` devices already on the same or a newer version are left out. Offline devices stay queued and get a fresh command when they come online. When more than `failureThresholdPct` of a batch fails, rolls back or times out, the rollout pauses.',
      security: [{ bearerUserAuth: [] }],
      body: {
        type: 'object',
        required: ['releaseId', 'selection'],
        additionalProperties: false,
        properties: {
          releaseId: { type: 'string' },
          name: { type: 'string', maxLength: 120 },
          selection: {
            type: 'object',
            required: ['mode'],
            additionalProperties: false,
            properties: {
              mode: { type: 'string', enum: SELECTION_MODES },
              deviceIds: { type: 'array', items: { type: 'string' }, maxItems: 1000 }
            }
          },
          batchSize: { type: 'integer', minimum: 1 },
          canary: { type: 'boolean', default: false },
          failureThresholdPct: { type: 'number', minimum: 0, maximum: 100, default: DEFAULT_FAILURE_THRESHOLD_PCT },
          force: { type: 'boolean', default: false }
        }
      }
    }
  }, async (request, reply) => {
    try {
      const release = await releases.getById(request.body.releaseId)
      if (!release) return sendError(reply, 404, 'RELEASE_NOT_FOUND', 'Release not found')
      const { rollout, excluded } = await rollouts.createRollout({ ...request.body, release, createdBy: request.authUser })
      const counts = await rollouts.countsByRollout([rollout._id])
      reply.code(201)
      return { ...serializeRollout(rollout, counts.get(String(rollout._id)) || {}, release), excluded }
    } catch (err) {
      return replyServiceError(reply, err)
    }
  })

  // GET /admin/firmware/rollouts/:id — rollout with every device entry
  fastify.get('/rollouts/:id', {
    preHandler: adminGuard,
    schema: { tags: ['Firmware'], summary: 'Rollout detail', security: [{ bearerUserAuth: [] }], params: idParams }
  }, async (request, reply) => {
    if (!ObjectId.isValid(request.params.id)) return sendError(reply, 400, 'INVALID_ROLLOUT_ID', 'Invalid rollout id')
    const rollout = await db.collection('firmware_rollouts').findOne({ _id: new ObjectId(request.params.id) })
    if (!rollout) return sendError(reply, 404, 'ROLLOUT_NOT_FOUND', 'Rollout not found')
    const [entries, release, counts] = await Promise.all([
      db.collection('firmware_rollout_devices').find({ rollout_id: rollout._id }).sort({ batch: 1, queued_at: 1 }).toArray(),
      db.collection('firmware_releases').findOne({ _id: rollout.release_id }),
      rollouts.countsByRollout([rollout._id])
    ])
    const deviceIds = entries.map((e) => e.device_id)
    const [devices, statuses] = await Promise.all([
      db.collection('devices').find({ _id: { $in: deviceIds } }, { projection: { label: 1, mac_address: 1 } }).toArray(),
      db.collection('device_status').find({ device_id: { $in: deviceIds } }, { projection: { device_id: 1, online: 1, fw_version: 1 } }).toArray()
    ])
    const deviceById = new Map(devices.map((d) => [String(d._id), d]))
    const statusById = new Map(statuses.map((s) => [String(s.device_id), s]))
    return {
      ...serializeRollout(rollout, counts.get(String(rollout._id)) || {}, release),
      release: serializeRelease(release),
      devices: entries.map((e) => ({
        ...serializeEntry(e),
        label: deviceById.get(String(e.device_id))?.label || null,
        macAddress: deviceById.get(String(e.device_id))?.mac_address || null,
        online: statusById.get(String(e.device_id))?.online === true,
        currentVersion: statusById.get(String(e.device_id))?.fw_version || null
      }))
    }
  })

  for (const action of ['pause', 'resume', 'stop']) {
    fastify.post(`/rollouts/:id/${action}`, {
      preHandler: adminGuard,
      schema: { tags: ['Firmware'], summary: `${action[0].toUpperCase()}${action.slice(1)} a rollout`, security: [{ bearerUserAuth: [] }], params: idParams }
    }, async (request, reply) => {
      try {
        const rollout = await rollouts[action](request.params.id)
        const counts = await rollouts.countsByRollout([rollout._id])
        return serializeRollout(rollout, counts.get(String(rollout._id)) || {})
      } catch (err) {
        return replyServiceError(reply, err)
      }
    })
  }
}

module.exports = firmwareAdminRoutes
