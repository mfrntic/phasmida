'use strict'

const { ObjectId } = require('mongodb')
const portalUpdates = require('../services/portal-updates')

/**
 * Portal WebSocket Routes
 * Real-time bidirectional connection for portal UI updates
 * 
 * Authentication: JWT passed as query parameter
 * Connection: GET /ws/portal?token=<jwt>
 * 
 * Server sends:
 * - alert_dismissed: Alert was dismissed by user
 * - alert_resolved: Alert was resolved by backend automation
 * - telemetry_update: New sensor readings for device
 * - care_log_added: New care log entry
 * - device_updated: Device state changed
 * - biosystem_updated: Biosystem state changed
 */
async function portalWebsocketRoutes (fastify) {
  const users = () => fastify.mongo.db.collection('users')

  fastify.get('/', { websocket: true }, async (socket, request) => {
    let userId = null
    let user = null

    try {
      // Extract JWT from query parameter
      const token = typeof request.query?.token === 'string' ? request.query.token.trim() : ''
      if (!token) {
        socket.close(4401, 'Missing token')
        return
      }

      // Decode and verify JWT
      try {
        const decoded = fastify.jwt.verify(token)
        const subject = decoded && decoded.sub
        if (!subject || !ObjectId.isValid(subject)) {
          socket.close(4401, 'Invalid token subject')
          return
        }

        // Fetch user from DB
        user = await users().findOne({
          _id: new ObjectId(subject)
        }, {
          projection: { _id: 1, email: 1, active: 1 }
        })

        if (!user) {
          socket.close(4401, 'User not found')
          return
        }

        if (user.active === false) {
          socket.close(4403, 'Account deactivated')
          return
        }

        userId = user._id.toString()
      } catch (err) {
        fastify.log.warn({ err }, 'JWT verification failed')
        socket.close(4401, 'Invalid token')
        return
      }

      // Subscribe user's connection
      portalUpdates.subscribe(userId, socket)
      fastify.log.debug({ userId, connections: portalUpdates.getConnectionCount(userId) }, 'Portal WS client connected')

      // Send initial readiness event so clients can verify WS message flow.
      try {
        socket.send(JSON.stringify({
          type: 'ws_ready',
          payload: { userId },
          timestamp: Date.now()
        }))
      } catch (err) {
        fastify.log.warn({ err, userId }, 'Failed to send ws_ready event')
      }

      // Handle incoming messages (currently unused, but reserved for future ACKs or subscriptions)
      socket.on('message', (message) => {
        try {
          const data = JSON.parse(message)
          // Future: handle client messages like subscription preferences, ACKs, etc.
          fastify.log.debug({ userId, type: data.type }, 'Received portal message')
        } catch (err) {
          fastify.log.warn({ err, userId }, 'Failed to parse portal message')
        }
      })

      // Handle ping/pong for keep-alive
      socket.on('ping', () => {
        try {
          socket.pong()
        } catch (err) {
          fastify.log.warn({ err }, 'Failed to send pong')
        }
      })

      // Clean up on disconnect
      socket.on('close', () => {
        portalUpdates.unsubscribe(userId, socket)
        fastify.log.debug({ userId, connections: portalUpdates.getConnectionCount(userId) }, 'Portal WS client disconnected')
      })

      socket.on('error', (err) => {
        fastify.log.warn({ err, userId }, 'Portal WS error')
        portalUpdates.unsubscribe(userId, socket)
      })
    } catch (err) {
      fastify.log.error({ err }, 'Portal WS route error')
      try {
        socket.close(1011, 'Internal error')
      } catch (e) {
        // Socket already closed
      }
    }
  })
}

module.exports = portalWebsocketRoutes
