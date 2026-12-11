'use strict'

const { ObjectId } = require('mongodb')
const { sendError } = require('../../utils/http-errors')
const { serializeRelease } = require('../../services/firmware/release-service')
const { serializeEntry } = require('../../services/firmware/rollout-service')
const { compareVersions } = require('../../services/firmware/constants')
const { replyServiceError } = require('./common')

// Why a single-device update could not be queued → HTTP error.
const EXCLUSION_ERRORS = {
  target_unknown: [409, 'FIRMWARE_TARGET_UNKNOWN', 'The device has not reported its firmware target yet. It needs to come online with a firmware that reports fwTarget.'],
  target_mismatch: [409, 'TARGET_MISMATCH', 'This release is built for a different firmware target than the device runs.'],
  already_installed: [409, 'NOT_NEWER', 'The device already runs this version. Confirm a reinstall with force.'],
  not_newer: [409, 'NOT_NEWER', 'This release is older than the version on the device. Confirm a downgrade with force.'],
  update_in_progress: [409, 'UPDATE_IN_PROGRESS', 'A firmware update is already pending or running for this device.'],
  not_bound: [409, 'DEVICE_NOT_BOUND', 'The device has no MAC binding yet, so it cannot receive commands.'],
  device_revoked: [409, 'DEVICE_REVOKED', 'The device key is revoked.'],
  not_found: [404, 'DEVICE_NOT_FOUND', 'Device not found']
}

/**
 * Device-page OTA routes, mounted at /devices. Owners and admins can see the
 * current firmware and update history; only admins can start an update.
 */
async function firmwareDeviceRoutes (fastify) {
  const db = fastify.mongo.db
  const releases = fastify.firmwareReleases
  const rollouts = fastify.firmwareRollouts
  const idParams = { type: 'object', required: ['id'], properties: { id: { type: 'string' } } }

  async function getAccessibleDeviceOrReply (rawId, authUser, reply) {
    if (!ObjectId.isValid(rawId)) {
      sendError(reply, 400, 'INVALID_DEVICE_ID', 'Invalid device id')
      return null
    }
    const device = await db.collection('devices').findOne({ _id: new ObjectId(rawId) })
    const isAdmin = authUser?.role === 'admin'
    const isOwner = device?.owner_id && String(device.owner_id) === String(authUser?._id)
    if (!device || (!isAdmin && (!isOwner || device.status === 'revoked'))) {
      sendError(reply, 404, 'DEVICE_NOT_FOUND', 'Device not found or not owned by you')
      return null
    }
    return device
  }

  // GET /devices/:id/firmware — current version, matching releases, active update, history
  fastify.get('/:id/firmware', {
    preHandler: fastify.verifyUserJwt,
    schema: {
      tags: ['Devices'],
      summary: 'Firmware state of a device',
      description: 'Current firmware (from the last online status), the active update with live progress and the update history. Admins also get the non-revoked releases built for the device\'s `fwTarget`.',
      security: [{ bearerUserAuth: [] }],
      params: idParams
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return
    const isAdmin = request.authUser.role === 'admin'

    const status = await db.collection('device_status').findOne(
      { device_id: device._id },
      { projection: { online: 1, fw_version: 1, fw_target: 1, fw_build: 1, fw_reported_at: 1 } }
    )
    const [active, history] = await Promise.all([
      rollouts.activeEntryForDevice(device._id),
      rollouts.historyForDevice(device._id, 20)
    ])

    let available = []
    if (isAdmin && status?.fw_target) {
      const list = await releases.list({ fwTarget: status.fw_target, includeRevoked: false })
      available = list
        .map((r) => {
          const cmp = compareVersions(r.version, status.fw_version)
          return {
            ...serializeRelease(r),
            comparison: cmp === null ? 'unknown' : (cmp > 0 ? 'newer' : (cmp === 0 ? 'same' : 'older'))
          }
        })
        .sort((a, b) => (compareVersions(b.version, a.version) ?? 0))
    }

    return {
      deviceId: String(device._id),
      online: status?.online === true,
      current: {
        version: status?.fw_version ?? null,
        target: status?.fw_target ?? null,
        build: status?.fw_build ?? null,
        reportedAt: status?.fw_reported_at ?? null
      },
      canUpdate: isAdmin,
      releases: available,
      active: active ? serializeEntry(active) : null,
      history: history.map(serializeEntry)
    }
  })

  // POST /devices/:id/firmware/update — admin: queue / send one release to one device
  fastify.post('/:id/firmware/update', {
    preHandler: [fastify.verifyUserJwt, fastify.requireRole('admin')],
    schema: {
      tags: ['Devices'],
      summary: 'Update one device to a release',
      description: 'Creates a single-device rollout. The command (`firmware-update`, spec §4) is sent right away when the device is online, otherwise when it next comes online. `force` is needed to reinstall the same version or downgrade.',
      security: [{ bearerUserAuth: [] }],
      params: idParams,
      body: {
        type: 'object',
        required: ['releaseId'],
        additionalProperties: false,
        properties: {
          releaseId: { type: 'string' },
          force: { type: 'boolean', default: false }
        }
      }
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return
    const release = await releases.getById(request.body.releaseId)
    if (!release) return sendError(reply, 404, 'RELEASE_NOT_FOUND', 'Release not found')

    try {
      const { entries } = await rollouts.createRollout({
        release,
        selection: { mode: 'single', deviceIds: [String(device._id)] },
        force: request.body.force === true,
        failureThresholdPct: 100,
        createdBy: request.authUser
      })
      reply.code(202)
      return { update: serializeEntry(entries[0]) }
    } catch (err) {
      const reason = err?.details?.excluded?.[0]?.reason
      if (err?.code === 'NO_ELIGIBLE_DEVICES' && EXCLUSION_ERRORS[reason]) {
        const [statusCode, code, message] = EXCLUSION_ERRORS[reason]
        return sendError(reply, statusCode, code, message)
      }
      return replyServiceError(reply, err)
    }
  })

  // POST /devices/:id/firmware/cancel — admin: drop an update that was not sent yet
  fastify.post('/:id/firmware/cancel', {
    preHandler: [fastify.verifyUserJwt, fastify.requireRole('admin')],
    schema: {
      tags: ['Devices'],
      summary: 'Cancel a queued firmware update',
      description: 'Only an update still waiting for the device (state `queued`) can be cancelled; once sent, the device decides.',
      security: [{ bearerUserAuth: [] }],
      params: idParams
    }
  }, async (request, reply) => {
    const device = await getAccessibleDeviceOrReply(request.params.id, request.authUser, reply)
    if (!device) return
    try {
      return { update: serializeEntry(await rollouts.cancelQueuedForDevice(device._id)) }
    } catch (err) {
      return replyServiceError(reply, err)
    }
  })
}

module.exports = firmwareDeviceRoutes
