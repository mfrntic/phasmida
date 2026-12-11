'use strict'

const { ReleaseError } = require('../../services/firmware/release-service')
const { RolloutError } = require('../../services/firmware/rollout-service')

/** Replies with the standard error envelope for service errors; rethrows anything else. */
function replyServiceError (reply, err) {
  if (err instanceof ReleaseError || err instanceof RolloutError) {
    const body = { error: { code: err.code, message: err.message } }
    if (err.details !== undefined) body.error.details = err.details
    return reply.code(err.statusCode).send(body)
  }
  throw err
}

module.exports = { replyServiceError }
