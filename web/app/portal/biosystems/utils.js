export function isOnline(last_seen_at) {
  if (!last_seen_at) return false;
  return Date.now() - new Date(last_seen_at).getTime() < 5 * 60 * 1000;
}

export function formatDeviceTypeLabel(deviceType) {
  const raw = typeof deviceType === 'string' ? deviceType.trim() : '';
  if (!raw) return 'N/A';

  const normalized = raw.toLowerCase().replace(/[_\s-]+/g, ' ');
  if (normalized === 'gad climate 01') return 'N/A';

  return raw;
}

export function isDeviceOnline(device) {
  if (!device || typeof device !== 'object') return false;

  const deviceType = String(device.device_type || '').toLowerCase();
  const isCamera = deviceType.includes('camera');

  if (isCamera) {
    return device?.capabilities?.camera?.status === 'online';
  }

  // Trust the real MQTT connection state (device_status.online) when known. A device
  // that only drives lighting sends no telemetry, so last_seen_at alone would make it
  // look offline a few minutes after connecting; conversely, once the broker reports
  // it offline (LWT) a recent last_seen_at must not keep it "online". A stale LWT
  // after a reconnect is corrected server-side by the next uplink message.
  // Fall back to last_seen_at only when the connection state is unknown.
  if (typeof device.online === 'boolean') {
    return device.online;
  }

  return isOnline(device.last_seen_at);
}

export function relativeTime(iso) {
  if (!iso) return 'never';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export function formatAbsoluteTime(iso) {
  if (!iso) return 'never';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'never';
  return date.toLocaleString('hr-HR');
}
