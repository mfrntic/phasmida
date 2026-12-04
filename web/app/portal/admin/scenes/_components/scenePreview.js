// Helpers for rendering compiled scene points ({ minute, color, brightness 0..100 })
// the same way the scene worker evaluates them: linear interpolation between
// points, wrapping from the last point of the day to the first one.

const SAMPLE_STEP_MINUTES = 10;

function parseHex(hex) {
  const value = String(hex || '').replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(value)) return { r: 0, g: 0, b: 0 };
  return {
    r: Number.parseInt(value.slice(0, 2), 16),
    g: Number.parseInt(value.slice(2, 4), 16),
    b: Number.parseInt(value.slice(4, 6), 16),
  };
}

function toHex({ r, g, b }) {
  const channel = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${channel(r)}${channel(g)}${channel(b)}`.toUpperCase();
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function stateAtMinute(points, minute) {
  if (!Array.isArray(points) || points.length === 0) return null;
  if (points.length === 1) return { color: points[0].color, brightness: points[0].brightness };

  const m = ((minute % 1440) + 1440) % 1440;
  for (let i = 0; i < points.length; i += 1) {
    const current = points[i];
    const isLast = i === points.length - 1;
    const next = isLast ? points[0] : points[i + 1];
    const end = next.minute + (isLast ? 1440 : 0);
    const target = m < current.minute ? m + 1440 : m;
    if (target >= current.minute && target < end) {
      const t = end === current.minute ? 0 : (target - current.minute) / (end - current.minute);
      const from = parseHex(current.color);
      const to = parseHex(next.color);
      return {
        color: toHex({ r: lerp(from.r, to.r, t), g: lerp(from.g, to.g, t), b: lerp(from.b, to.b, t) }),
        brightness: Math.round(lerp(current.brightness, next.brightness, t)),
      };
    }
  }
  return { color: points[0].color, brightness: points[0].brightness };
}

// What the lamp roughly looks like: colour scaled by brightness. A small floor keeps
// dim moonlight visible on screen; brightness 0 renders as "off".
export function displayColor(state) {
  if (!state || state.brightness <= 0) return '#0B0F10';
  const factor = 0.18 + 0.82 * (state.brightness / 100);
  const { r, g, b } = parseHex(state.color);
  return toHex({ r: r * factor, g: g * factor, b: b * factor });
}

export function buildDayGradient(points) {
  if (!Array.isArray(points) || points.length === 0) return null;
  const stops = [];
  for (let minute = 0; minute <= 1440; minute += SAMPLE_STEP_MINUTES) {
    const pct = ((minute / 1440) * 100).toFixed(2);
    stops.push(`${displayColor(stateAtMinute(points, minute))} ${pct}%`);
  }
  return `linear-gradient(90deg, ${stops.join(', ')})`;
}

export function minuteToHhMm(minute) {
  const m = ((Math.floor(minute) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export function nowMinuteInTimezone(timezone, now = new Date()) {
  const build = (tz) => {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
    const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
    return hour * 60 + minute;
  };
  try {
    return build(timezone || 'UTC');
  } catch {
    return build('UTC');
  }
}

// Active (lit) time per day, in minutes.
export function litMinutes(points) {
  if (!Array.isArray(points) || points.length === 0) return 0;
  let lit = 0;
  for (let minute = 0; minute < 1440; minute += 5) {
    if ((stateAtMinute(points, minute)?.brightness ?? 0) > 0) lit += 5;
  }
  return lit;
}
