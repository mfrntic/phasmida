'use strict'

const fp = require('fastify-plugin')
const fastifyEnv = require('@fastify/env')

const schema = {
  type: 'object',
  required: ['PORT', 'NODE_ENV', 'MONGO_URI', 'MONGO_DB', 'SERVICE_NAME', 'VERSION', 'JWT_SECRET', 'MQTT_BACKEND_PASSWORD', 'AZURE_STORAGE_CONNECTION_STRING'],
  properties: {
    PORT: {
      type: 'integer',
      default: 3000
    },
    NODE_ENV: {
      type: 'string',
      default: 'development'
    },
    MONGO_URI: {
      type: 'string'
    },
    MONGO_DB: {
      type: 'string',
      default: 'phasmida'
    },
    SERVICE_NAME: {
      type: 'string',
      default: 'phasmida-api'
    },
    VERSION: {
      type: 'string',
      default: '0.1.0'
    },
    JWT_SECRET: {
      type: 'string',
      minLength: 16
    },
    MQTT_BACKEND_PASSWORD: {
      type: 'string',
      minLength: 8
    },
    AZURE_STORAGE_CONNECTION_STRING: {
      type: 'string',
      minLength: 20
    },
    AZURE_STORAGE_CONTAINER: {
      type: 'string',
      default: 'phasmida'
    },
    MQTT_BROKER_URL: {
      type: 'string',
      default: 'mqtt://localhost:1883'
    },
    JWT_EXPIRES_IN: {
      type: 'string',
      default: '1h'
    },
    EMAIL_VERIFICATION_TOKEN_TTL_MINUTES: {
      type: 'integer',
      default: 60
    },
    AUTH_EXPOSE_VERIFICATION_TOKEN: {
      type: 'boolean',
      default: false
    },
    AUTH_LOGIN_RATE_LIMIT_MAX: {
      type: 'integer',
      default: 10
    },
    AUTH_LOGIN_RATE_LIMIT_WINDOW_MS: {
      type: 'integer',
      default: 60000
    },
    AUTH_VERIFY_EMAIL_RATE_LIMIT_MAX: {
      type: 'integer',
      default: 30
    },
    AUTH_VERIFY_EMAIL_RATE_LIMIT_WINDOW_MS: {
      type: 'integer',
      default: 60000
    },
    SMTP_HOST: {
      type: 'string',
      default: ''
    },
    SMTP_PORT: {
      type: 'integer',
      default: 587
    },
    SMTP_SECURE: {
      type: 'boolean',
      default: false
    },
    SMTP_USER: {
      type: 'string',
      default: ''
    },
    SMTP_PASS: {
      type: 'string',
      default: ''
    },
    EMAIL_FROM: {
      type: 'string',
      default: ''
    },
    APP_BASE_URL: {
      type: 'string',
      default: 'http://localhost:3000'
    },
    PROBE_INACTIVE_MINUTES: {
      type: 'integer',
      default: 10
    },
    SCENES_ENABLED: {
      type: 'boolean',
      default: true
    },
    CLIMATE_ROLLUP_ENABLED: {
      type: 'boolean',
      default: true
    },
    SCENES_TICK_MS: {
      type: 'integer',
      default: 5000
    },
    SCENES_REFRESH_BEFORE_MS: {
      type: 'integer',
      default: 600000
    },
    CAMERA_STREAM_TOKEN_TTL_MINUTES: {
      type: 'integer',
      default: 5
    },
    CAMERA_STREAM_TOKEN_CLEANUP_MS: {
      type: 'integer',
      default: 60000
    },
    CAMERA_STREAM_FRAME_POLL_MS: {
      type: 'integer',
      default: 150
    },
    // POST /devices/enroll (firmware exchanges its pairing code for the API key).
    DEVICE_ENROLL_RATE_LIMIT_MAX: {
      type: 'integer',
      default: 10
    },
    DEVICE_ENROLL_RATE_LIMIT_WINDOW_MS: {
      type: 'integer',
      default: 600000
    },
    // OTA (spec-ota-firmware-update.md §9). Public keys only: the backend never
    // holds the signing key. When set, a release whose signature does not
    // verify is refused at registration. "\n" escapes are accepted.
    OTA_SIGNING_PUBKEY_PEM: {
      type: 'string',
      default: ''
    },
    OTA_SIGNING_PUBKEY2_PEM: {
      type: 'string',
      default: ''
    },
    // Lab only: allow http:// release URLs (devices built with PHASMIDA_OTA_DEV=1).
    OTA_ALLOW_HTTP_URLS: {
      type: 'boolean',
      default: false
    },
    // Public origin of this API as devices see it. Images uploaded in the portal
    // are served at <OTA_IMAGE_BASE_URL>/firmware/images/...; the certificate
    // must chain to ISRG Root X1 (Let's Encrypt), which the firmware trusts.
    OTA_IMAGE_BASE_URL: {
      type: 'string',
      default: 'https://api.phasmida.eu'
    },
    // Largest accepted upload; the biggest OTA slot (core_s3) is 6.25 MB.
    OTA_IMAGE_MAX_BYTES: {
      type: 'integer',
      default: 6553600
    },
    // Rollout worker tick; 0 disables the timer (tests drive it by hand).
    OTA_ROLLOUT_TICK_MS: {
      type: 'integer',
      default: 15000
    }
  }
}

module.exports = fp(
  async function envPlugin (fastify) {
    await fastify.register(fastifyEnv, {
      confKey: 'config',
      schema
    })
  },
  { name: 'phasmida-env' }
)
