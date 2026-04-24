'use strict'

const Fastify = require('fastify')

async function buildApp (opts = {}) {
  const fastify = Fastify({
    logger: {
      level: process.env.NODE_ENV === 'production' ? 'info' : 'debug'
    },
    ...opts
  })

  await fastify.register(require('./plugins/env'))
  await fastify.register(require('./plugins/mongodb'))

  await fastify.register(require('./routes/test'), { prefix: '/test' })

  return fastify
}

module.exports = buildApp
