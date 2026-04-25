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
  await fastify.register(require('./plugins/rate-limit'))
  await fastify.register(require('./plugins/mongodb'))
  await fastify.register(require('./plugins/user-auth'))
  await fastify.register(require('./plugins/device-auth'))

  await fastify.register(require('./routes/test'), { prefix: '/test' })
  await fastify.register(require('./routes/auth'), { prefix: '/auth' })
  await fastify.register(require('./routes/admin'), { prefix: '/admin' })
  await fastify.register(require('./routes/telemetry'), { prefix: '/telemetry' })

  return fastify
}

module.exports = buildApp
