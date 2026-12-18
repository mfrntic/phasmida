'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FiAlertTriangle, FiCheckCircle, FiInfo, FiMoreVertical, FiPlus, FiPower, FiTrash2, FiX, FiZap } from 'react-icons/fi';
import { MdOutlineLightbulb } from 'react-icons/md';
import Spinner from '../../../components/Spinner';
import SunLocationCard from './SunLocationCard';
import { mapPosixToIana } from '../../../../../lib/timezone-mapping';
import styles from './RgbLightPanel.module.css';

const ALL_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const HH_MM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const ALL_DAY_START = '00:00';
const ALL_DAY_END = '23:59';
const DAY_INDEX = new Map(ALL_DAYS.map((day, index) => [day, index]));
const SLOT_GRADIENT_MIN_STEP = 5;
const TIMELINE_FALLBACK_COLOR = '#3A4F58';
const LIGHTING_MULTIPLIER_DEFAULT_RANGE = {
  min: 0.1,
  max: 2,
  default: 1,
};
const RGB_LIGHT_ACK_POLL_INTERVAL_MS = 600;
const RGB_LIGHT_ACK_TIMEOUT_MS = 12000;
const RGB_LIGHT_DEFAULT_TTL_MS = 30000;
const RGB_LIGHT_RUNTIME_POLL_INTERVAL_MS = 5000;

function buildLightCmdId(prefix = 'rgb-light') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function normalizeLightBrightness(value, fallback = 180) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(0, Math.min(255, Math.round(parsed)));
}

function normalizeLightColor(value, fallback = '#FFD966') {
  const normalized = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (/^#[0-9A-F]{6}$/.test(normalized)) return normalized;
  return fallback;
}

function isAckTerminalStatus(status) {
  return Boolean(status) && status !== 'sent';
}

function isAckSuccess(status) {
  return !status || status === 'ok' || status === 'success';
}

function minuteFromHhMm(value) {
  const match = HH_MM_RE.exec(value || '');
  if (!match) return 0;
  return Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10);
}

function minuteToHhMm(minute) {
  const safeMinute = ((Math.floor(Number(minute) || 0) % 1440) + 1440) % 1440;
  const hour = Math.floor(safeMinute / 60);
  const min = safeMinute % 60;
  return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

function formatClockTime(now, mode) {
  const useUtc = mode === 'utc';
  const hh = useUtc ? now.getUTCHours() : now.getHours();
  const mm = useUtc ? now.getUTCMinutes() : now.getMinutes();
  const ss = useUtc ? now.getUTCSeconds() : now.getSeconds();
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function deriveSlotBoundsFromCompiledPlan(compiledPlan) {
  const resolvedEvents = Array.isArray(compiledPlan?.resolvedEvents)
    ? compiledPlan.resolvedEvents
    : [];

  // Prefer original YAML order using compiler event IDs (evt_0001, evt_0002...).
  const yamlOrderedEvents = resolvedEvents
    .map((event) => {
      const idMatch = /^evt_(\d+)$/.exec(String(event?.eventId || ''));
      if (!idMatch) return null;
      return {
        order: Number.parseInt(idMatch[1], 10),
        rawTime: typeof event?.origin?.raw === 'string' ? event.origin.raw : null,
        minute: Number(event?.resolvedMinute ?? event?.minute),
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.order - b.order);

  if (yamlOrderedEvents.length > 0) {
    const first = yamlOrderedEvents[0];
    const last = yamlOrderedEvents[yamlOrderedEvents.length - 1];

    const startTime = typeof first.rawTime === 'string' && HH_MM_RE.test(first.rawTime)
      ? first.rawTime
      : (Number.isFinite(first.minute) ? minuteToHhMm(first.minute) : null);
    const endTime = typeof last.rawTime === 'string' && HH_MM_RE.test(last.rawTime)
      ? last.rawTime
      : (Number.isFinite(last.minute) ? minuteToHhMm(last.minute) : null);

    if (startTime && endTime && startTime !== endTime) {
      return { startTime, endTime };
    }
  }

  // Legacy fallback if compiler metadata is unavailable.
  const fallbackMinutes = resolvedEvents
    .map((event) => Number(event?.resolvedMinute ?? event?.minute))
    .filter((minute) => Number.isFinite(minute))
    .map((minute) => ((Math.floor(minute) % 1440) + 1440) % 1440);

  if (fallbackMinutes.length > 0) {
    const startMinute = Math.min(...fallbackMinutes);
    const endMinute = Math.max(...fallbackMinutes);

    if (startMinute !== endMinute) {
      return {
        startTime: minuteToHhMm(startMinute),
        endTime: minuteToHhMm(endMinute),
      };
    }
  }

  return null;
}

async function buildDefaultSlotBodyFromScene({ sceneId, authedFetch, coreApiBaseUrl }) {
  const fallback = {
    sceneId,
    startTime: ALL_DAY_START,
    endTime: ALL_DAY_END,
    days: [...ALL_DAYS],
    enabled: true,
  };

  const normalizedSceneId = normalizeSceneId(sceneId);
  if (!normalizedSceneId || !coreApiBaseUrl) return fallback;

  try {
    const response = await authedFetch(`${coreApiBaseUrl}/scenes/${normalizedSceneId}/compiled`);
    if (!response.ok) return fallback;

    const payload = await response.json().catch(() => ({}));
    const bounds = deriveSlotBoundsFromCompiledPlan(payload?.compiledPlan);
    if (!bounds) return fallback;

    return {
      ...fallback,
      ...bounds,
    };
  } catch {
    return fallback;
  }
}

function safeTimezone(timezone) {
  return typeof timezone === 'string' && timezone.trim().length > 0 ? timezone.trim() : 'UTC';
}

function resolvePreferredBrowserTimezone() {
  const browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (typeof browserTimezone === 'string' && browserTimezone.trim().length > 0) {
    return browserTimezone.trim();
  }
  return 'UTC';
}


function clampChannel(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function parseHexColor(value) {
  if (typeof value !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value)) {
    return null;
  }
  const normalized = value.toUpperCase();
  return {
    r: Number.parseInt(normalized.slice(1, 3), 16),
    g: Number.parseInt(normalized.slice(3, 5), 16),
    b: Number.parseInt(normalized.slice(5, 7), 16),
  };
}

function toHexColor(rgb) {
  const r = clampChannel(rgb.r).toString(16).padStart(2, '0');
  const g = clampChannel(rgb.g).toString(16).padStart(2, '0');
  const b = clampChannel(rgb.b).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`.toUpperCase();
}

function hexLuminance(hex) {
  const parsed = parseHexColor(hex);
  if (!parsed) return 0;
  return (0.299 * parsed.r + 0.587 * parsed.g + 0.114 * parsed.b) / 255;
}

function interpolateHexColor(fromHex, toHex, t) {
  const from = parseHexColor(fromHex);
  const to = parseHexColor(toHex);
  if (!from || !to) return null;
  const clamped = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0));
  return toHexColor({
    r: from.r + (to.r - from.r) * clamped,
    g: from.g + (to.g - from.g) * clamped,
    b: from.b + (to.b - from.b) * clamped,
  });
}

function normalizeResolvedEvents(resolvedEvents) {
  if (!Array.isArray(resolvedEvents) || resolvedEvents.length === 0) return [];

  const byMinute = new Map();
  for (const event of resolvedEvents) {
    // Support current compiler shape and legacy cached shapes.
    const minute = Number(event?.resolvedMinute ?? event?.minute);
    const color = String(event?.set?.color || event?.color || '').toUpperCase();
    if (!Number.isInteger(minute) || minute < 0 || minute > 1439) continue;
    if (!/^#[0-9A-F]{6}$/.test(color)) continue;
    byMinute.set(minute, color);
  }

  return Array.from(byMinute.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([minute, color]) => ({ minute, color }));
}

function normalizeSegments(segments) {
  if (!Array.isArray(segments) || segments.length === 0) return [];

  return segments
    .map((segment) => {
      const startMinute = Number(segment?.startMinute);
      const endMinute = Number(segment?.endMinute);
      // Support current compiler shape and legacy cached shapes.
      const color = String(segment?.state?.color || segment?.color || '').toUpperCase();
      if (!Number.isFinite(startMinute) || !Number.isFinite(endMinute)) return null;
      if (endMinute <= startMinute) return null;
      if (!/^#[0-9A-F]{6}$/.test(color)) return null;

      return {
        startMinute,
        endMinute,
        state: {
          color,
          brightness: Number(segment?.state?.brightness),
        },
      };
    })
    .filter(Boolean);
}

function resolveMinuteForTimelineSegment(minute, segment) {
  if (!segment || typeof segment.endMinute !== 'number') return minute;
  if (segment.endMinute <= 1440) return minute;

  const overflowEnd = segment.endMinute - 1440;
  if (minute < overflowEnd) {
    return minute + 1440;
  }

  return minute;
}

function colorAtMinuteFromSegments(segments, minute) {
  const normalizedSegments = normalizeSegments(segments);
  if (normalizedSegments.length === 0) return null;

  const normalizedMinute = ((Math.floor(minute) % 1440) + 1440) % 1440;

  let active = null;
  let activeIndex = -1;
  let activeMinute = normalizedMinute;

  for (let i = 0; i < normalizedSegments.length; i += 1) {
    const segment = normalizedSegments[i];
    const minuteForSegment = resolveMinuteForTimelineSegment(normalizedMinute, segment);
    if (minuteForSegment >= segment.startMinute && minuteForSegment < segment.endMinute) {
      active = segment;
      activeIndex = i;
      activeMinute = minuteForSegment;
      break;
    }
  }

  if (!active) return null;

  const next = normalizedSegments.length > 1
    ? normalizedSegments[(activeIndex + 1) % normalizedSegments.length]
    : null;

  if (!next) return active.state.color;

  const spanMinutes = Math.max(0, active.endMinute - active.startMinute);
  if (spanMinutes <= 0) return active.state.color;

  const progress = Math.max(0, Math.min(1, (activeMinute - active.startMinute) / spanMinutes));
  return interpolateHexColor(active.state.color, next.state.color, progress) || active.state.color;
}

function colorAtMinuteForPlan(compiledPlan, minute) {
  const segments = normalizeSegments(compiledPlan?.segments);
  if (segments.length > 0) {
    const segmentColor = colorAtMinuteFromSegments(segments, minute);
    if (segmentColor) return segmentColor;
  }

  const resolvedEvents = Array.isArray(compiledPlan?.resolvedEvents) ? compiledPlan.resolvedEvents : [];
  return colorAtMinute(resolvedEvents, minute);
}

function brightnessAtMinuteFromSegments(segments, minute) {
  const normalizedSegments = normalizeSegments(segments);
  if (normalizedSegments.length === 0) return null;
  const normalizedMinute = ((Math.floor(minute) % 1440) + 1440) % 1440;
  for (const segment of normalizedSegments) {
    const minuteForSegment = resolveMinuteForTimelineSegment(normalizedMinute, segment);
    if (minuteForSegment >= segment.startMinute && minuteForSegment < segment.endMinute) {
      const b = segment.state.brightness;
      return Number.isFinite(b) ? Math.max(0, Math.min(255, Math.round(b))) : null;
    }
  }
  return null;
}

function brightnessAtMinuteForPlan(compiledPlan, minute) {
  const segments = normalizeSegments(compiledPlan?.segments);
  if (segments.length > 0) {
    const b = brightnessAtMinuteFromSegments(segments, minute);
    if (b !== null) return b;
  }
  return null;
}

function colorAtMinute(resolvedEvents, minute) {
  const events = normalizeResolvedEvents(resolvedEvents);
  if (events.length === 0) return null;
  if (events.length === 1) return events[0].color;

  const normalizedMinute = ((Math.floor(minute) % 1440) + 1440) % 1440;

  for (let i = 0; i < events.length; i += 1) {
    const current = events[i];
    const next = events[(i + 1) % events.length];
    const endMinute = i === events.length - 1 ? next.minute + 1440 : next.minute;
    const targetMinute = normalizedMinute < current.minute ? normalizedMinute + 1440 : normalizedMinute;

    if (targetMinute >= current.minute && targetMinute < endMinute) {
      const span = endMinute - current.minute;
      if (span <= 0) return current.color;
      const progress = (targetMinute - current.minute) / span;
      return interpolateHexColor(current.color, next.color, progress) || current.color;
    }
  }

  return events[0]?.color || null;
}

function getSlotNowInTimezone(now, timezone) {
  const requestedTimezone = safeTimezone(timezone);

  const tryBuild = (tz) => {
    const timeParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
    const hour = timeParts.find((part) => part.type === 'hour')?.value ?? '00';
    const minute = timeParts.find((part) => part.type === 'minute')?.value ?? '00';
    const second = timeParts.find((part) => part.type === 'second')?.value ?? '00';
    const day = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: tz }).format(now).toLowerCase();
    const nowTime = `${hour}:${minute}:${second}`;
    const nowTimeHm = `${hour}:${minute}`;

    return {
      nowTime,
      day,
      minuteOfDay: minuteFromHhMm(nowTimeHm),
      timezone: tz,
    };
  };

  try {
    return tryBuild(requestedTimezone);
  } catch {
    return tryBuild(resolvePreferredBrowserTimezone());
  }
}

function isSlotActiveAt(slot, now) {
  if (!slot?.enabled) return false;

  const zoneNow = getSlotNowInTimezone(now, slot.timezone);
  const days = Array.isArray(slot.days) ? slot.days : [];
  const startMinute = minuteFromHhMm(slot.startTime);
  const endMinute = minuteFromHhMm(slot.endTime);

  if (startMinute === endMinute) return false;

  const sameDay = startMinute < endMinute;
  if (sameDay) {
    return days.includes(zoneNow.day)
      && zoneNow.minuteOfDay >= startMinute
      && zoneNow.minuteOfDay < endMinute;
  }

  if (zoneNow.minuteOfDay >= startMinute) {
    return days.includes(zoneNow.day);
  }

  const dayIndex = DAY_INDEX.get(zoneNow.day);
  if (typeof dayIndex !== 'number') return false;
  const prevDay = ALL_DAYS[(dayIndex + 6) % 7];
  return days.includes(prevDay) && zoneNow.minuteOfDay < endMinute;
}

function formatSlotRange(slot) {
  if (!slot) return '';
  if (slot.startTime === ALL_DAY_START && slot.endTime === ALL_DAY_END) return 'All day';
  return `${slot.startTime} - ${slot.endTime}`;
}

function getSlotDurationMinutes(slot) {
  const startMinute = minuteFromHhMm(slot?.startTime);
  const endMinute = minuteFromHhMm(slot?.endTime);
  if (startMinute === endMinute) return 0;
  return endMinute > startMinute
    ? endMinute - startMinute
    : (1440 - startMinute) + endMinute;
}

function getSlotMarkerPercent(slot, timezone, now) {
  if (!slot || !isSlotActiveAt(slot, now)) return null;

  const duration = getSlotDurationMinutes(slot);
  if (duration <= 0) return 0;

  const startMinute = minuteFromHhMm(slot.startTime);
  const nowMinute = getSlotNowInTimezone(now, timezone).minuteOfDay;
  const elapsed = nowMinute >= startMinute
    ? nowMinute - startMinute
    : (1440 - startMinute) + nowMinute;

  return Math.max(0, Math.min(100, (elapsed / duration) * 100));
}

function buildSlotAxisTicks(slot) {
  const duration = getSlotDurationMinutes(slot);
  if (duration <= 0) return [];
  const startMinute = minuteFromHhMm(slot.startTime);
  const step = duration <= 6 * 60 ? 60 : duration <= 12 * 60 ? 120 : 180;
  const ticks = [];
  const first = Math.ceil(startMinute / step) * step;
  for (let abs = first; abs <= startMinute + duration; abs += step) {
    const offset = abs - startMinute;
    const percent = (offset / duration) * 100;
    // Keep labels off the very edges, where they would clip or crowd the range ends.
    if (percent < 4 || percent > 96) continue;
    const hour = Math.floor((abs % 1440) / 60);
    ticks.push({ percent, label: String(hour).padStart(2, '0') });
  }
  return [
    { percent: 0, label: slot.startTime, edge: 'start' },
    ...ticks,
    { percent: 100, label: slot.endTime, edge: 'end' },
  ];
}

function buildSlotGradientForPlan(compiledPlan, slot) {
  const duration = getSlotDurationMinutes(slot);
  if (duration <= 0) return { gradient: 'linear-gradient(90deg, #314049 0%, #3a4f58 100%)', isAllOff: false };

  const startMinute = minuteFromHhMm(slot.startTime);
  const step = Math.max(SLOT_GRADIENT_MIN_STEP, Math.floor(duration / 60));
  const stops = [];
  let visibleColorCount = 0;

  for (let offset = 0; offset <= duration; offset += step) {
    const sampleMinute = (startMinute + offset) % 1440;
    const color = colorAtMinuteForPlan(compiledPlan, sampleMinute);
    if (color && hexLuminance(color) > 0.04) visibleColorCount += 1;
    const stopColor = color || TIMELINE_FALLBACK_COLOR;
    const pct = ((offset / duration) * 100)
      .toFixed(3)
      .replace(/\.0+$/, '')
      .replace(/(\.\d*?)0+$/, '$1');
    stops.push(`${stopColor} ${pct}%`);
  }

  if (stops.length === 0 || !stops[stops.length - 1].endsWith('100%')) {
    const endMinute = (startMinute + duration) % 1440;
    const endColor = colorAtMinuteForPlan(compiledPlan, endMinute);
    if (endColor && hexLuminance(endColor) > 0.04) visibleColorCount += 1;
    stops.push(`${endColor || TIMELINE_FALLBACK_COLOR} 100%`);
  }

  const gradient = `linear-gradient(90deg, ${stops.join(', ')})`;
  return { gradient, isAllOff: visibleColorCount === 0 };
}

function isSlotActiveNow(slot) {
  return isSlotActiveAt(slot, new Date());
}

function getSlotWallClock(now, timezone) {
  const zoneNow = getSlotNowInTimezone(now, timezone);
  return { nowTime: zoneNow.nowTime, day: zoneNow.day };
}

function normalizeSceneId(sceneId) {
  if (!sceneId) return '';
  if (typeof sceneId === 'string') return sceneId;
  if (typeof sceneId === 'object' && sceneId !== null && typeof sceneId.toString === 'function') {
    return sceneId.toString();
  }
  return String(sceneId);
}

function extractApiErrorMessage(payload, fallback = 'Unknown error') {
  const code = typeof payload?.error?.code === 'string' ? payload.error.code.trim() : '';
  const messageFromError = typeof payload?.error?.message === 'string' ? payload.error.message.trim() : '';
  const messageFromPayload = typeof payload?.message === 'string' ? payload.message.trim() : '';
  const message = messageFromError || messageFromPayload || fallback;
  return code ? `${code}: ${message}` : message;
}

function toSlotPayload(slot, overrides = {}) {
  return {
    sceneId: normalizeSceneId(slot.sceneId),
    startTime: slot.startTime,
    endTime: slot.endTime,
    days: Array.isArray(slot.days) ? slot.days : [...ALL_DAYS],
    enabled: slot.enabled !== false,
    ...overrides,
  };
}

function reorderSceneSlotsByIds(slots, sourceSlotId, targetSlotId) {
  if (!Array.isArray(slots) || slots.length <= 1) return slots;
  if (!sourceSlotId || !targetSlotId || sourceSlotId === targetSlotId) return slots;

  const sourceIndex = slots.findIndex((slot) => slot.slotId === sourceSlotId);
  const targetIndex = slots.findIndex((slot) => slot.slotId === targetSlotId);
  if (sourceIndex < 0 || targetIndex < 0) return slots;

  const next = [...slots];
  const [moved] = next.splice(sourceIndex, 1);
  next.splice(targetIndex, 0, moved);
  return next;
}

// ── Info Modal ────────────────────────────────────────────────────────────────
function RgbInfoModal({ onClose }) {
  return (
    <div className={styles.deviceModalOverlay} onClick={onClose}>
      <div
        className={styles.rgbInfoModal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rgb-info-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.rgbInfoModalHeader}>
          <span className={styles.rgbInfoModalIconWrap}>
            <MdOutlineLightbulb size={18} aria-hidden="true" />
          </span>
          <div className={styles.rgbInfoModalTitleBlock}>
            <p className={styles.rgbInfoModalKicker}>How it works</p>
            <h2 className={styles.rgbInfoModalTitle} id="rgb-info-title">RGB Light Units</h2>
          </div>
          <button
            type="button"
            className={styles.iconGhostButton}
            aria-label="Close"
            onClick={onClose}
          >
            <FiX size={16} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.rgbInfoModalBody}>
          <p>
            RGB Light Units are IoT devices connected to the terrarium that control LED
            lighting. Each device runs one or more <strong>scenes</strong> — scripts that
            define colour, brightness and transition behaviour.
          </p>

          <div className={styles.rgbInfoSection}>
            <p className={styles.rgbInfoSectionTitle}>Scene rows</p>
            <p>
              Add a row for each scene you want to use. With a single row, the scene runs
              all day. Add more rows to schedule different scenes at different times of the
              day (each row gets its own <strong>from / until</strong> range). Overnight
              ranges (e.g. 19:00–06:00) are supported.
            </p>
          </div>

          <div className={styles.rgbInfoSection}>
            <p className={styles.rgbInfoSectionTitle}>Power toggle</p>
            <p>
              Use the toggle to start or stop scene execution on the device. Stopping
              sends a light-off command and pauses the schedule until you turn it back on.
            </p>
          </div>

          <div className={styles.rgbInfoSection}>
            <p className={styles.rgbInfoSectionTitle}>Example scenes</p>
            <ul className={styles.rgbInfoList}>
              <li>
                <strong>Tropical day</strong> — full day cycle: morning warm-up,
                intense midday light, gradual cool-down toward evening.
              </li>
              <li>
                <strong>Sunrise</strong> — gradual sunrise simulation in the early hours.
              </li>
              <li>
                <strong>Dusk</strong> — warmer tones and decreasing brightness toward night.
              </li>
              <li>
                <strong>Night minimum</strong> — constant low warm light through the night.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function RgbLightPanel({
  deviceId,
  authedFetch,
  coreApiBaseUrl,
  onHeaderStatusChange,
  canForceLight = false,
  children = null,
}) {
  const [scenes, setScenes] = useState([]);
  const [isScenesLoading, setIsScenesLoading] = useState(false);
  const [compiledBySceneId, setCompiledBySceneId] = useState({});
  const [compiledError, setCompiledError] = useState('');
  const [clockTick, setClockTick] = useState(() => Date.now());

  // Device clock/timezone state, sourced directly from the lighting settings API.
  // The device's POSIX timezone is mapped to an IANA name for Intl-based display.
  const [deviceTimezoneIana, setDeviceTimezoneIana] = useState('');
  const [clockNeedsSync, setClockNeedsSync] = useState(false);

  const [isActive, setIsActive] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [actionError, setActionError] = useState('');
  const [isDirectPending, setIsDirectPending] = useState(false);
  const [directCommandState, setDirectCommandState] = useState(null);
  const [brightnessError, setBrightnessError] = useState('');
  const [brightnessMultiplier, setBrightnessMultiplier] = useState(1);
  const [brightnessRange, setBrightnessRange] = useState(LIGHTING_MULTIPLIER_DEFAULT_RANGE);
  const [isBrightnessSaving, setIsBrightnessSaving] = useState(false);
  const [sunLocation, setSunLocation] = useState({ location: null, sunToday: null, followSun: false });
  const [showInfo, setShowInfo] = useState(false);
  const [isBlockedByLocalOverride, setIsBlockedByLocalOverride] = useState(false);

  const [scheduleSlots, setScheduleSlots] = useState([]);
  const [isScheduleLoading, setIsScheduleLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState('');
  const [pendingRowId, setPendingRowId] = useState(null);
  const [draggingSlotId, setDraggingSlotId] = useState(null);
  const [dragOverSlotId, setDragOverSlotId] = useState(null);

  const initialLoad = useRef(true);
  const debounceTimers = useRef(new Map());
  const brightnessSaveTimer = useRef(null);
  const directAckTimerRef = useRef(null);
  const directAckDeadlineRef = useRef(0);

  useEffect(() => {
    const id = setInterval(() => {
      setClockTick(Date.now());
    }, 5000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!coreApiBaseUrl) return;

    let isMounted = true;
    const timerMap = debounceTimers.current;

    const fetchInitialState = async () => {
      setIsScheduleLoading(true);
      setIsScenesLoading(true);
      try {
        const [scenesResponse, assignmentResponse, scheduleResponse, lightingSettingsResponse] = await Promise.all([
          authedFetch(`${coreApiBaseUrl}/scenes?status=active`),
          authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/scene-assignment`),
          authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/scene-schedule`),
          authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/capabilities/lighting/settings`),
        ]);

        const scenesPayload = await scenesResponse.json();
        if (!isMounted) return;

        const list = Array.isArray(scenesPayload?.data)
          ? scenesPayload.data
          : Array.isArray(scenesPayload) ? scenesPayload : [];
        setScenes(list);

        if (lightingSettingsResponse.ok) {
          const lightingPayload = await lightingSettingsResponse.json().catch(() => ({}));
          const serverMultiplier = Number(lightingPayload?.brightnessMultiplier);
          if (Number.isFinite(serverMultiplier)) {
            setBrightnessMultiplier(serverMultiplier);
          }
          setSunLocation({
            location: lightingPayload?.location ?? null,
            sunToday: lightingPayload?.sunToday ?? null,
            followSun: lightingPayload?.followSun === true,
          });

          // Derive the clock display timezone directly from the device's stored settings.
          const serverPosixTz = typeof lightingPayload?.timezonePosix === 'string'
            ? lightingPayload.timezonePosix.trim()
            : '';
          const isTzInitialized = serverPosixTz.length > 0 || Boolean(lightingPayload?.timezoneUpdatedAt);
          setDeviceTimezoneIana(mapPosixToIana(serverPosixTz));
          setClockNeedsSync(!isTzInitialized);

          const serverRange = lightingPayload?.range;
          if (serverRange && Number.isFinite(Number(serverRange.min)) && Number.isFinite(Number(serverRange.max))) {
            setBrightnessRange({
              min: Number(serverRange.min),
              max: Number(serverRange.max),
              default: Number.isFinite(Number(serverRange.default)) ? Number(serverRange.default) : LIGHTING_MULTIPLIER_DEFAULT_RANGE.default,
            });
          }
        }

        let assignmentEnabled = false;
        if (assignmentResponse.ok) {
          const assignment = await assignmentResponse.json();
          assignmentEnabled = assignment?.enabled === true;
        }

        if (scheduleResponse.ok) {
          const schedulePayload = await scheduleResponse.json();
          const timezoneBySceneId = new Map(
            list.map(scene => [String(scene.id), typeof scene.timezone === 'string' ? scene.timezone : null])
          );
          let slots = Array.isArray(schedulePayload?.slots)
            ? schedulePayload.slots.map(slot => ({
              ...slot,
              sceneId: normalizeSceneId(slot.sceneId),
              timezone: (typeof slot.timezone === 'string' && slot.timezone.trim().length > 0)
                ? slot.timezone
                : timezoneBySceneId.get(normalizeSceneId(slot.sceneId)) || 'UTC',
            }))
            : [];

          if (list.length > 0 && slots.length === 0) {
            const defaultBody = await buildDefaultSlotBodyFromScene({
              sceneId: list[0].id,
              authedFetch,
              coreApiBaseUrl,
            });
            const createDefaultResponse = await authedFetch(
              `${coreApiBaseUrl}/devices/${deviceId}/scene-schedule/slots`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(defaultBody),
              }
            );
            if (createDefaultResponse.ok) {
              const created = await createDefaultResponse.json();
              slots = [created];
            }
          }

          setScheduleSlots(slots);
          const hasEnabledSchedule = slots.some(slot => slot?.enabled !== false);
          setIsActive(assignmentEnabled || hasEnabledSchedule);
        }

        initialLoad.current = false;
      } catch {
        if (isMounted) initialLoad.current = false;
      } finally {
        if (isMounted) {
          setIsScheduleLoading(false);
          setIsScenesLoading(false);
        }
      }
    };

    fetchInitialState();

    return () => {
      isMounted = false;
      // Clear any pending debounce timers on unmount
      for (const t of timerMap.values()) clearTimeout(t);
      timerMap.clear();
      if (brightnessSaveTimer.current) {
        clearTimeout(brightnessSaveTimer.current);
        brightnessSaveTimer.current = null;
      }
      if (directAckTimerRef.current) {
        clearTimeout(directAckTimerRef.current);
        directAckTimerRef.current = null;
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearDirectAckPolling = useCallback(() => {
    if (directAckTimerRef.current) {
      clearTimeout(directAckTimerRef.current);
      directAckTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearDirectAckPolling(), [clearDirectAckPolling]);

  const fetchSceneRuntimeStatus = useCallback(async () => {
    if (!deviceId || !coreApiBaseUrl || typeof authedFetch !== 'function') return;
    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/scene-runtime`);
      if (!response.ok) return;
      const payload = await response.json().catch(() => ({}));
      setIsBlockedByLocalOverride(payload?.blockedByLocalOverride === true);
    } catch {
      // Ignore transient poll errors and keep the last known runtime flag.
    }
  }, [authedFetch, coreApiBaseUrl, deviceId]);

  useEffect(() => {
    if (!deviceId || !coreApiBaseUrl) return;
    let cancelled = false;

    const run = async () => {
      if (cancelled) return;
      await fetchSceneRuntimeStatus();
    };

    void run();
    const timer = setInterval(() => {
      void run();
    }, RGB_LIGHT_RUNTIME_POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [coreApiBaseUrl, deviceId, fetchSceneRuntimeStatus]);

  const pollDirectAckStatus = useCallback(async (cmdId) => {
    if (!cmdId || !deviceId || !coreApiBaseUrl || typeof authedFetch !== 'function') return null;
    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/commands/${cmdId}`);
      if (!response.ok) return null;
      return await response.json().catch(() => null);
    } catch {
      return null;
    }
  }, [authedFetch, coreApiBaseUrl, deviceId]);

  const scheduleDirectAckPoll = useCallback((cmdId, commandType, requestedParams) => {
    clearDirectAckPolling();
    directAckDeadlineRef.current = Date.now() + RGB_LIGHT_ACK_TIMEOUT_MS;

    const tick = async () => {
      const result = await pollDirectAckStatus(cmdId);
      const ackStatus = result?.status;

      if (isAckTerminalStatus(ackStatus)) {
        clearDirectAckPolling();
        setIsDirectPending(false);

        if (isAckSuccess(ackStatus)) {
          const forceSucceeded = commandType === 'force-light-on';
          const localOverrideCleared = result?.result?.localOverrideCleared === true;
          const appliedAt = typeof result?.result?.appliedAt === 'string' ? result.result.appliedAt : null;
          const appliedSuffix = appliedAt ? ` Applied at ${new Date(appliedAt).toLocaleTimeString('hr-HR', { hour12: false })}.` : '';

          if (localOverrideCleared || commandType === 'set-light') {
            setIsBlockedByLocalOverride(false);
          }

          setDirectCommandState({
            kind: 'success',
            title: forceSucceeded
              ? (localOverrideCleared ? 'RGB is active again' : 'Force on accepted')
              : 'RGB command accepted',
            message: forceSucceeded
              ? `Local override cleared. RGB is now active.${appliedSuffix}`
              : `Requested color and brightness applied.${appliedSuffix}`,
            result: result?.result ?? null,
          });
          return;
        }

        const errorCode = typeof result?.error?.code === 'string' ? result.error.code : '';
        const errorMessage = typeof result?.error?.message === 'string'
          ? result.error.message
          : 'Device rejected the RGB command.';

        if (ackStatus === 'rejected' && errorCode === 'local_override_active') {
          setIsBlockedByLocalOverride(true);
          setDirectCommandState({
            kind: 'local_override_active',
            title: 'RGB is locally switched off on the device',
            message: 'The device is blocking remote RGB commands. Use the force override to re-enable it.',
            commandType,
            params: requestedParams,
          });
          return;
        }

        if (ackStatus === 'rejected' && errorCode === 'verification_in_progress') {
          setDirectCommandState({
            kind: 'verification_in_progress',
            title: 'RGB verification still in progress',
            message: errorMessage,
            error: result?.error ?? null,
          });
          return;
        }

        if (ackStatus === 'rejected') {
          setDirectCommandState({
            kind: 'rejected',
            title: 'RGB command rejected',
            message: errorCode ? `${errorCode}: ${errorMessage}` : errorMessage,
            error: result?.error ?? null,
          });
          return;
        }

        setDirectCommandState({
          kind: 'error',
          title: 'RGB command failed',
          message: errorCode ? `${errorCode}: ${errorMessage}` : errorMessage,
          error: result?.error ?? null,
        });
        return;
      }

      if (Date.now() >= directAckDeadlineRef.current) {
        clearDirectAckPolling();
        setIsDirectPending(false);
        setDirectCommandState({
          kind: 'error',
          title: 'No confirmation from device',
          message: 'Timed out waiting for RGB command ACK. Please try again.',
        });
        return;
      }

      directAckTimerRef.current = setTimeout(() => {
        void tick();
      }, RGB_LIGHT_ACK_POLL_INTERVAL_MS);
    };

    directAckTimerRef.current = setTimeout(() => {
      void tick();
    }, RGB_LIGHT_ACK_POLL_INTERVAL_MS);
  }, [clearDirectAckPolling, pollDirectAckStatus]);

  const submitDirectLightCommand = useCallback(async (commandType, overrideParams) => {
    if (!deviceId || !coreApiBaseUrl || typeof authedFetch !== 'function' || isDirectPending) return;

    if (!overrideParams?.targetColor) return;

    const requestedParams = {
      targetColor: normalizeLightColor(overrideParams.targetColor),
      brightness: normalizeLightBrightness(overrideParams.brightness, 180),
    };

    const cmdId = buildLightCmdId(commandType);
    const issuedAt = Date.now();

    setIsDirectPending(true);
    setDirectCommandState(null);

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/commands/set-light`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cmdId,
          issuedAt,
          ttlMs: RGB_LIGHT_DEFAULT_TTL_MS,
          type: commandType,
          params: requestedParams,
        }),
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        const errorCode = typeof payload?.error?.code === 'string' ? payload.error.code : '';
        const message = payload?.error?.message || payload?.message || `Request failed (${response.status}).`;
        setIsDirectPending(false);
        setDirectCommandState({
          kind: errorCode === 'verification_in_progress' ? 'verification_in_progress' : 'error',
          title: errorCode === 'verification_in_progress' ? 'RGB verification still in progress' : 'RGB command not sent',
          message: errorCode ? `${errorCode}: ${message}` : message,
          error: payload?.error ?? null,
        });
        return;
      }

      scheduleDirectAckPoll(payload?.cmdId || cmdId, commandType, requestedParams);
    } catch (submitError) {
      setIsDirectPending(false);
      setDirectCommandState({
        kind: 'error',
        title: 'RGB command not sent',
        message: submitError?.message || 'Communication error while sending RGB command.',
      });
    }
  }, [authedFetch, coreApiBaseUrl, deviceId, isDirectPending, scheduleDirectAckPoll]);

  const currentSceneDesiredParams = useMemo(() => {
    if (!isActive || scheduleSlots.length === 0) return null;
    const now = new Date(clockTick);
    for (const slot of scheduleSlots) {
      if (!slot?.enabled) continue;
      if (!isSlotActiveAt(slot, now)) continue;
      const sceneId = normalizeSceneId(slot.sceneId);
      if (!sceneId) continue;
      const compiledPlan = compiledBySceneId[sceneId];
      if (!compiledPlan) continue;
      const timezone = compiledPlan.timezone || slot.timezone || 'UTC';
      const zoneNow = getSlotNowInTimezone(now, timezone);
      const targetColor = colorAtMinuteForPlan(compiledPlan, zoneNow.minuteOfDay);
      if (!targetColor) continue;
      const brightness = brightnessAtMinuteForPlan(compiledPlan, zoneNow.minuteOfDay) ?? 180;
      return { targetColor, brightness };
    }
    return null;
  }, [clockTick, compiledBySceneId, isActive, scheduleSlots]);

  const handleDirectApply = useCallback(() => {
    if (!currentSceneDesiredParams) return;
    void submitDirectLightCommand('set-light', currentSceneDesiredParams);
  }, [currentSceneDesiredParams, submitDirectLightCommand]);

  const handleForceLightOn = useCallback(() => {
    const params = directCommandState?.params || currentSceneDesiredParams;
    if (!params) return;
    void submitDirectLightCommand('force-light-on', params);
  }, [currentSceneDesiredParams, directCommandState?.params, submitDirectLightCommand]);

  const hasEffectiveLocalOverride = isBlockedByLocalOverride || directCommandState?.kind === 'local_override_active';
  const isHeaderOn = !hasEffectiveLocalOverride && Boolean(currentSceneDesiredParams);

  useEffect(() => {
    if (typeof onHeaderStatusChange === 'function') {
      onHeaderStatusChange(isHeaderOn);
    }
  }, [isHeaderOn, onHeaderStatusChange]);

  const hasDirectLightLocalOverride = hasEffectiveLocalOverride;
  const hasDirectLightSuccess = directCommandState?.kind === 'success';
  const hasDirectLightError = Boolean(
    directCommandState && !['success', 'local_override_active'].includes(directCommandState.kind)
  );
  const hasNoActiveSceneNote = !currentSceneDesiredParams;
  const showDirectLightSection = hasDirectLightLocalOverride
    || hasDirectLightSuccess
    || hasDirectLightError
    || hasNoActiveSceneNote;

  const saveBrightnessMultiplier = useCallback(async (value) => {
    if (!coreApiBaseUrl) return;

    setIsBrightnessSaving(true);
    setBrightnessError('');
    try {
      const response = await authedFetch(
        `${coreApiBaseUrl}/devices/${deviceId}/capabilities/lighting/settings`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ brightnessMultiplier: value }),
        }
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setBrightnessError(extractApiErrorMessage(payload, 'Failed to update global brightness'));
        return;
      }
      const persisted = Number(payload?.brightnessMultiplier);
      if (Number.isFinite(persisted)) {
        setBrightnessMultiplier(persisted);
      }
    } catch {
      setBrightnessError('Communication error while updating global brightness');
    } finally {
      setIsBrightnessSaving(false);
    }
  }, [authedFetch, coreApiBaseUrl, deviceId]);

  const scheduleBrightnessSave = useCallback((value) => {
    if (brightnessSaveTimer.current) {
      clearTimeout(brightnessSaveTimer.current);
    }
    brightnessSaveTimer.current = setTimeout(() => {
      brightnessSaveTimer.current = null;
      void saveBrightnessMultiplier(value);
    }, 300);
  }, [saveBrightnessMultiplier]);

  const handleBrightnessChange = useCallback((event) => {
    const next = Number.parseFloat(event.target.value);
    if (!Number.isFinite(next)) return;
    setBrightnessMultiplier(next);
    scheduleBrightnessSave(next);
  }, [scheduleBrightnessSave]);

  // Typed percentage: null while not editing, otherwise the raw text in the field.
  const [brightnessDraft, setBrightnessDraft] = useState(null);

  const commitBrightnessDraft = useCallback(() => {
    if (brightnessDraft === null) return;
    const percent = Number.parseFloat(String(brightnessDraft).replace(',', '.'));
    setBrightnessDraft(null);
    if (!Number.isFinite(percent)) return;
    const clamped = Math.min(brightnessRange.max, Math.max(brightnessRange.min, percent / 100));
    const next = Math.round(clamped * 100) / 100;
    if (next === brightnessMultiplier) return;
    setBrightnessMultiplier(next);
    scheduleBrightnessSave(next);
  }, [brightnessDraft, brightnessMultiplier, brightnessRange, scheduleBrightnessSave]);

  // Refetch timelines when the device's sun location changes.
  const sunLocationKey = `${sunLocation.location ? `${sunLocation.location.lat},${sunLocation.location.lon}` : ''}|${sunLocation.followSun ? 'follow' : 'fixed'}`;

  // Which scheduled scenes follow the sun (their plan has sun times) — shown on the Sun location card.
  const scheduledSunScenes = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const slot of scheduleSlots) {
      const sceneId = normalizeSceneId(slot.sceneId);
      if (!sceneId || seen.has(sceneId)) continue;
      seen.add(sceneId);
      if (!Object.prototype.hasOwnProperty.call(compiledBySceneId, sceneId)) continue;
      const plan = compiledBySceneId[sceneId];
      out.push({
        sceneId,
        name: scenes.find((scene) => String(scene.id) === sceneId)?.name || 'Scene',
        usesSun: Boolean(plan?.sun),
        locationSource: plan?.location?.source || null,
        stretch: plan?.followSun || null,
        timezone: plan?.timezone || null,
      });
    }
    return out;
  }, [compiledBySceneId, scenes, scheduleSlots]);

  // Stable key: sorted scene IDs joined — effect re-runs only when the scene ID set changes
  const scheduleSlotSceneIdsKey = useMemo(() => {
    return Array.from(new Set(
      scheduleSlots.map((slot) => normalizeSceneId(slot.sceneId)).filter(Boolean)
    )).sort().join(',');
  }, [scheduleSlots]);

  useEffect(() => {
    if (!coreApiBaseUrl || scenes.length === 0 || !scheduleSlotSceneIdsKey) return;
    const requestedSceneIds = scheduleSlotSceneIdsKey.split(',');
    const sceneNameById = new Map(scenes.map((scene) => [String(scene.id), scene.name || 'Scene']));

    if (requestedSceneIds.length === 0) return;

    let cancelled = false;
    const fetchCompiled = async () => {
      setCompiledError('');

      const entries = await Promise.all(requestedSceneIds.map(async (sceneId) => {
        const sceneName = sceneNameById.get(String(sceneId)) || 'Scene';
        try {
          // deviceId: sun events placed at this device's own location, as the worker runs them.
          const response = await authedFetch(`${coreApiBaseUrl}/scenes/${sceneId}/compiled?deviceId=${encodeURIComponent(deviceId)}`);
          const payload = await response.json().catch(() => ({}));
          if (!response.ok) {
            const details = extractApiErrorMessage(payload, `HTTP ${response.status}`);
            return [sceneId, null, `${sceneName}: ${details}`];
          }
          const compiledPlan = payload?.compiledPlan;
          if (compiledPlan && typeof compiledPlan === 'object') {
            return [sceneId, compiledPlan, null];
          }
          return [sceneId, null, `${sceneName}: COMPILED_PLAN_MISSING: compiledPlan missing in response`];
        } catch {
          return [sceneId, null, `${sceneName}: NETWORK_ERROR: failed to fetch compiled plan`];
        }
      }));

      if (cancelled) return;

      const nextByScene = Object.fromEntries(entries.map(([sceneId, plan]) => [sceneId, plan]));
      const compileMessages = entries
        .map(([, , errorMessage]) => errorMessage)
        .filter((value) => typeof value === 'string' && value.length > 0);

      setCompiledBySceneId(prev => {
        // Remove keys that are no longer requested, merge in new results
        const cleaned = {};
        for (const id of requestedSceneIds) {
          if (Object.prototype.hasOwnProperty.call(nextByScene, id)) {
            cleaned[id] = nextByScene[id];
          } else if (Object.prototype.hasOwnProperty.call(prev, id)) {
            cleaned[id] = prev[id];
          }
        }
        return cleaned;
      });
      setCompiledError(compileMessages.length > 0 ? `Some scene timelines are unavailable: ${compileMessages.join(' | ')}` : '');
    };

    void fetchCompiled();

    return () => {
      cancelled = true;
    };
  }, [authedFetch, coreApiBaseUrl, deviceId, scenes, scheduleSlotSceneIdsKey, sunLocationKey]);

  const persistSlot = useCallback(async (slotId, data) => {
    const response = await authedFetch(
      `${coreApiBaseUrl}/devices/${deviceId}/scene-schedule/slots/${slotId}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }
    );
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload?.message || payload?.error || 'Failed to update scene row');
    }
  }, [authedFetch, coreApiBaseUrl, deviceId]);

  const scheduleAutoSave = useCallback((slotId, nextSlot) => {
    const existing = debounceTimers.current.get(slotId);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(async () => {
      debounceTimers.current.delete(slotId);
      try {
        setScheduleError('');
        await persistSlot(slotId, {
          sceneId: nextSlot.sceneId,
          startTime: nextSlot.startTime,
          endTime: nextSlot.endTime,
          days: nextSlot.days,
          enabled: nextSlot.enabled !== false,
        });
      } catch (e) {
        setScheduleError(e.message || 'Save failed');
      }
    }, 350);
    debounceTimers.current.set(slotId, timer);
  }, [persistSlot]);

  const updateRow = useCallback((slotId, patch) => {
    setScheduleSlots(prev => {
      const next = prev.map((s) => {
        if (s.slotId !== slotId) return s;
        const candidate = { ...s, ...patch };
        if (Object.prototype.hasOwnProperty.call(patch, 'sceneId')) {
          const scene = scenes.find(item => String(item.id) === String(candidate.sceneId));
          if (scene?.timezone) {
            candidate.timezone = scene.timezone;
          }
        }
        return candidate;
      });
      const updated = next.find(s => s.slotId === slotId);
      if (updated) {
        // Validate before scheduling save
        if (
          updated.sceneId
          && HH_MM_RE.test(updated.startTime)
          && HH_MM_RE.test(updated.endTime)
          && updated.startTime !== updated.endTime
        ) {
          scheduleAutoSave(slotId, updated);
        }
      }
      return next;
    });
  }, [scenes, scheduleAutoSave]);

  const handleSceneChange = useCallback(async (slotId, nextSceneId) => {
    const normalizedSceneId = normalizeSceneId(nextSceneId);
    if (!normalizedSceneId) return;

    const scene = scenes.find((item) => String(item.id) === String(normalizedSceneId));
    const patch = {
      sceneId: normalizedSceneId,
      ...(scene?.timezone ? { timezone: scene.timezone } : {}),
    };

    try {
      const defaults = await buildDefaultSlotBodyFromScene({
        sceneId: normalizedSceneId,
        authedFetch,
        coreApiBaseUrl,
      });
      updateRow(slotId, {
        ...patch,
        startTime: defaults.startTime,
        endTime: defaults.endTime,
      });
    } catch {
      updateRow(slotId, patch);
    }
  }, [authedFetch, coreApiBaseUrl, scenes, updateRow]);

  const handleAddRow = useCallback(async () => {
    if (scenes.length === 0) return;
    setScheduleError('');
    setPendingRowId('__new__');
    try {
      const usedSceneIds = new Set(scheduleSlots.map((slot) => normalizeSceneId(slot.sceneId)));
      const preferredScene = scenes.find((scene) => !usedSceneIds.has(normalizeSceneId(scene.id))) || scenes[0];
      const sceneId = normalizeSceneId(preferredScene?.id);
      if (!sceneId) {
        setScheduleError('No active scenes available');
        return;
      }

      const body = await buildDefaultSlotBodyFromScene({
        sceneId,
        authedFetch,
        coreApiBaseUrl,
      });
      const response = await authedFetch(
        `${coreApiBaseUrl}/devices/${deviceId}/scene-schedule/slots`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      );
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        setScheduleError(payload?.message || payload?.error || 'Failed to add scene row');
        return;
      }
      const created = await response.json();
      setScheduleSlots(prev => [...prev, created]);
    } catch {
      setScheduleError('Communication error');
    } finally {
      setPendingRowId(null);
    }
  }, [authedFetch, coreApiBaseUrl, deviceId, scenes, scheduleSlots]);

  const handleDeleteRow = useCallback(async (slotId) => {
    if (scheduleSlots.length <= 1) return;
    setScheduleError('');
    setPendingRowId(slotId);
    // Cancel any pending debounced save for this row
    const existing = debounceTimers.current.get(slotId);
    if (existing) {
      clearTimeout(existing);
      debounceTimers.current.delete(slotId);
    }
    try {
      const response = await authedFetch(
        `${coreApiBaseUrl}/devices/${deviceId}/scene-schedule/slots/${slotId}`,
        { method: 'DELETE' }
      );
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        setScheduleError(payload?.message || payload?.error || 'Failed to delete scene row');
        return;
      }
      setScheduleSlots(prev => prev.filter(s => s.slotId !== slotId));
    } catch {
      setScheduleError('Communication error');
    } finally {
      setPendingRowId(null);
    }
  }, [authedFetch, coreApiBaseUrl, deviceId, scheduleSlots.length]);

  const persistSlotOrder = useCallback(async (orderedSlotIds) => {
    const response = await authedFetch(
      `${coreApiBaseUrl}/devices/${deviceId}/scene-schedule/slots/reorder`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slotIds: orderedSlotIds }),
      }
    );

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload?.message || payload?.error || 'Failed to reorder scene rows');
    }
  }, [authedFetch, coreApiBaseUrl, deviceId]);

  const handleRowDragStart = useCallback((event, slotId) => {
    if (pendingRowId) {
      event.preventDefault();
      return;
    }

    setDraggingSlotId(slotId);
    setDragOverSlotId(slotId);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', slotId);
  }, [pendingRowId]);

  const handleRowDragOver = useCallback((event, slotId) => {
    if (!draggingSlotId || draggingSlotId === slotId) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDragOverSlotId(slotId);
  }, [draggingSlotId]);

  const handleRowDrop = useCallback(async (event, targetSlotId) => {
    event.preventDefault();
    const sourceSlotId = draggingSlotId || event.dataTransfer.getData('text/plain');

    setDragOverSlotId(null);
    setDraggingSlotId(null);

    if (!sourceSlotId || sourceSlotId === targetSlotId) return;
    if (pendingRowId) return;

    const previousSlots = scheduleSlots;
    const reordered = reorderSceneSlotsByIds(previousSlots, sourceSlotId, targetSlotId);
    if (reordered === previousSlots) return;

    setScheduleError('');
    setPendingRowId('__reorder__');
    setScheduleSlots(reordered);

    try {
      await persistSlotOrder(reordered.map((slot) => slot.slotId));
    } catch (error) {
      setScheduleSlots(previousSlots);
      setScheduleError(error?.message || 'Failed to reorder scene rows');
    } finally {
      setPendingRowId(null);
    }
  }, [draggingSlotId, pendingRowId, persistSlotOrder, scheduleSlots]);

  const handleRowDragEnd = useCallback(() => {
    setDraggingSlotId(null);
    setDragOverSlotId(null);
  }, []);

  const handleToggle = useCallback(async (nextActive) => {
    if (isMutating) return;
    setIsMutating(true);
    setActionError('');
    try {
      if (nextActive) {
        const disabledSlots = scheduleSlots.filter(slot => slot.enabled === false);
        if (disabledSlots.length > 0) {
          await Promise.all(disabledSlots.map(async (slot) => {
            await persistSlot(slot.slotId, toSlotPayload(slot, { enabled: true }));
          }));
          setScheduleSlots(prev => prev.map(slot => ({ ...slot, enabled: true })));
        }

        // If schedule rows exist, enabling slots is enough (worker resolves active slot).
        // Fall back to manual assignment only when there is no schedule configured.
        if (scheduleSlots.length === 0) {
          const sceneIdToAssign = normalizeSceneId(scenes[0]?.id);
          if (!sceneIdToAssign) {
            setActionError('Add a scene row first');
            return;
          }
          const response = await authedFetch(
            `${coreApiBaseUrl}/devices/${deviceId}/scene-assignment`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ sceneId: sceneIdToAssign }),
            }
          );
          if (!response.ok) {
            const payload = await response.json().catch(() => ({}));
            setActionError(payload?.message || payload?.error || 'Failed to start scenes');
            return;
          }
        }
      } else {
        if (scheduleSlots.length > 0) {
          await Promise.all(scheduleSlots.map(async (slot) => {
            await persistSlot(slot.slotId, toSlotPayload(slot, { enabled: false }));
          }));
          setScheduleSlots(prev => prev.map(slot => ({ ...slot, enabled: false })));
        }

        const response = await authedFetch(
          `${coreApiBaseUrl}/devices/${deviceId}/scene-stop`,
          { method: 'POST' }
        );
        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          setActionError(payload?.message || payload?.error || 'Failed to stop scenes');
          return;
        }
      }
      setIsActive(nextActive);
    } catch {
      setActionError('Communication error');
    } finally {
      setIsMutating(false);
    }
  }, [authedFetch, coreApiBaseUrl, deviceId, isMutating, persistSlot, scenes, scheduleSlots]);

  const isSingleRow = scheduleSlots.length === 1;
  const canToggle = scenes.length > 0 && (scheduleSlots.length > 0 || isActive);
  const requestedCompiledSceneIds = useMemo(() => {
    return Array.from(new Set(scheduleSlots.map((slot) => normalizeSceneId(slot.sceneId)).filter(Boolean)));
  }, [scheduleSlots]);
  const requestedCompiledSceneCount = requestedCompiledSceneIds.length;
  const hasAllCompiled = requestedCompiledSceneCount > 0
    && requestedCompiledSceneIds.every((sceneId) => Object.prototype.hasOwnProperty.call(compiledBySceneId, sceneId));
  const isCompiledLoading = requestedCompiledSceneCount > 0 && !hasAllCompiled;

  const timelineRows = useMemo(() => {
    if (scheduleSlots.length === 0 || scenes.length === 0) return [];

    const now = new Date(clockTick);

    return scheduleSlots.map((slot) => {
      const markerSlot = { ...slot, enabled: true };
      const sceneId = normalizeSceneId(slot.sceneId);
      const scene = scenes.find((item) => String(item.id) === String(sceneId)) || null;
      const isCompiledPending = sceneId
        ? !Object.prototype.hasOwnProperty.call(compiledBySceneId, sceneId)
        : false;
      const compiledPlan = compiledBySceneId[sceneId] || null;
      const timezone = compiledPlan?.timezone || slot.timezone || scene?.timezone || 'UTC';
      const zoneNow = getSlotNowInTimezone(now, timezone);
      const normalizedSegments = normalizeSegments(compiledPlan?.segments);
      const normalizedEvents = normalizeResolvedEvents(compiledPlan?.resolvedEvents);
      const hasTimeline = normalizedSegments.length > 0 || normalizedEvents.length > 0;
      const slotActiveNow = isSlotActiveAt(markerSlot, now);
      const activeNow = isActive && slotActiveNow;
      const markerPercent = getSlotMarkerPercent(markerSlot, timezone, now);
      const { gradient, isAllOff } = hasTimeline && !isCompiledPending
        ? buildSlotGradientForPlan(compiledPlan, slot)
        : { gradient: 'linear-gradient(90deg, #314049 0%, #3a4f58 100%)', isAllOff: false };
      const sceneOffDuringSlot = hasTimeline && !isCompiledPending && isAllOff;
      const displayGradient = sceneOffDuringSlot ? 'none' : gradient;
      const markerOutOfSchedule = slotActiveNow && hasTimeline && !isCompiledPending && !colorAtMinuteForPlan(compiledPlan, zoneNow.minuteOfDay);
      const currentColor = hasTimeline && !isCompiledPending
        ? (colorAtMinuteForPlan(compiledPlan, zoneNow.minuteOfDay) || TIMELINE_FALLBACK_COLOR)
        : TIMELINE_FALLBACK_COLOR;
      // Clock display: always show the device's LOCAL time. Preferred timezone is the device's
      // own IANA zone (mapped from its stored POSIX string, e.g. 'Europe/Zagreb'); if the device
      // has no timezone configured yet, fall back to the browser's local timezone. UTC is never shown.
      const effectiveIana = deviceTimezoneIana || resolvePreferredBrowserTimezone();
      const currentTime = (() => {
        try {
          const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone: effectiveIana,
            hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
          }).formatToParts(now);
          const h = parts.find((p) => p.type === 'hour')?.value;
          const m = parts.find((p) => p.type === 'minute')?.value;
          const s = parts.find((p) => p.type === 'second')?.value;
          if (h && m && s) return `${h}:${m}:${s}`;
        } catch { /* fall through to browser-local Date methods */ }
        return formatClockTime(now, 'local');
      })();
      const showUtcSuffix = false;
      const displayTimezone = effectiveIana || 'local';

      return {
        slotId: slot.slotId,
        sceneName: scene?.name || 'Scene',
        range: formatSlotRange(slot),
        axisTicks: buildSlotAxisTicks(slot),
        enabled: slot?.enabled !== false,
        activeNow,
        slotActiveNow,
        timezone: displayTimezone,
        markerPercent,
        gradient: displayGradient,
        currentColor,
        currentTime,
        showUtcSuffix,
        clockNeedsSync,
        hasCompiled: Boolean(compiledPlan),
        isCompiledPending,
        sceneOffDuringSlot,
        markerOutOfSchedule,
      };
    });
  }, [clockNeedsSync, clockTick, compiledBySceneId, deviceTimezoneIana, isActive, scheduleSlots, scenes]);
  const liveRow = timelineRows.find((row) => row.slotActiveNow) || null;

  return (
    <>
      {showDirectLightSection ? (
        <section className={styles.directLightSection} aria-live="polite">
          {hasDirectLightLocalOverride ? (
            <div className={styles.localOverrideCard}>
              <span className={styles.localOverrideIcon}>
                <FiPower size={15} aria-hidden="true" />
              </span>
              <div className={styles.localOverrideCopy}>
                <p className={styles.localOverrideTitle}>Locally switched off</p>
                <p className={styles.localOverrideText}>
                  RGB is turned off on the device. Remote commands are blocked.
                </p>
              </div>
              <button
                type="button"
                className={styles.localOverrideBtn}
                onClick={handleForceLightOn}
                disabled={isDirectPending}
              >
                <span className={styles.localOverrideBtnIcon}>
                  {isDirectPending ? <Spinner size={11} /> : <FiZap size={13} aria-hidden="true" />}
                </span>
                <span>Force start</span>
              </button>
            </div>
          ) : hasNoActiveSceneNote ? (
            <p className={styles.directLightInfoNote}>
              <FiInfo size={13} aria-hidden="true" />
              <span>No active scene right now. Configure a scene and schedule to activate RGB.</span>
            </p>
          ) : null}

          {hasDirectLightSuccess ? (
            <div className={`${styles.directLightNotice} ${styles.directLightNoticeSuccess}`} role="status">
              <span className={styles.directLightNoticeIcon}>
                <FiCheckCircle size={14} aria-hidden="true" />
              </span>
              <div className={styles.directLightNoticeCopy}>
                <p className={styles.directLightNoticeTitle}>{directCommandState.title}</p>
                <p className={styles.directLightNoticeBody}>{directCommandState.message}</p>
              </div>
            </div>
          ) : null}

          {hasDirectLightError ? (
            <div className={`${styles.directLightNotice} ${styles.directLightNoticeError}`} role="alert">
              <span className={styles.directLightNoticeIcon}>
                <FiAlertTriangle size={14} aria-hidden="true" />
              </span>
              <div className={styles.directLightNoticeCopy}>
                <p className={styles.directLightNoticeTitle}>{directCommandState.title}</p>
                <p className={styles.directLightNoticeBody}>{directCommandState.message}</p>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      <div className={styles.lsLayout}>
        <section className={styles.lsCard} aria-live="polite">
          <header className={styles.lsCardHead}>
            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              aria-label={isActive ? 'Stop light scenes' : 'Start light scenes'}
              className={`${styles.rgbBarToggle} ${isActive ? styles.rgbBarToggleOn : ''}`}
              onClick={() => { void handleToggle(!isActive); }}
              disabled={isMutating || !canToggle}
            >
              {isMutating ? <Spinner size={10} /> : <span className={styles.rgbBarToggleThumb} />}
            </button>
            <h4 className={styles.lsCardTitle}>Light scene</h4>
            <span className={`${styles.lsStatusPill} ${isActive ? styles.lsStatusPillOn : ''}`}>
              {isActive ? 'On' : 'Off'}
            </span>
            <button
              type="button"
              className={`${styles.rgbBarInfoBtn} ${styles.lsCardHeadEnd}`}
              aria-label="About RGB light scenes"
              onClick={() => setShowInfo(true)}
            >
              <FiInfo size={14} aria-hidden="true" />
            </button>
          </header>

          {actionError ? <p className={styles.lsError}>{actionError}</p> : null}

          <dl className={styles.lsStats}>
            <div>
              <dt>Scene now</dt>
              <dd>{isActive && liveRow ? liveRow.sceneName : 'None'}</dd>
            </div>
            <div>
              <dt>Colour now</dt>
              <dd className={styles.lsStatInline}>
                {isActive && liveRow && !liveRow.sceneOffDuringSlot ? (
                  <>
                    <span className={styles.rgbTimelineColorSwatch} style={{ backgroundColor: liveRow.currentColor }} aria-hidden="true" />
                    {liveRow.currentColor}
                  </>
                ) : 'Off'}
              </dd>
            </div>
            <div>
              <dt>Device time</dt>
              <dd
                className={liveRow?.clockNeedsSync ? styles.lsStatWarn : undefined}
                title={liveRow?.clockNeedsSync ? 'Device clock not synchronized yet' : undefined}
              >
                {liveRow?.currentTime || timelineRows[0]?.currentTime || '—'}
              </dd>
            </div>
            <div>
              <dt>Brightness</dt>
              <dd>{Math.round(brightnessMultiplier * 100)}%</dd>
            </div>
          </dl>
        </section>

        <section className={styles.lsCard}>
          <header className={styles.lsCardHead}>
            <h4 className={styles.lsCardTitle}>Schedule</h4>
            {timelineRows[0]?.timezone ? <span className={styles.lsCardMeta}>{timelineRows[0].timezone}</span> : null}
            {scenes.length > 0 ? (
              <button
                type="button"
                className={`${styles.scheduleAddBtn} ${styles.lsCardHeadEnd}`}
                onClick={handleAddRow}
                disabled={pendingRowId === '__new__' || pendingRowId === '__reorder__'}
              >
                {pendingRowId === '__new__' ? <Spinner size={10} /> : <FiPlus size={12} aria-hidden="true" />}
                Add scene
              </button>
            ) : null}
          </header>

          {scheduleError ? <p className={styles.lsError}>{scheduleError}</p> : null}
          {requestedCompiledSceneCount > 0 && compiledError ? <p className={styles.lsError}>{compiledError}</p> : null}

          <div className={styles.rgbTimelinePanel} aria-live="polite">
            {isCompiledLoading && timelineRows.length === 0 ? (
              <div className={styles.rgbTimelineLoading}><Spinner size={12} /></div>
            ) : timelineRows.length > 0 ? (
              <div className={styles.rgbTimelineRows}>
                {timelineRows.map((row) => (
                  <div
                    key={row.slotId}
                    className={`${styles.rgbTimelineRow} ${row.activeNow ? styles.rgbTimelineRowActive : ''} ${!row.enabled ? styles.rgbTimelineRowDisabled : ''} ${row.sceneOffDuringSlot ? styles.rgbTimelineRowOff : ''}`}
                  >
                    <div className={styles.rgbTimelineRowMeta}>
                      <span className={styles.rgbTimelineRowName}>{row.sceneName}</span>
                      <span className={styles.rgbTimelineRowRange}>
                        {[
                          row.axisTicks.length === 0 ? row.range : null,
                          row.sceneOffDuringSlot ? 'Lights off' : row.isCompiledPending ? 'Loading' : !row.hasCompiled ? 'Preview unavailable' : null,
                        ].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                    <div className={styles.rgbTimelineRowTrackWrap}>
                      <div className={styles.rgbTimelineRowTrack} style={{ backgroundImage: row.sceneOffDuringSlot ? undefined : row.gradient }}>
                        {row.axisTicks.filter((tick) => !tick.edge).map((tick) => (
                          <span key={tick.percent} className={styles.rgbTimelineTick} style={{ left: `${tick.percent}%` }} aria-hidden="true" />
                        ))}
                      </div>
                      {row.slotActiveNow ? (
                        <div className={`${styles.rgbTimelineRowMarkerGroup} ${row.markerOutOfSchedule ? styles.rgbTimelineRowMarkerOutOfSchedule : ''}`} style={{ left: `${row.markerPercent}%` }}>
                          <div className={styles.rgbTimelineRowMarker} />
                          <span
                            className={`${styles.rgbTimelineRowMarkerTime}${row.clockNeedsSync ? ` ${styles.rgbTimelineRowMarkerTimeUnsynced}` : ''}`}
                            title={row.clockNeedsSync ? 'Device clock not synchronized yet' : undefined}
                          >
                            {row.currentTime}
                            {row.showUtcSuffix ? ' UTC' : ''}
                          </span>
                        </div>
                      ) : null}
                    </div>
                    {row.axisTicks.length > 0 ? (
                      <div className={styles.rgbTimelineAxis} aria-hidden="true">
                        {row.axisTicks.map((tick) => (
                          <span
                            key={`${tick.edge || 'h'}-${tick.percent}`}
                            className={`${styles.rgbTimelineAxisLabel} ${tick.edge === 'start' ? styles.rgbTimelineAxisStart : tick.edge === 'end' ? styles.rgbTimelineAxisEnd : ''}`}
                            style={{ left: `${tick.percent}%` }}
                          >
                            {tick.label}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <p className={styles.rgbTimelineEmpty}>Add a scene to see its timeline.</p>
            )}
          </div>

          {isScheduleLoading || isScenesLoading ? (
            <div className={styles.scheduleEmpty}><Spinner size={14} /></div>
          ) : scenes.length === 0 ? (
            <p className={styles.scheduleEmpty}>No active scenes available.</p>
          ) : scheduleSlots.length === 0 ? (
            <div className={styles.scheduleEmpty}><Spinner size={14} /></div>
          ) : (
            <div className={styles.lsSlots}>
              <div className={styles.lsSlotsHead} aria-hidden="true">
                <span />
                <span>Scene</span>
                <span>From</span>
                <span>Until</span>
                <span />
              </div>
              <ul className={styles.rgbSceneList}>
                {scheduleSlots.map(slot => {
                  const activeNow = isActive && isSlotActiveNow(slot);
                  const rowDisabled = pendingRowId === slot.slotId || pendingRowId === '__reorder__';
                  return (
                    <li
                      key={slot.slotId}
                      className={`${styles.rgbSceneRow} ${activeNow ? styles.rgbSceneRowActive : ''} ${draggingSlotId === slot.slotId ? styles.rgbSceneRowDragging : ''} ${dragOverSlotId === slot.slotId && draggingSlotId !== slot.slotId ? styles.rgbSceneRowDragOver : ''}`}
                      onDragOver={(event) => handleRowDragOver(event, slot.slotId)}
                      onDrop={(event) => { void handleRowDrop(event, slot.slotId); }}
                    >
                      <button
                        type="button"
                        className={styles.rgbSceneRowHandle}
                        aria-label="Drag to reorder scene row"
                        title="Drag to reorder"
                        draggable={!rowDisabled}
                        disabled={rowDisabled}
                        onDragStart={(event) => handleRowDragStart(event, slot.slotId)}
                        onDragEnd={handleRowDragEnd}
                      >
                        <FiMoreVertical size={13} aria-hidden="true" />
                      </button>

                      <select
                        className={styles.rgbSceneRowSelect}
                        value={String(slot.sceneId ?? scenes[0]?.id ?? '')}
                        onChange={(e) => { void handleSceneChange(slot.slotId, e.target.value); }}
                        disabled={rowDisabled}
                        aria-label="Scene"
                      >
                        {scenes.map(s => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>

                      <input
                        type="time"
                        className={styles.rgbSceneRowTime}
                        value={slot.startTime}
                        onChange={(e) => updateRow(slot.slotId, { startTime: e.target.value })}
                        disabled={rowDisabled}
                        aria-label="From"
                      />
                      <input
                        type="time"
                        className={styles.rgbSceneRowTime}
                        value={slot.endTime}
                        onChange={(e) => updateRow(slot.slotId, { endTime: e.target.value })}
                        disabled={rowDisabled}
                        aria-label="Until"
                      />

                      <button
                        type="button"
                        className={styles.rgbSceneRowDelete}
                        aria-label="Remove scene row"
                        onClick={() => handleDeleteRow(slot.slotId)}
                        disabled={rowDisabled || isSingleRow}
                      >
                        {pendingRowId === slot.slotId ? <Spinner size={10} /> : <FiTrash2 size={13} aria-hidden="true" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>

        <section className={styles.lsCard}>
          <header className={styles.lsCardHead}>
            <h4 className={styles.lsCardTitle}>Global brightness</h4>
            {isBrightnessSaving ? <Spinner size={10} /> : null}
            <label className={`${styles.brightnessValue} ${styles.lsCardHeadEnd}`}>
              <input
                type="number"
                inputMode="numeric"
                min={Math.round(brightnessRange.min * 100)}
                max={Math.round(brightnessRange.max * 100)}
                step="1"
                value={brightnessDraft ?? Math.round(brightnessMultiplier * 100)}
                onChange={(event) => setBrightnessDraft(event.target.value)}
                onBlur={commitBrightnessDraft}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.currentTarget.blur();
                  } else if (event.key === 'Escape') {
                    setBrightnessDraft(null);
                    event.currentTarget.blur();
                  }
                }}
                className={styles.brightnessInput}
                aria-label="Global brightness percentage"
              />
              <span className={styles.unitDim}>%</span>
            </label>
          </header>

          {brightnessError ? <p className={styles.lsError}>{brightnessError}</p> : null}

          <div className={styles.brightnessSliderRow}>
            <span className={styles.brightnessMin}>{Math.round(brightnessRange.min * 100)}%</span>
            <input
              type="range"
              min={brightnessRange.min}
              max={brightnessRange.max}
              step="0.01"
              value={brightnessMultiplier}
              onChange={handleBrightnessChange}
              className={styles.brightnessSlider}
              aria-label="Global brightness multiplier"
            />
            <span className={styles.brightnessMax}>{Math.round(brightnessRange.max * 100)}%</span>
          </div>
        </section>

        <SunLocationCard
          deviceId={deviceId}
          coreApiBaseUrl={coreApiBaseUrl}
          authedFetch={authedFetch}
          location={sunLocation.location}
          sunToday={sunLocation.sunToday}
          followSun={sunLocation.followSun}
          scheduledScenes={scheduledSunScenes}
          onSaved={setSunLocation}
        />

        {children}
      </div>

      {showInfo ? <RgbInfoModal onClose={() => setShowInfo(false)} /> : null}
    </>
  );
}
