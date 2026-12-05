'use strict'

/**
 * Single source of truth for user JSON schema field definitions.
 * Use these exports in route schemas to ensure consistency across
 * all user-related admin endpoints.
 */

const userFields = {
  id: { type: 'string', description: 'MongoDB ObjectId of the user.' },
  email: { type: 'string', format: 'email' },
  role: { type: 'string', enum: ['admin', 'user'] },
  display_name: { type: 'string', nullable: true },
  avatar_url: { type: 'string', nullable: true },
  locale: { type: 'string', nullable: true },
  timezone: { type: 'string', nullable: true },
  phone: { type: 'string', nullable: true },
  subscriptionTier: { type: 'string', nullable: true },
  status: { type: 'string', enum: ['active', 'inactive'] },
  email_verified: { type: 'boolean' },
  email_verified_at: { type: 'string', format: 'date-time', nullable: true },
  plan: { type: 'string', enum: ['free', 'hobby', 'pro'] },
  api_keys_quota_override: { type: 'integer', nullable: true },
  plan_expires_at: { type: 'string', format: 'date-time', nullable: true },
  created_at: { type: 'string', format: 'date-time' },
  updated_at: { type: 'string', format: 'date-time' }
}

function pick (...keys) {
  const result = {}
  for (const k of keys) result[k] = userFields[k]
  return result
}

/**
 * GET /admin/users — list item view.
 */
const adminUserListItem = {
  type: 'object',
  properties: pick('id', 'email', 'role', 'status', 'email_verified', 'email_verified_at', 'plan', 'api_keys_quota_override', 'plan_expires_at', 'created_at', 'updated_at')
}

/**
 * GET /admin/users/:id and PATCH responses — detailed user view.
 */
const adminUserDetail = {
  type: 'object',
  properties: pick('id', 'email', 'role', 'status', 'email_verified', 'email_verified_at', 'plan', 'api_keys_quota_override', 'plan_expires_at', 'created_at', 'updated_at')
}

/**
 * GET /admin/users — paginated list response wrapper.
 */
const adminUserListResponse = {
  type: 'object',
  properties: {
    data: {
      type: 'array',
      items: adminUserListItem
    },
    total: { type: 'integer', minimum: 0 },
    limit: { type: 'integer', minimum: 1 },
    offset: { type: 'integer', minimum: 0 }
  }
}

const selfUserView = {
  type: 'object',
  properties: pick(
    'id',
    'email',
    'role',
    'display_name',
    'avatar_url',
    'locale',
    'timezone',
    'phone',
    'subscriptionTier',
    'status',
    'email_verified',
    'email_verified_at',
    'created_at',
    'updated_at'
  )
}

module.exports = {
  adminUserListItem,
  adminUserDetail,
  adminUserListResponse,
  selfUserView
}
