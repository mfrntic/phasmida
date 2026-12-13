'use strict'

const crypto = require('node:crypto')
const bcrypt = require('bcryptjs')
const { selfUserView } = require('../../schemas/user')
const { sendError } = require('../../utils/http-errors')
const { buildApiKeyService } = require('../../services/api-key-service')
const { getMaxApiKeys } = require('../../services/plan-catalog')
const {
  deleteBlobIfExists,
  getBlobUrl,
  getContainerName,
  uploadBlobBuffer
} = require('../../utils/azure-blob')

const SALT_ROUNDS = 12
const CHANGE_PASSWORD_RATE_LIMIT_MAX = 5
const CHANGE_PASSWORD_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000
const AVATAR_MAX_BYTES = 2 * 1024 * 1024
const AVATAR_PATH_PREFIX = '/users/public/avatars/'
const AVATAR_FILE_NAME_RE = /^[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|gif)$/

const AVATAR_MIME_TO_EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif'
}

function toSelfUserView (user) {
  return {
    id: user._id,
    email: user.email,
    role: user.role,
    display_name: user.display_name ?? null,
    avatar_url: user.avatar_url ?? null,
    locale: user.locale ?? 'en',
    timezone: user.timezone ?? 'Europe/Zagreb',
    phone: user.phone ?? null,
    subscriptionTier: user.subscriptionTier ?? 'free',
    status: user.active === false ? 'inactive' : 'active',
    email_verified: Boolean(user.email_verified),
    email_verified_at: user.email_verified_at ?? null,
    created_at: user.created_at,
    updated_at: user.updated_at
  }
}

function normalizeNullableString (value, maxLength) {
  if (value === null || value === undefined) return null
  const normalized = String(value).trim()
  if (!normalized) return null
  if (normalized.length > maxLength) return { error: `Must be at most ${maxLength} characters` }
  return normalized
}

function parseImageDataUrl (value) {
  const raw = String(value || '').trim()
  const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([a-zA-Z0-9+/=\r\n]+)$/.exec(raw)
  if (!match) {
    return { ok: false, message: 'Avatar must be a valid base64 image data URL' }
  }

  const base64 = match[2].replace(/\s+/g, '')
  let buffer
  try {
    buffer = Buffer.from(base64, 'base64')
  } catch {
    return { ok: false, message: 'Avatar encoding is invalid' }
  }

  if (!buffer || buffer.length === 0) {
    return { ok: false, message: 'Avatar image is empty' }
  }

  if (buffer.length > AVATAR_MAX_BYTES) {
    return { ok: false, message: 'Avatar image is too large (max 2MB)' }
  }

  return { ok: true, mimeType: match[1].toLowerCase(), buffer }
}

function resolveStoredAvatarBlobNameFromUrl (avatarUrl, containerName) {
  if (!avatarUrl) return null

  let pathname = String(avatarUrl)
  if (/^https?:\/\//.test(pathname)) {
    try {
      const parsed = new URL(pathname)
      const cleanPath = parsed.pathname.replace(/^\/+/, '')
      const firstSlash = cleanPath.indexOf('/')
      if (firstSlash < 0) return null
      const urlContainer = cleanPath.slice(0, firstSlash)
      if (urlContainer !== containerName) return null

      const blobName = decodeURIComponent(cleanPath.slice(firstSlash + 1))
      if (!blobName.startsWith('avatars/')) return null

      const fileName = blobName.slice('avatars/'.length)
      if (!AVATAR_FILE_NAME_RE.test(fileName)) return null

      return blobName
    } catch {
      return null
    }
  }

  if (!pathname.startsWith(AVATAR_PATH_PREFIX)) {
    return null
  }

  const fileName = pathname.slice(AVATAR_PATH_PREFIX.length)
  if (!AVATAR_FILE_NAME_RE.test(fileName)) {
    return null
  }

  return `avatars/${fileName}`
}

async function userRoutes (fastify) {
  const users = () => fastify.mongo.db.collection('users')
  const apiKeyService = buildApiKeyService(fastify)

  fastify.get('/public/avatars/:fileName', {
    schema: {
      tags: ['Users'],
      summary: 'Get public avatar image',
      description: 'Serves a previously uploaded user avatar image by file name.',
      params: {
        type: 'object',
        required: ['fileName'],
        properties: {
          fileName: { type: 'string', minLength: 5, maxLength: 128 }
        }
      }
    }
  }, async (request, reply) => {
    const fileName = String(request.params.fileName || '')
    if (!AVATAR_FILE_NAME_RE.test(fileName)) {
      return sendError(reply, 400, 'INVALID_AVATAR_FILE', 'Avatar file name is invalid')
    }

    const avatarUrl = getBlobUrl({
      config: fastify.config,
      blobName: `avatars/${fileName}`
    })

    return reply.redirect(302, avatarUrl)
  })

  fastify.get('/me', {
    preHandler: [fastify.verifyUserJwt],
    schema: {
      tags: ['Users'],
      summary: 'Get current user profile',
      description: 'Returns the full current user profile for the authenticated user.',
      security: [{ bearerUserAuth: [] }],
      response: {
        200: {
          description: 'Current user profile',
          ...selfUserView
        }
      }
    }
  }, async (request, reply) => {
    const user = await users().findOne({ _id: request.authUser._id })
    if (!user) {
      return sendError(reply, 404, 'USER_NOT_FOUND', 'User not found')
    }

    return toSelfUserView(user)
  })

  fastify.patch('/me', {
    preHandler: [fastify.verifyUserJwt],
    schema: {
      tags: ['Users'],
      summary: 'Update current user profile',
      description: 'Updates editable profile fields for the currently authenticated user.',
      security: [{ bearerUserAuth: [] }],
      body: {
        type: 'object',
        additionalProperties: false,
        minProperties: 1,
        properties: {
          display_name: { type: ['string', 'null'], minLength: 0, maxLength: 100 },
          locale: { type: ['string', 'null'], minLength: 0, maxLength: 20 },
          timezone: { type: ['string', 'null'], minLength: 0, maxLength: 64 },
          phone: { type: ['string', 'null'], minLength: 0, maxLength: 32 },
          avatar_url: { type: ['string', 'null'], minLength: 0, maxLength: 4000000 }
        }
      },
      response: {
        200: {
          description: 'Updated user profile',
          ...selfUserView
        }
      }
    }
  }, async (request, reply) => {
    const updates = {}

    if (Object.prototype.hasOwnProperty.call(request.body, 'display_name')) {
      const result = normalizeNullableString(request.body.display_name, 100)
      if (result && result.error) {
        return sendError(reply, 400, 'INVALID_DISPLAY_NAME', result.error)
      }
      updates.display_name = result
    }

    if (Object.prototype.hasOwnProperty.call(request.body, 'locale')) {
      const result = normalizeNullableString(request.body.locale, 20)
      if (result && result.error) {
        return sendError(reply, 400, 'INVALID_LOCALE', result.error)
      }
      updates.locale = result || 'en'
    }

    if (Object.prototype.hasOwnProperty.call(request.body, 'timezone')) {
      const result = normalizeNullableString(request.body.timezone, 64)
      if (result && result.error) {
        return sendError(reply, 400, 'INVALID_TIMEZONE', result.error)
      }
      updates.timezone = result || 'Europe/Zagreb'
    }

    if (Object.prototype.hasOwnProperty.call(request.body, 'phone')) {
      const result = normalizeNullableString(request.body.phone, 32)
      if (result && result.error) {
        return sendError(reply, 400, 'INVALID_PHONE', result.error)
      }
      updates.phone = result
    }

    if (Object.prototype.hasOwnProperty.call(request.body, 'avatar_url')) {
      const value = request.body.avatar_url
      if (value === null || String(value).trim() === '') {
        updates.avatar_url = null
      } else {
        const normalized = String(value).trim()
        if (!/^https?:\/\//.test(normalized) && !normalized.startsWith('data:image/')) {
          return sendError(reply, 400, 'INVALID_AVATAR_URL', 'Avatar URL must be http(s) or data:image/...')
        }
        updates.avatar_url = normalized
      }
    }

    if (Object.keys(updates).length === 0) {
      return sendError(reply, 400, 'EMPTY_UPDATE', 'Provide at least one editable field')
    }

    updates.updated_at = new Date()

    const updated = await users().findOneAndUpdate(
      { _id: request.authUser._id },
      { $set: updates },
      { returnDocument: 'after' }
    )

    if (!updated) {
      return sendError(reply, 404, 'USER_NOT_FOUND', 'User not found')
    }

    return toSelfUserView(updated)
  })

  fastify.post('/me/change-password', {
    preHandler: [fastify.verifyUserJwt],
    config: {
      rateLimit: {
        max: CHANGE_PASSWORD_RATE_LIMIT_MAX,
        timeWindow: CHANGE_PASSWORD_RATE_LIMIT_WINDOW_MS
      }
    },
    schema: {
      tags: ['Users'],
      summary: 'Change current user password',
      description: 'Changes password for currently authenticated user after validating current password.',
      security: [{ bearerUserAuth: [] }],
      body: {
        type: 'object',
        required: ['current_password', 'new_password'],
        additionalProperties: false,
        properties: {
          current_password: { type: 'string', minLength: 1 },
          new_password: { type: 'string', minLength: 8 }
        }
      },
      response: {
        200: {
          description: 'Password changed',
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            message: { type: 'string' }
          }
        }
      }
    }
  }, async (request, reply) => {
    const { current_password, new_password } = request.body

    if (current_password === new_password) {
      return sendError(reply, 400, 'PASSWORD_UNCHANGED', 'New password must be different from current password')
    }

    const user = await users().findOne({ _id: request.authUser._id })
    if (!user) {
      return sendError(reply, 404, 'USER_NOT_FOUND', 'User not found')
    }

    const currentValid = await bcrypt.compare(current_password, user.password_hash)
    if (!currentValid) {
      return sendError(reply, 400, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect')
    }

    const nextPasswordHash = await bcrypt.hash(new_password, SALT_ROUNDS)

    await users().updateOne(
      { _id: request.authUser._id },
      {
        $set: {
          password_hash: nextPasswordHash,
          updated_at: new Date()
        }
      }
    )

    return {
      success: true,
      message: 'Password changed successfully'
    }
  })

  fastify.post('/me/avatar', {
    preHandler: [fastify.verifyUserJwt],
    schema: {
      tags: ['Users'],
      summary: 'Upload avatar image',
      description: 'Uploads avatar from an image data URL and stores it in Azure Blob Storage.',
      security: [{ bearerUserAuth: [] }],
      body: {
        type: 'object',
        required: ['image_data_url'],
        additionalProperties: false,
        properties: {
          image_data_url: { type: 'string', minLength: 32, maxLength: 4000000 }
        }
      },
      response: {
        200: {
          description: 'Avatar updated',
          type: 'object',
          properties: {
            avatar_url: { type: ['string', 'null'] }
          }
        }
      }
    }
  }, async (request, reply) => {
    const parsed = parseImageDataUrl(request.body.image_data_url)
    if (!parsed.ok) {
      return sendError(reply, 400, 'INVALID_AVATAR_IMAGE', parsed.message)
    }

    const extension = AVATAR_MIME_TO_EXT[parsed.mimeType]
    if (!extension) {
      return sendError(reply, 400, 'INVALID_AVATAR_IMAGE', 'Avatar image type is not supported')
    }

    const existingUser = await users().findOne({ _id: request.authUser._id })
    if (!existingUser) {
      return sendError(reply, 404, 'USER_NOT_FOUND', 'User not found')
    }

    const fileName = `${request.authUser._id}-${Date.now()}-${crypto.randomUUID()}.${extension}`
    const blobName = `avatars/${fileName}`
    const upload = await uploadBlobBuffer({
      config: fastify.config,
      blobName,
      buffer: parsed.buffer,
      contentType: parsed.mimeType
    })

    const avatarPath = upload.url

    const updated = await users().findOneAndUpdate(
      { _id: request.authUser._id },
      {
        $set: {
          avatar_url: avatarPath,
          updated_at: new Date()
        }
      },
      { returnDocument: 'after' }
    )

    if (!updated) {
      await deleteBlobIfExists({ config: fastify.config, blobName })
      return sendError(reply, 404, 'USER_NOT_FOUND', 'User not found')
    }

    const containerName = getContainerName(fastify.config)
    const previousAvatarBlobName = resolveStoredAvatarBlobNameFromUrl(existingUser.avatar_url, containerName)
    if (previousAvatarBlobName && previousAvatarBlobName !== blobName) {
      await deleteBlobIfExists({ config: fastify.config, blobName: previousAvatarBlobName })
    }

    return {
      avatar_url: updated.avatar_url ?? null
    }
  })

  // ---------------------------------------------------------------------------
  // /users/me/api-keys — user-owned API key issuance & revocation
  // ---------------------------------------------------------------------------

  const apiKeyView = {
    type: 'object',
    properties: {
      id: { type: 'string' },
      api_key: { type: ['string', 'null'] },
      label: { type: ['string', 'null'] },
      status: { type: 'string' },
      device_type: { type: ['string', 'null'] },
      notes: { type: ['string', 'null'] },
      created_at: { type: ['string', 'null'], format: 'date-time' },
      revoked_at: { type: ['string', 'null'], format: 'date-time' },
      bound_device_id: { type: ['string', 'null'] },
      bound_device_label: { type: ['string', 'null'] },
      bound_device_status: { type: ['string', 'null'] },
      bound_device_type: { type: ['string', 'null'] },
      bound_fw_target: { type: ['string', 'null'] },
      bound_hardware_type: { type: ['string', 'null'] },
      pairing_code: { type: ['string', 'null'], description: 'Pairing code of the key\'s device: enter it in the device\'s Wi-Fi setup portal.' },
      bound_mac_address: { type: ['string', 'null'], description: 'MAC of the hardware that enrolled with this key (null until it does).' },
      enrolled_at: { type: ['string', 'null'], format: 'date-time' },
      last_seen_at: { type: ['string', 'null'], format: 'date-time' }
    }
  }

  fastify.get('/me/api-keys', {
    preHandler: [fastify.verifyUserJwt],
    schema: {
      tags: ['Users'],
      summary: 'List my API keys',
      security: [{ bearerUserAuth: [] }],
      response: {
        200: {
          type: 'object',
          properties: {
            limit: { type: 'integer' },
            active_count: { type: 'integer' },
            items: { type: 'array', items: apiKeyView }
          }
        }
      }
    }
  }, async (request) => {
    const user = await users().findOne({ _id: request.authUser._id })
    const items = await apiKeyService.listForUser(user._id)
    const active_count = items.filter((k) => k.status === 'active').length
    return {
      limit: getMaxApiKeys(user),
      active_count,
      items
    }
  })

  fastify.post('/me/api-keys', {
    preHandler: [fastify.verifyUserJwt],
    schema: {
      tags: ['Users'],
      summary: 'Create a new API key',
      security: [{ bearerUserAuth: [] }],
      body: {
        type: 'object',
        required: ['label'],
        additionalProperties: false,
        properties: {
          label: { type: 'string', minLength: 1, maxLength: 120 },
          device_type: { type: ['string', 'null'], maxLength: 64 },
          notes: { type: ['string', 'null'], maxLength: 500 }
        }
      },
      response: {
        201: {
          type: 'object',
          properties: {
            api_key: { type: 'string', description: 'Plaintext key — shown only once' },
            key: apiKeyView
          }
        }
      }
    }
  }, async (request, reply) => {
    const user = await users().findOne({ _id: request.authUser._id })
    try {
      const { doc, plain_api_key } = await apiKeyService.createKey({
        user,
        label: request.body.label,
        deviceType: request.body.device_type ?? null,
        notes: request.body.notes ?? null,
        createdBy: 'user'
      })
      // The device record comes with the key, so its pairing code is known
      // before the hardware has ever connected.
      const withDevice = await apiKeyService.ensureDeviceForKey(doc)
      reply.code(201)
      return { api_key: plain_api_key, key: apiKeyService.toUserView(withDevice || doc) }
    } catch (err) {
      if (err.code === 'API_KEY_LIMIT_REACHED') {
        return reply.code(403).send({
          error: {
            code: 'API_KEY_LIMIT_REACHED',
            message: 'API key limit reached. Revoke an unused key or contact support for a higher limit.',
            details: err.details
          }
        })
      }
      throw err
    }
  })

  // Keys created before pairing codes came with the key have no device record
  // until the hardware first connects; this creates it (and its pairing code).
  fastify.post('/me/api-keys/:id/pairing-code', {
    preHandler: [fastify.verifyUserJwt],
    schema: {
      tags: ['Users'],
      summary: 'Get the pairing code of one of my API keys',
      description: 'Creates the device record of an active key if it has none yet and returns the key with its pairing code. Idempotent.',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'string', minLength: 1 } }
      },
      response: {
        200: apiKeyView
      }
    }
  }, async (request, reply) => {
    const apiKeyDoc = await apiKeyService.getByIdForUser(request.params.id, request.authUser._id)
    if (!apiKeyDoc) {
      return sendError(reply, 404, 'API_KEY_NOT_FOUND', 'API key not found')
    }
    if (apiKeyDoc.status !== 'active') {
      return sendError(reply, 409, 'API_KEY_NOT_ACTIVE', 'Revoked keys have no pairing code')
    }
    return apiKeyService.toUserView(await apiKeyService.ensureDeviceForKey(apiKeyDoc))
  })

  fastify.post('/me/api-keys/:id/revoke', {
    preHandler: [fastify.verifyUserJwt],
    schema: {
      tags: ['Users'],
      summary: 'Revoke one of my API keys',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'string', minLength: 1 } }
      },
      response: {
        200: apiKeyView
      }
    }
  }, async (request, reply) => {
    const apiKeyDoc = await apiKeyService.getByIdForUser(request.params.id, request.authUser._id)
    if (!apiKeyDoc) {
      return sendError(reply, 404, 'API_KEY_NOT_FOUND', 'API key not found')
    }
    const updated = await apiKeyService.revokeKey({
      apiKeyDoc,
      actorUserId: request.authUser._id
    })
    return apiKeyService.toUserView(updated)
  })

  fastify.delete('/me/api-keys/:id', {
    preHandler: [fastify.verifyUserJwt],
    schema: {
      tags: ['Users'],
      summary: 'Delete one of my API keys (revoked and unlinked only)',
      security: [{ bearerUserAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'string', minLength: 1 } }
      },
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' }
          }
        }
      }
    }
  }, async (request, reply) => {
    const result = await apiKeyService.deleteKeyByIdForUser(request.params.id, request.authUser._id)
    if (!result.ok) {
      if (result.reason === 'not_found') {
        return sendError(reply, 404, 'API_KEY_NOT_FOUND', 'API key not found')
      }
      return sendError(
        reply,
        409,
        'API_KEY_DELETE_FORBIDDEN',
        'Only revoked and unlinked API keys can be deleted'
      )
    }
    return { success: true }
  })
}

module.exports = userRoutes
