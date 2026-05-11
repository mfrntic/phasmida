'use strict'

const fp = require('fastify-plugin')
const fastifyWebsocket = require('@fastify/websocket')

module.exports = fp(
  async function websocketPlugin (fastify) {
    await fastify.register(fastifyWebsocket)
  },
  { name: 'phasmida-websocket', dependencies: ['phasmida-env'] }
)