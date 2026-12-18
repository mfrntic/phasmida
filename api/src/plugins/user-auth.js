'use strict'

const fp = require('fastify-plugin')
const fastifyJwt = require('@fastify/jwt')
const { ObjectId } = require('mongodb')
const { sendError } = require('../utils/http-errors')

async function userAuthPlugin (fastify) {
  await fastify.register(fastifyJwt, {
    secret: fastify.config.JWT_SECRET
  })

  fastify.decorate('verifyUserJwt', async function (request, reply) {
    try {
      await request.jwtVerify()
    } catch {
      return sendError(reply, 401, 'UNAUTHORIZED', 'Missing or invalid access token')
    }

    const subject = request.user && request.user.sub
    if (!subject || !ObjectId.isValid(subject)) {
      return sendError(reply, 401, 'UNAUTHORIZED', 'Missing or invalid access token')
    }

    const user = await fastify.mongo.db.collection('users').findOne({
      _id: new ObjectId(subject)
    })

    if (!user) {
      return sendError(reply, 401, 'UNAUTHORIZED', 'Missing or invalid access token')
    }

    if (user.active === false) {
      return sendError(reply, 403, 'ACCOUNT_DISABLED', 'Account is deactivated')
    }

    request.authUser = {
      _id: user._id,
      email: user.email,
      role: user.role,
      active: user.active !== false,
      email_verified: user.email_verified,
      timezone: user.timezone ?? null
    }
  })

  fastify.decorate('requireRole', function requireRole (role) {
    return async function roleGuard (request, reply) {
      if (!request.authUser) {
        return sendError(reply, 401, 'UNAUTHORIZED', 'Missing or invalid access token')
      }

      if (request.authUser.role !== role) {
        return sendError(reply, 403, 'INSUFFICIENT_ROLE', 'Access denied for this role')
      }
    }
  })
}

module.exports = fp(userAuthPlugin, {
  name: 'phasmida-user-auth',
  dependencies: ['phasmida-env', 'phasmida-mongodb']
})
