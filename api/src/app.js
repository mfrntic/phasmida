'use strict'

const Fastify = require('fastify')

async function buildApp (opts = {}) {
  const fastify = Fastify({
    logger: {
      level: process.env.NODE_ENV === 'production' ? 'info' : 'debug'
    },
    ajv: {
      customOptions: {
        // Allow OpenAPI annotation keywords in request schemas without breaking AJV strict mode
        keywords: ['example']
      }
    },
    ...opts
  })

  await fastify.register(require('./plugins/env'))
  await fastify.register(require('./plugins/cors'))
  await fastify.register(require('./plugins/swagger'))
  await fastify.register(require('./plugins/rate-limit'))
  await fastify.register(require('./plugins/mongodb'))
  await fastify.register(require('./plugins/mqtt-client'))
  await fastify.register(require('./plugins/scene-worker'))
  await fastify.register(require('./plugins/climate-worker'))
  await fastify.register(require('./plugins/firmware-rollouts'))
  await fastify.register(require('./plugins/user-auth'))
  await fastify.register(require('./plugins/device-auth'))
  await fastify.register(require('./plugins/websocket'))
  await fastify.register(require('./plugins/camera-registry'))

  await fastify.register(require('./routes/health'), { prefix: '/health' })
  await fastify.register(require('./routes/auth'), { prefix: '/auth' })
  await fastify.register(require('./routes/users'), { prefix: '/users' })
  await fastify.register(require('./routes/devices'), { prefix: '/devices' })
  await fastify.register(require('./routes/firmware/device'), { prefix: '/devices' })
  await fastify.register(require('./routes/devices/enroll'), { prefix: '/devices' })
  await fastify.register(require('./routes/cameras'), { prefix: '/cameras' })
  await fastify.register(require('./routes/cameras/ws'), { prefix: '/ws/camera' })
  await fastify.register(require('./routes/portal'), { prefix: '/ws/portal' })
  await fastify.register(require('./routes/biosystem'), { prefix: '/biosystem' })
  await fastify.register(require('./routes/admin'), { prefix: '/admin' })
  await fastify.register(require('./routes/firmware/admin'), { prefix: '/admin/firmware' })
  await fastify.register(require('./routes/firmware/images'), { prefix: '/firmware/images' })
  await fastify.register(require('./routes/telemetry'), { prefix: '/telemetry' })
  await fastify.register(require('./routes/internal'), { prefix: '/internal' })
  await fastify.register(require('./routes/alerts'), { prefix: '/alerts' })
  await fastify.register(require('./routes/alerts/admin'), { prefix: '/admin/alerts' })
  await fastify.register(require('./routes/scenes'), { prefix: '/scenes' })

  return fastify
}

module.exports = buildApp

