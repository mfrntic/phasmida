'use strict'

/**
 * Single source of truth for device JSON schema field definitions.
 * Use these exports in route schemas to ensure consistency across
 * all device-related endpoints (user and admin).
 */

const deviceFields = {
  id: { type: 'string', description: 'MongoDB ObjectId.' },
  api_key: { type: 'string', description: 'Full device API key. Keep this secret.' },
  pairing_code: { type: 'string', description: '8-character code the end user enters to claim the device.' },
  device_type: { type: 'string', description: 'Hardware model identifier.' },
  key_type: { type: 'string', enum: ['bundled', 'purchased'], description: '`bundled` — shipped with hardware; `purchased` — sold separately.' },
  status: { type: 'string', enum: ['active', 'revoked'] },
  mac_address: { type: 'string', nullable: true },
  bound_at: { type: 'string', format: 'date-time', nullable: true },
  owner_id: { type: 'string', nullable: true },
  biosystem_id: { type: 'string', nullable: true, description: 'Assigned bioactive system id.' },
  claimed_at: { type: 'string', format: 'date-time', nullable: true },
  label: { type: 'string', nullable: true },
  notes: { type: 'string', nullable: true, description: 'Internal admin notes about the device.' },
  hide_inactive_units: { type: 'boolean', description: 'Whether inactive probe units should be hidden in UI.', default: true },
  capabilities: {
    type: 'object',
    nullable: true,
    properties: {
      lighting: {
        type: 'object',
        nullable: true,
        properties: {
          rgbStatus: { type: 'string', enum: ['unknown', 'pending_verification', 'enabled', 'disabled', 'error'] },
          verifiedAt: { type: 'string', format: 'date-time', nullable: true },
          verifiedBy: { type: 'string', nullable: true },
          verificationMethod: { type: 'string', nullable: true },
          lastAttemptAt: { type: 'string', format: 'date-time', nullable: true },
          lastSessionId: { type: 'string', nullable: true }
        }
      }
    }
  },
  created_at: { type: 'string', format: 'date-time' },
  last_seen_at: { type: 'string', format: 'date-time', nullable: true }
}

function pick (...keys) {
  const result = {}
  for (const k of keys) result[k] = deviceFields[k]
  return result
}

/**
 * POST /devices/claim — 200 response
 */
const deviceClaimResponse = {
  type: 'object',
  properties: pick('id', 'device_type', 'key_type', 'label', 'hide_inactive_units', 'claimed_at')
}

/**
 * GET /devices — user-facing list item
 */
const deviceListItem = {
  type: 'object',
  properties: pick('id', 'api_key', 'pairing_code', 'device_type', 'key_type', 'status', 'mac_address', 'bound_at', 'biosystem_id', 'label', 'notes', 'hide_inactive_units', 'capabilities', 'claimed_at', 'last_seen_at', 'created_at')
}

/**
 * GET /devices/:id — user-facing detail view
 */
const deviceDetailItem = {
  type: 'object',
  properties: {
    ...pick('id', 'api_key', 'pairing_code', 'device_type', 'key_type', 'status', 'mac_address', 'bound_at', 'biosystem_id', 'label', 'notes', 'hide_inactive_units', 'capabilities', 'claimed_at', 'last_seen_at', 'created_at'),
    linkedCamera: {
      type: 'object',
      nullable: true,
      properties: {
        id: { type: 'string', description: 'MongoDB ObjectId of the linked camera.' },
        name: { type: 'string', description: 'Human-readable camera name.' },
        status: { type: 'string', enum: ['offline', 'online'], description: 'Current camera connectivity status.' }
      }
    }
  }
}

/**
 * POST /admin/devices — 201 provision response
 */
const deviceProvisionResponse = {
  type: 'object',
  properties: pick('id', 'api_key', 'pairing_code', 'device_type', 'key_type', 'status', 'hide_inactive_units', 'created_at')
}

/**
 * GET /admin/devices and GET /admin/devices/:id — full admin view.
 * Includes owner_id and claimed_at in addition to the user-facing fields.
 */
const deviceAdminFullView = {
  type: 'object',
  properties: {
    ...pick('id', 'api_key', 'pairing_code', 'device_type', 'key_type', 'status', 'mac_address', 'bound_at', 'owner_id', 'biosystem_id', 'claimed_at', 'label', 'notes', 'hide_inactive_units', 'created_at', 'last_seen_at'),
    owner_email: { type: 'string', nullable: true, description: 'Email address of the current device owner.' }
  }
}

module.exports = {
  deviceClaimResponse,
  deviceListItem,
  deviceDetailItem,
  deviceProvisionResponse,
  deviceAdminFullView
}
