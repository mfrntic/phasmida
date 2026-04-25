'use strict'

const { buildAuthService } = require('../../services/auth-service')
const { buildEmailVerificationService } = require('../../services/email-verification-service')
const { sendError } = require('../../utils/http-errors')

async function authRoutes (fastify) {
  const authService = buildAuthService(fastify)
  const verificationService = buildEmailVerificationService(fastify, authService)

  fastify.post('/register', {
    schema: {
      body: {
        type: 'object',
        required: ['email', 'password'],
        additionalProperties: false,
        properties: {
          email: { type: 'string', format: 'email', minLength: 3 },
          password: { type: 'string', minLength: 8 }
        }
      }
    }
  }, async (request, reply) => {
    const { email, password } = request.body

    try {
      const user = await authService.createUser({ email, password, role: 'user' })
      const verification = await verificationService.issueToken(user)

      const response = {
        success: true,
        message: 'Registration successful. Please verify your email address.'
      }

      if (fastify.config.AUTH_EXPOSE_VERIFICATION_TOKEN && fastify.config.NODE_ENV !== 'production') {
        response.verification_token = verification.token
      }

      if (!verification.email_sent) {
        response.delivery = verification.delivery
      }

      return reply.code(201).send(response)
    } catch (err) {
      if (err && err.code === 11000) {
        return sendError(reply, 409, 'EMAIL_ALREADY_EXISTS', 'Email already registered')
      }
      throw err
    }
  })

  fastify.get('/verify-email', {
    config: {
      rateLimit: {
        max: fastify.config.AUTH_VERIFY_EMAIL_RATE_LIMIT_MAX,
        timeWindow: fastify.config.AUTH_VERIFY_EMAIL_RATE_LIMIT_WINDOW_MS
      }
    },
    schema: {
      querystring: {
        type: 'object',
        required: ['token'],
        additionalProperties: false,
        properties: {
          token: { type: 'string', minLength: 1 }
        }
      }
    }
  }, async (request, reply) => {
    const result = await verificationService.consumeToken(request.query.token)

    if (!result.ok) {
      if (result.reason === 'TOKEN_ALREADY_USED') {
        return sendError(reply, 400, 'TOKEN_ALREADY_USED', 'Verification token is already used')
      }
      if (result.reason === 'TOKEN_EXPIRED') {
        return sendError(reply, 400, 'TOKEN_EXPIRED', 'Verification token has expired')
      }
      return sendError(reply, 400, 'TOKEN_INVALID', 'Verification token is invalid')
    }

    return {
      success: true,
      message: 'Email verification successful'
    }
  })

  fastify.post('/login', {
    config: {
      rateLimit: {
        max: fastify.config.AUTH_LOGIN_RATE_LIMIT_MAX,
        timeWindow: fastify.config.AUTH_LOGIN_RATE_LIMIT_WINDOW_MS
      }
    },
    schema: {
      body: {
        type: 'object',
        required: ['email', 'password'],
        additionalProperties: false,
        properties: {
          email: { type: 'string', format: 'email', minLength: 3 },
          password: { type: 'string', minLength: 1 }
        }
      }
    }
  }, async (request, reply) => {
    const { email, password } = request.body
    const user = await authService.verifyCredentials(email, password)

    if (!user) {
      return sendError(reply, 401, 'INVALID_CREDENTIALS', 'Invalid email or password')
    }

    if (!user.email_verified) {
      return sendError(reply, 403, 'EMAIL_NOT_VERIFIED', 'Email address is not verified')
    }

    const accessToken = authService.signAccessToken(user)

    return {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: fastify.config.JWT_EXPIRES_IN,
      user: {
        id: user._id,
        email: user.email,
        role: user.role
      }
    }
  })
}

module.exports = authRoutes
