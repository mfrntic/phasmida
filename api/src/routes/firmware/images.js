'use strict'

/**
 * Public download of uploaded firmware images, mounted at /firmware/images.
 * No auth: devices fetch with a plain HTTPS GET, and every image is useless
 * without its signed manifest (the device checks size, SHA-256 and the
 * signature). Revoked releases are no longer served.
 */
async function firmwareImageRoutes (fastify) {
  fastify.get('/:id/:name', {
    schema: {
      tags: ['Firmware'],
      summary: 'Download an uploaded firmware image',
      params: {
        type: 'object',
        required: ['id', 'name'],
        properties: { id: { type: 'string' }, name: { type: 'string' } }
      }
    }
  }, async (request, reply) => {
    const image = await fastify.firmwareReleases.findImage(request.params.id)
    if (!image || image.file.filename !== request.params.name) {
      return reply.code(404).send({ error: { code: 'IMAGE_NOT_FOUND', message: 'Firmware image not found' } })
    }
    if (!image.release || image.release.revoked) {
      return reply.code(410).send({ error: { code: 'IMAGE_REVOKED', message: 'This firmware release was revoked' } })
    }
    // Explicit length: the firmware streams into the OTA slot and expects a
    // Content-Length, not chunked encoding.
    reply
      .header('Content-Type', 'application/octet-stream')
      .header('Content-Length', String(image.file.length))
      .header('Cache-Control', 'public, max-age=31536000, immutable')
      .header('ETag', `"${image.release.sha256}"`)
    return reply.send(image.open())
  })
}

module.exports = firmwareImageRoutes
