const SEVERITY_RANK = { critical: 3, warning: 2, info: 1 };
const TOGGLE_WORD = /\b(dis)?connected\b/i;

export function relativeTime(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

export function alertTime(alert) {
  const t = new Date(alert?.at).getTime();
  return Number.isFinite(t) ? t : 0;
}

// Device events store details as JSON (e.g. {"probe":"SOIL"}); render them as plain text.
function formatDetail(detail) {
  if (typeof detail !== 'string' || !detail.trim().startsWith('{')) return detail || '';
  try {
    const parsed = JSON.parse(detail);
    return Object.entries(parsed)
      .map(([key, value]) => `${key}: ${typeof value === 'object' ? JSON.stringify(value) : value}`)
      .join(' · ');
  } catch {
    return detail;
  }
}

/**
 * Collapse repeated alerts from the same device into one entry. Connect/disconnect
 * pairs ("Sensor probe connected" / "Sensor probe disconnected") share an entry that
 * reports the latest state; threshold violations group per device + metric.
 * Returned groups are sorted newest first.
 */
export function groupAlerts(alerts) {
  const groups = new Map();
  const sorted = [...alerts].sort((a, b) => alertTime(b) - alertTime(a));

  for (const alert of sorted) {
    const title = String(alert?.title || '');
    const isToggle = TOGGLE_WORD.test(title);
    const stem = isToggle ? title.replace(TOGGLE_WORD, '').replace(/\s+/g, ' ').trim() : title;
    const detailKey = alert?.type === 'threshold-violation' ? '' : String(alert?.detail || '');
    const key = [alert?.deviceId || '', alert?.type || '', stem, detailKey].join('|');

    const existing = groups.get(key);
    if (existing) {
      existing.items.push(alert);
      existing.oldestAt = alert.at;
      if ((SEVERITY_RANK[alert.severity] || 0) > (SEVERITY_RANK[existing.severity] || 0)) {
        existing.severity = alert.severity;
      }
    } else {
      groups.set(key, {
        key,
        isToggle,
        stem,
        latest: alert,
        severity: alert.severity,
        oldestAt: alert.at,
        items: [alert],
      });
    }
  }

  return [...groups.values()];
}

export function describeAlertGroup(group) {
  const { latest, items, isToggle, stem } = group;
  const detail = formatDetail(latest.detail);
  // One stored alert can stand for many events (a flapping probe), see `occurrences`.
  const count = items.reduce((sum, a) => sum + (Number.isInteger(a?.occurrences) && a.occurrences > 0 ? a.occurrences : 1), 0);

  if (isToggle) {
    const state = (String(latest.title).match(TOGGLE_WORD)?.[0] || '').toLowerCase();
    const subject = detail ? `${stem} (${detail.replace(/^[^:]+:\s*/, '')})` : stem;
    const summary = count > 1
      ? `Now ${state} · ${count} changes since ${relativeTime(group.oldestAt)}`
      : `Now ${state}`;
    return { title: subject, detail: summary };
  }

  if (count > 1) {
    return {
      title: latest.title,
      detail: `${detail ? `Latest: ${detail} · ` : ''}${count} times since ${relativeTime(group.oldestAt)}`,
    };
  }

  return { title: latest.title, detail };
}

// Some backend events are stored with machine titles (e.g. "rgb-verification-result").
const ALERT_TITLE_LABELS = {
  'rgb-verification-result': 'Light strip check finished',
};

export function humanizeAlertTitle(title) {
  const raw = String(title || '').trim();
  if (ALERT_TITLE_LABELS[raw]) return ALERT_TITLE_LABELS[raw];
  const text = /^[a-z0-9]+(?:[-_][a-z0-9]+)+$/.test(raw) ? raw.replace(/[-_]+/g, ' ') : raw;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
