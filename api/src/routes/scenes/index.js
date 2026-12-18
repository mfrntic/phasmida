'use strict'

const { ObjectId } = require('mongodb')
const { compileScene } = require('../../services/scenes/compiler')
const { getDateInTimezone, resolveDevicePlan } = require('../../services/scenes/worker')
const { sendError } = require('../../utils/http-errors')

async function sceneRoutes (fastify) {
  // Plans recompiled for a device's own location (see GET /:id/compiled?deviceId=).
  const devicePlanCache = new Map()
  const scenesCol = () => fastify.mongo.db.collection('scenes')
  const versionsCol = () => fastify.mongo.db.collection('scene_versions')
  const compiledCol = () => fastify.mongo.db.collection('scene_compiled_daily')
  const assignmentsCol = () => fastify.mongo.db.collection('scene_assignments')
  const runtimeCol = () => fastify.mongo.db.collection('scene_runtime')

  function buildSceneAccessQuery (authUser) {
    const ownerIdValue = String(authUser._id)

    return {
      $or: [
        { scope: 'global' },
        { ownerId: authUser._id },
        { ownerId: ownerIdValue }
      ]
    }
  }

  function escapeRegex (value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  }

  function serializeScene (scene) {
    return {
      id: String(scene._id),
      name: scene.name,
      description: scene.description || null,
      scope: scene.scope,
      status: scene.status || 'draft',
      timezone: scene.timezone || 'UTC',
      activeVersion: scene.activeVersion || null,
      ownerId: scene.ownerId ? String(scene.ownerId) : null,
      createdAt: scene.createdAt,
      updatedAt: scene.updatedAt
    }
  }

  async function getAccessibleScene (sceneId, authUser) {
    if (!ObjectId.isValid(sceneId)) return null

    const scene = await scenesCol().findOne({ _id: new ObjectId(sceneId) })
    if (!scene) return null

    if (authUser.role === 'admin') return scene
    if (scene.scope === 'global') return scene
    if (scene.ownerId && String(scene.ownerId) === String(authUser._id)) return scene

    return null
  }

  async function compileAndStoreVersion ({ scene, version, yamlSource, now }) {
    let compiledPlan = null
    let compileStatus = 'ok'
    let compileErrors = []

    try {
      const effectiveDate = getDateInTimezone(now, scene.timezone || 'UTC')
      compiledPlan = compileScene({
        yamlSource,
        sceneId: scene._id,
        sceneVersion: version,
        effectiveDate
      })

      await compiledCol().updateOne(
        { sceneId: scene._id, sceneVersion: version, effectiveDate },
        {
          $set: {
            sceneId: scene._id,
            sceneVersion: version,
            effectiveDate,
            timezone: compiledPlan.timezone,
            days: compiledPlan.days,
            compiledPlan,
            compileSourceHash: compiledPlan.sourceHash,
            compiledAt: compiledPlan.compiledAt
          }
        },
        { upsert: true }
      )
    } catch (err) {
      compileStatus = 'failed'
      compileErrors = [{ code: err.code || 'COMPILE_ERROR', message: err.message }]
    }

    return { compiledPlan, compileStatus, compileErrors }
  }

  async function ensureCompiledPlan ({ scene, version, effectiveDate }) {
    const existing = await compiledCol().findOne({
      sceneId: scene._id,
      sceneVersion: version,
      effectiveDate
    })

    if (existing?.compiledPlan) {
      return { compiledPlan: existing.compiledPlan, compileStatus: 'ok', compileErrors: [] }
    }

    const versionDoc = await versionsCol().findOne({
      sceneId: scene._id,
      version
    })

    if (!versionDoc) {
      return { compiledPlan: null, compileStatus: 'missing_version', compileErrors: [] }
    }

    try {
      const compiledPlan = compileScene({
        yamlSource: versionDoc.yamlSource,
        sceneId: scene._id,
        sceneVersion: version,
        effectiveDate
      })

      await compiledCol().updateOne(
        {
          sceneId: scene._id,
          sceneVersion: version,
          effectiveDate
        },
        {
          $set: {
            sceneId: scene._id,
            sceneVersion: version,
            effectiveDate,
            timezone: compiledPlan.timezone,
            days: compiledPlan.days,
            compiledPlan,
            compileSourceHash: compiledPlan.sourceHash,
            compiledAt: compiledPlan.compiledAt
          }
        },
        { upsert: true }
      )

      await versionsCol().updateOne(
        { _id: versionDoc._id },
        {
          $set: {
            sourceHash: compiledPlan.sourceHash,
            compileStatus: 'ok',
            compileErrors: []
          }
        }
      )

      return { compiledPlan, compileStatus: 'ok', compileErrors: [] }
    } catch (err) {
      const compileErrors = [{ code: err.code || 'COMPILE_ERROR', message: err.message }]

      await versionsCol().updateOne(
        { _id: versionDoc._id },
        {
          $set: {
            compileStatus: 'failed',
            compileErrors
          }
        }
      )

      return { compiledPlan: null, compileStatus: 'failed', compileErrors }
    }
  }

  fastify.get('/', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Scenes'],
      summary: 'List scenes available to current user',
      querystring: {
        type: 'object',
        additionalProperties: false,
        properties: {
          q: { type: 'string', minLength: 1, maxLength: 120 },
          scope: { type: 'string', enum: ['all', 'global', 'user'] },
          status: { type: 'string', enum: ['all', 'draft', 'active'] }
        }
      }
    }
  }, async (request) => {
    const filterParts = [buildSceneAccessQuery(request.authUser)]
    const queryText = String(request.query.q || '').trim()
    const scope = request.query.scope
    const status = request.query.status

    if (scope && scope !== 'all') {
      filterParts.push({ scope })
    }

    if (status && status !== 'all') {
      filterParts.push({ status })
    }

    if (queryText) {
      const regex = new RegExp(escapeRegex(queryText), 'i')
      filterParts.push({
        $or: [
          { name: regex },
          { description: regex }
        ]
      })
    }

    const filter = filterParts.length === 1 ? filterParts[0] : { $and: filterParts }

    const scenes = await scenesCol()
      .find(filter, {
        sort: { updatedAt: -1, createdAt: -1 },
        limit: 200
      })
      .toArray()

    return {
      data: scenes.map(serializeScene),
      total: scenes.length
    }
  })

  fastify.post('/', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Scenes'],
      summary: 'Create a new scene',
      body: {
        type: 'object',
        required: ['name'],
        additionalProperties: false,
        properties: {
          name: { type: 'string', minLength: 1, maxLength: 120 },
          description: { type: 'string', maxLength: 400 },
          scope: { type: 'string', enum: ['user', 'global'] },
          timezone: { type: 'string', minLength: 1, default: 'UTC' }
        }
      }
    }
  }, async (request, reply) => {
    const now = new Date()
    const scope = request.body.scope || 'user'

    if (scope === 'global' && request.authUser.role !== 'admin') {
      return sendError(reply, 403, 'FORBIDDEN', 'Only admin can create global scenes')
    }

    const doc = {
      name: request.body.name.trim(),
      scope,
      ownerId: scope === 'global' ? null : request.authUser._id,
      status: 'draft',
      description: request.body.description || null,
      timezone: request.body.timezone || 'UTC',
      activeVersion: null,
      createdAt: now,
      updatedAt: now
    }

    const result = await scenesCol().insertOne(doc)
    reply.code(201)
    return { id: result.insertedId, ...doc }
  })

  fastify.delete('/:id', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Scenes'],
      summary: 'Delete scene and related versions/runtime data',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string' }
        }
      },
      response: {
        204: { description: 'Scene deleted.' }
      }
    }
  }, async (request, reply) => {
    const scene = await getAccessibleScene(request.params.id, request.authUser)
    if (!scene) {
      return sendError(reply, 404, 'SCENE_NOT_FOUND', 'Scene not found')
    }

    const assignments = await assignmentsCol()
      .find({ sceneId: scene._id }, { projection: { deviceId: 1 } })
      .toArray()

    const deviceIds = assignments
      .map((assignment) => assignment.deviceId)
      .filter(Boolean)

    await versionsCol().deleteMany({ sceneId: scene._id })
    await compiledCol().deleteMany({ sceneId: scene._id })
    await assignmentsCol().deleteMany({ sceneId: scene._id })

    if (deviceIds.length > 0) {
      await runtimeCol().deleteMany({ deviceId: { $in: deviceIds } })
    }

    await scenesCol().deleteOne({ _id: scene._id })

    reply.code(204).send()
  })

  fastify.get('/:id', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Scenes'],
      summary: 'Get scene metadata',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string' }
        }
      }
    }
  }, async (request, reply) => {
    const scene = await getAccessibleScene(request.params.id, request.authUser)
    if (!scene) {
      return sendError(reply, 404, 'SCENE_NOT_FOUND', 'Scene not found')
    }
    return serializeScene(scene)
  })

  fastify.patch('/:id', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Scenes'],
      summary: 'Update scene metadata (name, description)',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string' }
        }
      },
      body: {
        type: 'object',
        additionalProperties: false,
        minProperties: 1,
        properties: {
          name: { type: 'string', minLength: 1, maxLength: 120 },
          description: { type: ['string', 'null'], maxLength: 400 }
        }
      }
    }
  }, async (request, reply) => {
    const scene = await getAccessibleScene(request.params.id, request.authUser)
    if (!scene) {
      return sendError(reply, 404, 'SCENE_NOT_FOUND', 'Scene not found')
    }

    if (scene.scope === 'global' && request.authUser.role !== 'admin') {
      return sendError(reply, 403, 'FORBIDDEN', 'Only admin can edit global scenes')
    }

    const updates = { updatedAt: new Date() }
    if (request.body.name !== undefined) updates.name = request.body.name.trim()
    if (request.body.description !== undefined) updates.description = request.body.description || null

    await scenesCol().updateOne({ _id: scene._id }, { $set: updates })

    return serializeScene({ ...scene, ...updates })
  })

  fastify.post('/:id/versions', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Scenes'],
      summary: 'Upload scene YAML version and compile for today',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string' }
        }
      },
      body: {
        type: 'object',
        required: ['yamlSource'],
        additionalProperties: false,
        properties: {
          yamlSource: { type: 'string', minLength: 1 }
        }
      }
    }
  }, async (request, reply) => {
    const scene = await getAccessibleScene(request.params.id, request.authUser)
    if (!scene) {
      return sendError(reply, 404, 'SCENE_NOT_FOUND', 'Scene not found')
    }

    const latest = await versionsCol().find(
      { sceneId: scene._id },
      { sort: { version: -1 }, limit: 1 }
    ).next()
    const nextVersion = (latest?.version || 0) + 1

    const now = new Date()
    let compiledPlan = null
    let compileStatus = 'ok'
    let compileErrors = []

    try {
      const effectiveDate = getDateInTimezone(now, scene.timezone || 'UTC')
      compiledPlan = compileScene({
        yamlSource: request.body.yamlSource,
        sceneId: scene._id,
        sceneVersion: nextVersion,
        effectiveDate
      })

      await compiledCol().updateOne(
        {
          sceneId: scene._id,
          sceneVersion: nextVersion,
          effectiveDate
        },
        {
          $set: {
            sceneId: scene._id,
            sceneVersion: nextVersion,
            effectiveDate,
            timezone: compiledPlan.timezone,
            days: compiledPlan.days,
            compiledPlan,
            compileSourceHash: compiledPlan.sourceHash,
            compiledAt: compiledPlan.compiledAt
          }
        },
        { upsert: true }
      )
    } catch (err) {
      compileStatus = 'failed'
      compileErrors = [{ code: err.code || 'COMPILE_ERROR', message: err.message }]
    }

    const versionDoc = {
      sceneId: scene._id,
      version: nextVersion,
      yamlSource: request.body.yamlSource,
      sourceHash: compiledPlan?.sourceHash || null,
      compileStatus,
      compileErrors,
      normalizedMeta: {
        mode: compiledPlan?.mode || 'fixed',
        timezone: scene.timezone || 'UTC'
      },
      createdAt: now
    }

    const inserted = await versionsCol().insertOne(versionDoc)

    await scenesCol().updateOne(
      { _id: scene._id },
      { $set: { updatedAt: now } }
    )

    reply.code(201)
    return {
      id: inserted.insertedId,
      sceneId: scene._id,
      version: nextVersion,
      compileStatus,
      compileErrors,
      compiledPlan
    }
  })

  fastify.post('/:id/activate-version/:version', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Scenes'],
      summary: 'Activate scene version',
      params: {
        type: 'object',
        required: ['id', 'version'],
        properties: {
          id: { type: 'string' },
          version: { type: 'integer', minimum: 1 }
        }
      }
    }
  }, async (request, reply) => {
    const scene = await getAccessibleScene(request.params.id, request.authUser)
    if (!scene) {
      return sendError(reply, 404, 'SCENE_NOT_FOUND', 'Scene not found')
    }

    const versionDoc = await versionsCol().findOne({
      sceneId: scene._id,
      version: request.params.version
    })

    if (!versionDoc) {
      return sendError(reply, 404, 'SCENE_VERSION_NOT_FOUND', 'Scene version not found')
    }

    if (versionDoc.compileStatus !== 'ok') {
      return sendError(reply, 409, 'SCENE_COMPILE_FAILED', 'Cannot activate a failed compile version')
    }

    await scenesCol().updateOne(
      { _id: scene._id },
      {
        $set: {
          activeVersion: versionDoc.version,
          status: 'active',
          updatedAt: new Date()
        }
      }
    )

    return {
      sceneId: scene._id,
      activeVersion: versionDoc.version,
      status: 'active'
    }
  })

  fastify.post('/:id/compile', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Scenes'],
      summary: 'Compile scene version for selected date',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string' }
        }
      },
      querystring: {
        type: 'object',
        required: ['date'],
        properties: {
          date: { type: 'string' },
          version: { type: 'integer', minimum: 1 }
        }
      }
    }
  }, async (request, reply) => {
    const scene = await getAccessibleScene(request.params.id, request.authUser)
    if (!scene) {
      return sendError(reply, 404, 'SCENE_NOT_FOUND', 'Scene not found')
    }

    const effectiveDate = request.query.date
    if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) {
      return sendError(reply, 400, 'INVALID_DATE', 'date must be in YYYY-MM-DD format')
    }

    const sceneVersion = request.query.version || scene.activeVersion
    if (!sceneVersion) {
      return sendError(reply, 404, 'SCENE_VERSION_NOT_FOUND', 'No active scene version found')
    }

    const versionDoc = await versionsCol().findOne({
      sceneId: scene._id,
      version: sceneVersion
    })

    if (!versionDoc) {
      return sendError(reply, 404, 'SCENE_VERSION_NOT_FOUND', 'Scene version not found')
    }

    let compiledPlan = null
    let compileStatus = 'ok'
    let compileErrors = []

    try {
      compiledPlan = compileScene({
        yamlSource: versionDoc.yamlSource,
        sceneId: scene._id,
        sceneVersion,
        effectiveDate
      })

      await compiledCol().updateOne(
        {
          sceneId: scene._id,
          sceneVersion,
          effectiveDate
        },
        {
          $set: {
            sceneId: scene._id,
            sceneVersion,
            effectiveDate,
            timezone: compiledPlan.timezone,
            days: compiledPlan.days,
            compiledPlan,
            compileSourceHash: compiledPlan.sourceHash,
            compiledAt: compiledPlan.compiledAt
          }
        },
        { upsert: true }
      )

      await versionsCol().updateOne(
        { _id: versionDoc._id },
        {
          $set: {
            sourceHash: compiledPlan.sourceHash,
            compileStatus: 'ok',
            compileErrors: []
          }
        }
      )
    } catch (err) {
      compileStatus = 'failed'
      compileErrors = [{ code: err.code || 'COMPILE_ERROR', message: err.message }]

      await versionsCol().updateOne(
        { _id: versionDoc._id },
        {
          $set: {
            compileStatus,
            compileErrors
          }
        }
      )
    }

    if (compileStatus !== 'ok') {
      return sendError(reply, 409, 'SCENE_COMPILE_FAILED', compileErrors[0]?.message || 'Scene compile failed')
    }

    return {
      sceneId: scene._id,
      sceneVersion,
      effectiveDate,
      compileStatus,
      compileErrors,
      compiledPlan
    }
  })

  fastify.get('/:id/compiled', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Scenes'],
      summary: 'Get compiled plan for scene date',
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string' }
        }
      },
      querystring: {
        type: 'object',
        properties: {
          date: { type: 'string' },
          version: { type: 'integer', minimum: 1 },
          deviceId: { type: 'string', description: 'Place sun events at this device\'s own location, as the scene worker does for it.' }
        }
      }
    }
  }, async (request, reply) => {
    const scene = await getAccessibleScene(request.params.id, request.authUser)
    if (!scene) {
      return sendError(reply, 404, 'SCENE_NOT_FOUND', 'Scene not found')
    }

    let device = null
    if (request.query.deviceId) {
      if (ObjectId.isValid(request.query.deviceId)) {
        device = await fastify.mongo.db.collection('devices').findOne(
          { _id: new ObjectId(request.query.deviceId) },
          { projection: { owner_id: 1, 'capabilities.lighting.location': 1, 'capabilities.lighting.followSun': 1 } }
        )
      }
      const canSee = device && (request.authUser.role === 'admin' || String(device.owner_id) === String(request.authUser._id))
      if (!canSee) {
        return sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found')
      }
    }

    let version = request.query.version || scene.activeVersion
    if (!version) {
      const latestVersionDoc = await versionsCol().find(
        { sceneId: scene._id },
        { sort: { version: -1 }, projection: { version: 1 }, limit: 1 }
      ).next()

      version = latestVersionDoc?.version || null
    }

    if (!version) {
      return sendError(reply, 404, 'SCENE_VERSION_NOT_FOUND', 'No scene version found')
    }

    const effectiveDate = request.query.date || getDateInTimezone(new Date(), scene.timezone || 'UTC')
    const { compiledPlan, compileStatus, compileErrors } = await ensureCompiledPlan({
      scene,
      version,
      effectiveDate
    })

    if (compileStatus === 'missing_version') {
      return sendError(reply, 404, 'SCENE_VERSION_NOT_FOUND', 'Scene version not found')
    }

    if (compileStatus !== 'ok' || !compiledPlan) {
      return sendError(reply, 409, 'SCENE_COMPILE_FAILED', compileErrors[0]?.message || 'Scene compile failed')
    }

    if (!compiledPlan) {
      return sendError(reply, 404, 'COMPILED_PLAN_NOT_FOUND', 'Compiled plan not found for selected date/version')
    }

    let plan = compiledPlan
    const lighting = device?.capabilities?.lighting
    const followSun = lighting?.followSun === true
    if (device && ((plan.sun && lighting?.location) || (!plan.sun && followSun))) {
      const versionDoc = plan.sun
        ? await versionsCol().findOne({ sceneId: scene._id, version }, { projection: { yamlSource: 1 } })
        : null
      if (devicePlanCache.size > 500) devicePlanCache.clear()
      try {
        plan = resolveDevicePlan({ plan, effectiveDate, yamlSource: versionDoc?.yamlSource }, lighting?.location, devicePlanCache, { followSun })
      } catch (err) {
        request.log.warn({ err, sceneId: String(scene._id) }, 'device-location compile failed, returning scene plan')
      }
    }

    return {
      sceneId: scene._id,
      sceneVersion: version,
      effectiveDate,
      compiledPlan: plan
    }
  })

  fastify.get('/:id/versions', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Scenes'],
      summary: 'List versions of a scene',
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'string' } }
      }
    }
  }, async (request, reply) => {
    const scene = await getAccessibleScene(request.params.id, request.authUser)
    if (!scene) {
      return sendError(reply, 404, 'SCENE_NOT_FOUND', 'Scene not found')
    }

    const docs = await versionsCol()
      .find({ sceneId: scene._id }, { sort: { version: -1 } })
      .toArray()

    return {
      sceneId: scene._id,
      activeVersion: scene.activeVersion || null,
      data: docs.map((doc) => ({
        version: doc.version,
        compileStatus: doc.compileStatus || 'unknown',
        compileErrors: doc.compileErrors || [],
        createdAt: doc.createdAt
      }))
    }
  })

  fastify.get('/:id/versions/:version', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Scenes'],
      summary: 'Get single scene version with YAML source',
      params: {
        type: 'object',
        required: ['id', 'version'],
        properties: {
          id: { type: 'string' },
          version: { type: 'integer', minimum: 1 }
        }
      }
    }
  }, async (request, reply) => {
    const scene = await getAccessibleScene(request.params.id, request.authUser)
    if (!scene) {
      return sendError(reply, 404, 'SCENE_NOT_FOUND', 'Scene not found')
    }

    const doc = await versionsCol().findOne({
      sceneId: scene._id,
      version: request.params.version
    })

    if (!doc) {
      return sendError(reply, 404, 'SCENE_VERSION_NOT_FOUND', 'Scene version not found')
    }

    return {
      sceneId: scene._id,
      version: doc.version,
      yamlSource: doc.yamlSource,
      compileStatus: doc.compileStatus || 'unknown',
      compileErrors: doc.compileErrors || [],
      createdAt: doc.createdAt
    }
  })

  fastify.put('/:id/versions/:version', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Scenes'],
      summary: 'Replace scene version YAML in-place and recompile',
      params: {
        type: 'object',
        required: ['id', 'version'],
        properties: {
          id: { type: 'string' },
          version: { type: 'integer', minimum: 1 }
        }
      },
      body: {
        type: 'object',
        required: ['yamlSource'],
        additionalProperties: false,
        properties: {
          yamlSource: { type: 'string', minLength: 1 }
        }
      }
    }
  }, async (request, reply) => {
    const scene = await getAccessibleScene(request.params.id, request.authUser)
    if (!scene) {
      return sendError(reply, 404, 'SCENE_NOT_FOUND', 'Scene not found')
    }

    const targetVersion = request.params.version

    const existing = await versionsCol().findOne({
      sceneId: scene._id,
      version: targetVersion
    })

    // Allow auto-creation only for v1 when no version exists yet at all.
    if (!existing) {
      if (targetVersion !== 1) {
        return sendError(reply, 404, 'SCENE_VERSION_NOT_FOUND', 'Scene version not found')
      }
      const anyVersion = await versionsCol().findOne({ sceneId: scene._id })
      if (anyVersion) {
        return sendError(reply, 404, 'SCENE_VERSION_NOT_FOUND', 'Scene version not found')
      }
    }

    const now = new Date()
    const { compiledPlan, compileStatus, compileErrors } = await compileAndStoreVersion({
      scene,
      version: targetVersion,
      yamlSource: request.body.yamlSource,
      now
    })

    const versionDoc = {
      sceneId: scene._id,
      version: targetVersion,
      yamlSource: request.body.yamlSource,
      sourceHash: compiledPlan?.sourceHash || null,
      compileStatus,
      compileErrors,
      normalizedMeta: {
        mode: compiledPlan?.mode || 'fixed',
        timezone: scene.timezone || 'UTC'
      },
      createdAt: existing?.createdAt || now,
      updatedAt: now
    }

    await versionsCol().updateOne(
      { sceneId: scene._id, version: targetVersion },
      { $set: versionDoc },
      { upsert: true }
    )

    await scenesCol().updateOne(
      { _id: scene._id },
      { $set: { updatedAt: now } }
    )

    return {
      sceneId: scene._id,
      version: targetVersion,
      compileStatus,
      compileErrors,
      compiledPlan
    }
  })
}

module.exports = sceneRoutes
