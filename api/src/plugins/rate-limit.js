'use strict'

const fp = require('fastify-plugin')
const fastifyRateLimit = require('@fastify/rate-limit')

module.exports = fp(
  async function rateLimitPlugin (fastify) {
    await fastify.register(fastifyRateLimit, {
      global: false
    })
  },
  { name: 'phasmida-rate-limit', dependencies: ['phasmida-env'] }
)