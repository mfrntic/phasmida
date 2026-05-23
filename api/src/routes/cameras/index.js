'use strict'

const { ObjectId } = require('mongodb')
const { sendError } = require('../../utils/http-errors')
const { cameraStreamTokenResponse } = require('../../schemas/device')

const MJPEG_BOUNDARY = 'phasmidaframe'
const CAMERA_STREAM_IDLE_TIMEOUT_MS = 8000

async function cameraRoutes (fastify) {
  const devices = () => fastify.mongo.db.collection('devices')

  async function getAccessibleCameraDeviceOrReply (rawDeviceId, authUser, reply) {
    if (!ObjectId.isValid(rawDeviceId)) {
      sendError(reply, 400, 'INVALID_CAMERA_ID', 'Invalid camera id')
      return null
    }

    const device = await devices().findOne(
      { _id: new ObjectId(rawDeviceId) },
      { projection: { owner_id: 1, status: 1, 'capabilities.camera': 1 } }
    )
    if (!device?.capabilities?.camera) {
      sendError(reply, 404, 'CAMERA_NOT_FOUND', 'Camera not found')
      return null
    }

    const isAdmin = authUser?.role === 'admin'
    const isOwner = device.owner_id && String(device.owner_id) === String(authUser?._id)
    if (!isAdmin && (!isOwner || device.status === 'revoked')) {
      sendError(reply, 403, 'UNAUTHORIZED', 'You are not authorized to access this camera stream')
      return null
    }

    return device
  }

  fastify.post('/:id/stream-token', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Cameras'],
      summary: 'Issue a short-lived stream token for a camera-capable device',
      description: 'Returns a temporary token used by MJPEG and snapshot endpoints because img requests cannot send bearer headers. Requires ownership or admin access to the device.',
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
    const device = await getAccessibleCameraDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    if (fastify.cameraRegistry.getCameraStatus(device._id) !== 'online') {
      return sendError(reply, 503, 'CAMERA_OFFLINE', 'Camera is currently offline')
    }

    return fastify.cameraRegistry.issueStreamToken({
      cameraId: device._id,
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
    const streamIdleTimeoutMs = Math.max(5000, Number(fastify.config.CAMERA_STREAM_IDLE_TIMEOUT_MS || CAMERA_STREAM_IDLE_TIMEOUT_MS))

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

      const nowMs = Date.now()
      const lastSeenMs = state.lastSeenAt instanceof Date ? state.lastSeenAt.getTime() : 0
      const frameAt = state.frameAt instanceof Date ? state.frameAt.getTime() : 0

      if ((lastSeenMs && nowMs - lastSeenMs > streamIdleTimeoutMs) || (frameAt && nowMs - frameAt > streamIdleTimeoutMs)) {
        closeStream()
        return
      }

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