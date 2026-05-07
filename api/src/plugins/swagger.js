'use strict'

const fp = require('fastify-plugin')
const fastifySwagger = require('@fastify/swagger')
const fastifySwaggerUi = require('@fastify/swagger-ui')

module.exports = fp(
  async function swaggerPlugin (fastify) {
    fastify.addSchema({
      $id: 'Error',
      type: 'object',
      properties: {
        error: {
          type: 'object',
          required: ['code', 'message'],
          properties: {
            code: { type: 'string', example: 'SOME_ERROR_CODE' },
            message: { type: 'string', example: 'Human-readable error description' }
          }
        }
      }
    })

    await fastify.register(fastifySwagger, {
      openapi: {
        openapi: '3.0.3',
        info: {
          title: 'Phasmida Cloud API',
          version: fastify.config.VERSION,
          description: [
            '## Overview',
            'The **Phasmida Cloud API** is the backend service powering the Phasmida Exotics IoT platform.',
            'It handles user authentication, device provisioning, device ownership management, and sensor',
            'telemetry ingestion from field-deployed IoT devices.',
            '',
            '## Authentication',
            'Two independent authentication schemes are in use:',
            '',
            '- **Bearer JWT** (`bearerUserAuth`) — issued on successful login via `POST /auth/login`.',
            '  Required for all user-facing and admin endpoints.',
            '- **Device API Key** (`bearerDeviceKey`) — a static hex key issued per device by an admin.',
            '  Sent as a Bearer token on telemetry endpoints.',
            '',
            '## Rate Limiting',
            'Login and email-verification endpoints are rate-limited per IP to prevent brute-force attacks.',
            'Limits are configurable via `AUTH_LOGIN_RATE_LIMIT_*` and `AUTH_VERIFY_EMAIL_RATE_LIMIT_*`',
            'environment variables.',
            '',
            '## Error Format',
            'All errors follow a consistent envelope:',
            '```json',
            '{ "error": { "code": "MACHINE_READABLE_CODE", "message": "Human-readable description" } }',
            '```'
          ].join('\n')
        },
        servers: [
          {
            url: fastify.config.APP_BASE_URL,
            description: fastify.config.NODE_ENV === 'production' ? 'Production' : 'Development'
          }
        ],
        tags: [
          {
            name: 'Auth',
            description: 'User registration, email verification, and login. Returns a signed JWT access token on successful authentication.'
          },
          {
            name: 'Health',
            description: 'Service health and readiness checks used by monitoring and deployment tooling.'
          },
          {
            name: 'Devices',
            description: 'User-scoped device operations: claim/unclaim devices, manage device settings, and unbind hardware mapping.'
          },
          {
            name: 'Biosystem',
            description: 'Bioactive system management, device assignment, and care log operations for authenticated users.'
          },
          {
            name: 'Alerts',
            description: 'Alert rule management and alert lifecycle actions (list, acknowledge, snooze, delete).'
          },
          {
            name: 'Admin',
            description: 'Admin-only device lifecycle management: provision API keys, inspect devices, revoke keys, unbind MAC addresses, and reset ownership. All endpoints require an `admin` role JWT.'
          },
          {
            name: 'Telemetry',
            description: 'Sensor data ingestion endpoint authenticated with a device API key. Accepts the Universal Payload Standard v1 and stores readings as a MongoDB time-series document.'
          },
          {
            name: 'Testing/Dev',
            description: 'Development and diagnostics endpoints. **Not intended for production use.** Exposed only to aid local testing and integration verification.'
          }
        ],
        components: {
          securitySchemes: {
            bearerUserAuth: {
              type: 'http',
              scheme: 'bearer',
              bearerFormat: 'JWT',
              description: 'JWT access token obtained from `POST /auth/login`. Include as `Authorization: Bearer <token>`.'
            },
            bearerDeviceKey: {
              type: 'http',
              scheme: 'bearer',
              description: 'Static device API key issued by an admin via `POST /admin/devices`. Include as `Authorization: Bearer <api_key>`.'
            }
          },
          schemas: {}
        }
      }
    })

    await fastify.register(fastifySwaggerUi, {
      routePrefix: '/swagger',
      uiConfig: {
        docExpansion: 'list',
        deepLinking: true,
        persistAuthorization: true
      },
      staticCSP: true,
      transformStaticCSP: (header) => header
    })
  },
  { name: 'phasmida-swagger' }
)