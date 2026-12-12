'use strict'

const crypto = require('node:crypto')
const { ObjectId, GridFSBucket } = require('mongodb')
const {
  FW_TARGETS,
  FW_TARGET_NAMES,
  RELEASE_CHANNELS,
  SHA256_RE,
  BASE64_RE,
  MAX_URL_LENGTH,
  parseVersion,
  buildManifest
} = require('./constants')

const DOWNLOAD_VERIFY_TIMEOUT_MS = 120000
const IMAGE_BUCKET = 'firmware_images'
const IMAGE_ROUTE_PREFIX = '/firmware/images'

class ReleaseError extends Error {
  constructor (statusCode, code, message, details = undefined) {
    super(message)
    this.statusCode = statusCode
    this.code = code
    if (details !== undefined) this.details = details
  }
}

function pemFromEnv (value) {
  if (typeof value !== 'string' || !value.trim()) return null
  return value.replace(/\\n/g, '\n').trim()
}

/**
 * Firmware release registry (spec §9).
 *
 * An image is either uploaded here (stored in GridFS, served publicly at
 * /firmware/images/:id/:name under OTA_IMAGE_BASE_URL) or already hosted
 * elsewhere (https URL). Either way the release records the signed manifest
 * fields; the backend never sees the signing key. When a public key is configured
 * the signature is checked here too, so a bad signature fails at registration
 * instead of on every device.
 */
class FirmwareReleaseService {
  constructor ({ db, config = {}, log = null, fetchImpl = null }) {
    this.db = db
    this.log = log
    this.allowHttp = config.OTA_ALLOW_HTTP_URLS === true
    this.fetch = fetchImpl || globalThis.fetch
    // Public origin the devices download uploaded images from. Must chain to a
    // CA the firmware trusts (include/ota_trust.h: ISRG Root X1).
    this.imageBaseUrl = String(config.OTA_IMAGE_BASE_URL || '').trim().replace(/\/+$/, '')
    this.bucket = new GridFSBucket(db, { bucketName: IMAGE_BUCKET })
    this.publicKeys = [config.OTA_SIGNING_PUBKEY_PEM, config.OTA_SIGNING_PUBKEY2_PEM]
      .map(pemFromEnv)
      .filter(Boolean)
      .map((pem) => {
        try {
          return crypto.createPublicKey(pem)
        } catch (err) {
          log?.error({ err }, 'OTA signing public key could not be parsed; ignoring it')
          return null
        }
      })
      .filter(Boolean)
  }

  col () {
    return this.db.collection('firmware_releases')
  }

  get canVerifySignatures () {
    return this.publicKeys.length > 0
  }

  /** null when no key is configured, otherwise whether any configured key verifies. */
  verifySignature (fields) {
    if (!this.canVerifySignatures) return null
    const data = Buffer.from(buildManifest(fields), 'utf8')
    const sig = Buffer.from(fields.signature, 'base64')
    return this.publicKeys.some((key) => {
      try {
        return crypto.verify('sha256', data, key, sig)
      } catch {
        return false
      }
    })
  }

  validate (input) {
    const errors = []
    const fwTarget = typeof input.fwTarget === 'string' ? input.fwTarget.trim() : ''
    const version = typeof input.version === 'string' ? input.version.trim() : ''
    const url = typeof input.url === 'string' ? input.url.trim() : ''
    const size = Number(input.size)
    const sha256 = typeof input.sha256 === 'string' ? input.sha256.trim() : ''
    const signature = typeof input.signature === 'string' ? input.signature.trim() : ''
    const channel = input.channel == null ? 'dev' : String(input.channel)
    const notes = typeof input.notes === 'string' ? input.notes.trim().slice(0, 4000) : ''

    if (!FW_TARGET_NAMES.includes(fwTarget)) errors.push(`fwTarget must be one of ${FW_TARGET_NAMES.join(', ')}`)
    if (!parseVersion(version)) errors.push('version must be X.Y.Z with an optional -suffix')
    const httpsOk = url.startsWith('https://')
    const httpOk = this.allowHttp && url.startsWith('http://')
    if (!url || url.length > MAX_URL_LENGTH || !(httpsOk || httpOk)) {
      errors.push(this.allowHttp
        ? `url must be an http(s) URL of at most ${MAX_URL_LENGTH} characters`
        : `url must be an https URL of at most ${MAX_URL_LENGTH} characters`)
    } else {
      try {
        // eslint-disable-next-line no-new
        new URL(url)
      } catch {
        errors.push('url is not a valid URL')
      }
    }
    if (!Number.isInteger(size) || size <= 0) {
      errors.push('size must be a positive integer (bytes)')
    } else if (FW_TARGETS[fwTarget] && size > FW_TARGETS[fwTarget].slotBytes) {
      errors.push(`size exceeds the ${fwTarget} OTA slot (${FW_TARGETS[fwTarget].slotBytes} bytes)`)
    }
    if (!SHA256_RE.test(sha256)) errors.push('sha256 must be 64 lowercase hex characters')
    if (!signature || signature.length > 200 || !BASE64_RE.test(signature)) {
      errors.push('signature must be the base64 DER signature printed by ota_sign.py')
    }
    if (!RELEASE_CHANNELS.includes(channel)) errors.push(`channel must be one of ${RELEASE_CHANNELS.join(', ')}`)

    if (errors.length > 0) {
      throw new ReleaseError(400, 'INVALID_RELEASE', errors.join('; '), errors)
    }
    return { fwTarget, version, url, size, sha256, signature, channel, notes }
  }

  /** Optional: download the image once and compare size and SHA-256 with what will be signed. */
  async verifyDownload ({ url, size, sha256 }) {
    if (typeof this.fetch !== 'function') {
      throw new ReleaseError(501, 'DOWNLOAD_CHECK_UNAVAILABLE', 'No HTTP client available for the download check')
    }
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), DOWNLOAD_VERIFY_TIMEOUT_MS)
    try {
      const res = await this.fetch(url, { signal: controller.signal, redirect: 'follow' })
      if (!res.ok) {
        throw new ReleaseError(400, 'IMAGE_DOWNLOAD_FAILED', `Image download returned HTTP ${res.status}`)
      }
      const hash = crypto.createHash('sha256')
      let bytes = 0
      for await (const chunk of res.body) {
        bytes += chunk.length
        if (bytes > size) break
        hash.update(chunk)
      }
      if (bytes !== size) {
        throw new ReleaseError(400, 'IMAGE_SIZE_MISMATCH', `Image at the URL is ${bytes > size ? `more than ${size}` : bytes} bytes, expected ${size}`)
      }
      const actual = hash.digest('hex')
      if (actual !== sha256) {
        throw new ReleaseError(400, 'IMAGE_SHA256_MISMATCH', `Image at the URL has sha256 ${actual}`)
      }
      return { bytes, sha256: actual }
    } catch (err) {
      if (err instanceof ReleaseError) throw err
      throw new ReleaseError(400, 'IMAGE_DOWNLOAD_FAILED', `Image download failed: ${err.message}`)
    } finally {
      clearTimeout(timer)
    }
  }

  checkSignature (fields) {
    const signatureVerified = this.verifySignature(fields)
    if (signatureVerified === false) {
      throw new ReleaseError(400, 'SIGNATURE_INVALID',
        'Signature does not verify against the configured OTA public key(s). Sign exactly ' +
        `"${buildManifest(fields)}" with tools/ota_sign.py.`)
    }
    return signatureVerified
  }

  async register (input, { createdBy = null, verifyDownload = false } = {}) {
    const fields = this.validate(input)
    const signatureVerified = this.checkSignature(fields)

    let downloadVerifiedAt = null
    if (verifyDownload) {
      await this.verifyDownload(fields)
      downloadVerifiedAt = new Date()
    }
    return this.insertRelease(fields, { signatureVerified, downloadVerifiedAt, createdBy })
  }

  get canHostImages () {
    return this.imageBaseUrl.startsWith('https://') || (this.allowHttp && this.imageBaseUrl.startsWith('http://'))
  }

  /**
   * Stores an uploaded image (GridFS) and registers it. Size and SHA-256 are
   * computed here; only the signature comes from the admin, so a release can
   * never describe bytes other than the ones served.
   */
  async registerUpload (input, image, { createdBy = null } = {}) {
    if (!this.canHostImages) {
      throw new ReleaseError(501, 'IMAGE_HOSTING_DISABLED', 'OTA_IMAGE_BASE_URL is not set to an https origin on the API')
    }
    if (!Buffer.isBuffer(image) || image.length === 0) {
      throw new ReleaseError(400, 'INVALID_RELEASE', 'The request body must be the firmware .bin')
    }
    // ESP32 app images start with the 0xE9 magic byte.
    if (image[0] !== 0xE9) {
      throw new ReleaseError(400, 'INVALID_IMAGE', 'This is not an ESP32 app image (use .pio/build/<env>/firmware.bin, not the merged or bootloader image)')
    }
    const fileId = new ObjectId()
    const fwTarget = typeof input.fwTarget === 'string' ? input.fwTarget.trim() : ''
    const version = typeof input.version === 'string' ? input.version.trim() : ''
    const fileName = `${fwTarget}-${version}.bin`.replace(/[^A-Za-z0-9._+-]/g, '_')
    const fields = this.validate({
      ...input,
      url: `${this.imageBaseUrl}${IMAGE_ROUTE_PREFIX}/${fileId}/${fileName}`,
      size: image.length,
      sha256: crypto.createHash('sha256').update(image).digest('hex')
    })
    const signatureVerified = this.checkSignature(fields)
    if (await this.col().findOne({ fw_target: fields.fwTarget, version: fields.version }, { projection: { _id: 1 } })) {
      throw new ReleaseError(409, 'RELEASE_EXISTS', `${fields.fwTarget} ${fields.version} is already registered`)
    }

    await new Promise((resolve, reject) => {
      const upload = this.bucket.openUploadStreamWithId(fileId, fileName, {
        metadata: { fw_target: fields.fwTarget, version: fields.version, sha256: fields.sha256 }
      })
      upload.once('error', reject)
      upload.once('finish', resolve)
      upload.end(image)
    })
    try {
      return await this.insertRelease(fields, { signatureVerified, downloadVerifiedAt: null, createdBy, imageFileId: fileId })
    } catch (err) {
      await this.bucket.delete(fileId).catch(() => {})
      throw err
    }
  }

  /** Uploaded image for GET /firmware/images/:id, or null. */
  async findImage (id) {
    if (!ObjectId.isValid(id)) return null
    const fileId = new ObjectId(id)
    const [file] = await this.bucket.find({ _id: fileId }).limit(1).toArray()
    if (!file) return null
    const release = await this.col().findOne({ image_file_id: fileId }, { projection: { revoked: 1, sha256: 1 } })
    return { file, release, open: () => this.bucket.openDownloadStream(fileId) }
  }

  async insertRelease (fields, { signatureVerified, downloadVerifiedAt, createdBy, imageFileId = null }) {
    const now = new Date()
    const doc = {
      fw_target: fields.fwTarget,
      version: fields.version,
      url: fields.url,
      size: fields.size,
      sha256: fields.sha256,
      signature: fields.signature,
      channel: fields.channel,
      notes: fields.notes,
      signature_verified: signatureVerified,
      download_verified_at: downloadVerifiedAt,
      image_file_id: imageFileId,
      revoked: false,
      revoked_at: null,
      revoked_reason: null,
      created_at: now,
      updated_at: now,
      created_by: createdBy?._id ? { user_id: createdBy._id, email: createdBy.email || null } : null
    }

    try {
      const result = await this.col().insertOne(doc)
      return { _id: result.insertedId, ...doc }
    } catch (err) {
      if (err?.code === 11000) {
        throw new ReleaseError(409, 'RELEASE_EXISTS', `${fields.fwTarget} ${fields.version} is already registered`)
      }
      throw err
    }
  }

  async getById (id) {
    if (!ObjectId.isValid(id)) return null
    return this.col().findOne({ _id: new ObjectId(id) })
  }

  async list ({ fwTarget = null, includeRevoked = true, channel = null } = {}) {
    const filter = {}
    if (fwTarget) filter.fw_target = fwTarget
    if (!includeRevoked) filter.revoked = { $ne: true }
    if (channel) filter.channel = channel
    return this.col().find(filter).sort({ created_at: -1 }).limit(500).toArray()
  }

  async update (id, { channel, notes }) {
    const set = { updated_at: new Date() }
    if (channel !== undefined) {
      if (!RELEASE_CHANNELS.includes(channel)) {
        throw new ReleaseError(400, 'INVALID_RELEASE', `channel must be one of ${RELEASE_CHANNELS.join(', ')}`)
      }
      set.channel = channel
    }
    if (notes !== undefined) set.notes = String(notes).trim().slice(0, 4000)
    const release = await this.getById(id)
    if (!release) throw new ReleaseError(404, 'RELEASE_NOT_FOUND', 'Release not found')
    await this.col().updateOne({ _id: release._id }, { $set: set })
    return { ...release, ...set }
  }

  async revoke (id, { reason = null, revokedBy = null } = {}) {
    const release = await this.getById(id)
    if (!release) throw new ReleaseError(404, 'RELEASE_NOT_FOUND', 'Release not found')
    if (release.revoked) return release
    const set = {
      revoked: true,
      revoked_at: new Date(),
      revoked_reason: typeof reason === 'string' && reason.trim() ? reason.trim().slice(0, 500) : null,
      revoked_by: revokedBy?._id ? { user_id: revokedBy._id, email: revokedBy.email || null } : null,
      updated_at: new Date()
    }
    await this.col().updateOne({ _id: release._id }, { $set: set })
    return { ...release, ...set }
  }
}

function serializeRelease (release) {
  if (!release) return null
  return {
    id: String(release._id),
    fwTarget: release.fw_target,
    version: release.version,
    url: release.url,
    size: release.size,
    sha256: release.sha256,
    signature: release.signature,
    channel: release.channel,
    notes: release.notes || '',
    signatureVerified: release.signature_verified ?? null,
    downloadVerifiedAt: release.download_verified_at || null,
    hosted: Boolean(release.image_file_id),
    revoked: release.revoked === true,
    revokedAt: release.revoked_at || null,
    revokedReason: release.revoked_reason || null,
    createdAt: release.created_at,
    createdBy: release.created_by?.email || null
  }
}

module.exports = { FirmwareReleaseService, ReleaseError, serializeRelease, IMAGE_ROUTE_PREFIX }
