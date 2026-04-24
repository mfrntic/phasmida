'use strict'

const fp = require('fastify-plugin')
const fastifyEnv = require('@fastify/env')

const schema = {
  type: 'object',
  required: ['PORT', 'NODE_ENV', 'MONGO_URI', 'MONGO_DB', 'SERVICE_NAME', 'VERSION'],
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
