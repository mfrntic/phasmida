'use strict'

/**
 * Shared OTA constants and helpers (spec-ota-firmware-update.md).
 * Kept free of I/O so the release and rollout services and the routes can
 * all use the same rules.
 */

const MANIFEST_PREFIX = 'phasmida-ota-v1'

// Inactive OTA slot size per target (spec §1). A release larger than the slot
// would be rejected by the device with `too_large`, so refuse it up front.
const FW_TARGETS = {
  core_s3: { slotBytes: 0x640000, label: 'CoreS3' },
  atoms3_lite: { slotBytes: 0x340000, label: 'AtomS3 Lite' },
  atoms3_lite_portabc: { slotBytes: 0x340000, label: 'AtomS3 Lite + PortABC' },
  timer_camera_f: { slotBytes: 0x1E0000, label: 'Timer Camera F' }  // min_spiffs.csv
}
const FW_TARGET_NAMES = Object.keys(FW_TARGETS)

const RELEASE_CHANNELS = ['dev', 'beta', 'stable']

const COMMAND_TYPE = 'firmware-update'
const COMMAND_TTL_MS = 300000 // spec §4: delivery TTL only, not download time
const ACCEPTED_TIMEOUT_MS = 10 * 60 * 1000 // spec §9: per-device timeout after accepted
const ACK_GRACE_MS = 30000 // after issuedAt + ttlMs without an ACK the command is dead
const MAX_SEND_ATTEMPTS = 5

const ENTRY_STATES = [
  'queued', 'sent', 'accepted', 'downloading',
  'success', 'failed', 'rolled-back', 'timeout',
  'cancelled', 'skipped'
]
const ACTIVE_STATES = ['queued', 'sent', 'accepted', 'downloading']
const IN_FLIGHT_STATES = ['sent', 'accepted', 'downloading']
const FAILURE_STATES = ['failed', 'rolled-back', 'timeout']
const TERMINAL_STATES = ['success', 'failed', 'rolled-back', 'timeout', 'cancelled', 'skipped']

const ROLLOUT_STATES = ['running', 'paused', 'stopped', 'completed']
const DEFAULT_FAILURE_THRESHOLD_PCT = 20

const VERSION_RE = /^(\d{1,6})\.(\d{1,6})\.(\d{1,6})(-.+)?$/
const SHA256_RE = /^[0-9a-f]{64}$/
const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/
const MAX_URL_LENGTH = 256

/** Same rules as OtaUpdater::compareVersions: X.Y.Z, any "-suffix" sorts below the plain version. */
function parseVersion (value) {
  if (typeof value !== 'string' || value.length > 32) return null
  const m = VERSION_RE.exec(value)
  if (!m) return null
  return { parts: [Number(m[1]), Number(m[2]), Number(m[3])], prerelease: Boolean(m[4]) }
}

/** -1 / 0 / 1, or null when either side is not a valid version. */
function compareVersions (a, b) {
  const va = parseVersion(a)
  const vb = parseVersion(b)
  if (!va || !vb) return null
  for (let i = 0; i < 3; i++) {
    if (va.parts[i] !== vb.parts[i]) return va.parts[i] < vb.parts[i] ? -1 : 1
  }
  if (va.prerelease !== vb.prerelease) return va.prerelease ? -1 : 1
  return 0
}

function buildManifest ({ fwTarget, version, size, sha256 }) {
  return `${MANIFEST_PREFIX}|${fwTarget}|${version}|${size}|${sha256}`
}

function normalizeMacToSlug (macAddress) {
  if (typeof macAddress !== 'string') return null
  const normalized = macAddress.replace(/[^a-fA-F0-9]/g, '').toLowerCase()
  return normalized.length === 12 ? normalized : null
}

/** Status strings from firmware are trusted only as short printable text. */
function sanitizeFwString (value, maxLength = 64) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > maxLength || !/^[\x20-\x7E]+$/.test(trimmed)) return null
  return trimmed
}

module.exports = {
  MANIFEST_PREFIX,
  FW_TARGETS,
  FW_TARGET_NAMES,
  RELEASE_CHANNELS,
  COMMAND_TYPE,
  COMMAND_TTL_MS,
  ACCEPTED_TIMEOUT_MS,
  ACK_GRACE_MS,
  MAX_SEND_ATTEMPTS,
  ENTRY_STATES,
  ACTIVE_STATES,
  IN_FLIGHT_STATES,
  FAILURE_STATES,
  TERMINAL_STATES,
  ROLLOUT_STATES,
  DEFAULT_FAILURE_THRESHOLD_PCT,
  SHA256_RE,
  BASE64_RE,
  MAX_URL_LENGTH,
  parseVersion,
  compareVersions,
  buildManifest,
  normalizeMacToSlug,
  sanitizeFwString
}
