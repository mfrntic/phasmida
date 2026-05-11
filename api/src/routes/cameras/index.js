'use strict'

const { ObjectId } = require('mongodb')
const { sendError } = require('../../utils/http-errors')
const { cameraStreamTokenResponse } = require('../../schemas/camera')

const MJPEG_BOUNDARY = 'phasmidaframe'

async function cameraRoutes (fastify) {
  const cameras = () => fastify.mongo.db.collection('cameras')
  const devices = () => fastify.mongo.db.collection('devices')

  function normalizeCameraMac (value) {
    if (typeof value !== 'string') return null
    const normalized = value.replace(/[^a-fA-F0-9]/g, '').toLowerCase()
    return normalized.length === 12 ? normalized : null
  }

  async function getAccessibleLinkedCameraOrReply (rawCameraId, authUser, reply) {
    if (!ObjectId.isValid(rawCameraId)) {
      sendError(reply, 400, 'INVALID_CAMERA_ID', 'Invalid camera id')
      return null
    }

    const camera = await cameras().findOne({ _id: new ObjectId(rawCameraId) })
    if (!camera) {
      sendError(reply, 404, 'CAMERA_NOT_FOUND', 'Camera not found')
      return null
    }

    if (!camera.linkedDeviceId) {
      sendError(reply, 403, 'UNAUTHORIZED', 'Camera is not linked to an accessible sensor')
      return null
    }

    const linkedDevice = await devices().findOne({ _id: camera.linkedDeviceId }, { projection: { owner_id: 1, status: 1 } })
    if (!linkedDevice) {
      sendError(reply, 403, 'UNAUTHORIZED', 'Camera is not linked to an accessible sensor')
      return null
    }

    const isAdmin = authUser?.role === 'admin'
    const isOwner = linkedDevice.owner_id && String(linkedDevice.owner_id) === String(authUser?._id)
    if (!isAdmin && (!isOwner || linkedDevice.status === 'revoked')) {
      sendError(reply, 403, 'UNAUTHORIZED', 'You are not authorized to access this camera stream')
      return null
    }

    return camera
  }

  // POST /cameras/claim — claim a camera by pairing code and MAC address
  fastify.post('/claim', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Cameras'],
      summary: 'Claim a camera using a pairing code and MAC address',
      description: 'Atomically assigns ownership of an unclaimed camera to the authenticated user. Requires the pairing code and the MAC address of the camera.',
      security: [{ bearerUserAuth: [] }],
      body: {
        type: 'object',
        required: ['pairingCode', 'mac'],
        additionalProperties: false,
        properties: {
          pairingCode: { type: 'string', minLength: 8, maxLength: 8, pattern: '^[A-Z2-9]{8}$', example: 'AB3DEFGH', description: '8-character uppercase alphanumeric pairing code.' },
          mac: { type: 'string', minLength: 1, maxLength: 32, example: 'AA:BB:CC:DD:EE:FF', description: 'MAC address of the camera (any format).' }
        }
      },
      response: {
        200: {
          description: 'Camera successfully claimed.',
          type: 'object',
          properties: {
            id: { type: 'string' },
            slug: { type: 'string' },
            mac: { type: 'string' },
            name: { type: 'string' },
            status: { type: 'string' },
            claimedAt: { type: 'string', format: 'date-time' }
          }
        }
      }
    }
  }, async (request, reply) => {
    const { pairingCode, mac } = request.body
    const now = new Date()
    const ownerId = request.authUser._id

    const macNormalized = normalizeCameraMac(mac)
    if (!macNormalized) {
      return sendError(reply, 422, 'INVALID_MAC', 'Invalid MAC address format')
    }

    // Slug is the normalized MAC address (same principle as CoreS3)
    const slug = macNormalized

    // Check if MAC is already claimed by another camera
    const existingWithMac = await cameras().findOne({ mac: macNormalized }, { projection: { _id: 1 } })
    if (existingWithMac) {
      return sendError(reply, 409, 'MAC_ALREADY_REGISTERED', 'Camera with this MAC address is already registered')
    }

    // Atomic claim: only succeeds if camera is unclaimed with matching pairing code
    const claimed = await cameras().findOneAndUpdate(
      { pairingCode, ownerId: null, status: 'unclaimed' },
      { $set: { mac: macNormalized, slug, ownerId, status: 'offline', claimedAt: now, updatedAt: now } },
      { returnDocument: 'after' }
    )

    if (claimed) {
      return {
        id: String(claimed._id),
        slug: claimed.slug,
        mac: claimed.mac,
        name: claimed.name,
        status: claimed.status,
        claimedAt: now
      }
    }

    // Determine why the claim failed
    const existing = await cameras().findOne({ pairingCode })
    if (!existing) {
      return sendError(reply, 404, 'PAIRING_CODE_NOT_FOUND', 'Pairing code not found')
    }

    // Idempotent claim for the same account
    if (existing.ownerId && existing.ownerId.toString() === ownerId.toString()) {
      let owned = existing
      if (!owned.claimedAt) {
        const refreshed = await cameras().findOneAndUpdate(
          { _id: existing._id, ownerId },
          { $set: { claimedAt: now } },
          { returnDocument: 'after' }
        )
        if (refreshed) owned = refreshed
      }

      return {
        id: String(owned._id),
        slug: owned.slug,
        mac: owned.mac,
        name: owned.name,
        status: owned.status,
        claimedAt: owned.claimedAt ?? now
      }
    }

    if (existing.ownerId) {
      return sendError(reply, 409, 'CAMERA_ALREADY_CLAIMED', 'Camera is claimed by another account')
    }

    if (existing.status !== 'unclaimed') {
      return sendError(reply, 400, 'CAMERA_ALREADY_CLAIMED', 'Camera is already claimed and cannot be claimed again')
    }

    return sendError(reply, 409, 'CAMERA_ALREADY_CLAIMED', 'Camera is already claimed')
  })

  fastify.post('/:id/stream-token', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Cameras'],
      summary: 'Issue a short-lived stream token for a linked camera',
      description: 'Returns a temporary token used by MJPEG and snapshot endpoints because img requests cannot send bearer headers.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the camera.' }
        }
      },
      response: {
        200: cameraStreamTokenResponse
      }
    }
  }, async (request, reply) => {
    const camera = await getAccessibleLinkedCameraOrReply(request.params.id, request.authUser, reply)
    if (!camera) return

    if (fastify.cameraRegistry.getCameraStatus(camera._id) !== 'online') {
      return sendError(reply, 503, 'CAMERA_OFFLINE', 'Camera is currently offline')
    }

    return fastify.cameraRegistry.issueStreamToken({
      cameraId: camera._id,
      userId: request.authUser._id
    })
  })

  fastify.get('/stream/:token', {
    schema: {
      tags: ['Cameras'],
      summary: 'Open MJPEG stream using a short-lived stream token',
      params: {
        type: 'object',
        required: ['token'],
        properties: {
          token: { type: 'string' }
        }
      }
    }
  }, async (request, reply) => {
    const resolved = fastify.cameraRegistry.resolveStreamToken(request.params.token)
    if (!resolved.ok) {
      return sendError(reply, 401, resolved.code, resolved.message)
    }

    const { token } = resolved
    if (fastify.cameraRegistry.getCameraStatus(token.cameraId) !== 'online') {
      return sendError(reply, 503, 'CAMERA_OFFLINE', 'Camera is currently offline')
    }

    reply.hijack()
    reply.raw.writeHead(200, {
      'Content-Type': `multipart/x-mixed-replace; boundary=${MJPEG_BOUNDARY}`,
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      Pragma: 'no-cache',
      Connection: 'close'
    })

    let lastFrameAt = 0

    const closeStream = () => {
      clearInterval(interval)
      if (!reply.raw.writableEnded) {
        reply.raw.end()
      }
    }

    const interval = setInterval(() => {
      const currentToken = fastify.cameraRegistry.resolveStreamToken(request.params.token)
      if (!currentToken.ok) {
        closeStream()
        return
      }

      const state = fastify.cameraRegistry.getCameraState(token.cameraId)
      if (!state || state.status !== 'online') {
        closeStream()
        return
      }

      const frameAt = state.frameAt instanceof Date ? state.frameAt.getTime() : 0
      if (!state.frame || frameAt <= lastFrameAt) return

      lastFrameAt = frameAt
      reply.raw.write(`--${MJPEG_BOUNDARY}\r\n`)
      reply.raw.write(`Content-Type: image/jpeg\r\nContent-Length: ${state.frame.length}\r\n\r\n`)
      reply.raw.write(state.frame)
      reply.raw.write('\r\n')
    }, Math.max(50, Number(fastify.config.CAMERA_STREAM_FRAME_POLL_MS || 150)))

    request.raw.on('close', closeStream)
    reply.raw.on('close', closeStream)
  })

  fastify.get('/snapshot/:token', {
    schema: {
      tags: ['Cameras'],
      summary: 'Get latest camera snapshot using a short-lived stream token',
      params: {
        type: 'object',
        required: ['token'],
        properties: {
          token: { type: 'string' }
        }
      }
    }
  }, async (request, reply) => {
    const resolved = fastify.cameraRegistry.resolveStreamToken(request.params.token)
    if (!resolved.ok) {
      return sendError(reply, 401, resolved.code, resolved.message)
    }

    const state = fastify.cameraRegistry.getCameraState(resolved.token.cameraId)
    if (!state || !state.frame) {
      return sendError(reply, 503, 'NO_FRAME', 'No frame is available for this camera')
    }

    reply.type('image/jpeg')
    return reply.send(state.frame)
  })
}

module.exports = cameraRoutes