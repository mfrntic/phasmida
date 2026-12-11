/**
 * Portal wording for remote firmware updates (OTA). Codes come from the
 * device (cmd/ack error.code, ota-result details.error) and from the backend
 * (rollout entry states, HTTP error codes). Keep in step with
 * phasmida-firmware docs/spec-ota-firmware-update.md §4.1 and §5.
 */

// Device rejection codes on cmd/ack (spec §4.1) and backend-side codes.
const ERROR_MESSAGES = {
  target_mismatch: 'The image is built for a different firmware target than this device runs. Nothing was installed.',
  not_newer: 'The device already runs this or a newer version. Use a forced reinstall to install it anyway.',
  invalid_params: 'The device found the update command malformed (URL, size or SHA-256). Check the release entry.',
  too_large: 'The image does not fit into the device\'s update partition.',
  busy: 'The device is already installing an update.',
  pending_verify: 'The device is still confirming a freshly installed version. Try again in a few minutes.',
  low_memory: 'The device does not have enough free memory for the download right now. Try again after a reboot.',
  ota_disabled: 'This device\'s firmware was built without an update signing key, so it refuses remote updates. Flash it once over USB with a key.',
  signature_missing: 'The release has no signature, so the device refused it.',
  signature_invalid: 'The release signature does not match the device\'s signing key (wrong key or a relabelled image). Nothing was downloaded.',
  signing_key_invalid: 'The signing key compiled into the device is broken. The firmware build needs fixing.',
  clock_not_synced: 'The device clock is not synced yet, so it cannot check the download certificate. It retries automatically after NTP sync — try again shortly.',
  task_failed: 'The device could not start the download task.',
  expired: 'The command expired before the device received it.',
  unsupported_command: 'This firmware does not support remote updates yet.',
  ota_in_progress: 'An update is running on the device.',
  invalid_timing: 'The device rejected the command timing fields.',
  // ota-result "failed" details.error (spec §5)
  download_connect: 'The device could not connect to the download server.',
  download_timeout: 'The download timed out (Wi-Fi dropped or the server is slow). The old version keeps running; retry.',
  tls_error: 'The secure connection to the download server failed (certificate not trusted by the device).',
  size_mismatch: 'The downloaded image has a different size than the release says.',
  sha256_mismatch: 'The downloaded image does not match the release SHA-256 — the file at the URL is not the signed image.',
  image_invalid: 'The downloaded file is not a valid firmware image for this device.',
  set_boot_failed: 'The device could not switch to the new image.',
  flash_write: 'Writing the image to flash failed.',
  aborted: 'The update was interrupted (power loss or reboot during the download).',
  // backend
  rolled_back: 'The new version did not reach the server within 3 minutes after reboot, so the device went back to the previous version.',
  timeout: 'No result arrived within 10 minutes after the device accepted the update.',
  no_ack: 'The device never acknowledged the command.',
  rejected: 'The device rejected the update.',
  error: 'The device reported an error.',
};

export function firmwareErrorMessage(error) {
  if (!error) return '';
  const code = typeof error === 'string' ? error : error.code;
  if (typeof code === 'string' && code.startsWith('download_http_')) {
    return `The download server answered HTTP ${code.slice('download_http_'.length)}. Check that the image URL is reachable.`;
  }
  if (code && ERROR_MESSAGES[code]) return ERROR_MESSAGES[code];
  if (typeof error === 'object' && error.message) return error.message;
  return code ? `Update failed (${code}).` : 'Update failed.';
}

export const ENTRY_STATE_LABELS = {
  queued: 'Waiting for device',
  sent: 'Sent',
  accepted: 'Accepted',
  downloading: 'Downloading',
  success: 'Installed',
  failed: 'Failed',
  'rolled-back': 'Rolled back',
  timeout: 'Timed out',
  cancelled: 'Cancelled',
  skipped: 'Skipped',
};

const PHASE_LABELS = { downloading: 'Downloading', verifying: 'Verifying', rebooting: 'Rebooting' };

export const SKIP_REASON_LABELS = {
  target_changed: 'device now runs a different firmware target',
  already_installed: 'already on this version',
  not_newer: 'device already runs a newer version',
  not_bound: 'device has no MAC binding',
  manual: 'cancelled by an admin',
  release_revoked: 'release was revoked',
  target_unknown: 'firmware target not reported yet',
  target_mismatch: 'different firmware target',
  update_in_progress: 'another update is in progress',
  device_revoked: 'device key revoked',
  not_found: 'device not found',
};

/** One-line status for an update entry, e.g. "Downloading 40 %". */
export function describeUpdate(entry) {
  if (!entry) return '';
  if (entry.state === 'downloading' && entry.progress) {
    const phase = PHASE_LABELS[entry.progress.phase] || 'Downloading';
    return entry.progress.phase === 'downloading' && Number.isFinite(entry.progress.percent)
      ? `${phase} ${entry.progress.percent} %`
      : `${phase}…`;
  }
  if ((entry.state === 'skipped' || entry.state === 'cancelled') && entry.skipReason) {
    return `${ENTRY_STATE_LABELS[entry.state]} — ${SKIP_REASON_LABELS[entry.skipReason] || entry.skipReason}`;
  }
  return ENTRY_STATE_LABELS[entry.state] || entry.state;
}

export function updateTone(state) {
  if (state === 'success') return 'ok';
  if (state === 'failed' || state === 'rolled-back' || state === 'timeout') return 'error';
  if (state === 'cancelled' || state === 'skipped') return 'muted';
  return 'busy';
}

export function isActiveUpdate(entry) {
  return Boolean(entry) && ['queued', 'sent', 'accepted', 'downloading'].includes(entry.state);
}

/** Overall percent for a progress bar: download is most of the work. */
export function updatePercent(entry) {
  if (!entry) return 0;
  switch (entry.state) {
    case 'queued': return 0;
    case 'sent': return 2;
    case 'accepted': return 5;
    case 'downloading': {
      const p = entry.progress;
      if (!p) return 5;
      if (p.phase === 'verifying') return 92;
      if (p.phase === 'rebooting') return 96;
      return 5 + Math.round((Math.max(0, Math.min(100, p.percent || 0)) * 85) / 100);
    }
    default: return 100;
  }
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '—';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}
