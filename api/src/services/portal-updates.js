'use strict'

/**
 * PortalUpdates Service
 * Manages real-time WebSocket connections to portal clients and broadcasts updates.
 * 
 * Maintains a registry of active connections per user and provides methods
 * to notify clients of data changes (alerts, telemetry, care log, etc.)
 */
class PortalUpdates {
  constructor () {
    // Map<userId, Set<WebSocket>>
    this.subscribers = new Map()
  }

  /**
   * Register a WebSocket connection for a user
   * @param {string} userId - User ID (MongoDB ObjectId as string)
   * @param {WebSocket} socket - The WebSocket connection
   */
  subscribe (userId, socket) {
    if (!userId || !socket) return

    if (!this.subscribers.has(userId)) {
      this.subscribers.set(userId, new Set())
    }
    this.subscribers.get(userId).add(socket)
  }

  /**
   * Unregister a WebSocket connection for a user
   * @param {string} userId - User ID
   * @param {WebSocket} socket - The WebSocket connection
   */
  unsubscribe (userId, socket) {
    if (!userId) return

    const sockets = this.subscribers.get(userId)
    if (!sockets) return

    sockets.delete(socket)
    if (sockets.size === 0) {
      this.subscribers.delete(userId)
    }
  }

  /**
   * Send a message to all connections for a user
   * @param {string} userId - User ID
   * @param {object} message - Message payload { type, payload, timestamp }
   */
  send (userId, message) {
    if (!userId) return

    const sockets = this.subscribers.get(userId)
    if (!sockets || sockets.size === 0) return

    const payload = JSON.stringify(message)
    sockets.forEach(socket => {
      try {
        socket.send(payload)
      } catch (err) {
        // Socket may be closed; it will be cleaned up on close event
      }
    })
  }

  /**
   * Notify that an alert was dismissed
   * @param {string} userId - User ID who owns the alert
   * @param {string} alertId - Alert ID that was dismissed
   */
  notifyAlertDismissed (userId, alertId) {
    this.send(userId, {
      type: 'alert_dismissed',
      payload: { alertId },
      timestamp: Date.now()
    })
  }

  /**
   * Notify that a new alert was raised (bell + Alerts page update live).
   * @param {string} userId - User ID who owns the alert
   * @param {object} alert - Stored alert document
   */
  notifyAlertCreated (userId, alert) {
    if (!alert) return
    this.send(userId, {
      type: 'alert_created',
      payload: {
        alert: {
          ...alert,
          _id: alert._id ? String(alert._id) : null,
          userId: alert.userId ? String(alert.userId) : null,
          deviceId: alert.deviceId ? String(alert.deviceId) : null,
          biosystemId: alert.biosystemId ? String(alert.biosystemId) : null,
          ruleId: alert.ruleId ? String(alert.ruleId) : null
        }
      },
      timestamp: Date.now()
    })
  }

  /**
   * Notify that an alert was resolved by backend automation.
   * Supports either direct alertId or a typed resolution key (type + deviceId).
   * @param {string} userId - User ID who owns the alert
   * @param {string|null} alertId - Alert ID when known
   * @param {string|null} deviceId - Device ID for type-scoped resolution
   * @param {string|null} type - Alert type, e.g. device-offline
   */
  notifyAlertResolved (userId, { alertId = null, deviceId = null, type = null } = {}) {
    this.send(userId, {
      type: 'alert_resolved',
      payload: { alertId, deviceId, type },
      timestamp: Date.now()
    })
  }

  /**
   * Notify of new telemetry readings for a device.
   * Supports both legacy array payload and structured payload.
   * @param {string} userId - User ID who owns the device
   * @param {string} deviceId - Device ID
   * @param {Array|object} telemetryPayload - Telemetry payload
   */
  notifyTelemetryUpdate (userId, deviceId, telemetryPayload) {
    const payload = Array.isArray(telemetryPayload)
      ? { readings: telemetryPayload }
      : (telemetryPayload && typeof telemetryPayload === 'object' ? telemetryPayload : {})

    this.send(userId, {
      type: 'telemetry_update',
      payload: { deviceId, ...payload },
      timestamp: Date.now()
    })
  }

  /**
   * Notify of a new care log entry
   * @param {string} userId - User ID who owns the biosystem
   * @param {string} biosystemId - Biosystem ID
   * @param {object} entry - Care log entry object
   */
  notifyCareLogEntry (userId, biosystemId, entry) {
    this.send(userId, {
      type: 'care_log_added',
      payload: { biosystemId, entry },
      timestamp: Date.now()
    })
  }

  /**
   * Notify of device state change (online/offline, capability changed, etc.)
   * @param {string} userId - User ID who owns the device
   * @param {string} deviceId - Device ID
   * @param {object} deviceData - Updated device data
   */
  notifyDeviceUpdated (userId, deviceId, deviceData) {
    this.send(userId, {
      type: 'device_updated',
      payload: { deviceId, device: deviceData },
      timestamp: Date.now()
    })
  }

  /**
   * Notify of biosystem state change
   * @param {string} userId - User ID who owns the biosystem
   * @param {string} biosystemId - Biosystem ID
   * @param {object} biosystemData - Updated biosystem data
   */
  notifyBiosystemUpdated (userId, biosystemId, biosystemData) {
    this.send(userId, {
      type: 'biosystem_updated',
      payload: { biosystemId, biosystem: biosystemData },
      timestamp: Date.now()
    })
  }

  /**
   * Get number of active connections for a user (for monitoring/debugging)
   * @param {string} userId - User ID
   * @returns {number} Number of active WebSocket connections
   */
  getConnectionCount (userId) {
    const sockets = this.subscribers.get(userId)
    return sockets ? sockets.size : 0
  }

  /**
   * Get total number of active users (for monitoring/debugging)
   * @returns {number} Number of users with active connections
   */
  getTotalUsers () {
    return this.subscribers.size
  }

  /**
   * Get total number of active connections (for monitoring/debugging)
   * @returns {number} Total active WebSocket connections
   */
  getTotalConnections () {
    let count = 0
    this.subscribers.forEach(sockets => {
      count += sockets.size
    })
    return count
  }
}

// Singleton instance
const portalUpdates = new PortalUpdates()

module.exports = portalUpdates
