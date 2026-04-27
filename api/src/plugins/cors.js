'use strict'

const fp = require('fastify-plugin')
const fastifyCors = require('@fastify/cors')

module.exports = fp(async (fastify, opts) => {
  await fastify.register(fastifyCors, {
    origin: true, // Allow all origins
    credentials: true
  })
})
