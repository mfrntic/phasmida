// What the device cards and table show about a device. The model and firmware
// come from what the device itself reports; the stored device_type (typed in
// when the API key was issued) is only the fallback.

const TARGET_LABELS = {
  atoms3_lite: 'AtomS3 Lite',
  atoms3_lite_portabc: 'AtomS3 Lite · PortABC',
  core_s3: 'CoreS3',
  timer_camera_f: 'Timer Camera F',
};

const HARDWARE_LABELS = {
  atoms3_lite: 'AtomS3 Lite',
  core_s3: 'CoreS3',
  camera: 'Camera',
};

function prettify(raw) {
  return raw
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((part) => (part.toLowerCase() === 's3' ? 'S3' : part.charAt(0).toUpperCase() + part.slice(1)))
    .join(' ');
}

/** Model as the device reports it, e.g. "AtomS3 Lite · PortABC". */
export function deviceModelLabel(device) {
  const target = device?.firmware?.target;
  if (target) return TARGET_LABELS[target] || prettify(target);
  const hardware = device?.hardware_type;
  if (hardware) return HARDWARE_LABELS[hardware] || prettify(hardware);
  const stored = String(device?.device_type || '').trim();
  if (!stored || /^unknown$/i.test(stored) || /^gad[-\s]climate[-\s]01$/i.test(stored)) return 'Device';
  return prettify(stored);
}

/** Key for picking the icon: what the device reports, else the stored type. */
export function deviceKind(device) {
  return String(device?.firmware?.target || device?.hardware_type || device?.device_type || '').toLowerCase();
}

/** Created with its API key, but the hardware has not paired yet. */
export function isAwaitingPairing(device) {
  return device?.status !== 'revoked' && !device?.mac_address;
}

export function firmwareLabel(device) {
  const version = device?.firmware?.version;
  return version ? `v${version}` : '—';
}

export function isCamera(device) {
  return deviceKind(device).includes('camera');
}

export function rgbLabel(device) {
  return (device?.capabilities?.lighting?.rgbStatus || 'unknown').replace(/_/g, ' ');
}
