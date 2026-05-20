'use strict'

const { ObjectId } = require('mongodb')
const { sendError } = require('../../utils/http-errors')

const VALID_TAGS = ['feed', 'clean', 'vet', 'note']
const MAX_NOTE_LENGTH = 500
const DEFAULT_LIMIT = 20
const MAX_LIMIT = 100

async function careLogRoutes (fastify) {
  const careLog = () => fastify.mongo.db.collection('care_log')
  const systems = () => fastify.mongo.db.collection('bioactive_systems')

  async function resolveBiosystem (rawId, owner_id, reply) {
    if (!ObjectId.isValid(rawId)) {
      sendError(reply, 404, 'NOT_FOUND', 'Biosystem not found')
      return null
    }
    const biosystemId = new ObjectId(rawId)
    const bs = await systems().findOne({ _id: biosystemId, owner_id })
    if (!bs) {
      sendError(reply, 404, 'NOT_FOUND', 'Biosystem not found')
      return null
    }
    return biosystemId
  }

  // GET /biosystem/:id/care-log
  fastify.get('/', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Biosystem'],
      summary: 'List care log entries'
    }
  }, async (request, reply) => {
    const owner_id = request.authUser._id
    const biosystemId = await resolveBiosystem(request.params.id, owner_id, reply)
    if (!biosystemId) return

    const rawLimit = parseInt(request.query.limit, 10)
    const limit = Number.isFinite(rawLimit) && rawLimit >= 1 && rawLimit <= MAX_LIMIT ? rawLimit : DEFAULT_LIMIT

    const query = { biosystem_id: biosystemId }

    if (request.query.before) {
      const cursor = new Date(request.query.before)
      if (isNaN(cursor.getTime())) {
        return sendError(reply, 400, 'INVALID_CURSOR', 'before must be a valid ISO datetime')
      }
      query.occurred_at = { $lt: cursor }
    }

    const entries = await careLog()
      .find(query)
      .sort({ occurred_at: -1 })
      .limit(limit)
      .toArray()

    return {
      entries: entries.map((e) => ({
        id: e._id,
        tag: e.tag,
        note: e.note ?? null,
        occurred_at: e.occurred_at,
        created_at: e.created_at,
      })),
    }
  })

  // POST /biosystem/:id/care-log
  fastify.post('/', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Biosystem'],
      summary: 'Create care log entry'
    }
  }, async (request, reply) => {
    const owner_id = request.authUser._id
    const biosystemId = await resolveBiosystem(request.params.id, owner_id, reply)
    if (!biosystemId) return

    const { tag, note = null, occurred_at } = request.body || {}

    if (!VALID_TAGS.includes(tag)) {
      return sendError(reply, 400, 'INVALID_TAG', `tag must be one of: ${VALID_TAGS.join(', ')}`)
    }

    if (note !== null && note !== undefined) {
      if (typeof note !== 'string') {
        return sendError(reply, 400, 'INVALID_NOTE', 'note must be a string')
      }
      if (note.length > MAX_NOTE_LENGTH) {
        return sendError(reply, 400, 'NOTE_TOO_LONG', `note must be at most ${MAX_NOTE_LENGTH} characters`)
      }
    }

    const now = new Date()
    let occurredAt = now
    if (occurred_at) {
      const parsed = new Date(occurred_at)
      if (!isNaN(parsed.getTime())) {
        occurredAt = parsed
      }
    }

    const doc = {
      biosystem_id: biosystemId,
      owner_id,
      tag,
      note: note ?? null,
      occurred_at: occurredAt,
      created_at: now,
    }

    const result = await careLog().insertOne(doc)

    reply.code(201)
    return {
      id: result.insertedId,
      tag: doc.tag,
      note: doc.note,
      occurred_at: doc.occurred_at,
    }
  })

  // PATCH /biosystem/:id/care-log/:entryId
  fastify.patch('/:entryId', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Biosystem'],
      summary: 'Update care log entry'
    }
  }, async (request, reply) => {
    const owner_id = request.authUser._id
    const biosystemId = await resolveBiosystem(request.params.id, owner_id, reply)
    if (!biosystemId) return

    if (!ObjectId.isValid(request.params.entryId)) {
      return sendError(reply, 404, 'NOT_FOUND', 'Care log entry not found')
    }

    const { tag, note = null, occurred_at } = request.body || {}

    if (!VALID_TAGS.includes(tag)) {
      return sendError(reply, 400, 'INVALID_TAG', `tag must be one of: ${VALID_TAGS.join(', ')}`)
    }

    if (note !== null && note !== undefined) {
      if (typeof note !== 'string') {
        return sendError(reply, 400, 'INVALID_NOTE', 'note must be a string')
      }
      if (note.length > MAX_NOTE_LENGTH) {
        return sendError(reply, 400, 'NOTE_TOO_LONG', `note must be at most ${MAX_NOTE_LENGTH} characters`)
      }
    }

    const entryId = new ObjectId(request.params.entryId)
    const existing = await careLog().findOne({ _id: entryId, owner_id, biosystem_id: biosystemId })
    if (!existing) {
      return sendError(reply, 404, 'NOT_FOUND', 'Care log entry not found')
    }

    let occurredAt = existing.occurred_at
    if (occurred_at) {
      const parsed = new Date(occurred_at)
      if (!isNaN(parsed.getTime())) {
        occurredAt = parsed
      }
    }

    const updated = {
      tag,
      note: note ?? null,
      occurred_at: occurredAt,
      updated_at: new Date(),
    }

    await careLog().updateOne({ _id: entryId }, { $set: updated })

    return {
      id: entryId,
      tag: updated.tag,
      note: updated.note,
      occurred_at: updated.occurred_at,
    }
  })

  // DELETE /biosystem/:id/care-log/:entryId
  fastify.delete('/:entryId', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Biosystem'],
      summary: 'Delete care log entry'
    }
  }, async (request, reply) => {
    const owner_id = request.authUser._id
    const biosystemId = await resolveBiosystem(request.params.id, owner_id, reply)
    if (!biosystemId) return

    if (!ObjectId.isValid(request.params.entryId)) {
      return sendError(reply, 404, 'NOT_FOUND', 'Care log entry not found')
    }

    const entryId = new ObjectId(request.params.entryId)
    const result = await careLog().findOneAndDelete({ _id: entryId, owner_id })

    if (!result) {
      return sendError(reply, 404, 'NOT_FOUND', 'Care log entry not found')
    }

    reply.code(204).send()
  })
}

module.exports = careLogRoutes
