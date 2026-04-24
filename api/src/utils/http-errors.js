'use strict'

function errorBody (code, message) {
  return {
    error: {
      code,
      message
    }
  }
}

function sendError (reply, statusCode, code, message) {
  return reply.code(statusCode).send(errorBody(code, message))
}

module.exports = {
  errorBody,
  sendError
}
