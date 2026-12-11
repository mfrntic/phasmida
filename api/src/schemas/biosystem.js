'use strict'

const biosystemFields = {
  id: { type: 'string', description: 'MongoDB ObjectId.' },
  owner_id: { type: 'string', description: 'Owner user id.' },
  label: { type: 'string', description: 'Bioactive system display label.' },
  name: { type: 'string', description: 'Deprecated alias of `label` kept for backward compatibility.' },
  parent_id: { type: 'string', nullable: true, description: 'Direct parent biosystem id (null for lineage root).' },
  derived_at: { type: 'string', format: 'date-time', nullable: true, description: 'Date/time when this biosystem was derived from parent.' },
  derivation_note: { type: 'string', nullable: true, description: 'Optional free-form note about derivation.' },
  child_count: { type: 'integer', minimum: 0, description: 'Computed number of direct derived biosystems.' },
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
  order_index: { type: 'integer', nullable: true, minimum: 0, description: 'Manual display order index for dashboard lists.' },
  climate_day_window: {
    type: 'object',
    nullable: true,
    description: 'Local hours counted as "day" in climate statistics (lights on). Default 08:00–20:00.',
    properties: {
      start: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' },
      end: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' }
    }
  },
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
  properties: pick('id', 'label', 'name', 'parent_id', 'derived_at', 'derivation_note', 'child_count', 'species', 'targets', 'biosystem_type', 'description', 'hero_image_url', 'climate_day_window', 'order_index', 'device_count', 'created_at', 'updated_at')
}

const biosystemDetail = {
  type: 'object',
  properties: {
    ...pick('id', 'owner_id', 'label', 'name', 'parent_id', 'derived_at', 'derivation_note', 'child_count', 'species', 'targets', 'biosystem_type', 'description', 'hero_image_url', 'climate_day_window', 'order_index', 'device_count', 'created_at', 'updated_at'),
    ancestors: {
      type: 'array',
      items: {
        type: 'object',
        properties: pick('id', 'label')
      }
    },
    children: {
      type: 'array',
      items: {
        type: 'object',
        properties: pick('id', 'label', 'name', 'child_count', 'device_count', 'order_index', 'parent_id', 'updated_at')
      }
    }
  }
}

const biosystemMutationResponse = {
  type: 'object',
  properties: pick('id', 'label', 'name', 'parent_id', 'derived_at', 'derivation_note', 'child_count', 'species', 'targets', 'biosystem_type', 'description', 'hero_image_url', 'climate_day_window', 'order_index', 'created_at', 'updated_at')
}

module.exports = {
  biosystemListItem,
  biosystemDetail,
  biosystemMutationResponse
}

