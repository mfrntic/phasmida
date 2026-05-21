'use strict'

const biosystemFields = {
  id: { type: 'string', description: 'MongoDB ObjectId.' },
  owner_id: { type: 'string', description: 'Owner user id.' },
  label: { type: 'string', description: 'Bioactive system display label.' },
  name: { type: 'string', description: 'Deprecated alias of `label` kept for backward compatibility.' },
  species: { type: 'string', nullable: true, description: 'Species shown in the portal.' },
  targets: {
    type: 'array',
    nullable: true,
    description: 'Dynamic list of metric targets (temperature, humidity, soil_moisture, light, …).',
    items: {
      type: 'object',
      properties: {
        metric: { type: 'string', minLength: 1, maxLength: 80, description: 'Sensor metric key, e.g. temperature, humidity, soil_moisture.' },
        min: { type: 'number' },
        max: { type: 'number' },
        unit: { type: 'string', nullable: true, maxLength: 20 },
        unitFactor: {
          type: 'number',
          nullable: true,
          description: 'Multiplier for converting stored source unit to display unit (e.g. Pa -> hPa uses 0.01).'
        },
        precision: {
          type: 'integer',
          nullable: true,
          minimum: 0,
          maximum: 10,
          description: 'Number of decimal places shown in the portal for this metric.'
        }
      }
    }
  },
  // biosystem_type: preporučene vrijednosti: 'bioactive' | 'standard' | 'arboreal' | 'aquatic' | 'desert'
  biosystem_type: { type: 'string', nullable: true, description: 'Optional system classification.' },
  description: { type: 'string', nullable: true, description: 'Optional notes for this system.' },
  hero_image_url: { type: 'string', nullable: true, description: 'Azure Blob Storage URL for hero banner image.' },
  is_public: { type: 'boolean', description: 'Whether the biosystem is visible in public gallery.' },
  public_slug: { type: 'string', nullable: true, description: 'Stable public slug used for gallery detail URL.' },
  public_author_name: { type: 'string', nullable: true, description: 'Public display author for gallery cards and detail.' },
  shared_at: { type: 'string', nullable: true, format: 'date-time' },
  created_at: { type: 'string', format: 'date-time' },
  updated_at: { type: 'string', format: 'date-time' },
  device_count: { type: 'integer', minimum: 0 }
}

function pick (...keys) {
  const result = {}
  for (const k of keys) result[k] = biosystemFields[k]
  return result
}

const biosystemListItem = {
  type: 'object',
  properties: pick('id', 'label', 'name', 'species', 'targets', 'biosystem_type', 'description', 'hero_image_url', 'is_public', 'public_slug', 'public_author_name', 'shared_at', 'device_count', 'created_at', 'updated_at')
}

const biosystemDetail = {
  type: 'object',
  properties: pick('id', 'owner_id', 'label', 'name', 'species', 'targets', 'biosystem_type', 'description', 'hero_image_url', 'is_public', 'public_slug', 'public_author_name', 'shared_at', 'device_count', 'created_at', 'updated_at')
}

const biosystemMutationResponse = {
  type: 'object',
  properties: pick('id', 'label', 'name', 'species', 'targets', 'biosystem_type', 'description', 'hero_image_url', 'is_public', 'public_slug', 'public_author_name', 'shared_at', 'created_at', 'updated_at')
}

const biosystemPublicListItem = {
  type: 'object',
  properties: pick('id', 'public_slug', 'label', 'name', 'species', 'targets', 'biosystem_type', 'description', 'hero_image_url', 'public_author_name', 'shared_at', 'device_count', 'created_at', 'updated_at')
}

const biosystemPublicDetail = {
  type: 'object',
  properties: pick('id', 'public_slug', 'label', 'name', 'species', 'targets', 'biosystem_type', 'description', 'hero_image_url', 'public_author_name', 'shared_at', 'device_count', 'created_at', 'updated_at')
}

module.exports = {
  biosystemListItem,
  biosystemDetail,
  biosystemMutationResponse,
  biosystemPublicListItem,
  biosystemPublicDetail
}

