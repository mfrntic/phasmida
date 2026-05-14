'use strict'

const crypto = require('node:crypto')

const PAIRING_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

async function cameraWebsocketRoutes (fastify) {
  const cameras = () => fastify.mongo.db.collection('cameras')
  const devices = () => fastify.mongo.db.collection('devices')
  const apiKeys = () => fastify.mongo.db.collection('api_keys')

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

  async function findOrBootstrapCamera ({ slug, apiKey }) {
    const keyEntry = await apiKeys().findOne({ api_key: apiKey, status: 'active' }, { projection: { _id: 1 } })
    if (!keyEntry) return null

    const device = await devices().findOne({ api_key_id: keyEntry._id, status: 'active' })
    if (!device) return null

    const boundSlug = normalizeMacToSlug(device.mac_address)
    if (boundSlug && boundSlug !== slug) return null

    const now = new Date()
    const cameraMac = slugToDisplayUpper(slug)
    if (!cameraMac) return null

    if (!device.mac_address) {
      await devices().updateOne(
        { _id: device._id, $or: [{ mac_address: null }, { mac_address: { $exists: false } }] },
        { $set: { mac_address: cameraMac, bound_at: now } }
      )
    }

    const desiredStatus = device.owner_id ? 'offline' : 'unclaimed'
    const updateDoc = {
      $set: {
        slug,
        mac: slug,
        apiKeyId: keyEntry._id,
        pairingCode: device.pairing_code || generatePairingCode(),
        ownerId: device.owner_id || null,
        claimedAt: device.claimed_at || null,
        status: desiredStatus,
        updatedAt: now
      },
      $setOnInsert: {
        name: device.label || 'Camera',
        linkedDeviceId: null,
        createdAt: now
      }
    }

    const camera = await cameras().findOneAndUpdate(
      { apiKeyId: keyEntry._id },
      updateDoc,
      { upsert: true, returnDocument: 'after' }
    )

    return camera || null
  }

  fastify.get('/:slug', { websocket: true }, async (socket, request) => {
    const slug = typeof request.params.slug === 'string' ? request.params.slug.trim() : ''
    const apiKey = typeof request.query?.apiKey === 'string' ? request.query.apiKey : ''
    const slugIsValid = /^[0-9a-f]{12}$/.test(slug)
    if (!slugIsValid || !apiKey) {
      socket.close(4401, 'Unauthorized')
      return
    }

    const camera = await findOrBootstrapCamera({ slug, apiKey })
    if (!camera) {
      socket.close(4401, 'Unauthorized')
      return
    }

    // Camera must be claimed before it can ingest
    if (camera.status === 'unclaimed') {
      socket.close(4403, 'Camera Not Claimed')
      return
    }

    fastify.cameraRegistry.registerConnection(camera._id, socket)
    await cameras().updateOne(
      { _id: camera._id },
      { $set: { status: 'online', updatedAt: new Date() } }
    )

    const markOffline = async () => {
      const disconnected = fastify.cameraRegistry.disconnectCamera(camera._id, socket)
      if (!disconnected) return

      await cameras().updateOne(
        { _id: camera._id },
        { $set: { status: 'offline', updatedAt: new Date() } }
      )
    }

    socket.on('message', (message, isBinary) => {
      fastify.cameraRegistry.touchConnection(camera._id)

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
    })

    socket.on('pong', () => {
      fastify.cameraRegistry.touchConnection(camera._id)
    })

    socket.on('close', () => {
      markOffline().catch(error => {
        fastify.log.warn({ err: error, slug: camera.slug }, 'Failed to mark camera offline after websocket close')
      })
    })

    socket.on('error', error => {
      fastify.log.warn({ err: error, slug: camera.slug }, 'Camera websocket error')
      markOffline().catch(markError => {
        fastify.log.warn({ err: markError, slug: camera.slug }, 'Failed to mark camera offline after websocket error')
      })
    })
  })
}

module.exports = cameraWebsocketRoutes