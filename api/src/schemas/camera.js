'use strict'

const cameraFields = {
  id: { type: 'string', description: 'MongoDB ObjectId.' },
  slug: { type: 'string', description: 'Stable public camera slug used by backend streaming endpoints.' },
  name: { type: 'string', description: 'Human-readable camera name.' },
  mac: { type: 'string', description: 'Normalized camera MAC address without separators.' },
  status: { type: 'string', enum: ['offline', 'online'], description: 'Current camera connectivity status.' },
  linkedDeviceId: { type: 'string', nullable: true, description: 'Linked sensor device id.' },
  ownerId: { type: 'string', nullable: true, description: 'Admin user who created the camera record.' },
  apiKey: { type: 'string', description: 'Plaintext camera API key, shown only at creation time.' },
  createdAt: { type: 'string', format: 'date-time' },
  updatedAt: { type: 'string', format: 'date-time' }
}

function pick (...keys) {
  const result = {}
  for (const key of keys) result[key] = cameraFields[key]
  return result
}

const cameraCreateResponse = {
  type: 'object',
  properties: pick('id', 'slug', 'name', 'mac', 'status', 'linkedDeviceId', 'ownerId', 'apiKey', 'createdAt', 'updatedAt')
}

const cameraAdminListItem = {
  type: 'object',
  properties: pick('id', 'slug', 'name', 'mac', 'status', 'linkedDeviceId', 'ownerId', 'createdAt', 'updatedAt')
}

const cameraAdminDetailItem = {
  type: 'object',
  properties: pick('id', 'slug', 'name', 'mac', 'status', 'linkedDeviceId', 'ownerId', 'createdAt', 'updatedAt')
}

const cameraAdminListResponse = {
  type: 'object',
  properties: {
    data: {
      type: 'array',
      items: cameraAdminListItem
    },
    total: { type: 'integer', minimum: 0 },
    page: { type: 'integer', minimum: 1 },
    limit: { type: 'integer', minimum: 1 }
  }
}

const cameraStreamTokenResponse = {
  type: 'object',
  properties: {
    token: { type: 'string', description: 'Short-lived stream token used in MJPEG and snapshot URLs.' },
    expiresAt: { type: 'string', format: 'date-time', description: 'UTC expiry timestamp for the issued token.' }
  }
}

module.exports = {
  cameraCreateResponse,
  cameraAdminListItem,
  cameraAdminDetailItem,
  cameraAdminListResponse,
  cameraStreamTokenResponse
}