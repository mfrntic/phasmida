'use strict'

const fp = require('fastify-plugin')
const fastifyEnv = require('@fastify/env')

const schema = {
  type: 'object',
  required: ['PORT', 'NODE_ENV', 'MONGO_URI', 'MONGO_DB', 'SERVICE_NAME', 'VERSION', 'JWT_SECRET'],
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
