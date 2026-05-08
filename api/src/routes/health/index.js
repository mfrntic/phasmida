'use strict'

async function healthRoutes (fastify) {
  // GET /health - Public health check endpoint
  fastify.get('/', {
    schema: {
      tags: ['Health'],
      summary: 'Service health check',
      description: 'Returns basic service metadata and uptime. Public endpoint, no authentication required.'
    }
  }, async (request, reply) => {
    const sceneWorker = fastify.sceneWorker && typeof fastify.sceneWorker.getStatus === 'function'
      ? fastify.sceneWorker.getStatus()
      : { enabled: false, running: false }

    return {
      service: fastify.config.SERVICE_NAME,
      version: fastify.config.VERSION,
      environment: fastify.config.NODE_ENV,
      uptime_seconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      scene_worker: sceneWorker
    }
  })
}

module.exports = healthRoutes
