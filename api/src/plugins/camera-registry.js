'use strict'

const { randomUUID } = require('node:crypto')
const fp = require('fastify-plugin')

function normalizeId (value) {
  return String(value)
}

function cloneState (entry) {
  if (!entry) return null
  return {
    cameraId: entry.cameraId,
    status: entry.status,
    frame: entry.frame,
    frameAt: entry.frameAt,
    lastSeenAt: entry.lastSeenAt
  }
}

module.exports = fp(
  async function cameraRegistryPlugin (fastify) {
    const cameraStates = new Map()
    const streamTokens = new Map()
    const tokenTtlMs = Math.max(60000, Number(fastify.config.CAMERA_STREAM_TOKEN_TTL_MINUTES || 5) * 60000)
    const tokenCleanupMs = Math.max(1000, Number(fastify.config.CAMERA_STREAM_TOKEN_CLEANUP_MS || 60000))
    const connectionStaleMs = Math.max(5000, Number(fastify.config.CAMERA_CONNECTION_STALE_MS || 8000))
    const connectionSweepMs = Math.max(1000, Number(fastify.config.CAMERA_CONNECTION_SWEEP_MS || 2000))

    await fastify.mongo.db.collection('devices').updateMany(
      { 'capabilities.camera.status': 'online' },
      { $set: { 'capabilities.camera.status': 'offline', 'capabilities.camera.updated_at': new Date() } }
    )

    function getOrCreateEntry (cameraId) {
      const key = normalizeId(cameraId)
      let entry = cameraStates.get(key)
      if (!entry) {
        entry = {
          cameraId: key,
          status: 'offline',
          frame: null,
          frameAt: null,
          lastSeenAt: null,
          ws: null,
          staleCloseRequestedAt: null
        }
        cameraStates.set(key, entry)
      }
      return entry
    }

    function registerConnection (cameraId, ws) {
      const entry = getOrCreateEntry(cameraId)
      const previous = entry.ws
      entry.ws = ws
      entry.status = 'online'
      entry.lastSeenAt = new Date()
      entry.staleCloseRequestedAt = null

      if (previous && previous !== ws) {
        try {
          previous.close(4000, 'Superseded by a newer camera connection')
        } catch {}
      }

      return cloneState(entry)
    }

    function touchConnection (cameraId) {
      const entry = getOrCreateEntry(cameraId)
      entry.status = 'online'
      entry.lastSeenAt = new Date()
      entry.staleCloseRequestedAt = null
      return cloneState(entry)
    }

    function storeFrame (cameraId, frame) {
      const entry = getOrCreateEntry(cameraId)
      const now = new Date()
      entry.frame = Buffer.from(frame)
      entry.frameAt = now
      entry.lastSeenAt = now
      entry.status = 'online'
      entry.staleCloseRequestedAt = null
      return cloneState(entry)
    }

    function disconnectCamera (cameraId, ws) {
      const key = normalizeId(cameraId)
      const entry = cameraStates.get(key)
      if (!entry) return false
      if (ws && entry.ws && entry.ws !== ws) return false

      entry.ws = null
      entry.status = 'offline'
      entry.staleCloseRequestedAt = null
      return true
    }

    function getCameraState (cameraId) {
      return cloneState(cameraStates.get(normalizeId(cameraId)) || null)
    }

    function getCameraStatus (cameraId) {
      return getCameraState(cameraId)?.status || 'offline'
    }

    function issueStreamToken ({ cameraId, userId }) {
      const now = Date.now()
      const token = randomUUID()
      const expiresAt = new Date(now + tokenTtlMs)
      const record = {
        token,
        cameraId: normalizeId(cameraId),
        userId: normalizeId(userId),
        createdAt: new Date(now),
        expiresAt
      }
      streamTokens.set(token, record)
      return { token, expiresAt }
    }

    function resolveStreamToken (token) {
      if (typeof token !== 'string' || token.trim().length === 0) {
        return { ok: false, code: 'INVALID_TOKEN', message: 'Stream token is invalid' }
      }

      const record = streamTokens.get(token)
      if (!record) {
        return { ok: false, code: 'INVALID_TOKEN', message: 'Stream token is invalid' }
      }

      if (record.expiresAt.getTime() <= Date.now()) {
        streamTokens.delete(token)
        return { ok: false, code: 'TOKEN_EXPIRED', message: 'Stream token has expired' }
      }

      return { ok: true, token: record }
    }

    function cleanupExpiredTokens () {
      const now = Date.now()
      for (const [token, record] of streamTokens.entries()) {
        if (record.expiresAt.getTime() <= now) {
          streamTokens.delete(token)
        }
      }
    }

    function disconnectStaleConnections () {
      const nowMs = Date.now()
      for (const entry of cameraStates.values()) {
        if (!entry.ws) continue

        const lastSeenMs = entry.lastSeenAt instanceof Date ? entry.lastSeenAt.getTime() : 0
        if (!lastSeenMs || nowMs - lastSeenMs < connectionStaleMs) continue

        // Avoid repeatedly terminating the same stale socket every sweep tick.
        if (entry.staleCloseRequestedAt && (nowMs - entry.staleCloseRequestedAt.getTime()) < connectionSweepMs * 2) {
          continue
        }

        entry.staleCloseRequestedAt = new Date(nowMs)
        try {
          if (typeof entry.ws.terminate === 'function') {
            entry.ws.terminate()
          } else {
            entry.ws.close(4001, 'Camera heartbeat timeout')
          }
        } catch {}
      }
    }

    const tokenCleanupTimer = setInterval(cleanupExpiredTokens, tokenCleanupMs)
    if (typeof tokenCleanupTimer.unref === 'function') tokenCleanupTimer.unref()

    const staleConnectionTimer = setInterval(disconnectStaleConnections, connectionSweepMs)
    if (typeof staleConnectionTimer.unref === 'function') staleConnectionTimer.unref()

    fastify.decorate('cameraRegistry', {
      registerConnection,
      touchConnection,
      storeFrame,
      disconnectCamera,
      getCameraState,
      getCameraStatus,
      issueStreamToken,
      resolveStreamToken,
      cleanupExpiredTokens
    })

    fastify.addHook('onClose', async () => {
      clearInterval(tokenCleanupTimer)
      clearInterval(staleConnectionTimer)
      for (const entry of cameraStates.values()) {
        if (entry.ws) {
          try {
            entry.ws.close()
          } catch {}
        }
      }
      cameraStates.clear()
      streamTokens.clear()
    })
  },
  {
    name: 'phasmida-camera-registry',
    dependencies: ['phasmida-env', 'phasmida-mongodb']
  }
)