'use strict'

const { randomBytes, randomUUID } = require('node:crypto')
const { ObjectId } = require('mongodb')
const { sendError } = require('../../utils/http-errors')
const { deviceClaimResponse, deviceListItem, deviceDetailItem } = require('../../schemas/device')
const portalUpdates = require('../../services/portal-updates')
const { getSolarMinutes } = require('../../services/scenes/solar')
const {
  HEATER_MODES,
  HEATER_MIN_C,
  HEATER_MAX_C,
  ACCESSORY_PORT_USES,
  validateHeaterParams,
  sanitizeHeaterState,
  sanitizeAccessoryPort
} = require('../../services/heater')

const RGB_COMMAND_TTL_MS = 30000
const RGB_CONFIRM_WINDOW_MS = 60000
const RGB_PATTERN_DURATION_MS = 5000
const RGB_SESSION_GRACE_MS = RGB_COMMAND_TTL_MS + 60000
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/
const LIGHTING_BRIGHTNESS_MULTIPLIER_MIN = 0.1
const LIGHTING_BRIGHTNESS_MULTIPLIER_MAX = 2
const LIGHTING_BRIGHTNESS_MULTIPLIER_DEFAULT = 1
const POSIX_TIMEZONE_MAX_LENGTH = 64
const PRINTABLE_ASCII_RE = /^[\x20-\x7E]+$/

function normalizeBrightnessMultiplier (value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return LIGHTING_BRIGHTNESS_MULTIPLIER_DEFAULT
  }
  if (value < LIGHTING_BRIGHTNESS_MULTIPLIER_MIN || value > LIGHTING_BRIGHTNESS_MULTIPLIER_MAX) {
    return LIGHTING_BRIGHTNESS_MULTIPLIER_DEFAULT
  }
  return Math.round(value * 100) / 100
}

function normalizeMacToSlug (macAddress) {
  if (typeof macAddress !== 'string') return null
  const normalized = macAddress.replace(/[^a-fA-F0-9]/g, '').toLowerCase()
  return normalized.length === 12 ? normalized : null
}

const LOCATION_LABEL_MAX_LENGTH = 80
const SUN_TODAY_SCHEMA = {
  type: 'object',
  nullable: true,
  properties: {
    date: { type: 'string' },
    timezone: { type: 'string' },
    dawn: { type: 'string', nullable: true },
    sunrise: { type: 'string', nullable: true },
    sunset: { type: 'string', nullable: true },
    dusk: { type: 'string', nullable: true }
  }
}

function userTimezone (user) {
  return typeof user?.timezone === 'string' && user.timezone.trim().length > 0 ? user.timezone.trim() : 'Europe/Zagreb'
}

/** Device location for sun-following scenes: { lat, lon, label } or null. */
function normalizeDeviceLocation (location) {
  if (!location || typeof location !== 'object') return null
  const lat = Number(location.lat)
  const lon = Number(location.lon)
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) return null
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) return null
  const label = typeof location.label === 'string' && location.label.trim().length > 0
    ? location.label.trim().slice(0, LOCATION_LABEL_MAX_LENGTH)
    : null
  return { lat: Math.round(lat * 10000) / 10000, lon: Math.round(lon * 10000) / 10000, label }
}

/** Today's sun times (HH:mm, local to `timezone`) at a location, for settings UI feedback. */
function sunTodayAt (location, timezone) {
  if (!location) return null
  try {
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
    const minutes = getSolarMinutes(date, location.lat, location.lon, timezone)
    const fmt = (m) => (m == null ? null : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)
    return { date, timezone, dawn: fmt(minutes.dawn), sunrise: fmt(minutes.sunrise), sunset: fmt(minutes.sunset), dusk: fmt(minutes.dusk) }
  } catch {
    return null
  }
}

function normalizeLightingCapabilities (lighting) {
  const timezonePosix = typeof lighting?.timezonePosix === 'string' && lighting.timezonePosix.trim().length > 0
    ? lighting.timezonePosix.trim()
    : null
  const requestedClockMode = lighting?.clockMode === 'local' ? 'local' : 'utc'

  return {
    rgbStatus: lighting?.rgbStatus || 'unknown',
    brightnessMultiplier: normalizeBrightnessMultiplier(lighting?.brightnessMultiplier),
    location: normalizeDeviceLocation(lighting?.location),
    followSun: lighting?.followSun === true,
    clockMode: timezonePosix ? requestedClockMode : 'utc',
    timezonePosix,
    timezoneUpdatedAt: lighting?.timezoneUpdatedAt ?? null,
    verifiedAt: lighting?.verifiedAt ?? null,
    verifiedBy: lighting?.verifiedBy ?? null,
    verificationMethod: lighting?.verificationMethod ?? null,
    lastAttemptAt: lighting?.lastAttemptAt ?? null,
    lastSessionId: lighting?.lastSessionId ?? null
  }
}

function normalizeCameraQualityCapability (device) {
  const quality = device?.capabilities?.camera?.quality || null
  if (!quality || typeof quality !== 'object') return null
  return quality
}

function normalizeCameraOrientationCapability (device) {
  const orientation = device?.capabilities?.camera?.orientation || null
  if (!orientation || typeof orientation !== 'object') {
    return {
      rotation: 180,
      vflip: 1,
      hmirror: 1,
      appliedAt: null
    }
  }

  const rotation = orientation.rotation === 0 || orientation.rotation === 180
    ? orientation.rotation
    : (orientation.vflip === 1 && orientation.hmirror === 1 ? 180 : 0)

  return {
    rotation,
    vflip: orientation.vflip === 1 ? 1 : 0,
    hmirror: orientation.hmirror === 1 ? 1 : 0,
    appliedAt: orientation.appliedAt ?? null
  }
}

function normalizeCameraStreamCapability (device) {
  const stream = device?.capabilities?.camera?.stream
  if (!stream || typeof stream !== 'object') {
    return {
      state: 'unknown',
      updated_at: null,
      source: null
    }
  }

  const allowedStates = new Set(['running', 'stopped', 'unknown', 'error'])
  const state = allowedStates.has(stream.state) ? stream.state : 'unknown'

  return {
    state,
    updated_at: stream.updated_at ?? null,
    source: stream.source ?? null
  }
}

function normalizeCameraCapability (device) {
  const camera = device?.capabilities?.camera
  const isCameraDevice = String(device?.device_type || '').toLowerCase() === 'camera'
  if ((!camera || typeof camera !== 'object') && !isCameraDevice) return null

  const source = camera && typeof camera === 'object' ? camera : {}

  const quality = normalizeCameraQualityCapability(device)
  const orientation = normalizeCameraOrientationCapability(device)
  const stream = normalizeCameraStreamCapability(device)
  return {
    slug: source.slug ?? null,
    name: source.name || device.label || 'Camera',
    mac: source.mac ?? normalizeMacToSlug(device.mac_address),
    status: source.status || 'offline',
    pairing_code: source.pairing_code ?? device.pairing_code ?? null,
    api_key_id: source.api_key_id ? String(source.api_key_id) : (device.api_key_id ? String(device.api_key_id) : null),
    owner_id: source.owner_id ? String(source.owner_id) : (device.owner_id ? String(device.owner_id) : null),
    claimed_at: source.claimed_at ?? device.claimed_at ?? null,
    created_at: source.created_at ?? device.created_at ?? null,
    updated_at: source.updated_at ?? device.last_seen_at ?? device.created_at ?? null,
    orientation,
    stream,
    ...(quality ? { quality } : {})
  }
}

function isRgbSessionExpired (lighting, nowMs = Date.now()) {
  if (lighting.rgbStatus !== 'pending_verification') return false
  if (!lighting.lastSessionId || !lighting.lastAttemptAt) return false

  const lastAttemptMs = new Date(lighting.lastAttemptAt).getTime()
  if (Number.isNaN(lastAttemptMs)) return false
  return nowMs > lastAttemptMs + RGB_SESSION_GRACE_MS
}

async function maybeExpireRgbVerificationSession (collection, device) {
  const lighting = normalizeLightingCapabilities(device?.capabilities?.lighting)
  if (!isRgbSessionExpired(lighting)) return device

  await collection.updateOne(
    { _id: device._id },
    {
      $set: {
        'capabilities.lighting.rgbStatus': 'unknown',
        'capabilities.lighting.lastSessionId': null
      }
    }
  )

  return {
    ...device,
    capabilities: {
      ...(device.capabilities || {}),
      lighting: {
        ...lighting,
        rgbStatus: 'unknown',
        lastSessionId: null
      }
    }
  }
}

function buildHeaterCapability (device, statusRow) {
  const reported = sanitizeHeaterState(statusRow?.heater)
  const config = device?.capabilities?.heater && typeof device.capabilities.heater === 'object'
    ? device.capabilities.heater
    : null
  if (!reported && !config) return null

  return {
    supported: Boolean(reported),
    mode: reported?.mode ?? config?.mode ?? 'off',
    onBelowC: reported?.onBelowC ?? config?.onBelowC ?? null,
    offAboveC: reported?.offAboveC ?? config?.offAboveC ?? null,
    relayOn: reported ? reported.relayOn : null,
    reason: reported?.reason ?? null,
    temperatureC: reported?.temperatureC ?? null,
    reportedAt: statusRow?.heater?.reported_at ?? null,
    configuredAt: config?.appliedAt ?? null
  }
}

function buildAccessoryPortCapability (device, statusRow) {
  const reported = sanitizeAccessoryPort(statusRow?.accessory_port)
  if (!reported) return null
  return {
    pin: reported.pin,
    use: reported.use,
    reportedAt: statusRow?.accessory_port?.reported_at ?? null,
    updatedAt: device?.capabilities?.accessoryPort?.updatedAt ?? null
  }
}

function buildHardwareCapabilities (device, statusRow) {
  const heater = buildHeaterCapability(device, statusRow)
  const accessoryPort = buildAccessoryPortCapability(device, statusRow)
  return {
    ...(heater ? { heater } : {}),
    ...(accessoryPort ? { accessoryPort } : {})
  }
}

/** Last firmware the device reported in an online status (spec-ota §3). */
function buildFirmwareInfo (statusRow) {
  if (!statusRow?.fw_version && !statusRow?.fw_target) return null
  return {
    version: statusRow.fw_version ?? null,
    target: statusRow.fw_target ?? null,
    build: statusRow.fw_build ?? null,
    reportedAt: statusRow.fw_reported_at ?? null
  }
}

function toListDeviceResponse (device, apiKey = null, online = null, statusRow = null) {
  const lighting = normalizeLightingCapabilities(device?.capabilities?.lighting)
  const camera = normalizeCameraCapability(device)
  return {
    id: device._id,
    api_key: apiKey,
    pairing_code: device.pairing_code,
    device_type: device.device_type,
    key_type: device.key_type,
    status: device.status,
    mac_address: device.mac_address,
    bound_at: device.bound_at,
    enrolled_at: device.enrolled_at ?? null,
    biosystem_id: device.biosystem_id ?? null,
    label: device.label,
    notes: device.notes,
    hide_inactive_units: device.hide_inactive_units ?? true,
    hardware_type: statusRow?.hardware_type ?? null,
    firmware: buildFirmwareInfo(statusRow),
    capabilities: {
      ...(camera ? { camera } : {}),
      ...buildHardwareCapabilities(device, statusRow),
      lighting: {
        rgbStatus: lighting.rgbStatus,
        brightnessMultiplier: lighting.brightnessMultiplier,
        location: lighting.location,
        followSun: lighting.followSun,
        clockMode: lighting.clockMode,
        timezonePosix: lighting.timezonePosix,
        timezoneUpdatedAt: lighting.timezoneUpdatedAt
      }
    },
    claimed_at: device.claimed_at,
    last_seen_at: device.last_seen_at,
    online,
    created_at: device.created_at
  }
}

function toDetailDeviceResponse (device, apiKey = null, online = null, statusRow = null) {
  const lighting = normalizeLightingCapabilities(device?.capabilities?.lighting)
  const camera = normalizeCameraCapability(device)
  return {
    ...toListDeviceResponse(device, apiKey, online, statusRow),
    capabilities: {
      ...(camera ? { camera } : {}),
      ...buildHardwareCapabilities(device, statusRow),
      lighting: {
        rgbStatus: lighting.rgbStatus,
        brightnessMultiplier: lighting.brightnessMultiplier,
        location: lighting.location,
        followSun: lighting.followSun,
        clockMode: lighting.clockMode,
        timezonePosix: lighting.timezonePosix,
        timezoneUpdatedAt: lighting.timezoneUpdatedAt,
        verifiedAt: lighting.verifiedAt,
        verifiedBy: lighting.verifiedBy ? String(lighting.verifiedBy) : null,
        verificationMethod: lighting.verificationMethod,
        lastAttemptAt: lighting.lastAttemptAt,
        lastSessionId: lighting.lastSessionId
      }
    }
  }
}

async function deviceRoutes (fastify) {
  const col = () => fastify.mongo.db.collection('devices')
  const apiKeys = () => fastify.mongo.db.collection('api_keys')
  const alertService = fastify.alertService

  async function getApiKeyByDeviceIdMap (deviceIds) {
    if (!deviceIds || deviceIds.length === 0) return new Map()
    const rows = await apiKeys().find(
      { bound_device_id: { $in: deviceIds } },
      { projection: { api_key: 1, bound_device_id: 1 } }
    ).toArray()
    return new Map(rows.map((row) => [String(row.bound_device_id), row.api_key || null]))
  }

  async function getStatusByDeviceIdMap (deviceIds) {
    if (!deviceIds || deviceIds.length === 0) return new Map()
    const rows = await fastify.mongo.db.collection('device_status').find(
      { device_id: { $in: deviceIds } },
      { projection: { device_id: 1, online: 1, heater: 1, accessory_port: 1, hardware_type: 1, fw_version: 1, fw_target: 1, fw_build: 1, fw_reported_at: 1 } }
    ).toArray()
    return new Map(rows.map((row) => [String(row.device_id), row]))
  }

  function broadcastDeviceUpdate (ownerId, deviceId, patch = {}) {
    if (!ownerId || !deviceId) return
    portalUpdates.notifyDeviceUpdated(String(ownerId), String(deviceId), {
      id: String(deviceId),
      ...patch
    })
  }

  async function syncClaimedDeviceApiKey ({ device, ownerId, now }) {
    if (!device || !device.api_key_id) {
      const err = new Error('Device is missing api_key_id link')
      err.code = 'DEVICE_API_KEY_MISSING_LINK'
      throw err
    }

    const ownerObjectId = ownerId instanceof ObjectId
      ? ownerId
      : (ObjectId.isValid(ownerId) ? new ObjectId(ownerId) : null)

    if (!ownerObjectId) {
      const err = new Error('Invalid owner id for claimed device API key sync')
      err.code = 'INVALID_OWNER_ID'
      throw err
    }

    const syncResult = await apiKeys().updateOne(
      { _id: new ObjectId(device.api_key_id) },
      {
        $set: {
          owner_user_id: ownerObjectId,
          bound_device_id: device._id
        }
      }
    )

    if ((syncResult.matchedCount + syncResult.upsertedCount) === 0) {
      const err = new Error('Claimed device API key sync did not match or upsert any document')
      err.code = 'DEVICE_API_KEY_SYNC_NOOP'
      throw err
    }

    const syncedDoc = await apiKeys().findOne(
      { _id: new ObjectId(device.api_key_id) },
      { projection: { _id: 1, owner_user_id: 1, bound_device_id: 1 } }
    )

    if (!syncedDoc) {
      const err = new Error('Claimed device API key document not found')
      err.code = 'DEVICE_API_KEY_SYNC_NOT_FOUND'
      throw err
    }
    const ownerMatches = syncedDoc?.owner_user_id && String(syncedDoc.owner_user_id) === String(ownerObjectId)
    const deviceMatches = syncedDoc?.bound_device_id && String(syncedDoc.bound_device_id) === String(device._id)

    if (!ownerMatches || !deviceMatches) {
      const err = new Error('Claimed device API key sync verification failed')
      err.code = 'DEVICE_API_KEY_SYNC_MISMATCH'
      throw err
    }
  }

  async function getAccessibleDeviceOrReply (rawId, authUser, reply) {
    if (!ObjectId.isValid(rawId)) {
      sendError(reply, 400, 'INVALID_DEVICE_ID', 'Invalid device id')
      return null
    }

    const _id = new ObjectId(rawId)
    const device = await col().findOne({ _id })
    if (!device) {
      sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found or not owned by you')
      return null
    }

    const isAdmin = authUser?.role === 'admin'
    const isOwner = device.owner_id && String(device.owner_id) === String(authUser?._id)
    if (!isAdmin && (!isOwner || device.status === 'revoked')) {
      sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found or not owned by you')
      return null
    }

    return device
  }

  // POST /devices/claim — claim a device by pairing_code
  fastify.post('/claim', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Claim a device using a pairing code',
      description: 'Atomically assigns ownership of an unclaimed, active device to the authenticated user. The pairing code is an 8-character alphanumeric string printed on the device or included in the packaging.',
      security: [{ bearerUserAuth: [] }],
      body: {
        type: 'object',
        required: ['pairing_code'],
        additionalProperties: false,
        properties: {
          pairing_code: { type: 'string', minLength: 8, maxLength: 8, pattern: '^[A-Z2-9]{8}$', example: 'AB3DEFGH', description: '8-character uppercase alphanumeric pairing code from the device.' }
        }
      },
      response: {
        200: {
          description: 'Device successfully claimed.',
          ...deviceClaimResponse
        }
      }
    }
  }, async (request, reply) => {
    const { pairing_code } = request.body
    const now = new Date()
    const owner_id = request.authUser._id

    // Atomic claim: only succeeds if device is active and unclaimed
    const claimed = await col().findOneAndUpdate(
      { pairing_code, owner_id: null, status: 'active' },
      { $set: { owner_id, claimed_at: now } },
      { returnDocument: 'after' }
    )

    if (claimed) {
      if (claimed?.capabilities?.camera) {
        await col().updateOne(
          { _id: claimed._id },
          {
            $set: {
              'capabilities.camera.owner_id': owner_id,
              'capabilities.camera.claimed_at': now,
              'capabilities.camera.status': 'offline',
              'capabilities.camera.updated_at': now
            }
          }
        )
      }
      try {
        await syncClaimedDeviceApiKey({ device: claimed, ownerId: owner_id, now })
      } catch (err) {
        request.log.error({ err, deviceId: claimed._id, ownerId: owner_id }, 'Failed to sync claimed device API key owner')
        return sendError(reply, 500, 'CLAIM_API_KEY_SYNC_FAILED', 'Failed to claim related API key')
      }
      broadcastDeviceUpdate(owner_id, claimed._id, {
        status: claimed.status,
        biosystem_id: claimed.biosystem_id ?? null,
        claimed_at: now
      })
      return {
        id: claimed._id,
        device_type: claimed.device_type,
        key_type: claimed.key_type,
        label: claimed.label,
        hide_inactive_units: claimed.hide_inactive_units ?? true,
        claimed_at: now
      }
    }

    // Determine why the claim failed
    const existing = await col().findOne({ pairing_code })
    if (!existing) {
      return sendError(reply, 404, 'PAIRING_CODE_NOT_FOUND', 'Pairing code not found')
    }
    if (existing.status !== 'active') {
      return sendError(reply, 400, 'DEVICE_REVOKED', 'Device is revoked and cannot be claimed')
    }

    // Idempotent claim for the same account to avoid false 409 responses.
    if (existing.owner_id && existing.owner_id.toString() === owner_id.toString()) {
      let owned = existing
      if (!owned.claimed_at) {
        const refreshed = await col().findOneAndUpdate(
          { _id: existing._id, owner_id },
          { $set: { claimed_at: now } },
          { returnDocument: 'after' }
        )
        if (refreshed) owned = refreshed
      }

      const ownedCamera = owned?.capabilities?.camera
      if (ownedCamera && (!ownedCamera.owner_id || ownedCamera.status === 'unclaimed')) {
        await col().updateOne(
          { _id: owned._id },
          {
            $set: {
              'capabilities.camera.owner_id': owner_id,
              'capabilities.camera.claimed_at': ownedCamera.claimed_at || now,
              'capabilities.camera.status': 'offline',
              'capabilities.camera.updated_at': now
            }
          }
        )
      }

      try {
        await syncClaimedDeviceApiKey({ device: owned, ownerId: owner_id, now })
      } catch (err) {
        request.log.error({ err, deviceId: owned._id, ownerId: owner_id }, 'Failed to sync claimed device API key owner')
        return sendError(reply, 500, 'CLAIM_API_KEY_SYNC_FAILED', 'Failed to claim related API key')
      }
      broadcastDeviceUpdate(owner_id, owned._id, {
        status: owned.status,
        biosystem_id: owned.biosystem_id ?? null,
        claimed_at: owned.claimed_at ?? now
      })

      return {
        id: owned._id,
        device_type: owned.device_type,
        key_type: owned.key_type,
        label: owned.label,
        hide_inactive_units: owned.hide_inactive_units ?? true,
        claimed_at: owned.claimed_at ?? now
      }
    }

    return sendError(reply, 409, 'DEVICE_ALREADY_CLAIMED', 'Device is already claimed by another account')
  })

  // GET /devices — list all devices owned by the authenticated user
  fastify.get('/', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'List your claimed devices',
      description: 'Returns all devices currently owned by the authenticated user, ordered by claim date descending. The full API key is included so the user can configure their device firmware.',
      security: [{ bearerUserAuth: [] }],
      querystring: {
        type: 'object',
        additionalProperties: false,
        properties: {
          rgb: { type: 'string', enum: ['enabled', 'pending_verification', 'unknown', 'disabled', 'error'], description: 'Filter devices by RGB capability status.' }
        }
      },
      response: {
        200: {
          description: 'List of claimed devices.',
          type: 'array',
          items: deviceListItem
        }
      }
    }
  }, async (request, reply) => {
    const owner_id = request.authUser._id

    const filter = { owner_id }
    if (request.query.rgb) {
      filter['capabilities.lighting.rgbStatus'] = request.query.rgb
    }

    const docs = await col().find(filter).sort({ claimed_at: -1 }).toArray()
    const deviceIds = docs.map((doc) => doc._id)
    const [keyMap, statusMap] = await Promise.all([
      getApiKeyByDeviceIdMap(deviceIds),
      getStatusByDeviceIdMap(deviceIds)
    ])

    const items = docs.map((doc) => {
      const statusRow = statusMap.get(String(doc._id)) || null
      return toListDeviceResponse(
        doc,
        keyMap.get(String(doc._id)) || null,
        statusRow ? statusRow.online === true : null,
        statusRow
      )
    })

    // rgb=enabled is used for scene targeting: a CoreS3 whose shared port is not
    // set to RGB would reject every set-light with rgb_not_supported.
    if (request.query.rgb === 'enabled') {
      return items.filter((item) => {
        const use = item.capabilities?.accessoryPort?.use
        return !use || use === 'rgb'
      })
    }
    return items
  })

  // GET /devices/:id — single device detail for owner/admin
  fastify.get('/:id', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Get single device details',
      description: 'Returns details for one owned device including RGB capability metadata.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the device.' }
        }
      },
      response: {
        200: {
          description: 'Owned device details.',
          ...deviceDetailItem
        }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    const normalizedDevice = await maybeExpireRgbVerificationSession(col(), device)
    const [keyMap, statusMap] = await Promise.all([
      getApiKeyByDeviceIdMap([normalizedDevice._id]),
      getStatusByDeviceIdMap([normalizedDevice._id])
    ])
    const deviceKey = String(normalizedDevice._id)
    const statusRow = statusMap.get(deviceKey) || null

    return toDetailDeviceResponse(
      normalizedDevice,
      keyMap.get(deviceKey) || null,
      statusRow ? statusRow.online === true : null,
      statusRow
    )
  })

  // GET /devices/:id/capabilities/lighting/settings — get lighting runtime settings for one device
  fastify.get('/:id/capabilities/lighting/settings', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Get lighting settings',
      description: 'Returns device-level lighting runtime settings: global brightness multiplier and the location sun-following scenes use (with today\'s sun times there, in the user\'s timezone).',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the device.' }
        }
      },
      response: {
        200: {
          type: 'object',
          properties: {
            deviceId: { type: 'string' },
            brightnessMultiplier: { type: 'number', minimum: LIGHTING_BRIGHTNESS_MULTIPLIER_MIN, maximum: LIGHTING_BRIGHTNESS_MULTIPLIER_MAX },
            location: {
              type: 'object',
              nullable: true,
              properties: {
                lat: { type: 'number' },
                lon: { type: 'number' },
                label: { type: 'string', nullable: true }
              }
            },
            sunToday: SUN_TODAY_SCHEMA,
            followSun: { type: 'boolean' },
            clockMode: { type: 'string' },
            timezonePosix: { type: 'string', nullable: true },
            timezoneUpdatedAt: { type: 'string', nullable: true },
            range: {
              type: 'object',
              properties: {
                min: { type: 'number' },
                max: { type: 'number' },
                default: { type: 'number' }
              }
            }
          }
        }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    const lighting = normalizeLightingCapabilities(device?.capabilities?.lighting)
    return {
      deviceId: device._id,
      brightnessMultiplier: lighting.brightnessMultiplier,
      location: lighting.location,
      sunToday: sunTodayAt(lighting.location, userTimezone(request.authUser)),
      followSun: lighting.followSun,
      clockMode: lighting.clockMode,
      timezonePosix: lighting.timezonePosix,
      timezoneUpdatedAt: lighting.timezoneUpdatedAt
        ? new Date(lighting.timezoneUpdatedAt).toISOString()
        : null,
      range: {
        min: LIGHTING_BRIGHTNESS_MULTIPLIER_MIN,
        max: LIGHTING_BRIGHTNESS_MULTIPLIER_MAX,
        default: LIGHTING_BRIGHTNESS_MULTIPLIER_DEFAULT
      }
    }
  })

  // PATCH /devices/:id/capabilities/lighting/settings — update lighting runtime settings for one device
  fastify.patch('/:id/capabilities/lighting/settings', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Update lighting settings',
      description: 'Updates device-level lighting settings: global brightness multiplier, location and/or followSun. `location` ({ lat, lon, label? }) is where sun events (sunrise, sunset, dawn, dusk) of this device\'s scenes are calculated; null clears it. `followSun` stretches fixed-time scenes proportionally to today\'s real daylight (a scene is treated as designed for the year\'s average day at the location).',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the device.' }
        }
      },
      body: {
        type: 'object',
        minProperties: 1,
        additionalProperties: false,
        properties: {
          brightnessMultiplier: {
            type: 'number',
            minimum: LIGHTING_BRIGHTNESS_MULTIPLIER_MIN,
            maximum: LIGHTING_BRIGHTNESS_MULTIPLIER_MAX
          },
          location: {
            type: 'object',
            nullable: true,
            required: ['lat', 'lon'],
            additionalProperties: false,
            properties: {
              lat: { type: 'number', minimum: -90, maximum: 90 },
              lon: { type: 'number', minimum: -180, maximum: 180 },
              label: { type: 'string', maxLength: LOCATION_LABEL_MAX_LENGTH, nullable: true }
            }
          },
          followSun: { type: 'boolean' }
        }
      },
      response: {
        200: {
          type: 'object',
          properties: {
            deviceId: { type: 'string' },
            brightnessMultiplier: { type: 'number', minimum: LIGHTING_BRIGHTNESS_MULTIPLIER_MIN, maximum: LIGHTING_BRIGHTNESS_MULTIPLIER_MAX },
            location: {
              type: 'object',
              nullable: true,
              properties: {
                lat: { type: 'number' },
                lon: { type: 'number' },
                label: { type: 'string', nullable: true }
              }
            },
            sunToday: SUN_TODAY_SCHEMA,
            followSun: { type: 'boolean' }
          }
        }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    const current = normalizeLightingCapabilities(device?.capabilities?.lighting)
    const $set = {}
    const changes = {}

    if (request.body.brightnessMultiplier !== undefined) {
      changes.brightnessMultiplier = normalizeBrightnessMultiplier(request.body.brightnessMultiplier)
      $set['capabilities.lighting.brightnessMultiplier'] = changes.brightnessMultiplier
    }
    if (request.body.location !== undefined) {
      changes.location = normalizeDeviceLocation(request.body.location)
      $set['capabilities.lighting.location'] = changes.location
    }
    if (request.body.followSun !== undefined) {
      changes.followSun = request.body.followSun === true
      $set['capabilities.lighting.followSun'] = changes.followSun
    }

    await col().updateOne({ _id: device._id }, { $set })

    broadcastDeviceUpdate(device.owner_id, device._id, {
      capabilities: {
        lighting: changes
      }
    })

    if (fastify.sceneWorker && typeof fastify.sceneWorker.trigger === 'function') {
      await fastify.sceneWorker.trigger()
    }

    const location = changes.location !== undefined ? changes.location : current.location
    return {
      deviceId: device._id,
      brightnessMultiplier: changes.brightnessMultiplier ?? current.brightnessMultiplier,
      location,
      sunToday: sunTodayAt(location, userTimezone(request.authUser)),
      followSun: changes.followSun ?? current.followSun
    }
  })

  // POST /devices/:id/capabilities/rgb/verify — start soft hotplug verification
  fastify.post('/:id/capabilities/rgb/verify', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Start RGB verification',
      description: 'Starts a soft-hotplug verification session for RGB capability on an owned device.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the device.' }
        }
      },
      response: {
        201: {
          description: 'Verification session started.',
          type: 'object',
          properties: {
            sessionId: { type: 'string' },
            expiresAt: { type: 'string', format: 'date-time' },
            confirmWindowMs: { type: 'integer' }
          }
        }
      }
    }
  }, async (request, reply) => {
    const rawDevice = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!rawDevice) return

    const device = await maybeExpireRgbVerificationSession(col(), rawDevice)
    const lighting = normalizeLightingCapabilities(device?.capabilities?.lighting)
    if (lighting.rgbStatus === 'pending_verification' && lighting.lastSessionId) {
      return sendError(reply, 409, 'ACTIVE_VERIFICATION', 'A verification session is already active for this device')
    }

    const statusDoc = await fastify.mongo.db.collection('device_status').findOne(
      { device_id: device._id },
      { projection: { online: 1 } }
    )
    const persistedStreamState = device?.capabilities?.camera?.stream?.state || 'unknown'
    const allowOfflineStart = persistedStreamState === 'stopped'
    if (!statusDoc?.online && !allowOfflineStart) {
      return sendError(reply, 503, 'DEVICE_OFFLINE', 'Device is currently offline and cannot accept commands')
    }

    const slug = normalizeMacToSlug(device.mac_address)
    if (!slug) {
      return sendError(reply, 503, 'DEVICE_OFFLINE', 'Device is currently offline and cannot accept commands')
    }

    const cmdId = randomUUID()
    const sessionId = `rgbv_${randomBytes(8).toString('hex')}`
    const now = new Date()
    const expiresAt = new Date(now.getTime() + RGB_SESSION_GRACE_MS)

    await col().updateOne(
      { _id: device._id },
      {
        $set: {
          'capabilities.lighting.rgbStatus': 'pending_verification',
          'capabilities.lighting.lastAttemptAt': now,
          'capabilities.lighting.lastSessionId': sessionId
        }
      }
    )

    broadcastDeviceUpdate(device.owner_id, device._id, {
      capabilities: {
        lighting: {
          rgbStatus: 'pending_verification'
        }
      }
    })

    await fastify.mongo.db.collection('command_log').updateOne(
      { cmdId },
      {
        $set: {
          device_id: device._id,
          cmdId,
          command_type: 'start-rgb-verification',
          verification_session_id: sessionId,
          status: 'sent',
          issued_at: now,
          expires_at: new Date(now.getTime() + RGB_COMMAND_TTL_MS)
        }
      },
      { upsert: true }
    )

    const topic = `phasmida/${slug}/cmd`
    const command = {
      cmdId,
      type: 'start-rgb-verification',
      issuedAt: now.getTime(),
      ttlMs: RGB_COMMAND_TTL_MS,
      params: {
        sessionId,
        pattern: 'discovery_rgb',
        durationMs: RGB_PATTERN_DURATION_MS,
        confirmWindowMs: RGB_CONFIRM_WINDOW_MS
      }
    }

    try {
      fastify.mqttClient.publish(topic, JSON.stringify(command), { qos: 1, retain: false })
    } catch (err) {
      fastify.log.error({ err, device_id: device._id, cmdId }, 'Failed to publish rgb verification command')
      return sendError(reply, 503, 'COMMAND_DISPATCH_FAILED', 'Failed to dispatch verification command')
    }

    reply.code(201)
    return {
      sessionId,
      expiresAt,
      confirmWindowMs: RGB_CONFIRM_WINDOW_MS
    }
  })

  // POST /devices/:id/capabilities/rgb/cancel — cancel active verification session
  fastify.post('/:id/capabilities/rgb/cancel', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Cancel RGB verification',
      description: 'Cancels active RGB verification state for an owned device.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the device.' }
        }
      },
      response: {
        204: { description: 'Verification state cleared. No content returned.' }
      }
    }
  }, async (request, reply) => {
    const rawDevice = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!rawDevice) return

    const device = await maybeExpireRgbVerificationSession(col(), rawDevice)
    const lighting = normalizeLightingCapabilities(device?.capabilities?.lighting)
    if (lighting.rgbStatus !== 'pending_verification' || !lighting.lastSessionId) {
      return reply.code(204).send()
    }

    await col().updateOne(
      { _id: device._id },
      {
        $set: {
          'capabilities.lighting.rgbStatus': 'unknown',
          'capabilities.lighting.lastSessionId': null
        }
      }
    )

    broadcastDeviceUpdate(device.owner_id, device._id, {
      capabilities: {
        lighting: {
          rgbStatus: 'unknown'
        }
      }
    })

    reply.code(204).send()
  })

  // POST /devices/:id/commands/set-led — control bottom WS2812 strip (on/off + color)
  fastify.post('/:id/commands/set-led', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Control bottom LED strip',
      description: 'Dispatches a set-led command to an owned device for bottom strip on/off and color control.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the device.' }
        }
      },
      body: {
        type: 'object',
        required: ['active', 'color'],
        additionalProperties: false,
        properties: {
          active: { type: 'boolean', description: 'Whether bottom strip should be on (solid) or off.' },
          color: {
            type: 'string',
            pattern: '^#[0-9a-fA-F]{6}$',
            description: 'Target color in hex format (#RRGGBB).'
          }
        }
      },
      response: {
        202: {
          type: 'object',
          properties: {
            deviceId: { type: 'string' },
            cmdId: { type: 'string' },
            status: { type: 'string' },
            params: {
              type: 'object',
              properties: {
                mode: { type: 'string' },
                color: { type: 'string' },
                durationMs: { type: 'integer' }
              }
            }
          }
        }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    const { active, color } = request.body
    if (!HEX_COLOR_RE.test(color)) {
      return sendError(reply, 400, 'INVALID_COLOR', 'color must be in #RRGGBB format')
    }

    const statusDoc = await fastify.mongo.db.collection('device_status').findOne(
      { device_id: device._id },
      { projection: { online: 1 } }
    )
    if (!statusDoc?.online) {
      return sendError(reply, 503, 'DEVICE_OFFLINE', 'Device is currently offline and cannot accept commands')
    }

    const slug = normalizeMacToSlug(device.mac_address)
    if (!slug) {
      return sendError(reply, 503, 'DEVICE_OFFLINE', 'Device is currently offline and cannot accept commands')
    }

    const now = new Date()
    const cmdId = randomUUID()
    const params = active
      ? { mode: 'solid', color: color.toUpperCase(), durationMs: 0 }
      : { mode: 'off', durationMs: 0 }

    await fastify.mongo.db.collection('command_log').updateOne(
      { cmdId },
      {
        $set: {
          device_id: device._id,
          cmdId,
          command_type: 'set-led',
          status: 'sent',
          issued_at: now,
          expires_at: new Date(now.getTime() + RGB_COMMAND_TTL_MS)
        }
      },
      { upsert: true }
    )

    const command = {
      cmdId,
      type: 'set-led',
      issuedAt: now.getTime(),
      ttlMs: RGB_COMMAND_TTL_MS,
      params
    }

    try {
      fastify.mqttClient.publish(`phasmida/${slug}/cmd`, JSON.stringify(command), { qos: 1, retain: false })
    } catch (err) {
      fastify.log.error({ err, device_id: device._id, cmdId }, 'Failed to publish set-led command')
      return sendError(reply, 503, 'COMMAND_DISPATCH_FAILED', 'Failed to dispatch set-led command')
    }

    reply.code(202)
    return {
      deviceId: String(device._id),
      cmdId,
      status: 'sent',
      params
    }
  })

  // POST /devices/:id/commands/set-light — direct RGB light command (set-light / force-light-on)
  fastify.post('/:id/commands/set-light', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Dispatch direct RGB light command',
      description: 'Dispatches a set-light or force-light-on command to an owned device.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the device.' }
        }
      },
      body: {
        type: 'object',
        required: ['cmdId', 'issuedAt', 'ttlMs', 'type', 'params'],
        additionalProperties: false,
        properties: {
          cmdId: { type: 'string', minLength: 1, maxLength: 128 },
          issuedAt: { type: 'integer' },
          ttlMs: { type: 'integer', minimum: 1, maximum: 120000 },
          type: { type: 'string', enum: ['set-light', 'force-light-on'] },
          params: {
            type: 'object',
            required: ['targetColor', 'brightness'],
            additionalProperties: false,
            properties: {
              targetColor: {
                type: 'string',
                pattern: '^#[0-9a-fA-F]{6}$'
              },
              brightness: { type: 'integer', minimum: 0, maximum: 255 },
              fadeMs: { type: 'integer', minimum: 0, maximum: 3600000 },
              holdMs: { type: 'integer', minimum: 0, maximum: 3600000 }
            }
          }
        }
      },
      response: {
        202: {
          type: 'object',
          properties: {
            deviceId: { type: 'string' },
            cmdId: { type: 'string' },
            status: { type: 'string' },
            type: { type: 'string' },
            params: {
              type: 'object',
              properties: {
                targetColor: { type: 'string' },
                brightness: { type: 'integer' },
                fadeMs: { type: 'integer' },
                holdMs: { type: 'integer' }
              }
            }
          }
        }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    const cmdId = typeof request.body.cmdId === 'string' ? request.body.cmdId.trim() : ''
    if (!cmdId) {
      return sendError(reply, 400, 'INVALID_CMD_ID', 'cmdId is required')
    }

    const issuedAt = Number(request.body.issuedAt)
    const ttlMs = Number(request.body.ttlMs)
    if (!Number.isInteger(issuedAt) || issuedAt <= 0) {
      return sendError(reply, 400, 'INVALID_ISSUED_AT', 'issuedAt must be a positive integer epoch timestamp in milliseconds')
    }
    if (!Number.isInteger(ttlMs) || ttlMs <= 0 || ttlMs > 120000) {
      return sendError(reply, 400, 'INVALID_TTL_MS', 'ttlMs must be an integer in [1, 120000]')
    }

    const requestedType = request.body.type === 'force-light-on' ? 'force-light-on' : 'set-light'

    const rawTargetColor = typeof request.body?.params?.targetColor === 'string'
      ? request.body.params.targetColor.trim().toUpperCase()
      : ''
    if (!HEX_COLOR_RE.test(rawTargetColor)) {
      return sendError(reply, 400, 'INVALID_COLOR', 'params.targetColor must be in #RRGGBB format')
    }

    const brightness = Number(request.body?.params?.brightness)
    if (!Number.isInteger(brightness) || brightness < 0 || brightness > 255) {
      return sendError(reply, 400, 'INVALID_BRIGHTNESS', 'params.brightness must be an integer in [0, 255]')
    }

    const fadeMsRaw = request.body?.params?.fadeMs
    const holdMsRaw = request.body?.params?.holdMs
    const fadeMs = fadeMsRaw == null ? 0 : Number(fadeMsRaw)
    const holdMs = holdMsRaw == null ? 0 : Number(holdMsRaw)
    if (!Number.isInteger(fadeMs) || fadeMs < 0 || fadeMs > 3600000) {
      return sendError(reply, 400, 'INVALID_FADE_MS', 'params.fadeMs must be an integer in [0, 3600000]')
    }
    if (!Number.isInteger(holdMs) || holdMs < 0 || holdMs > 3600000) {
      return sendError(reply, 400, 'INVALID_HOLD_MS', 'params.holdMs must be an integer in [0, 3600000]')
    }

    const statusDoc = await fastify.mongo.db.collection('device_status').findOne(
      { device_id: device._id },
      { projection: { online: 1 } }
    )
    if (!statusDoc?.online) {
      return sendError(reply, 503, 'DEVICE_OFFLINE', 'Device is currently offline and cannot accept commands')
    }

    const slug = normalizeMacToSlug(device.mac_address)
    if (!slug) {
      return sendError(reply, 503, 'DEVICE_OFFLINE', 'Device is currently offline and cannot accept commands')
    }

    const params = {
      targetColor: rawTargetColor,
      brightness,
      fadeMs,
      holdMs
    }

    const now = new Date()
    const expiresAt = new Date(Math.max(issuedAt + ttlMs, now.getTime() + 1000))

    await fastify.mongo.db.collection('command_log').updateOne(
      { cmdId },
      {
        $set: {
          device_id: device._id,
          cmdId,
          command_type: requestedType,
          status: 'sent',
          params,
          issued_at: new Date(issuedAt),
          expires_at: expiresAt
        }
      },
      { upsert: true }
    )

    const command = {
      cmdId,
      type: requestedType,
      issuedAt,
      ttlMs,
      params
    }

    try {
      fastify.mqttClient.publish(`phasmida/${slug}/cmd`, JSON.stringify(command), { qos: 1, retain: false })
    } catch (err) {
      fastify.log.error({ err, device_id: device._id, cmdId }, 'Failed to publish set-light command')
      return sendError(reply, 503, 'COMMAND_DISPATCH_FAILED', 'Failed to dispatch set-light command')
    }

    if (requestedType === 'force-light-on') {
      try {
        await fastify.mongo.db.collection('device_events').insertOne({
          device_id: device._id,
          event_type: 'force_light_on',
          actor_user_id: request.authUser._id,
          cmdId,
          params,
          ts: new Date()
        })
      } catch (auditErr) {
        fastify.log.warn({ err: auditErr, device_id: device._id, cmdId }, 'Failed to write force_light_on audit event')
      }
    }

    reply.code(202)
    return {
      deviceId: String(device._id),
      cmdId,
      status: 'sent',
      type: requestedType,
      params
    }
  })

  // POST /devices/:id/commands/set-timezone — configure device POSIX timezone
  fastify.post('/:id/commands/set-timezone', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Set device timezone',
      description: 'Dispatches a set-timezone command to an owned device with a POSIX timezone string.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the device.' }
        }
      },
      body: {
        type: 'object',
        required: ['cmdId', 'issuedAt', 'ttlMs', 'params'],
        additionalProperties: false,
        properties: {
          cmdId: { type: 'string', minLength: 1, maxLength: 128 },
          issuedAt: { type: 'integer' },
          ttlMs: { type: 'integer', minimum: 1, maximum: 120000 },
          type: { type: 'string', nullable: true },
          params: {
            type: 'object',
            required: ['posixTz'],
            additionalProperties: false,
            properties: {
              posixTz: { type: 'string', minLength: 1, maxLength: POSIX_TIMEZONE_MAX_LENGTH }
            }
          }
        }
      },
      response: {
        202: {
          type: 'object',
          properties: {
            deviceId: { type: 'string' },
            cmdId: { type: 'string' },
            status: { type: 'string' },
            params: {
              type: 'object',
              properties: {
                posixTz: { type: 'string' }
              }
            }
          }
        }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    const cmdId = typeof request.body.cmdId === 'string' ? request.body.cmdId.trim() : ''
    if (!cmdId) {
      return sendError(reply, 400, 'INVALID_CMD_ID', 'cmdId is required')
    }

    const requestedType = request.body.type
    if (requestedType != null && requestedType !== 'set-timezone') {
      return sendError(reply, 400, 'INVALID_COMMAND_TYPE', 'type must be set-timezone')
    }

    const issuedAt = Number(request.body.issuedAt)
    const ttlMs = Number(request.body.ttlMs)
    if (!Number.isInteger(issuedAt) || issuedAt <= 0) {
      return sendError(reply, 400, 'INVALID_ISSUED_AT', 'issuedAt must be a positive integer epoch timestamp in milliseconds')
    }
    if (!Number.isInteger(ttlMs) || ttlMs <= 0 || ttlMs > 120000) {
      return sendError(reply, 400, 'INVALID_TTL_MS', 'ttlMs must be an integer in [1, 120000]')
    }

    const rawPosixTz = typeof request.body?.params?.posixTz === 'string' ? request.body.params.posixTz.trim() : ''
    if (!rawPosixTz) {
      return sendError(reply, 400, 'INVALID_TIMEZONE', 'params.posixTz is required')
    }
    if (rawPosixTz.length > POSIX_TIMEZONE_MAX_LENGTH) {
      return sendError(reply, 400, 'INVALID_TIMEZONE', `params.posixTz must be at most ${POSIX_TIMEZONE_MAX_LENGTH} characters`) 
    }
    if (!PRINTABLE_ASCII_RE.test(rawPosixTz)) {
      return sendError(reply, 400, 'INVALID_TIMEZONE', 'params.posixTz must contain only printable ASCII characters')
    }

    const statusDoc = await fastify.mongo.db.collection('device_status').findOne(
      { device_id: device._id },
      { projection: { online: 1 } }
    )
    if (!statusDoc?.online) {
      return sendError(reply, 503, 'DEVICE_OFFLINE', 'Device is currently offline and cannot accept commands')
    }

    const slug = normalizeMacToSlug(device.mac_address)
    if (!slug) {
      return sendError(reply, 503, 'DEVICE_OFFLINE', 'Device is currently offline and cannot accept commands')
    }

    const now = new Date()
    const expiresAt = new Date(Math.max(issuedAt + ttlMs, now.getTime() + 1000))
    const params = { posixTz: rawPosixTz }

    await fastify.mongo.db.collection('command_log').updateOne(
      { cmdId },
      {
        $set: {
          device_id: device._id,
          cmdId,
          command_type: 'set-timezone',
          status: 'sent',
          params,
          issued_at: new Date(issuedAt),
          expires_at: expiresAt
        }
      },
      { upsert: true }
    )

    const command = {
      cmdId,
      type: 'set-timezone',
      issuedAt,
      ttlMs,
      params
    }

    try {
      fastify.mqttClient.publish(`phasmida/${slug}/cmd`, JSON.stringify(command), { qos: 1, retain: false })
    } catch (err) {
      fastify.log.error({ err, device_id: device._id, cmdId }, 'Failed to publish set-timezone command')
      return sendError(reply, 503, 'COMMAND_DISPATCH_FAILED', 'Failed to dispatch set-timezone command')
    }

    reply.code(202)
    return {
      deviceId: String(device._id),
      cmdId,
      status: 'sent',
      params
    }
  })

  /**
   * Shared envelope validation for simple config commands (set-heater,
   * set-accessory-port). Mirrors the set-timezone checks exactly.
   * Returns { cmdId, issuedAt, ttlMs } or null after replying with 400.
   */
  function validateCommandEnvelope (request, reply, expectedType) {
    const cmdId = typeof request.body.cmdId === 'string' ? request.body.cmdId.trim() : ''
    if (!cmdId) {
      sendError(reply, 400, 'INVALID_CMD_ID', 'cmdId is required')
      return null
    }
    const requestedType = request.body.type
    if (requestedType != null && requestedType !== expectedType) {
      sendError(reply, 400, 'INVALID_COMMAND_TYPE', `type must be ${expectedType}`)
      return null
    }
    const issuedAt = Number(request.body.issuedAt)
    const ttlMs = Number(request.body.ttlMs)
    if (!Number.isInteger(issuedAt) || issuedAt <= 0) {
      sendError(reply, 400, 'INVALID_ISSUED_AT', 'issuedAt must be a positive integer epoch timestamp in milliseconds')
      return null
    }
    if (!Number.isInteger(ttlMs) || ttlMs <= 0 || ttlMs > 120000) {
      sendError(reply, 400, 'INVALID_TTL_MS', 'ttlMs must be an integer in [1, 120000]')
      return null
    }
    return { cmdId, issuedAt, ttlMs }
  }

  async function logAndPublishCommand ({ device, slug, commandType, envelope, params, reply, issuedBy = null }) {
    const { cmdId, issuedAt, ttlMs } = envelope
    const now = new Date()
    const expiresAt = new Date(Math.max(issuedAt + ttlMs, now.getTime() + 1000))

    await fastify.mongo.db.collection('command_log').updateOne(
      { cmdId },
      {
        $set: {
          device_id: device._id,
          cmdId,
          command_type: commandType,
          status: 'sent',
          params,
          issued_at: new Date(issuedAt),
          expires_at: expiresAt,
          ...(issuedBy?._id ? { issued_by: { user_id: issuedBy._id, email: issuedBy.email || null } } : {})
        }
      },
      { upsert: true }
    )

    try {
      fastify.mqttClient.publish(
        `phasmida/${slug}/cmd`,
        JSON.stringify({ cmdId, type: commandType, issuedAt, ttlMs, params }),
        { qos: 1, retain: false }
      )
    } catch (err) {
      fastify.log.error({ err, device_id: device._id, cmdId }, `Failed to publish ${commandType} command`)
      sendError(reply, 503, 'COMMAND_DISPATCH_FAILED', `Failed to dispatch ${commandType} command`)
      return false
    }
    return true
  }

  const configCommandEnvelopeProps = {
    cmdId: { type: 'string', minLength: 1, maxLength: 128 },
    issuedAt: { type: 'integer' },
    ttlMs: { type: 'integer', minimum: 1, maximum: 120000 },
    type: { type: 'string', nullable: true }
  }

  // POST /devices/:id/commands/set-heater — configure on-device heater thermostat
  fastify.post('/:id/commands/set-heater', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Configure heater thermostat',
      description: `Sends heater thermostat configuration to the device. The thermostat runs on the device; the cloud never toggles the relay. All params are optional (missing ones keep the device value). Limits: ${HEATER_MIN_C} <= onBelowC, offAboveC <= ${HEATER_MAX_C}, offAboveC - onBelowC >= 0.5. Requires a device that reports \`heater\` in its status (relay enabled).`,
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'string', description: 'MongoDB ObjectId of the device.' } }
      },
      body: {
        type: 'object',
        required: ['cmdId', 'issuedAt', 'ttlMs', 'params'],
        additionalProperties: false,
        properties: {
          ...configCommandEnvelopeProps,
          params: {
            type: 'object',
            additionalProperties: false,
            properties: {
              mode: { type: 'string', enum: HEATER_MODES, description: '`off` (default), `on` (manual/test) or `auto` (thermostat).' },
              onBelowC: { type: 'number', description: 'Turn the heater on below this temperature (°C).' },
              offAboveC: { type: 'number', description: 'Turn the heater off above this temperature (°C).' }
            }
          }
        }
      },
      response: {
        202: {
          type: 'object',
          properties: {
            deviceId: { type: 'string' },
            cmdId: { type: 'string' },
            status: { type: 'string' },
            params: {
              type: 'object',
              properties: {
                mode: { type: 'string' },
                onBelowC: { type: 'number' },
                offAboveC: { type: 'number' }
              }
            }
          }
        }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    const envelope = validateCommandEnvelope(request, reply, 'set-heater')
    if (!envelope) return

    const statusDoc = await fastify.mongo.db.collection('device_status').findOne(
      { device_id: device._id },
      { projection: { online: 1, heater: 1 } }
    )

    const current = sanitizeHeaterState(statusDoc?.heater) || device?.capabilities?.heater || {}
    const { params, error } = validateHeaterParams(request.body.params, current)
    if (error) {
      return sendError(reply, 400, error.code, error.message)
    }

    if (!statusDoc?.online) {
      return sendError(reply, 503, 'DEVICE_OFFLINE', 'Device is currently offline and cannot accept commands')
    }
    if (!statusDoc.heater) {
      return sendError(reply, 409, 'HEATER_NOT_SUPPORTED', 'Device does not report a heater relay. On CoreS3 set the Port C accessory to "relay" first.')
    }

    const slug = normalizeMacToSlug(device.mac_address)
    if (!slug) {
      return sendError(reply, 503, 'DEVICE_OFFLINE', 'Device is currently offline and cannot accept commands')
    }

    const sent = await logAndPublishCommand({ device, slug, commandType: 'set-heater', envelope, params, reply, issuedBy: request.authUser })
    if (!sent) return

    reply.code(202)
    return { deviceId: String(device._id), cmdId: envelope.cmdId, status: 'sent', params }
  })

  // POST /devices/:id/commands/set-accessory-port — choose what is plugged into a shared port (CoreS3 Port C)
  fastify.post('/:id/commands/set-accessory-port', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Select shared accessory port use',
      description: 'CoreS3 only: selects what is connected to the shared Port C (`none`, `rgb` strip or heater `relay`). When the value changes the device reboots right after the ack and is briefly offline. Rejected with 400 for devices that do not report `accessoryPort` in their status.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'string', description: 'MongoDB ObjectId of the device.' } }
      },
      body: {
        type: 'object',
        required: ['cmdId', 'issuedAt', 'ttlMs', 'params'],
        additionalProperties: false,
        properties: {
          ...configCommandEnvelopeProps,
          params: {
            type: 'object',
            required: ['use'],
            additionalProperties: false,
            properties: {
              use: { type: 'string', enum: ACCESSORY_PORT_USES }
            }
          }
        }
      },
      response: {
        202: {
          type: 'object',
          properties: {
            deviceId: { type: 'string' },
            cmdId: { type: 'string' },
            status: { type: 'string' },
            params: { type: 'object', properties: { use: { type: 'string' } } }
          }
        }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    const envelope = validateCommandEnvelope(request, reply, 'set-accessory-port')
    if (!envelope) return

    const use = request.body?.params?.use
    if (!ACCESSORY_PORT_USES.includes(use)) {
      return sendError(reply, 400, 'INVALID_ACCESSORY_PORT_USE', `params.use must be one of ${ACCESSORY_PORT_USES.join(', ')}`)
    }

    const statusDoc = await fastify.mongo.db.collection('device_status').findOne(
      { device_id: device._id },
      { projection: { online: 1, accessory_port: 1 } }
    )
    if (!sanitizeAccessoryPort(statusDoc?.accessory_port)) {
      return sendError(reply, 400, 'ACCESSORY_PORT_NOT_APPLICABLE', 'This device has no shared accessory port')
    }
    if (!statusDoc?.online) {
      return sendError(reply, 503, 'DEVICE_OFFLINE', 'Device is currently offline and cannot accept commands')
    }

    const slug = normalizeMacToSlug(device.mac_address)
    if (!slug) {
      return sendError(reply, 503, 'DEVICE_OFFLINE', 'Device is currently offline and cannot accept commands')
    }

    const params = { use }
    const sent = await logAndPublishCommand({ device, slug, commandType: 'set-accessory-port', envelope, params, reply, issuedBy: request.authUser })
    if (!sent) return

    reply.code(202)
    return { deviceId: String(device._id), cmdId: envelope.cmdId, status: 'sent', params }
  })

  // POST /devices/:id/commands/set-camera-quality — adjust JPEG quality & frame size for a camera device
  fastify.post('/:id/commands/set-camera-quality', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Adjust camera JPEG quality and frame size',
      description: 'Dispatches a set-camera-quality command to an owned camera device. jpegQuality must be 0..63 (lower = better), frameSize must be one of 5 (QVGA), 8 (VGA), 9 (SVGA), 10 (XGA), 12 (SXGA), 13 (UXGA).',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the camera device.' }
        }
      },
      body: {
        type: 'object',
        required: ['jpegQuality', 'frameSize'],
        additionalProperties: false,
        properties: {
          jpegQuality: { type: 'integer', minimum: 0, maximum: 63 },
          frameSize: { type: 'integer', enum: [5, 8, 9, 10, 12, 13] },
          frameDelay: { type: 'integer', minimum: 0, maximum: 2000 },
          sharpness: { type: 'integer', minimum: -2, maximum: 2 },
          denoise: { type: 'integer', minimum: 0, maximum: 8 },
          lenc: { type: 'integer', enum: [0, 1] },
          rawGma: { type: 'integer', enum: [0, 1] },
          aec2: { type: 'integer', enum: [0, 1] },
          wpc: { type: 'integer', enum: [0, 1] },
          bpc: { type: 'integer', enum: [0, 1] },
          gainCeiling: { type: 'integer', minimum: 0, maximum: 6 }
        }
      },
      response: {
        202: {
          type: 'object',
          properties: {
            deviceId: { type: 'string' },
            cmdId: { type: 'string' },
            status: { type: 'string' },
            params: {
              type: 'object',
              properties: {
                jpegQuality: { type: 'integer' },
                frameSize: { type: 'integer' },
                frameDelay: { type: 'integer' },
                sharpness: { type: 'integer' },
                denoise: { type: 'integer' },
                lenc: { type: 'integer' },
                rawGma: { type: 'integer' },
                aec2: { type: 'integer' },
                wpc: { type: 'integer' },
                bpc: { type: 'integer' },
                gainCeiling: { type: 'integer' }
              }
            }
          }
        }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    if (String(device.device_type || '').toLowerCase() !== 'camera') {
      return sendError(reply, 400, 'NOT_A_CAMERA', 'Device is not a camera')
    }

    const {
      jpegQuality,
      frameSize,
      frameDelay,
      sharpness,
      denoise,
      lenc,
      rawGma,
      aec2,
      wpc,
      bpc,
      gainCeiling
    } = request.body
    if (!Number.isInteger(jpegQuality) || jpegQuality < 0 || jpegQuality > 63) {
      return sendError(reply, 400, 'INVALID_JPEG_QUALITY', 'jpegQuality must be an integer in [0, 63]')
    }
    if (![5, 8, 9, 10, 12, 13].includes(frameSize)) {
      return sendError(reply, 400, 'INVALID_FRAME_SIZE', 'frameSize must be one of 5, 8, 9, 10, 12, 13')
    }
    if (frameDelay != null && (!Number.isInteger(frameDelay) || frameDelay < 0 || frameDelay > 2000)) {
      return sendError(reply, 400, 'INVALID_FRAME_DELAY', 'frameDelay must be an integer in [0, 2000]')
    }
    if (sharpness != null && (!Number.isInteger(sharpness) || sharpness < -2 || sharpness > 2)) {
      return sendError(reply, 400, 'INVALID_SHARPNESS', 'sharpness must be an integer in [-2, 2]')
    }
    if (denoise != null && (!Number.isInteger(denoise) || denoise < 0 || denoise > 8)) {
      return sendError(reply, 400, 'INVALID_DENOISE', 'denoise must be an integer in [0, 8]')
    }

    const flagFields = { lenc, rawGma, aec2, wpc, bpc }
    for (const [flagName, flagValue] of Object.entries(flagFields)) {
      if (flagValue == null) continue
      if (!Number.isInteger(flagValue) || (flagValue !== 0 && flagValue !== 1)) {
        return sendError(reply, 400, 'INVALID_BOOLEAN_TUNING_FLAG', `${flagName} must be 0 or 1`)
      }
    }

    if (gainCeiling != null && (!Number.isInteger(gainCeiling) || gainCeiling < 0 || gainCeiling > 6)) {
      return sendError(reply, 400, 'INVALID_GAIN_CEILING', 'gainCeiling must be an integer in [0, 6]')
    }

    const liveCameraStatus = fastify.cameraRegistry.getCameraStatus(device._id)
    if (liveCameraStatus !== 'online') {
      return sendError(reply, 503, 'DEVICE_OFFLINE', 'Camera is currently offline and cannot accept commands')
    }

    const slug = normalizeMacToSlug(device.mac_address)
    if (!slug) {
      return sendError(reply, 503, 'DEVICE_OFFLINE', 'Camera is currently offline and cannot accept commands')
    }

    const now = new Date()
    const cmdId = randomUUID()
    const params = {
      jpegQuality,
      frameSize,
      ...(frameDelay != null && { frameDelay }),
      ...(sharpness != null && { sharpness }),
      ...(denoise != null && { denoise }),
      ...(lenc != null && { lenc }),
      ...(rawGma != null && { rawGma }),
      ...(aec2 != null && { aec2 }),
      ...(wpc != null && { wpc }),
      ...(bpc != null && { bpc }),
      ...(gainCeiling != null && { gainCeiling })
    }

    await fastify.mongo.db.collection('command_log').updateOne(
      { cmdId },
      {
        $set: {
          device_id: device._id,
          cmdId,
          command_type: 'set-camera-quality',
          status: 'sent',
          params,
          issued_at: now,
          expires_at: new Date(now.getTime() + RGB_COMMAND_TTL_MS)
        }
      },
      { upsert: true }
    )

    const command = {
      cmdId,
      type: 'set-camera-quality',
      issuedAt: now.getTime(),
      ttlMs: RGB_COMMAND_TTL_MS,
      params
    }

    try {
      fastify.mqttClient.publish(`phasmida/${slug}/cmd`, JSON.stringify(command), { qos: 1, retain: false })
    } catch (err) {
      fastify.log.error({ err, device_id: device._id, cmdId }, 'Failed to publish set-camera-quality command')
      return sendError(reply, 503, 'COMMAND_DISPATCH_FAILED', 'Failed to dispatch set-camera-quality command')
    }

    // Best-effort: persist desired settings on the device document for UI hydration on next load.
    try {
      await col().updateOne(
        { _id: device._id },
        { $set: { 'capabilities.camera.quality': { ...params, requestedAt: now } } }
      )
    } catch (err) {
      fastify.log.warn({ err, device_id: device._id }, 'Failed to persist camera quality on device doc')
    }

    reply.code(202)
    return {
      deviceId: String(device._id),
      cmdId,
      status: 'sent',
      params
    }
  })

  // POST /devices/:id/commands/set-camera-orientation — adjust the camera sensor orientation
  fastify.post('/:id/commands/set-camera-orientation', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Adjust camera sensor orientation',
      description: 'Dispatches a set-camera-orientation command to an owned camera device. rotation must be 0 or 180.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the camera device.' }
        }
      },
      body: {
        type: 'object',
        required: ['rotation'],
        additionalProperties: false,
        properties: {
          rotation: { type: 'integer' }
        }
      },
      response: {
        202: {
          type: 'object',
          properties: {
            deviceId: { type: 'string' },
            cmdId: { type: 'string' },
            status: { type: 'string' },
            params: {
              type: 'object',
              properties: {
                rotation: { type: 'integer' }
              }
            }
          }
        }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    if (String(device.device_type || '').toLowerCase() !== 'camera') {
      return sendError(reply, 400, 'NOT_A_CAMERA', 'Device is not a camera')
    }

    const { rotation } = request.body
    if (rotation !== 0 && rotation !== 180) {
      return sendError(reply, 400, 'INVALID_ROTATION', 'rotation must be 0 or 180')
    }

    const liveCameraStatus = fastify.cameraRegistry.getCameraStatus(device._id)
    if (liveCameraStatus !== 'online') {
      return sendError(reply, 503, 'DEVICE_OFFLINE', 'Camera is currently offline and cannot accept commands')
    }

    const slug = normalizeMacToSlug(device.mac_address)
    if (!slug) {
      return sendError(reply, 503, 'DEVICE_OFFLINE', 'Camera is currently offline and cannot accept commands')
    }

    const now = new Date()
    const cmdId = randomUUID()
    const params = { rotation }

    await fastify.mongo.db.collection('command_log').updateOne(
      { cmdId },
      {
        $set: {
          device_id: device._id,
          cmdId,
          command_type: 'set-camera-orientation',
          status: 'sent',
          params,
          issued_at: now,
          expires_at: new Date(now.getTime() + RGB_COMMAND_TTL_MS)
        }
      },
      { upsert: true }
    )

    const command = {
      cmdId,
      type: 'set-camera-orientation',
      issuedAt: now.getTime(),
      ttlMs: RGB_COMMAND_TTL_MS,
      params
    }

    try {
      fastify.mqttClient.publish(`phasmida/${slug}/cmd`, JSON.stringify(command), { qos: 1, retain: false })
    } catch (err) {
      fastify.log.error({ err, device_id: device._id, cmdId }, 'Failed to publish set-camera-orientation command')
      return sendError(reply, 503, 'COMMAND_DISPATCH_FAILED', 'Failed to dispatch set-camera-orientation command')
    }

    reply.code(202)
    return {
      deviceId: String(device._id),
      cmdId,
      status: 'sent',
      params
    }
  })

  // POST /devices/:id/commands/stream-start — request camera stream start over MQTT
  fastify.post('/:id/commands/stream-start', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Start camera stream',
      description: 'Dispatches a stream-start command to an owned camera device.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the camera device.' }
        }
      },
      response: {
        202: {
          type: 'object',
          properties: {
            deviceId: { type: 'string' },
            cmdId: { type: 'string' },
            status: { type: 'string' }
          }
        }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    if (String(device.device_type || '').toLowerCase() !== 'camera') {
      return sendError(reply, 400, 'NOT_A_CAMERA', 'Device is not a camera')
    }

    const statusDoc = await fastify.mongo.db.collection('device_status').findOne(
      { device_id: device._id },
      { projection: { online: 1 } }
    )
    const persistedStreamState = device?.capabilities?.camera?.stream?.state || 'unknown'
    // Allow start even when MQTT is offline if the stream was previously stopped
    // (camera may disconnect MQTT briefly after stream-stop before reconnecting)
    const allowOfflineStart = persistedStreamState === 'stopped'
    if (!statusDoc?.online && !allowOfflineStart) {
      return sendError(reply, 503, 'DEVICE_OFFLINE', 'Device is currently offline and cannot accept commands')
    }

    const slug = normalizeMacToSlug(device.mac_address)
    if (!slug) {
      return sendError(reply, 503, 'DEVICE_OFFLINE', 'Device is currently offline and cannot accept commands')
    }

    const now = new Date()
    const cmdId = randomUUID()

    await fastify.mongo.db.collection('command_log').updateOne(
      { cmdId },
      {
        $set: {
          device_id: device._id,
          cmdId,
          command_type: 'stream-start',
          status: 'sent',
          issued_at: now,
          expires_at: new Date(now.getTime() + RGB_COMMAND_TTL_MS)
        }
      },
      { upsert: true }
    )

    const command = {
      cmdId,
      type: 'stream-start',
      issuedAt: now.getTime(),
      ttlMs: RGB_COMMAND_TTL_MS,
      params: {}
    }

    try {
      fastify.mqttClient.publish(`phasmida/${slug}/cmd`, JSON.stringify(command), { qos: 1, retain: false })
    } catch (err) {
      fastify.log.error({ err, device_id: device._id, cmdId }, 'Failed to publish stream-start command')
      return sendError(reply, 503, 'COMMAND_DISPATCH_FAILED', 'Failed to dispatch stream-start command')
    }

    reply.code(202)
    return {
      deviceId: String(device._id),
      cmdId,
      status: 'sent'
    }
  })

  // POST /devices/:id/commands/stream-stop — request camera stream stop over MQTT
  fastify.post('/:id/commands/stream-stop', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Stop camera stream',
      description: 'Dispatches a stream-stop command to an owned camera device.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the camera device.' }
        }
      },
      response: {
        202: {
          type: 'object',
          properties: {
            deviceId: { type: 'string' },
            cmdId: { type: 'string' },
            status: { type: 'string' }
          }
        }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    if (String(device.device_type || '').toLowerCase() !== 'camera') {
      return sendError(reply, 400, 'NOT_A_CAMERA', 'Device is not a camera')
    }

    const liveCameraStatus = fastify.cameraRegistry.getCameraStatus(device._id)
    if (liveCameraStatus !== 'online') {
      return sendError(reply, 503, 'DEVICE_OFFLINE', 'Camera is currently offline and cannot accept commands')
    }

    const slug = normalizeMacToSlug(device.mac_address)
    if (!slug) {
      return sendError(reply, 503, 'DEVICE_OFFLINE', 'Camera is currently offline and cannot accept commands')
    }

    const now = new Date()
    const cmdId = randomUUID()

    await fastify.mongo.db.collection('command_log').updateOne(
      { cmdId },
      {
        $set: {
          device_id: device._id,
          cmdId,
          command_type: 'stream-stop',
          status: 'sent',
          issued_at: now,
          expires_at: new Date(now.getTime() + RGB_COMMAND_TTL_MS)
        }
      },
      { upsert: true }
    )

    const command = {
      cmdId,
      type: 'stream-stop',
      issuedAt: now.getTime(),
      ttlMs: RGB_COMMAND_TTL_MS,
      params: {}
    }

    try {
      fastify.mqttClient.publish(`phasmida/${slug}/cmd`, JSON.stringify(command), { qos: 1, retain: false })
    } catch (err) {
      fastify.log.error({ err, device_id: device._id, cmdId }, 'Failed to publish stream-stop command')
      return sendError(reply, 503, 'COMMAND_DISPATCH_FAILED', 'Failed to dispatch stream-stop command')
    }

    reply.code(202)
    return {
      deviceId: String(device._id),
      cmdId,
      status: 'sent'
    }
  })

  // GET /devices/:id/heater/events — recent heater on/off events reported by the device
  fastify.get('/:id/heater/events', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Recent heater activity',
      description: 'Returns the latest heater activity (newest first): heater-on / heater-off events reported by the device thermostat, plus applied heater and Port C setting changes (set-heater / set-accessory-port) with who made them.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'string' } }
      },
      querystring: {
        type: 'object',
        additionalProperties: false,
        properties: {
          limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 }
        }
      },
      response: {
        200: {
          type: 'object',
          properties: {
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  type: { type: 'string', enum: ['heater-on', 'heater-off', 'heater-config', 'port-config'] },
                  severity: { type: 'string' },
                  onBelowC: { type: 'number', nullable: true },
                  offAboveC: { type: 'number', nullable: true },
                  use: { type: 'string', nullable: true },
                  by: { type: 'string', nullable: true },
                  message: { type: 'string', nullable: true },
                  reason: { type: 'string', nullable: true },
                  mode: { type: 'string', nullable: true },
                  temperatureC: { type: 'number', nullable: true },
                  ts: { type: 'string', format: 'date-time' }
                }
              }
            }
          }
        }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    const limit = request.query.limit ?? 20
    const docs = await fastify.mongo.db.collection('device_events')
      .find({ device_id: device._id, 'events.type': { $in: ['heater-on', 'heater-off'] } })
      .sort({ ts: -1 })
      .limit(limit)
      .toArray()

    const items = []
    for (const doc of docs) {
      for (const evt of doc.events || []) {
        if (evt?.type !== 'heater-on' && evt?.type !== 'heater-off') continue
        const temperatureC = evt?.details?.temperatureC
        items.push({
          type: evt.type,
          severity: evt.severity || 'info',
          message: typeof evt.message === 'string' ? evt.message : null,
          reason: typeof evt?.details?.reason === 'string' ? evt.details.reason : null,
          mode: typeof evt?.details?.mode === 'string' ? evt.details.mode : null,
          temperatureC: typeof temperatureC === 'number' && Number.isFinite(temperatureC) ? temperatureC : null,
          ts: doc.ts
        })
      }
    }

    // Applied setting changes (acked ok by the device), with who made them.
    const commands = await fastify.mongo.db.collection('command_log')
      .find({
        device_id: device._id,
        command_type: { $in: ['set-heater', 'set-accessory-port'] },
        ack_status: { $in: ['ok', 'success'] }
      })
      .sort({ acked_at: -1 })
      .limit(limit)
      .toArray()

    const finite = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
    for (const cmd of commands) {
      const params = cmd.params || {}
      const result = cmd.result && typeof cmd.result === 'object' ? cmd.result : {}
      const base = {
        severity: 'info',
        message: null,
        reason: null,
        temperatureC: null,
        by: typeof cmd.issued_by?.email === 'string' ? cmd.issued_by.email : null,
        ts: cmd.acked_at || cmd.issued_at
      }
      if (cmd.command_type === 'set-heater') {
        items.push({
          ...base,
          type: 'heater-config',
          mode: typeof (result.mode ?? params.mode) === 'string' ? (result.mode ?? params.mode) : null,
          onBelowC: finite(result.onBelowC ?? params.onBelowC),
          offAboveC: finite(result.offAboveC ?? params.offAboveC)
        })
      } else {
        items.push({
          ...base,
          type: 'port-config',
          mode: null,
          use: typeof params.use === 'string' ? params.use : null
        })
      }
    }

    items.sort((a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime())
    return { items: items.slice(0, limit) }
  })

  // GET /devices/:id/commands/:cmdId — poll command ack/result status
  fastify.get('/:id/commands/:cmdId', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Get status of a previously dispatched device command',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id', 'cmdId'],
        properties: {
          id: { type: 'string' },
          cmdId: { type: 'string' }
        }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    const entry = await fastify.mongo.db.collection('command_log').findOne(
      { cmdId: request.params.cmdId, device_id: device._id }
    )
    if (!entry) {
      return sendError(reply, 404, 'COMMAND_NOT_FOUND', 'Command not found')
    }

    return {
      cmdId: entry.cmdId,
      command_type: entry.command_type || null,
      status: entry.ack_status || entry.status || 'sent',
      issued_at: entry.issued_at || null,
      acked_at: entry.acked_at || null,
      params: entry.params || null,
      result: entry.result ?? null,
      error: entry.error ?? null
    }
  })

  // GET /devices/:id/scene-assignment — return current scene assignment for device
  fastify.get('/:id/scene-assignment', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Get scene assignment for device',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string' }
        }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    const assignment = await fastify.mongo.db.collection('scene_assignments').findOne(
      { deviceId: device._id },
      { projection: { sceneId: 1, enabled: 1, sceneVersionPolicy: 1, sceneVersion: 1, startsAt: 1 } }
    )

    if (!assignment) {
      return {
        deviceId: device._id,
        sceneId: null,
        enabled: false,
        sceneVersionPolicy: null,
        sceneVersion: null,
        startsAt: null,
        hasAssignment: false
      }
    }

    return {
      deviceId: device._id,
      sceneId: assignment.sceneId,
      enabled: assignment.enabled ?? false,
      sceneVersionPolicy: assignment.sceneVersionPolicy,
      sceneVersion: assignment.sceneVersion,
      startsAt: assignment.startsAt,
      hasAssignment: true
    }
  })

  // POST /devices/:id/scene-assignment — assign active scene to device (MVP)
  fastify.post('/:id/scene-assignment', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Assign scene to device',
      description: 'Assigns a scene to device and activates it immediately for worker loop execution.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the device.' }
        }
      },
      body: {
        type: 'object',
        required: ['sceneId'],
        additionalProperties: false,
        properties: {
          sceneId: { type: 'string' },
          enabled: { type: 'boolean', default: true },
          sceneVersionPolicy: { type: 'string', enum: ['follow_active', 'pinned'], default: 'follow_active' },
          sceneVersion: { type: 'integer', minimum: 1 }
        }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    const { sceneId, enabled = true, sceneVersionPolicy = 'follow_active', sceneVersion } = request.body

    if (!ObjectId.isValid(sceneId)) {
      return sendError(reply, 400, 'INVALID_SCENE_ID', 'Invalid scene id')
    }

    if (sceneVersionPolicy === 'pinned' && !Number.isInteger(sceneVersion)) {
      return sendError(reply, 400, 'INVALID_SCENE_VERSION', 'sceneVersion is required when sceneVersionPolicy is pinned')
    }

    const sceneObjectId = new ObjectId(sceneId)
    const scene = await fastify.mongo.db.collection('scenes').findOne({ _id: sceneObjectId })
    if (!scene) {
      return sendError(reply, 404, 'SCENE_NOT_FOUND', 'Scene not found')
    }

    const isAdmin = request.authUser?.role === 'admin'
    const ownsScene = scene.ownerId && String(scene.ownerId) === String(request.authUser?._id)
    if (!isAdmin && scene.scope !== 'global' && !ownsScene) {
      return sendError(reply, 404, 'SCENE_NOT_FOUND', 'Scene not found')
    }

    if (sceneVersionPolicy === 'follow_active' && !scene.activeVersion) {
      return sendError(reply, 409, 'SCENE_NO_ACTIVE_VERSION', 'Scene has no active version to follow')
    }

    if (sceneVersionPolicy === 'pinned') {
      const versionDoc = await fastify.mongo.db.collection('scene_versions').findOne({
        sceneId: sceneObjectId,
        version: sceneVersion,
        compileStatus: 'ok'
      })
      if (!versionDoc) {
        return sendError(reply, 404, 'SCENE_VERSION_NOT_FOUND', 'Pinned scene version not found or not compiled')
      }
    }

    const now = new Date()
    await fastify.mongo.db.collection('scene_assignments').updateOne(
      { deviceId: device._id },
      {
        $set: {
          deviceId: device._id,
          sceneId: sceneObjectId,
          sceneVersionPolicy,
          sceneVersion: sceneVersionPolicy === 'pinned' ? sceneVersion : null,
          enabled: enabled !== false,
          startsAt: now,
          endsAt: null,
          updatedAt: now
        }
      },
      { upsert: true }
    )

    // Manual assignment should override scheduler-driven control.
    // Disable all schedule slots so scene worker uses assignment mode until user re-enables schedule.
    await fastify.mongo.db.collection('device_scene_schedules').updateOne(
      { deviceId: device._id, 'slots.0': { $exists: true } },
      {
        $set: {
          'slots.$[].enabled': false,
          updatedAt: now
        }
      }
    )

    if (fastify.sceneWorker && typeof fastify.sceneWorker.trigger === 'function') {
      await fastify.sceneWorker.trigger()
    }

    return {
      deviceId: device._id,
      sceneId: sceneObjectId,
      sceneVersionPolicy,
      sceneVersion: sceneVersionPolicy === 'pinned' ? sceneVersion : scene.activeVersion,
      enabled: enabled !== false,
      activatedAt: now
    }
  })

  // POST /devices/:id/scene-stop — disable scene assignment and attempt immediate light off
  fastify.post('/:id/scene-stop', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Stop scene execution on device',
      description: 'Disables scene assignment for a device and tries to dispatch an immediate lights-off command.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the device.' }
        }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    const now = new Date()

    await fastify.mongo.db.collection('scene_assignments').updateOne(
      { deviceId: device._id },
      {
        $set: {
          enabled: false,
          endsAt: now,
          updatedAt: now
        }
      }
    )

    await fastify.mongo.db.collection('scene_runtime').updateOne(
      { deviceId: device._id },
      {
        $set: {
          updatedAt: now,
          lastDesiredState: {
            color: '#000000',
            brightness: 0,
            fadeMs: 0
          },
          lastError: null
        }
      },
      { upsert: true }
    )

    const statusDoc = await fastify.mongo.db.collection('device_status').findOne(
      { device_id: device._id },
      { projection: { online: 1 } }
    )
    const slug = normalizeMacToSlug(device.mac_address)

    if (!statusDoc?.online || !slug) {
      await fastify.mongo.db.collection('scene_runtime').updateOne(
        { deviceId: device._id },
        {
          $set: {
            updatedAt: now,
            // No immediate OFF command was sent, so clear sent markers to force next PLAY dispatch.
            lastSentState: null,
            lastCommandAt: null,
            lastCmdId: null
          }
        },
        { upsert: true }
      )

      if (fastify.sceneWorker && typeof fastify.sceneWorker.trigger === 'function') {
        await fastify.sceneWorker.trigger()
      }

      return {
        deviceId: device._id,
        sceneStopped: true,
        commandDispatched: false,
        warning: 'Scene assignment disabled, but device is offline so immediate OFF command was not dispatched.'
      }
    }

    const cmdId = randomUUID()
    const command = {
      cmdId,
      type: 'set-light',
      issuedAt: now.getTime(),
      ttlMs: RGB_COMMAND_TTL_MS,
      params: {
        targetColor: '#000000',
        brightness: 0,
        fadeMs: 0,
        holdMs: 0
      }
    }

    await fastify.mongo.db.collection('command_log').updateOne(
      { cmdId },
      {
        $set: {
          device_id: device._id,
          cmdId,
          command_type: 'set-light',
          status: 'sent',
          issued_at: now,
          expires_at: new Date(now.getTime() + RGB_COMMAND_TTL_MS)
        }
      },
      { upsert: true }
    )

    try {
      fastify.mqttClient.publish(`phasmida/${slug}/cmd`, JSON.stringify(command), { qos: 1, retain: false })
    } catch (err) {
      fastify.log.error({ err, device_id: device._id, cmdId }, 'Failed to publish scene stop command')

      await fastify.mongo.db.collection('scene_runtime').updateOne(
        { deviceId: device._id },
        {
          $set: {
            updatedAt: now,
            // OFF dispatch failed, force next PLAY dispatch.
            lastSentState: null,
            lastCommandAt: null,
            lastCmdId: null
          }
        },
        { upsert: true }
      )

      if (fastify.sceneWorker && typeof fastify.sceneWorker.trigger === 'function') {
        await fastify.sceneWorker.trigger()
      }

      return {
        deviceId: device._id,
        sceneStopped: true,
        commandDispatched: false,
        warning: 'Scene assignment disabled, but OFF command dispatch failed.'
      }
    }

    await fastify.mongo.db.collection('scene_runtime').updateOne(
      { deviceId: device._id },
      {
        $set: {
          updatedAt: now,
          lastSentState: {
            color: '#000000',
            brightness: 0,
            fadeMs: 0
          },
          lastCommandAt: now,
          lastCmdId: cmdId,
          lastError: null
        }
      },
      { upsert: true }
    )

    if (fastify.sceneWorker && typeof fastify.sceneWorker.trigger === 'function') {
      await fastify.sceneWorker.trigger()
    }

    return {
      deviceId: device._id,
      sceneStopped: true,
      commandDispatched: true,
      cmdId
    }
  })

  // GET /devices/:id/scene-runtime — runtime status of scene assignment for a device
  fastify.get('/:id/scene-runtime', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Get scene runtime status for device',
      description: 'Returns the latest scene runtime evaluation for the device including desired/sent state and last error.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the device.' }
        }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    const runtime = await fastify.mongo.db.collection('scene_runtime').findOne({ deviceId: device._id })
    if (!runtime) {
      return {
        deviceId: device._id,
        sceneId: null,
        sceneVersion: null,
        effectiveDate: null,
        lastTickAt: null,
        lastCommandAt: null,
        lastDesiredState: null,
        lastSentState: null,
        lastError: null,
        blockedByLocalOverride: false,
        blockedAt: null
      }
    }

    return {
      deviceId: device._id,
      sceneId: runtime.sceneId || null,
      sceneVersion: runtime.sceneVersion || null,
      effectiveDate: runtime.effectiveDate || null,
      lastTickAt: runtime.lastTickAt || null,
      lastCommandAt: runtime.lastCommandAt || null,
      lastDesiredState: runtime.lastDesiredState || null,
      lastSentState: runtime.lastSentState || null,
      lastError: runtime.lastError || null,
      blockedByLocalOverride: runtime.blockedByLocalOverride === true,
      blockedAt: runtime.blockedAt || null
    }
  })

  // DELETE /devices/:id/capabilities/rgb — remove RGB capability (reset to unknown)
  fastify.delete('/:id/capabilities/rgb', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Remove RGB capability',
      description: 'Resets RGB capability status to unknown, allowing the module to be reconnected and re-verified.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the device.' }
        }
      },
      response: {
        204: { description: 'RGB capability removed. No content returned.' }
      }
    }
  }, async (request, reply) => {
    const rawDevice = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!rawDevice) return

    const device = await maybeExpireRgbVerificationSession(col(), rawDevice)
    const lighting = normalizeLightingCapabilities(device?.capabilities?.lighting)

    if (lighting.rgbStatus === 'pending_verification') {
      return sendError(reply, 409, 'VERIFICATION_ACTIVE', 'A verification session is active. Cancel it before resetting.')
    }

    await col().updateOne(
      { _id: device._id },
      {
        $set: {
          'capabilities.lighting.rgbStatus': 'unknown',
          'capabilities.lighting.lastSessionId': null,
          'capabilities.lighting.verifiedAt': null,
          'capabilities.lighting.verifiedBy': null
        }
      }
    )

    broadcastDeviceUpdate(device.owner_id, device._id, {
      capabilities: {
        lighting: {
          rgbStatus: 'unknown'
        }
      }
    })

    reply.code(204).send()
  })

  // PATCH /devices/:id — update owner device UI settings
  fastify.patch('/:id', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Update device settings',
      description: 'Updates owner-controlled device settings for the authenticated user. Only the owner of the device can update these settings.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the device.' }
        }
      },
      body: {
        type: 'object',
        minProperties: 1,
        anyOf: [
          { required: ['hide_inactive_units'] },
          { required: ['label'] }
        ],
        additionalProperties: false,
        properties: {
          hide_inactive_units: { type: 'boolean', description: 'Hide inactive probe units in UI for this device.' },
          label: {
            type: ['string', 'null'],
            maxLength: 120,
            description: 'Optional device label shown in portal UI. Send null to clear.'
          }
        }
      },
      response: {
        200: {
          description: 'Updated device settings.',
          type: 'object',
          properties: {
            id: { type: 'string' },
            hide_inactive_units: { type: 'boolean' },
            label: { type: 'string', nullable: true }
          }
        }
      }
    }
  }, async (request, reply) => {
    const raw = request.params.id
    if (!ObjectId.isValid(raw)) {
      return sendError(reply, 400, 'INVALID_DEVICE_ID', 'Invalid device id')
    }

    const _id = new ObjectId(raw)
    const owner_id = request.authUser._id
    const updates = {}
    if (Object.prototype.hasOwnProperty.call(request.body, 'hide_inactive_units')) {
      updates.hide_inactive_units = request.body.hide_inactive_units === true
    }
    if (Object.prototype.hasOwnProperty.call(request.body, 'label')) {
      const rawLabel = request.body.label
      if (typeof rawLabel === 'string') {
        const trimmed = rawLabel.trim()
        updates.label = trimmed.length > 0 ? trimmed : null
      } else {
        updates.label = null
      }
    }

    const result = await col().findOneAndUpdate(
      { _id, owner_id },
      { $set: updates },
      { returnDocument: 'after' }
    )

    if (!result) {
      return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found or not owned by you')
    }

    broadcastDeviceUpdate(owner_id, result._id, {
      hide_inactive_units: result.hide_inactive_units ?? true,
      label: result.label ?? null
    })

    return {
      id: result._id,
      hide_inactive_units: result.hide_inactive_units ?? true,
      label: result.label ?? null
    }
  })

  // DELETE /devices/:id — unclaim a device (owner only)
  fastify.delete('/:id', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Release ownership of a device',
      description: 'Removes the authenticated user\'s ownership from the specified device. The device returns to an unclaimed state and can be claimed by another user. Only the current owner can perform this action.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the device.' }
        }
      },
      response: {
        204: { description: 'Device ownership released. No content returned.' }
      }
    }
  }, async (request, reply) => {
    const raw = request.params.id
    if (!ObjectId.isValid(raw)) {
      return sendError(reply, 400, 'INVALID_DEVICE_ID', 'Invalid device id')
    }
    const _id = new ObjectId(raw)
    const owner_id = request.authUser._id

    const result = await col().findOneAndUpdate(
      { _id, owner_id },
      { $set: { owner_id: null, biosystem_id: null, claimed_at: null } },
      { returnDocument: 'after' }
    )

    if (!result) {
      return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found or not owned by you')
    }

    if (alertService) {
      await alertService.removeManagedTargetRulesForDevice(_id, owner_id)
    }

    broadcastDeviceUpdate(owner_id, _id, {
      owner_id: null,
      biosystem_id: null,
      claimed_at: null
    })

    reply.code(204).send()
  })

  // DELETE /devices/:id/mac — unbind device (owner clears MAC + bound_at)
  fastify.delete('/:id/mac', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Unbind device hardware',
      description: 'Clears the MAC address and hardware binding for the specified device. The device will need to re-bind on next firmware connection. Only the current owner can perform this action.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'MongoDB ObjectId of the device.' }
        }
      },
      response: {
        204: { description: 'Device hardware binding cleared. No content returned.' }
      }
    }
  }, async (request, reply) => {
    const raw = request.params.id
    if (!ObjectId.isValid(raw)) {
      return sendError(reply, 400, 'INVALID_DEVICE_ID', 'Invalid device id')
    }
    const _id = new ObjectId(raw)
    const owner_id = request.authUser._id

    const result = await col().findOneAndUpdate(
      { _id, owner_id },
      { $set: { mac_address: null, bound_at: null } },
      { returnDocument: 'after' }
    )

    if (!result) {
      return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found or not owned by you')
    }

    broadcastDeviceUpdate(owner_id, result._id, {
      mac_address: null,
      bound_at: null
    })

    reply.code(204).send()
  })

  // ── Scene schedule routes ─────────────────────────────────────────────────

  const SCHEDULE_MAX_SLOTS = 24
  const HH_MM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/
  const VALID_DAYS = new Set(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])

  function validateSlotBody (body, reply) {
    const { sceneId, startTime, endTime, days, sceneVersionPolicy, sceneVersion } = body
    if (!ObjectId.isValid(sceneId)) {
      sendError(reply, 400, 'INVALID_SCENE_ID', 'Invalid sceneId')
      return false
    }
    if (!HH_MM_RE.test(startTime)) {
      sendError(reply, 400, 'INVALID_START_TIME', 'startTime must be HH:mm')
      return false
    }
    if (!HH_MM_RE.test(endTime)) {
      sendError(reply, 400, 'INVALID_END_TIME', 'endTime must be HH:mm')
      return false
    }
    if (startTime === endTime) {
      sendError(reply, 400, 'INVALID_TIME_RANGE', 'startTime and endTime must differ')
      return false
    }
    if (!Array.isArray(days) || days.length === 0 || !days.every(d => VALID_DAYS.has(d))) {
      sendError(reply, 400, 'INVALID_DAYS', 'days must be a non-empty array of valid day codes')
      return false
    }
    if (sceneVersionPolicy && !['follow_active', 'pinned'].includes(sceneVersionPolicy)) {
      sendError(reply, 400, 'INVALID_VERSION_POLICY', 'sceneVersionPolicy must be follow_active or pinned')
      return false
    }
    if (sceneVersionPolicy === 'pinned' && !Number.isInteger(sceneVersion)) {
      sendError(reply, 400, 'INVALID_SCENE_VERSION', 'sceneVersion required for pinned policy')
      return false
    }
    return true
  }

  // GET /devices/:id/scene-schedule
  fastify.get('/:id/scene-schedule', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Get scene schedule for device',
      security: [{ bearerUserAuth: [] }],
      params: { type: 'object', required: ['id'], properties: { id: { type: 'string' } } }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    const doc = await fastify.mongo.db.collection('device_scene_schedules').findOne(
      { deviceId: device._id },
      { projection: { slots: 1, updatedAt: 1 } }
    )

    return {
      deviceId: device._id,
      slots: doc?.slots ?? [],
      updatedAt: doc?.updatedAt ?? null
    }
  })

  // POST /devices/:id/scene-schedule/slots — add a slot
  fastify.post('/:id/scene-schedule/slots', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Add scene schedule slot',
      security: [{ bearerUserAuth: [] }],
      params: { type: 'object', required: ['id'], properties: { id: { type: 'string' } } },
      body: {
        type: 'object',
        required: ['sceneId', 'startTime', 'endTime', 'days'],
        additionalProperties: false,
        properties: {
          sceneId: { type: 'string' },
          startTime: { type: 'string' },
          endTime: { type: 'string' },
          days: { type: 'array', items: { type: 'string' } },
          enabled: { type: 'boolean', default: true },
          sceneVersionPolicy: { type: 'string', enum: ['follow_active', 'pinned'], default: 'follow_active' },
          sceneVersion: { type: 'integer', minimum: 1 }
        }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    if (!validateSlotBody(request.body, reply)) return

    const { sceneId, startTime, endTime, days, enabled = true, sceneVersionPolicy = 'follow_active', sceneVersion } = request.body

    const sceneObjectId = new ObjectId(sceneId)
    const scene = await fastify.mongo.db.collection('scenes').findOne({ _id: sceneObjectId })
    if (!scene) return sendError(reply, 404, 'SCENE_NOT_FOUND', 'Scene not found')

    const isAdmin = request.authUser?.role === 'admin'
    const ownsScene = scene.ownerId && String(scene.ownerId) === String(request.authUser?._id)
    if (!isAdmin && scene.scope !== 'global' && !ownsScene) {
      return sendError(reply, 404, 'SCENE_NOT_FOUND', 'Scene not found')
    }

    const existing = await fastify.mongo.db.collection('device_scene_schedules').findOne(
      { deviceId: device._id },
      { projection: { 'slots': 1 } }
    )

    if (existing?.slots && existing.slots.length >= SCHEDULE_MAX_SLOTS) {
      return sendError(reply, 409, 'SCHEDULE_SLOT_LIMIT', `Maximum ${SCHEDULE_MAX_SLOTS} slots per device`)
    }

    const slotId = randomUUID()
    const now = new Date()
    const sceneName = typeof scene.name === 'string' && scene.name.trim().length > 0
      ? scene.name.trim().slice(0, 80)
      : 'Scene'
    const newSlot = {
      slotId,
      label: sceneName,
      sceneId: sceneObjectId,
      timezone: (typeof scene.timezone === 'string' && scene.timezone.trim().length > 0) ? scene.timezone.trim() : 'UTC',
      sceneVersionPolicy,
      sceneVersion: sceneVersionPolicy === 'pinned' ? sceneVersion : null,
      startTime,
      endTime,
      days,
      enabled: enabled !== false
    }

    await fastify.mongo.db.collection('device_scene_schedules').updateOne(
      { deviceId: device._id },
      {
        $push: { slots: newSlot },
        $set: { deviceId: device._id, updatedAt: now }
      },
      { upsert: true }
    )

    if (fastify.sceneWorker?.trigger) await fastify.sceneWorker.trigger()

    return reply.code(201).send({ slotId, ...newSlot, sceneId: String(sceneObjectId) })
  })

  // PUT /devices/:id/scene-schedule/slots/reorder — reorder all slots
  fastify.put('/:id/scene-schedule/slots/reorder', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Reorder scene schedule slots',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'string' } }
      },
      body: {
        type: 'object',
        required: ['slotIds'],
        additionalProperties: false,
        properties: {
          slotIds: {
            type: 'array',
            minItems: 1,
            items: { type: 'string', minLength: 1 }
          }
        }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    const slotIds = Array.isArray(request.body?.slotIds) ? request.body.slotIds : []
    const uniqueSlotIds = new Set(slotIds)
    if (slotIds.length === 0 || uniqueSlotIds.size !== slotIds.length) {
      return sendError(reply, 400, 'INVALID_SLOT_ORDER', 'slotIds must be a non-empty array of unique slot IDs')
    }

    const scheduleDoc = await fastify.mongo.db.collection('device_scene_schedules').findOne(
      { deviceId: device._id },
      { projection: { slots: 1 } }
    )

    const existingSlots = Array.isArray(scheduleDoc?.slots) ? scheduleDoc.slots : []
    if (existingSlots.length === 0) {
      return sendError(reply, 404, 'SLOT_NOT_FOUND', 'Schedule slots not found')
    }

    if (slotIds.length !== existingSlots.length) {
      return sendError(reply, 400, 'INVALID_SLOT_ORDER', 'slotIds must include all existing slots exactly once')
    }

    const slotById = new Map(existingSlots.map((slot) => [slot.slotId, slot]))
    const reorderedSlots = []

    for (const slotId of slotIds) {
      const slot = slotById.get(slotId)
      if (!slot) {
        return sendError(reply, 400, 'INVALID_SLOT_ORDER', `Unknown slotId: ${slotId}`)
      }
      reorderedSlots.push(slot)
    }

    const now = new Date()
    await fastify.mongo.db.collection('device_scene_schedules').updateOne(
      { deviceId: device._id },
      {
        $set: {
          slots: reorderedSlots,
          updatedAt: now
        }
      }
    )

    if (fastify.sceneWorker?.trigger) await fastify.sceneWorker.trigger()

    return { updated: true, slotIds }
  })

  // PUT /devices/:id/scene-schedule/slots/:slotId — update a slot
  fastify.put('/:id/scene-schedule/slots/:slotId', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Update scene schedule slot',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id', 'slotId'],
        properties: { id: { type: 'string' }, slotId: { type: 'string' } }
      },
      body: {
        type: 'object',
        required: ['sceneId', 'startTime', 'endTime', 'days'],
        additionalProperties: false,
        properties: {
          sceneId: { type: 'string' },
          startTime: { type: 'string' },
          endTime: { type: 'string' },
          days: { type: 'array', items: { type: 'string' } },
          enabled: { type: 'boolean' },
          sceneVersionPolicy: { type: 'string', enum: ['follow_active', 'pinned'] },
          sceneVersion: { type: 'integer', minimum: 1 }
        }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    if (!validateSlotBody(request.body, reply)) return

    const { slotId } = request.params
    const { sceneId, startTime, endTime, days, enabled, sceneVersionPolicy = 'follow_active', sceneVersion } = request.body

    const sceneObjectId = new ObjectId(sceneId)
    const scene = await fastify.mongo.db.collection('scenes').findOne({ _id: sceneObjectId })
    if (!scene) return sendError(reply, 404, 'SCENE_NOT_FOUND', 'Scene not found')

    const isAdmin = request.authUser?.role === 'admin'
    const ownsScene = scene.ownerId && String(scene.ownerId) === String(request.authUser?._id)
    if (!isAdmin && scene.scope !== 'global' && !ownsScene) {
      return sendError(reply, 404, 'SCENE_NOT_FOUND', 'Scene not found')
    }

    const now = new Date()
    const sceneName = typeof scene.name === 'string' && scene.name.trim().length > 0
      ? scene.name.trim().slice(0, 80)
      : 'Scene'
    const result = await fastify.mongo.db.collection('device_scene_schedules').updateOne(
      { deviceId: device._id, 'slots.slotId': slotId },
      {
        $set: {
          'slots.$.label': sceneName,
          'slots.$.sceneId': sceneObjectId,
          'slots.$.timezone': (typeof scene.timezone === 'string' && scene.timezone.trim().length > 0) ? scene.timezone.trim() : 'UTC',
          'slots.$.sceneVersionPolicy': sceneVersionPolicy,
          'slots.$.sceneVersion': sceneVersionPolicy === 'pinned' ? sceneVersion : null,
          'slots.$.startTime': startTime,
          'slots.$.endTime': endTime,
          'slots.$.days': days,
          'slots.$.enabled': enabled !== false,
          updatedAt: now
        }
      }
    )

    if (result.matchedCount === 0) {
      return sendError(reply, 404, 'SLOT_NOT_FOUND', 'Schedule slot not found')
    }

    if (fastify.sceneWorker?.trigger) await fastify.sceneWorker.trigger()

    return { slotId, updated: true }
  })

  // DELETE /devices/:id/scene-schedule/slots/:slotId — delete a slot
  fastify.delete('/:id/scene-schedule/slots/:slotId', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Delete scene schedule slot',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id', 'slotId'],
        properties: { id: { type: 'string' }, slotId: { type: 'string' } }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return

    const { slotId } = request.params
    const now = new Date()

    const result = await fastify.mongo.db.collection('device_scene_schedules').updateOne(
      { deviceId: device._id },
      {
        $pull: { slots: { slotId } },
        $set: { updatedAt: now }
      }
    )

    if (result.matchedCount === 0) {
      return sendError(reply, 404, 'SLOT_NOT_FOUND', 'Schedule slot not found')
    }

    if (fastify.sceneWorker?.trigger) await fastify.sceneWorker.trigger()

    reply.code(204).send()
  })

  // Register telemetry routes as sub-plugin under /:id/telemetry/*
  await fastify.register(require('./telemetry'), { prefix: '/:id/telemetry' })
}

module.exports = deviceRoutes
