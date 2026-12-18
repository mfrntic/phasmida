'use strict'

/**
 * Single source of truth for device JSON schema field definitions.
 * Use these exports in route schemas to ensure consistency across
 * all device-related endpoints (user and admin).
 */

const cameraCapabilityFields = {
  slug: { type: 'string', nullable: true, description: 'Stable public camera slug for streaming endpoints.' },
  name: { type: 'string', description: 'Human-readable camera name.' },
  mac: { type: 'string', nullable: true, description: 'Normalized camera MAC address (12 hex chars, no separators).' },
  status: { type: 'string', enum: ['unclaimed', 'offline', 'online'], description: 'Camera claim and connectivity status.' },
  pairing_code: { type: 'string', nullable: true, description: 'Short pairing code for device claim flow.' },
  api_key_id: { type: 'string', nullable: true, description: 'Reference to the camera API key.' },
  owner_id: { type: 'string', nullable: true, description: 'User who claimed the camera.' },
  claimed_at: { type: 'string', format: 'date-time', nullable: true, description: 'Timestamp when camera was claimed.' },
  created_at: { type: 'string', format: 'date-time', nullable: true, description: 'Timestamp when camera was provisioned.' },
  updated_at: { type: 'string', format: 'date-time', nullable: true, description: 'Timestamp of last camera metadata update.' }
}

const cameraQualityFields = {
  jpegQuality: { type: 'integer', minimum: 0, maximum: 63, nullable: true },
  frameSize: { type: 'integer', enum: [5, 8, 9, 10, 12, 13], nullable: true },
  frameDelay: { type: 'integer', minimum: 0, maximum: 2000, nullable: true },
  sharpness: { type: 'integer', minimum: -2, maximum: 2, nullable: true },
  denoise: { type: 'integer', minimum: 0, maximum: 8, nullable: true },
  lenc: { type: 'integer', enum: [0, 1], nullable: true },
  rawGma: { type: 'integer', enum: [0, 1], nullable: true },
  aec2: { type: 'integer', enum: [0, 1], nullable: true },
  wpc: { type: 'integer', enum: [0, 1], nullable: true },
  bpc: { type: 'integer', enum: [0, 1], nullable: true },
  gainCeiling: { type: 'integer', minimum: 0, maximum: 6, nullable: true },
  requestedAt: { type: 'string', format: 'date-time', nullable: true },
  appliedAt: { type: 'string', format: 'date-time', nullable: true }
}

const cameraOrientationFields = {
  rotation: { type: 'integer', enum: [0, 180], nullable: true },
  vflip: { type: 'integer', enum: [0, 1], nullable: true },
  hmirror: { type: 'integer', enum: [0, 1], nullable: true },
  appliedAt: { type: 'string', format: 'date-time', nullable: true }
}

const heaterCapabilityFields = {
  supported: { type: 'boolean' },
  mode: { type: 'string', enum: ['off', 'on', 'auto'] },
  onBelowC: { type: 'number', nullable: true },
  offAboveC: { type: 'number', nullable: true },
  relayOn: { type: 'boolean', nullable: true },
  reason: {
    type: 'string',
    nullable: true,
    enum: ['manual', 'below-threshold', 'above-threshold', 'in-band', 'no-sensor', 'hard-max', 'not-evaluated', null]
  },
  temperatureC: { type: 'number', nullable: true },
  reportedAt: { type: 'string', format: 'date-time', nullable: true },
  configuredAt: { type: 'string', format: 'date-time', nullable: true }
}

const accessoryPortCapabilityFields = {
  pin: { type: 'integer', nullable: true },
  use: { type: 'string', enum: ['none', 'rgb', 'relay'] },
  reportedAt: { type: 'string', format: 'date-time', nullable: true },
  updatedAt: { type: 'string', format: 'date-time', nullable: true }
}

const deviceFields = {
  id: { type: 'string', description: 'MongoDB ObjectId.' },
  api_key: { type: 'string', description: 'Full device API key. Keep this secret.' },
  pairing_code: { type: 'string', description: '8-character code the end user enters to claim the device.' },
  device_type: { type: 'string', description: 'Hardware model identifier.' },
  key_type: { type: 'string', enum: ['bundled', 'purchased'], description: '`bundled` — shipped with hardware; `purchased` — sold separately.' },
  status: { type: 'string', enum: ['active', 'revoked'] },
  mac_address: { type: 'string', nullable: true },
  bound_at: { type: 'string', format: 'date-time', nullable: true },
  enrolled_at: { type: 'string', format: 'date-time', nullable: true, description: 'Last time the hardware exchanged its pairing code for the key (POST /devices/enroll).' },
  owner_id: { type: 'string', nullable: true },
  biosystem_id: { type: 'string', nullable: true, description: 'Assigned bioactive system id.' },
  claimed_at: { type: 'string', format: 'date-time', nullable: true },
  label: { type: 'string', nullable: true },
  notes: { type: 'string', nullable: true, description: 'Internal admin notes about the device.' },
  hide_inactive_units: { type: 'boolean', description: 'Whether inactive probe units should be hidden in UI.', default: true },
  hardware_type: { type: 'string', nullable: true, enum: ['atoms3_lite', 'core_s3', null], description: 'Hardware model reported by firmware in its status (`deviceType`). Null until reported.' },
  firmware: {
    type: 'object',
    nullable: true,
    description: 'Firmware the device last reported in an online status. `target` is the build target (PlatformIO env) that OTA releases are matched on; `atoms3_lite` and `atoms3_lite_portabc` share hardware but not images.',
    properties: {
      version: { type: 'string', nullable: true },
      target: { type: 'string', nullable: true },
      build: { type: 'string', nullable: true },
      reportedAt: { type: 'string', format: 'date-time', nullable: true }
    }
  },
  capabilities: {
    type: 'object',
    nullable: true,
    properties: {
      camera: {
        type: 'object',
        nullable: true,
        properties: {
          ...cameraCapabilityFields,
          orientation: {
            type: 'object',
            nullable: true,
            description: 'Latest applied camera orientation settings.',
            properties: cameraOrientationFields
          },
          quality: {
            type: 'object',
            nullable: true,
            description: 'Latest requested/applied camera quality and tuning values.',
            properties: cameraQualityFields
          }
        }
      },
      heater: {
        type: 'object',
        nullable: true,
        description: 'Heater thermostat. Runs on the device; `supported` is true when the device currently reports a relay. Live fields come from the latest status, config falls back to the last acknowledged set-heater.',
        properties: heaterCapabilityFields
      },
      accessoryPort: {
        type: 'object',
        nullable: true,
        description: 'Shared accessory port (CoreS3 Port C). Present only on devices that report it.',
        properties: accessoryPortCapabilityFields
      },
      lighting: {
        type: 'object',
        nullable: true,
        properties: {
          rgbStatus: { type: 'string', enum: ['unknown', 'pending_verification', 'enabled', 'disabled', 'error'] },
          brightnessMultiplier: { type: 'number', minimum: 0.1, maximum: 2, nullable: true },
          location: {
            type: 'object',
            nullable: true,
            description: 'Where sun events of this device\'s scenes are calculated.',
            properties: {
              lat: { type: 'number' },
              lon: { type: 'number' },
              label: { type: 'string', nullable: true }
            }
          },
          followSun: { type: 'boolean', description: 'Stretch fixed-time scenes to today\'s real daylight.' },
          clockMode: { type: 'string', enum: ['utc', 'local'], nullable: true },
          timezonePosix: { type: 'string', nullable: true },
          timezoneUpdatedAt: { type: 'string', format: 'date-time', nullable: true },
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
  last_seen_at: { type: 'string', format: 'date-time', nullable: true },
  online: { type: 'boolean', nullable: true, description: 'MQTT connection state from device_status (null when the device never reported a connection).' }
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
  properties: pick('id', 'api_key', 'pairing_code', 'device_type', 'key_type', 'status', 'mac_address', 'bound_at', 'enrolled_at', 'biosystem_id', 'label', 'notes', 'hide_inactive_units', 'hardware_type', 'firmware', 'capabilities', 'claimed_at', 'last_seen_at', 'online', 'created_at')
}

/**
 * GET /devices/:id — user-facing detail view
 */
const deviceDetailItem = {
  type: 'object',
  properties: {
    ...pick('id', 'api_key', 'pairing_code', 'device_type', 'key_type', 'status', 'mac_address', 'bound_at', 'enrolled_at', 'biosystem_id', 'label', 'notes', 'hide_inactive_units', 'hardware_type', 'firmware', 'capabilities', 'claimed_at', 'last_seen_at', 'online', 'created_at')
  }
}

/**
 * Admin camera list/detail response — matches serializeCamera() contract
 */
const cameraAdminResponse = {
  type: 'object',
  properties: {
    id: { type: 'string', description: 'MongoDB ObjectId of the device with camera capability.' },
    slug: { type: 'string', nullable: true, description: 'Stable public camera slug for streaming endpoints.' },
    name: { type: 'string', description: 'Human-readable camera name.' },
    mac: { type: 'string', nullable: true, description: 'Normalized camera MAC address.' },
    status: { type: 'string', enum: ['unclaimed', 'offline', 'online'], description: 'Camera claim and connectivity status.' },
    pairingCode: { type: 'string', nullable: true, description: 'Short pairing code used for claiming.' },
    ownerId: { type: 'string', nullable: true, description: 'User ID who claimed the camera.' },
    claimedAt: { type: 'string', format: 'date-time', nullable: true, description: 'Timestamp when camera was claimed.' },
    createdAt: { type: 'string', format: 'date-time', nullable: true, description: 'Timestamp when camera was provisioned.' },
    updatedAt: { type: 'string', format: 'date-time', nullable: true, description: 'Timestamp of last camera update.' }
  }
}

const cameraAdminListResponse = {
  type: 'object',
  properties: {
    data: {
      type: 'array',
      items: cameraAdminResponse
    },
    total: { type: 'integer', minimum: 0 },
    page: { type: 'integer', minimum: 1 },
    limit: { type: 'integer', minimum: 1 }
  }
}

/**
 * POST /cameras/stream-token — 200 response
 * Short-lived token for MJPEG and snapshot URL authentication
 */
const cameraStreamTokenResponse = {
  type: 'object',
  properties: {
    token: { type: 'string', description: 'Short-lived stream token used in MJPEG and snapshot URLs.' },
    expiresAt: { type: 'string', format: 'date-time', description: 'UTC expiry timestamp for the issued token.' }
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
    ...pick('id', 'api_key', 'pairing_code', 'device_type', 'key_type', 'status', 'mac_address', 'bound_at', 'owner_id', 'biosystem_id', 'claimed_at', 'label', 'notes', 'hide_inactive_units', 'created_at', 'last_seen_at', 'online'),
    owner_email: { type: 'string', nullable: true, description: 'Email address of the current device owner.' },
    fw_target: { type: 'string', nullable: true, description: 'Firmware target the device last reported (PlatformIO env, e.g. atoms3_lite_portabc); null before its first report.' },
    hardware_type: { type: 'string', nullable: true, description: 'Hardware type the device last reported (atoms3_lite, core_s3); older firmware reports it without a target.' }
  }
}

module.exports = {
  deviceClaimResponse,
  deviceListItem,
  deviceDetailItem,
  deviceProvisionResponse,
  deviceAdminFullView,
  cameraAdminResponse,
  cameraAdminListResponse,
  cameraStreamTokenResponse,
  cameraCapabilityFields,
  cameraOrientationFields
}
