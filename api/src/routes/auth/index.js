'use strict'

const { buildAuthService } = require('../../services/auth-service')
const { buildEmailVerificationService } = require('../../services/email-verification-service')
const { sendError } = require('../../utils/http-errors')

async function authRoutes (fastify) {
  const authService = buildAuthService(fastify)
  const verificationService = buildEmailVerificationService(fastify, authService)

  fastify.post('/register', {
    schema: {
      tags: ['Auth'],
      summary: 'Register a new user account',
      description: 'Creates a new user account and sends an email verification link. The account cannot be used to log in until the email is verified.',
      body: {
        type: 'object',
        required: ['email', 'password'],
        additionalProperties: false,
        properties: {
          email: { type: 'string', format: 'email', minLength: 3, example: 'user@example.com' },
          password: { type: 'string', minLength: 8, example: 'Secur3Pass!' }
        }
      },
      response: {
        201: {
          description: 'Registration successful. Verification email sent (or queued).',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' },
            delivery: { type: 'string', example: 'email_failed', description: 'Present only when email delivery failed.' },
            verification_token: { type: 'string', description: 'Present only in non-production when AUTH_EXPOSE_VERIFICATION_TOKEN is true.' }
          }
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
      tags: ['Auth'],
      summary: 'Verify email address',
      description: 'Consumes a one-time verification token sent to the user\'s email. The token expires after the configured TTL. Each token can only be used once.',
      querystring: {
        type: 'object',
        required: ['token'],
        additionalProperties: false,
        properties: {
          token: { type: 'string', minLength: 1, description: 'One-time verification token from the email link.' }
        }
      },
      response: {
        200: {
          description: 'Email successfully verified.',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' }
          }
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
      tags: ['Auth'],
      summary: 'Log in and obtain a JWT access token',
      description: 'Authenticates the user with email and password. Returns a signed JWT access token valid for the configured duration. The account must have a verified email address.',
      body: {
        type: 'object',
        required: ['email', 'password'],
        additionalProperties: false,
        properties: {
          email: { type: 'string', format: 'email', minLength: 3, example: 'user@example.com' },
          password: { type: 'string', minLength: 1, example: 'Secur3Pass!' }
        }
      },
      response: {
        200: {
          description: 'Login successful. Returns a JWT access token.',
          type: 'object',
          properties: {
            access_token: { type: 'string', description: 'Signed JWT. Use as Bearer token in subsequent requests.' },
            token_type: { type: 'string', example: 'Bearer' },
            expires_in: { type: 'string', example: '1h' },
            user: {
              type: 'object',
              properties: {
                id: { type: 'string', description: 'MongoDB ObjectId of the user.' },
                email: { type: 'string', format: 'email' },
                role: { type: 'string', example: 'user' },
                display_name: { type: 'string', nullable: true },
                avatar_url: { type: 'string', nullable: true },
                locale: { type: 'string', nullable: true },
                timezone: { type: 'string', nullable: true },
                phone: { type: 'string', nullable: true },
                subscriptionTier: { type: 'string', nullable: true }
              }
            }
          }
        }
      }
    }
  }, async (request, reply) => {
    const { email, password } = request.body
    const user = await authService.verifyCredentials(email, password)

    if (!user) {
      return sendError(reply, 401, 'INVALID_CREDENTIALS', 'Invalid email or password')
    }

    if (user.active === false) {
      return sendError(reply, 403, 'ACCOUNT_DISABLED', 'Account is deactivated')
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
        role: user.role,
        display_name: user.display_name ?? null,
        avatar_url: user.avatar_url ?? null,
        locale: user.locale ?? 'en',
        timezone: user.timezone ?? 'Europe/Zagreb',
        phone: user.phone ?? null,
        subscriptionTier: user.subscriptionTier ?? 'free'
      }
    }
  })
}

module.exports = authRoutes
