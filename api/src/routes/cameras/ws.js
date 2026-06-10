'use strict'

const crypto = require('node:crypto')
const { findOrAutoRegisterDevice } = require('../../services/device-bootstrap')
const portalUpdates = require('../../services/portal-updates')

const PAIRING_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

async function cameraWebsocketRoutes (fastify) {
  const devices = () => fastify.mongo.db.collection('devices')
  const apiKeys = () => fastify.mongo.db.collection('api_keys')

  function decodeCloseReason (reason) {
    if (typeof reason === 'string') return reason
    if (Buffer.isBuffer(reason)) return reason.toString('utf8')
    return ''
  }

  function logWsEvent (request, payload, message) {
    fastify.log.info(
      {
        wsPath: request.url,
        remoteAddress: request.ip,
        forwardedFor: request.headers['x-forwarded-for'] || null,
        forwardedProto: request.headers['x-forwarded-proto'] || null,
        userAgent: request.headers['user-agent'] || null,
        ...payload
      },
      message
    )
  }

  function normalizeMacToSlug (mac) {
    if (typeof mac !== 'string') return null
    return mac.replace(/[^a-fA-F0-9]/g, '').toLowerCase()
  }

  function slugToDisplayUpper (slug) {
    if (typeof slug !== 'string' || slug.length !== 12) return null
    return slug.match(/.{1,2}/g).join(':').toUpperCase()
  }

  function generatePairingCode () {
    let value = ''
    for (let i = 0; i < 8; i++) {
      value += PAIRING_CODE_ALPHABET[crypto.randomInt(0, PAIRING_CODE_ALPHABET.length)]
    }
    return value
  }

  function toCameraView (device) {
    const camera = device?.capabilities?.camera || null
    if (!camera) return null
    return {
      _id: device._id,
      slug: camera.slug || null,
      status: camera.status || 'offline',
      ownerId: device.owner_id || null
    }
  }

  async function findOrBootstrapCamera ({ slug, apiKey }) {
    const deviceLookup = await findOrAutoRegisterDevice({
      devicesCollection: devices(),
      apiKeysCollection: apiKeys(),
      apiKey,
      usernameSlug: slug,
      logger: fastify.log,
      defaultDeviceType: 'camera',
      defaultNotes: 'Auto-registered on first camera websocket connect'
    })

    if (!deviceLookup.ok) {
      return {
        ok: false,
        reason: deviceLookup.reason,
        expectedSlug: deviceLookup.expectedSlug,
        existingDeviceId: deviceLookup.existingDeviceId
      }
    }

    const { device, keyEntry, autoRegistered } = deviceLookup

    if (device.status !== 'active') {
      return { ok: false, reason: 'device_not_active' }
    }

    const boundSlug = normalizeMacToSlug(device.mac_address)
    if (boundSlug && boundSlug !== slug) {
      return {
        ok: false,
        reason: 'slug_mismatch_with_bound_device_mac',
        expectedSlug: boundSlug
      }
    }

    const now = new Date()
    const cameraMac = slugToDisplayUpper(slug)
    if (!cameraMac) return { ok: false, reason: 'invalid_slug_format' }

    if (!device.mac_address) {
      await devices().updateOne(
        { _id: device._id, $or: [{ mac_address: null }, { mac_address: { $exists: false } }] },
        { $set: { mac_address: cameraMac, bound_at: now } }
      )
    }

    const desiredStatus = device.owner_id ? 'offline' : 'unclaimed'
    const pairingCode = device.pairing_code || generatePairingCode()

    await devices().updateOne(
      { _id: device._id },
      {
        $set: {
          pairing_code: pairingCode,
          'capabilities.camera.slug': slug,
          'capabilities.camera.mac': slug,
          'capabilities.camera.api_key_id': keyEntry._id,
          'capabilities.camera.pairing_code': pairingCode,
          'capabilities.camera.owner_id': device.owner_id || null,
          'capabilities.camera.claimed_at': device.claimed_at || null,
          'capabilities.camera.status': desiredStatus,
          'capabilities.camera.name': device.label || 'Camera',
          'capabilities.camera.updated_at': now
        },
        $setOnInsert: {
          created_at: now
        }
      }
    )

    await devices().updateOne(
      { _id: device._id, 'capabilities.camera.created_at': { $exists: false } },
      { $set: { 'capabilities.camera.created_at': now } }
    )

    const updatedDevice = await devices().findOne(
      { _id: device._id },
      { projection: { _id: 1, owner_id: 1, 'capabilities.camera': 1 } }
    )

    const camera = toCameraView(updatedDevice)
    if (!camera) return { ok: false, reason: 'camera_upsert_failed' }

    return {
      ok: true,
      camera,
      autoRegistered
    }
  }

  fastify.get('/:slug', { websocket: true }, async (socket, request) => {
    const slug = typeof request.params.slug === 'string' ? request.params.slug.trim() : ''
    const apiKey = typeof request.query?.apiKey === 'string' ? request.query.apiKey : ''
    const slugIsValid = /^[0-9a-f]{12}$/.test(slug)
    let closeRequestedByServer = false
    let closeRequestedCode = null
    let closeRequestedReason = null

    logWsEvent(request, {
      event: 'camera_ws_connect_attempt',
      slug,
      hasApiKey: Boolean(apiKey),
      slugIsValid,
      upgradeHeader: request.headers.upgrade || null,
      connectionHeader: request.headers.connection || null
    }, 'Camera websocket connect attempt')

    const closeSocket = (code, reason, rejectReason = null) => {
      closeRequestedByServer = true
      closeRequestedCode = code
      closeRequestedReason = reason
      logWsEvent(request, {
        event: 'camera_ws_close_requested',
        slug,
        closeCode: code,
        closeReason: reason,
        rejectReason,
        readyState: socket.readyState
      }, 'Camera websocket close requested by backend')
      socket.close(code, reason)
    }

    try {
      if (!slugIsValid || !apiKey) {
        logWsEvent(request, {
          event: 'camera_ws_rejected',
          slug,
          rejectReason: 'invalid_slug_or_missing_api_key'
        }, 'Camera websocket rejected during validation')
        closeSocket(4401, 'Unauthorized', 'invalid_slug_or_missing_api_key')
        return
      }

      const cameraLookup = await findOrBootstrapCamera({ slug, apiKey })
      if (!cameraLookup.ok) {
        logWsEvent(request, {
          event: 'camera_ws_rejected',
          slug,
          rejectReason: 'api_key_or_device_not_authorized',
          authFailureDetail: cameraLookup.reason,
          expectedSlug: cameraLookup.expectedSlug || null,
          existingDeviceId: cameraLookup.existingDeviceId || null
        }, 'Camera websocket rejected after bootstrap lookup')
        closeSocket(4401, 'Unauthorized', 'api_key_or_device_not_authorized')
        return
      }

      const camera = cameraLookup.camera
      let lastSeenPersistedAtMs = 0

      const persistLastSeenAt = async (force = false) => {
        const nowMs = Date.now()
        if (!force && nowMs - lastSeenPersistedAtMs < 30000) return
        lastSeenPersistedAtMs = nowMs

        await devices().updateOne(
          { _id: camera._id },
          { $set: { last_seen_at: new Date(nowMs) } }
        )
      }

      // Camera must be claimed before it can ingest
      if (camera.status === 'unclaimed') {
        logWsEvent(request, {
          event: 'camera_ws_rejected',
          slug: camera.slug,
          cameraId: String(camera._id),
          rejectReason: 'camera_not_claimed'
        }, 'Camera websocket rejected because camera is not claimed')
        closeSocket(4403, 'Camera Not Claimed', 'camera_not_claimed')
        return
      }

      logWsEvent(request, {
        event: 'camera_ws_accepted',
        slug: camera.slug,
        cameraId: String(camera._id),
        cameraStatus: camera.status,
        deviceAutoRegistered: Boolean(cameraLookup.autoRegistered)
      }, 'Camera websocket accepted')

      fastify.cameraRegistry.registerConnection(camera._id, socket)
      const connectedAt = new Date()
      await devices().updateOne(
        { _id: camera._id },
        {
          $set: {
            'capabilities.camera.status': 'online',
            'capabilities.camera.updated_at': connectedAt,
            'capabilities.camera.stream.state': 'running',
            'capabilities.camera.stream.updated_at': connectedAt,
            'capabilities.camera.stream.source': 'ws_connect',
            last_seen_at: connectedAt
          }
        }
      )
      lastSeenPersistedAtMs = Date.now()

      if (camera.ownerId && fastify.alertService) {
        void fastify.alertService.resolveDeviceOfflineAlert(camera._id)
      }

      if (camera.ownerId) {
        const ownerId = String(camera.ownerId)
        const cameraId = String(camera._id)

        portalUpdates.notifyDeviceUpdated(ownerId, cameraId, {
          id: cameraId,
          last_seen_at: connectedAt,
          online: true,
          capabilities: {
            camera: {
              stream: {
                state: 'running',
                updated_at: connectedAt,
                source: 'ws_connect'
              }
            }
          }
        })
        portalUpdates.notifyAlertResolved(ownerId, { deviceId: cameraId, type: 'device-offline' })
      }

      const markOffline = async ({ unexpected = false } = {}) => {
        const disconnected = fastify.cameraRegistry.disconnectCamera(camera._id, socket)
        if (!disconnected) return false

        const offlineAt = new Date()

        await devices().updateOne(
          { _id: camera._id },
          {
            $set: {
              'capabilities.camera.status': 'offline',
              'capabilities.camera.updated_at': offlineAt,
              'capabilities.camera.stream.state': 'stopped',
              'capabilities.camera.stream.updated_at': offlineAt,
              'capabilities.camera.stream.source': 'ws_disconnect'
            }
          }
        )

        if (camera.ownerId) {
          const ownerId = String(camera.ownerId)
          const cameraId = String(camera._id)

          if (unexpected && fastify.alertService) {
            void fastify.alertService.createDeviceOfflineAlert(camera._id, camera.ownerId)
          }

          portalUpdates.notifyDeviceUpdated(ownerId, cameraId, {
            id: cameraId,
            last_seen_at: offlineAt,
            online: false,
            capabilities: {
              camera: {
                stream: { state: 'stopped', updated_at: offlineAt, source: 'ws_disconnect' }
              }
            }
          })
        }

        return true
      }

      socket.on('message', (message, isBinary) => {
        fastify.cameraRegistry.touchConnection(camera._id)
        void persistLastSeenAt()

        if (!isBinary) return

        const frame = Buffer.isBuffer(message) ? message : Buffer.from(message)
        if (frame.length < 2 || frame[0] !== 0xff || frame[1] !== 0xd8) {
          fastify.log.warn({ slug: camera.slug, size: frame.length }, 'Ignoring non-JPEG binary payload from camera')
          return
        }

        fastify.cameraRegistry.storeFrame(camera._id, frame)
      })

      socket.on('ping', () => {
        fastify.cameraRegistry.touchConnection(camera._id)
        void persistLastSeenAt()
      })

      socket.on('pong', () => {
        fastify.cameraRegistry.touchConnection(camera._id)
        void persistLastSeenAt()
      })

      socket.on('close', (code, reason) => {
        const unexpectedDisconnect = !closeRequestedByServer && code !== 1000 && code !== 4000
        logWsEvent(request, {
          event: 'camera_ws_closed',
          slug: camera.slug,
          cameraId: String(camera._id),
          closeCode: code,
          closeReason: decodeCloseReason(reason),
          unexpectedDisconnect,
          closeRequestedByServer,
          closeRequestedCode,
          closeRequestedReason
        }, 'Camera websocket closed')
        markOffline({ unexpected: unexpectedDisconnect }).catch(error => {
          fastify.log.warn({ err: error, slug: camera.slug }, 'Failed to mark camera offline after websocket close')
        })
      })

      socket.on('error', error => {
        fastify.log.warn({ err: error, slug: camera.slug }, 'Camera websocket error')
        markOffline({ unexpected: true }).catch(markError => {
          fastify.log.warn({ err: markError, slug: camera.slug }, 'Failed to mark camera offline after websocket error')
        })
      })
    } catch (error) {
      fastify.log.error({ err: error, slug, hasApiKey: Boolean(apiKey) }, 'Camera websocket handler failed unexpectedly')
      if (socket.readyState === socket.OPEN || socket.readyState === socket.CONNECTING) {
        closeSocket(1011, 'Internal Server Error', 'unexpected_handler_error')
      }
    }
  })
}

module.exports = cameraWebsocketRoutes