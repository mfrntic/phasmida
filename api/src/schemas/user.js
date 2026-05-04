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
  status: { type: 'string', enum: ['active', 'inactive'] },
  email_verified: { type: 'boolean' },
  email_verified_at: { type: 'string', format: 'date-time', nullable: true },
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
  properties: pick('id', 'email', 'role', 'status', 'email_verified', 'email_verified_at', 'created_at', 'updated_at')
}

/**
 * GET /admin/users/:id and PATCH responses — detailed user view.
 */
const adminUserDetail = {
  type: 'object',
  properties: pick('id', 'email', 'role', 'status', 'email_verified', 'email_verified_at', 'created_at', 'updated_at')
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

module.exports = {
  adminUserListItem,
  adminUserDetail,
  adminUserListResponse
}
