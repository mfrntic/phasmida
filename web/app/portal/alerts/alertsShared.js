import { FiAlertTriangle, FiCpu, FiDownloadCloud, FiInfo, FiLink, FiSun, FiThermometer, FiWifi, FiZap } from 'react-icons/fi';

/*
 * Shared bits for the Alerts inbox, the rules screen and the header bell.
 * Titles and messages come from the API (alert catalog); nothing here
 * rewrites alert text.
 */

export const SEVERITIES = ['critical', 'warning', 'info'];

export const SEVERITY_META = {
  critical: { label: 'Critical', icon: FiZap, className: 'alertCritical' },
  warning: { label: 'Warning', icon: FiAlertTriangle, className: 'alertWarning' },
  info: { label: 'Info', icon: FiInfo, className: 'alertInfo' },
};

export const CATEGORY_META = {
  device: { label: 'Devices', icon: FiWifi },
  heater: { label: 'Heater', icon: FiThermometer },
  lighting: { label: 'Lighting', icon: FiSun },
  firmware: { label: 'Firmware', icon: FiDownloadCloud },
  pairing: { label: 'Pairing', icon: FiLink },
  sensor: { label: 'Sensors', icon: FiCpu },
};

export const CATEGORY_ORDER = ['device', 'heater', 'lighting', 'firmware', 'pairing', 'sensor'];

export const SNOOZE_OPTIONS = [
  { label: '1 hour', ms: 60 * 60 * 1000 },
  { label: '8 hours', ms: 8 * 60 * 60 * 1000 },
  { label: '24 hours', ms: 24 * 60 * 60 * 1000 },
];

export async function parseJsonSafe(response) {
  try { return await response.json(); } catch { return null; }
}

export function errorMessage(payload, fallback) {
  return payload?.error?.message || payload?.message || fallback;
}

export function relativeTime(value) {
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return '';
  const diff = Date.now() - time;
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

export function absoluteTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function spanText(ms) {
  const mins = Math.max(1, Math.round(ms / 60000));
  if (mins < 60) return `${mins}m`;
  if (mins < 48 * 60) return `${Math.round(mins / 60)}h`;
  return `${Math.round(mins / 1440)}d`;
}

/**
 * Secondary line for a problem: how often it came back ("34 times in 6h")
 * or, for an ongoing condition, how long it has lasted ("For 4h").
 */
export function repeatLabel(group) {
  const times = group.occurrences || group.count || 1;
  const first = new Date(group.firstAt).getTime();
  const last = new Date(group.lastAt).getTime();
  const known = Number.isFinite(first) && Number.isFinite(last);
  if (times > 1) {
    return known && last > first ? `${times} times in ${spanText(last - first)}` : `${times} times`;
  }
  if (group.latest?.kind === 'condition' && known) {
    if (group.open) return Date.now() - first >= 60000 ? `For ${spanText(Date.now() - first)}` : '';
    const end = new Date(group.latest.resolvedAt).getTime();
    return Number.isFinite(end) && end - first >= 60000 ? `Lasted ${spanText(end - first)}` : '';
  }
  return '';
}

export function alertText(alert) {
  return alert?.message || alert?.detail || '';
}

export function alertTypeOf(alert) {
  return alert?.alertType || alert?.type || '';
}
