'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { FiAlertTriangle, FiArrowLeft } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import Spinner from '../../../components/Spinner';
import PortalModalShell from '../../../components/PortalModalShell';
import { extractErrorMessage, parseJsonSafe } from '../../../utils/api';
import SceneEditorToolbar from '../_components/SceneEditorToolbar';
import SceneCodeEditor from '../_components/SceneCodeEditor';
import SceneOutputPanel from '../_components/SceneOutputPanel';
import styles from '../../../portal.module.css';
import { parseSolarAt, previewSolarMinutes } from '../_components/solarTimes';

// Optional `label` names a phase ("Dawn", "Evening"); alerts and the activity
// feed use it when the scene moves into that phase.
// mode: mixed lets sun events (dawn, sunrise-30m, sunset+20m, dusk) follow the real
// sky every day next to fixed HH:mm times. Each device's own Sun location (set
// on its light panel) wins; then `location: { lat, lon }`; then the timezone's city.
const SAMPLE_FIXED_YAML = `version: 1
name: Sunrise Sunset Demo
timezone: Europe/Zagreb
mode: mixed
# location: { lat: 45.81, lon: 15.98 }

schedule:
  - at: dawn
    label: "Dawn"
    set: { color: "#120B18", brightness: 2 }
  - at: dawn+10m
    set: { color: "#2A1410", brightness: 7 }
  - at: dawn+20m
    set: { color: "#5C2F18", brightness: 16 }
  - at: sunrise
    set: { color: "#A35A1F", brightness: 31 }
  - at: sunrise+10m
    set: { color: "#FFD7A8", brightness: 52 }
  - at: sunrise+20m
    set: { color: "#FFF3D6", brightness: 74 }
  - at: sunrise+2h
    label: "Day"
    set: { color: "#FFF8EC", brightness: 86 }
  - at: sunset-30m
    label: "Evening"
    set: { color: "#FFD39A", brightness: 67 }
  - at: sunset-20m
    set: { color: "#FFB45C", brightness: 47 }
  - at: sunset-10m
    set: { color: "#9B4D1E", brightness: 28 }
  - at: sunset
    set: { color: "#4D2A3A", brightness: 10 }
  - at: "22:30"
    label: "Night"
    set: { color: "#1B2A56", brightness: 3 }
  - at: "23:30"
    label: "Lights off"
    set: { color: "#000000", brightness: 0 }
`;

const RUNTIME_POLL_INTERVAL_MS = 5000;
const RUNTIME_POLL_COUNT = 6;
const HH_MM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const PREVIEW_SAMPLE_STEP_MINUTES = 12;
const PREVIEW_FALLBACK_GRADIENT = 'linear-gradient(90deg, #314049 0%, #3A4F58 100%)';

function collectScheduleAtValues(yamlText) {
  if (typeof yamlText !== 'string' || yamlText.length === 0) return [];

  const values = [];
  const lines = yamlText.split(/\r?\n/);
  for (const line of lines) {
    const match = line.match(/^\s*-\s*at:\s*(.+)$/);
    if (!match) continue;
    values.push(match[1]);
  }
  return values;
}

function minuteFromHhMm(value) {
  const match = HH_MM_RE.exec(String(value || '').trim());
  if (!match) return null;
  return Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10);
}

function minuteToHhMm(minute) {
  const safeMinute = ((Math.floor(Number(minute) || 0) % 1440) + 1440) % 1440;
  const hour = Math.floor(safeMinute / 60);
  const min = safeMinute % 60;
  return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

function getWindowDurationMinutes(startMinute, endMinute) {
  if (!Number.isInteger(startMinute) || !Number.isInteger(endMinute)) return 1440;
  if (startMinute === endMinute) return 1440;
  return endMinute > startMinute
    ? endMinute - startMinute
    : (1440 - startMinute) + endMinute;
}

function safeTimezone(timezone) {
  return typeof timezone === 'string' && timezone.trim().length > 0 ? timezone.trim() : 'UTC';
}

function getNowInTimezone(now, timezone) {
  const resolvedTimezone = safeTimezone(timezone);

  const tryBuild = (tz) => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
    const hour = parts.find((part) => part.type === 'hour')?.value ?? '00';
    const minute = parts.find((part) => part.type === 'minute')?.value ?? '00';
    const nowTime = `${hour}:${minute}`;
    return {
      timezone: tz,
      nowTime,
      minuteOfDay: minuteFromHhMm(nowTime) ?? 0,
    };
  };

  try {
    return tryBuild(resolvedTimezone);
  } catch {
    return tryBuild('UTC');
  }
}

function markerPercentForWindow(nowMinute, startMinute, durationMinutes) {
  if (!Number.isInteger(durationMinutes) || durationMinutes <= 0) return 0;
  const elapsed = nowMinute >= startMinute
    ? nowMinute - startMinute
    : (1440 - startMinute) + nowMinute;
  return Math.max(0, Math.min(100, (elapsed / durationMinutes) * 100));
}

// Timezone and optional `location: { lat, lon }` read loosely from the YAML text,
// enough to place sun events (sunrise-30m, dusk…) in the live preview.
function readSceneSolarContext(yamlText) {
  const tzMatch = /^timezone:\s*(.+)$/m.exec(yamlText);
  const timezone = tzMatch ? tzMatch[1].trim().replace(/^["']|["']$/g, '') || 'UTC' : 'UTC';
  const lat = /\blat:\s*(-?\d+(?:\.\d+)?)/.exec(yamlText);
  const lon = /\blon:\s*(-?\d+(?:\.\d+)?)/.exec(yamlText);
  const location = lat && lon ? { lat: Number(lat[1]), lon: Number(lon[1]) } : null;
  return { timezone, location };
}

function resolvePreviewMinute(atValue, sunMinutes) {
  const fixed = minuteFromHhMm(atValue);
  if (fixed != null) return fixed;
  const solar = parseSolarAt(atValue);
  if (!solar || !sunMinutes || sunMinutes[solar.event] == null) return null;
  return (((sunMinutes[solar.event] + solar.offsetMinutes) % 1440) + 1440) % 1440;
}

function normalizePreviewEventsFromYaml(yamlText) {
  if (typeof yamlText !== 'string' || yamlText.length === 0) return [];

  const { timezone, location } = readSceneSolarContext(yamlText);
  const usesSolar = /^\s*-\s*at:\s*["']?(sunrise|sunset|dawn|dusk|noon)/im.test(yamlText);
  const sunMinutes = usesSolar ? previewSolarMinutes(timezone, location) : null;

  const lines = yamlText.split(/\r?\n/);
  const yamlOrdered = [];
  let current = null;

  const flushCurrent = () => {
    if (!current?.time || !current?.color) return;
    const minute = resolvePreviewMinute(current.time, sunMinutes);
    if (minute == null) return;
    yamlOrdered.push({ minute, color: current.color.toUpperCase() });
  };

  for (const line of lines) {
    const atMatch = line.match(/^\s*-\s*at:\s*["']?([0-2]\d:[0-5]\d|(?:sunrise|sunset|dawn|dusk|noon)(?:\s*[+-]\s*(?:\d{1,2}h)?\s*(?:\d{1,3}m)?)?)["']?/i);
    if (atMatch) {
      flushCurrent();
      current = { time: atMatch[1], color: null };

      const inlineColor = line.match(/\bcolor:\s*["']?(#[0-9a-fA-F]{6})["']?/);
      if (inlineColor) current.color = inlineColor[1];
      continue;
    }

    if (!current) continue;
    const colorMatch = line.match(/\bcolor:\s*["']?(#[0-9a-fA-F]{6})["']?/);
    if (colorMatch) current.color = colorMatch[1];
  }

  flushCurrent();

  const byMinute = new Map();
  for (const event of yamlOrdered) {
    if (!Number.isInteger(event.minute) || event.minute < 0 || event.minute > 1439) continue;
    if (!/^#[0-9A-F]{6}$/.test(event.color)) continue;
    byMinute.set(event.minute, event.color);
  }

  const eventsByMinute = Array.from(byMinute.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([minute, color]) => ({ minute, color }));

  const firstYamlEvent = yamlOrdered.find((event) => Number.isInteger(event.minute));
  const lastYamlEvent = [...yamlOrdered].reverse().find((event) => Number.isInteger(event.minute));

  const startMinute = firstYamlEvent?.minute ?? eventsByMinute[0]?.minute ?? 0;
  const endMinute = lastYamlEvent?.minute ?? eventsByMinute[eventsByMinute.length - 1]?.minute ?? 0;

  return {
    eventsByMinute,
    yamlOrderedCount: yamlOrdered.length,
    startMinute,
    endMinute,
    startTime: minuteToHhMm(startMinute),
    endTime: minuteToHhMm(endMinute),
    durationMinutes: getWindowDurationMinutes(startMinute, endMinute),
  };
}

function parseHexColor(value) {
  if (typeof value !== 'string' || !/^#[0-9A-F]{6}$/.test(value.toUpperCase())) return null;
  const normalized = value.toUpperCase();
  return {
    r: Number.parseInt(normalized.slice(1, 3), 16),
    g: Number.parseInt(normalized.slice(3, 5), 16),
    b: Number.parseInt(normalized.slice(5, 7), 16),
  };
}

function clampChannel(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function toHexColor(rgb) {
  const r = clampChannel(rgb.r).toString(16).padStart(2, '0');
  const g = clampChannel(rgb.g).toString(16).padStart(2, '0');
  const b = clampChannel(rgb.b).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`.toUpperCase();
}

function interpolateHexColor(fromHex, toHex, t) {
  const from = parseHexColor(fromHex);
  const to = parseHexColor(toHex);
  if (!from || !to) return null;

  const clampedT = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0));
  return toHexColor({
    r: from.r + (to.r - from.r) * clampedT,
    g: from.g + (to.g - from.g) * clampedT,
    b: from.b + (to.b - from.b) * clampedT,
  });
}

function colorAtMinute(events, minute) {
  if (!Array.isArray(events) || events.length === 0) return null;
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

  return events[0].color;
}

function buildScenePreviewGradient(yamlText) {
  const normalized = normalizePreviewEventsFromYaml(yamlText);
  const events = normalized.eventsByMinute;

  if (events.length === 0) {
    return {
      gradient: PREVIEW_FALLBACK_GRADIENT,
      eventCount: 0,
      windowLabel: '24h',
      startMinute: 0,
      durationMinutes: 1440,
    };
  }

  if (events.length === 1) {
    const oneColorGradient = `linear-gradient(90deg, ${events[0].color} 0%, ${events[0].color} 100%)`;
    return {
      gradient: oneColorGradient,
      eventCount: 1,
      windowLabel: `${normalized.startTime} - ${normalized.endTime}`,
      startMinute: normalized.startMinute,
      durationMinutes: normalized.durationMinutes,
    };
  }

  const duration = Math.max(PREVIEW_SAMPLE_STEP_MINUTES, normalized.durationMinutes);
  const startMinute = normalized.startMinute;
  const stops = [];
  for (let offset = 0; offset <= duration; offset += PREVIEW_SAMPLE_STEP_MINUTES) {
    const sampleMinute = (startMinute + offset) % 1440;
    const color = colorAtMinute(events, sampleMinute) || '#3A4F58';
    const pct = ((offset / duration) * 100).toFixed(3).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
    stops.push(`${color} ${pct}%`);
  }

  if (!stops[stops.length - 1]?.endsWith('100%')) {
    const endMinute = (startMinute + duration) % 1440;
    stops.push(`${colorAtMinute(events, endMinute) || '#3A4F58'} 100%`);
  }

  return {
    gradient: `linear-gradient(90deg, ${stops.join(', ')})`,
    eventCount: normalized.yamlOrderedCount,
    windowLabel: `${normalized.startTime} - ${normalized.endTime}`,
    startMinute: normalized.startMinute,
    durationMinutes: duration,
  };
}

function targetDeviceStorageKey(sceneId) {
  return `scene-editor-target-device:${sceneId}`;
}

export default function PortalAdminSceneManagePage() {
  const params = useParams();
  const router = useRouter();
  const sceneId = String(params?.id || '').trim();
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const isAdmin = auth.user?.role === 'admin';

  const [yamlSource, setYamlSource] = useState(SAMPLE_FIXED_YAML);
  const [savedYamlSource, setSavedYamlSource] = useState('');
  const [versions, setVersions] = useState([]);
  const [activeVersion, setActiveVersion] = useState(null);
  const [currentVersion, setCurrentVersion] = useState(null);

  const [devices, setDevices] = useState([]);
  const [targetDeviceId, setTargetDeviceId] = useState('');

  const [logs, setLogs] = useState([]);
  const [runtime, setRuntime] = useState(null);
  const [outputCollapsed, setOutputCollapsed] = useState(false);

  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isBuilding, setIsBuilding] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [pageError, setPageError] = useState('');
  const [previewClockTick, setPreviewClockTick] = useState(() => Date.now());

  const runtimePollRef = useRef(null);
  const playAfterStopHintRef = useRef(false);
  const isStoppingRef = useRef(false);

  const isDirty = yamlSource !== savedYamlSource;
  const gradientPreview = useMemo(() => buildScenePreviewGradient(yamlSource), [yamlSource]);
  const sceneTimezone = useMemo(() => {
    const match = /^timezone:\s*(.+)$/m.exec(yamlSource);
    if (!match) return 'UTC';
    return match[1].trim().replace(/^["']|["']$/g, '') || 'UTC';
  }, [yamlSource]);
  const previewNow = useMemo(() => {
    return getNowInTimezone(new Date(previewClockTick), sceneTimezone);
  }, [previewClockTick, sceneTimezone]);
  const previewMarkerPercent = useMemo(() => {
    return markerPercentForWindow(
      previewNow.minuteOfDay,
      gradientPreview.startMinute,
      gradientPreview.durationMinutes
    );
  }, [gradientPreview.durationMinutes, gradientPreview.startMinute, previewNow.minuteOfDay]);

  useEffect(() => {
    const intervalId = setInterval(() => {
      setPreviewClockTick(Date.now());
    }, 10000);
    return () => clearInterval(intervalId);
  }, []);

  const sceneDescription = useMemo(() => {
    const match = /^description:\s*(.+)$/m.exec(yamlSource);
    if (!match) return null;
    return match[1].trim().replace(/^["']|["']$/g, '') || null;
  }, [yamlSource]);

  const appendLog = useCallback((level, text) => {
    setLogs((prev) => [...prev, { ts: new Date(), level, text }].slice(-200));
  }, []);

  const stopRuntimePolling = useCallback(() => {
    if (runtimePollRef.current) {
      clearInterval(runtimePollRef.current);
      runtimePollRef.current = null;
    }
  }, []);

  const fetchRuntimeOnce = useCallback(async (deviceId) => {
    if (!coreApiBaseUrl || !deviceId) return null;
    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/scene-runtime`);
      const payload = await parseJsonSafe(response);
      if (!response.ok) return null;
      return payload;
    } catch {
      return null;
    }
  }, [authedFetch, coreApiBaseUrl]);

  const startRuntimePolling = useCallback((deviceId) => {
    stopRuntimePolling();
    let ticks = 0;
    const tick = async () => {
      ticks += 1;
      const data = await fetchRuntimeOnce(deviceId);
      if (data) {
        setRuntime(data);
        const desired = data.lastDesiredState;
        if (desired) {
          const sent = data.lastSentState;
          const interpolating = sent && (sent.color !== desired.color || sent.brightness !== desired.brightness);
          const tag = interpolating ? ' [interpolating]' : '';
          appendLog('info', `Runtime tick #${ticks}: color=${desired.color || '?'} brightness=${desired.brightness ?? '?'}%${tag}${data.lastError ? ` — error: ${data.lastError}` : ''}`);
        } else if (data.lastError) {
          appendLog('warn', `Runtime tick #${ticks}: ${data.lastError}`);
        }
      }
      if (ticks >= RUNTIME_POLL_COUNT) {
        stopRuntimePolling();
      }
    };
    void tick();
    runtimePollRef.current = setInterval(tick, RUNTIME_POLL_INTERVAL_MS);
  }, [appendLog, fetchRuntimeOnce, stopRuntimePolling]);

  useEffect(() => () => stopRuntimePolling(), [stopRuntimePolling]);

  const loadVersionYaml = useCallback(async (versionNumber) => {
    if (!coreApiBaseUrl || !versionNumber) return null;
    const response = await authedFetch(`${coreApiBaseUrl}/scenes/${sceneId}/versions/${versionNumber}`);
    const payload = await parseJsonSafe(response);
    if (!response.ok) {
      appendLog('error', extractErrorMessage(payload, `Failed to load version ${versionNumber}`));
      return null;
    }
    return payload;
  }, [appendLog, authedFetch, coreApiBaseUrl, sceneId]);

  const loadVersionsList = useCallback(async () => {
    if (!coreApiBaseUrl) return null;
    const response = await authedFetch(`${coreApiBaseUrl}/scenes/${sceneId}/versions`);
    const payload = await parseJsonSafe(response);
    if (!response.ok) {
      setPageError(extractErrorMessage(payload, 'Failed to load versions'));
      return null;
    }
    setVersions(Array.isArray(payload?.data) ? payload.data : []);
    setActiveVersion(payload?.activeVersion ?? null);
    return payload;
  }, [authedFetch, coreApiBaseUrl, sceneId]);

  const loadDevices = useCallback(async () => {
    if (!coreApiBaseUrl) return;
    const response = await authedFetch(`${coreApiBaseUrl}/devices/?rgb=enabled`);
    const payload = await parseJsonSafe(response);
    if (!response.ok) {
      appendLog('warn', extractErrorMessage(payload, 'Failed to load RGB devices'));
      return;
    }
    setDevices(Array.isArray(payload) ? payload : []);
  }, [appendLog, authedFetch, coreApiBaseUrl]);

  useEffect(() => {
    if (!isAdmin || !sceneId) return undefined;

    let cancelled = false;
    (async () => {
      setIsInitialLoading(true);
      setPageError('');

      const versionsPayload = await loadVersionsList();
      await loadDevices();

      if (cancelled) return;

      const list = Array.isArray(versionsPayload?.data) ? versionsPayload.data : [];
      const initialVersion = versionsPayload?.activeVersion || list[0]?.version || null;

      if (initialVersion) {
        const versionDoc = await loadVersionYaml(initialVersion);
        if (cancelled) return;
        if (versionDoc?.yamlSource) {
          setYamlSource(versionDoc.yamlSource);
          setSavedYamlSource(versionDoc.yamlSource);
          setCurrentVersion(initialVersion);
          appendLog('info', `Loaded scene v${initialVersion}${initialVersion === versionsPayload.activeVersion ? ' (active)' : ''}`);
        }
      } else {
        setSavedYamlSource('');
        setCurrentVersion(1);
        appendLog('info', 'No versions yet — Build will create v1 from the editor.');
      }

      try {
        const stored = window.localStorage.getItem(targetDeviceStorageKey(sceneId));
        if (stored) setTargetDeviceId(stored);
      } catch {
        // ignore storage errors
      }

      setIsInitialLoading(false);
    })();

    return () => { cancelled = true; };
  }, [appendLog, isAdmin, loadDevices, loadVersionsList, loadVersionYaml, sceneId]);

  useEffect(() => {
    if (!sceneId) return;
    try {
      if (targetDeviceId) {
        window.localStorage.setItem(targetDeviceStorageKey(sceneId), targetDeviceId);
      } else {
        window.localStorage.removeItem(targetDeviceStorageKey(sceneId));
      }
    } catch {
      // ignore storage errors
    }
  }, [sceneId, targetDeviceId]);

  const buildCurrentVersion = useCallback(async () => {
    if (!coreApiBaseUrl) return { ok: false };
    const versionToWrite = currentVersion || 1;

    const response = await authedFetch(`${coreApiBaseUrl}/scenes/${sceneId}/versions/${versionToWrite}`, {
      method: 'PUT',
      body: JSON.stringify({ yamlSource }),
    });
    const payload = await parseJsonSafe(response);

    if (!response.ok) {
      appendLog('error', extractErrorMessage(payload, `Build failed (v${versionToWrite})`));
      return { ok: false };
    }

    if (payload?.compileStatus === 'ok') {
      appendLog('ok', `Build ok — v${payload.version} compiled.`);
      const plan = payload.compiledPlan;
      if (plan?.sun) {
        const where = plan.location?.source === 'scene'
          ? `${plan.location.lat}, ${plan.location.lon}`
          : `${plan.timezone} reference city`;
        appendLog('info', `Sun today (${where}): dawn ${minuteToHhMm(plan.sun.dawn)}, sunrise ${minuteToHhMm(plan.sun.sunrise)}, sunset ${minuteToHhMm(plan.sun.sunset)}, dusk ${minuteToHhMm(plan.sun.dusk)}. Sun events move daily; devices with their own Sun location use it instead.`);
      }
      for (const warning of plan?.warnings || []) {
        appendLog('warn', warning);
      }
    } else {
      const firstError = payload?.compileErrors?.[0];
      const errorMessage = firstError?.message || 'unknown error';
      appendLog('error', `Compile failed v${payload?.version}: ${errorMessage}`);

      const invalidAtMatch = /^schedule\[(\d+)\]\.at\b/.exec(errorMessage);
      if (invalidAtMatch) {
        const eventIndex = Number.parseInt(invalidAtMatch[1], 10);
        const atValues = collectScheduleAtValues(yamlSource);
        const rawAt = Number.isInteger(eventIndex) ? atValues[eventIndex] : undefined;
        if (rawAt != null) {
          appendLog('warn', `Detected raw schedule[${eventIndex}].at in editor: ${JSON.stringify(rawAt)}`);
        }
      }
    }

    setSavedYamlSource(yamlSource);
    if (payload?.version) setCurrentVersion(payload.version);
    await loadVersionsList();

    return { ok: payload?.compileStatus === 'ok', version: payload?.version };
  }, [appendLog, authedFetch, coreApiBaseUrl, currentVersion, loadVersionsList, sceneId, yamlSource]);

  const handleBuild = useCallback(async () => {
    if (isBuilding || isPlaying || isStopping) return;
    setIsBuilding(true);
    appendLog('info', `Build started (v${currentVersion ?? 1})…`);
    try {
      await buildCurrentVersion();
    } finally {
      setIsBuilding(false);
    }
  }, [appendLog, buildCurrentVersion, currentVersion, isBuilding, isPlaying, isStopping]);

  const handlePlay = useCallback(async () => {
    if (isBuilding || isPlaying || isStopping) return;
    if (!targetDeviceId) {
      appendLog('error', 'Select a target RGB device first.');
      return;
    }
    setIsPlaying(true);
    appendLog('info', `Play started → device ${targetDeviceId}…`);

    try {
      const buildResult = await buildCurrentVersion();
      if (!buildResult.ok) {
        appendLog('error', 'Aborting Play: build failed.');
        return;
      }

      const versionToActivate = buildResult.version;
      const activateRes = await authedFetch(`${coreApiBaseUrl}/scenes/${sceneId}/activate-version/${versionToActivate}`, {
        method: 'POST',
      });
      const activatePayload = await parseJsonSafe(activateRes);
      if (!activateRes.ok) {
        appendLog('error', extractErrorMessage(activatePayload, 'Activate failed'));
        return;
      }
      appendLog('ok', `Activated v${versionToActivate}.`);
      setActiveVersion(versionToActivate);

      const assignRes = await authedFetch(`${coreApiBaseUrl}/devices/${targetDeviceId}/scene-assignment`, {
        method: 'POST',
        body: JSON.stringify({ sceneId, sceneVersionPolicy: 'follow_active', enabled: true }),
      });
      const assignPayload = await parseJsonSafe(assignRes);
      if (!assignRes.ok) {
        appendLog('error', extractErrorMessage(assignPayload, 'Assign failed'));
        return;
      }
      appendLog('ok', `Assigned to device ${targetDeviceId}. Polling runtime…`);
      if (playAfterStopHintRef.current) {
        appendLog('info', 'Post-STOP PLAY: forced redispatch path is armed (runtime sent-state was reset).');
        playAfterStopHintRef.current = false;
      }

      startRuntimePolling(targetDeviceId);
    } catch {
      appendLog('error', 'Play failed (network or unknown error).');
    } finally {
      setIsPlaying(false);
    }
  }, [appendLog, authedFetch, buildCurrentVersion, coreApiBaseUrl, isBuilding, isPlaying, isStopping, sceneId, startRuntimePolling, targetDeviceId]);

  const handleStop = useCallback(async () => {
    // Use ref for synchronous guard so rapid clicks before re-render can't race through.
    if (isBuilding || isPlaying || isStoppingRef.current) return;
    if (!targetDeviceId) {
      appendLog('error', 'Select a target RGB device first.');
      return;
    }

    isStoppingRef.current = true;
    setIsStopping(true);
    appendLog('info', `Stopping scene on device ${targetDeviceId}…`);

    const controller = new AbortController();
    const abortTimeout = setTimeout(() => controller.abort(), 8000);

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${targetDeviceId}/scene-stop`, {
        method: 'POST',
        signal: controller.signal,
      });
      clearTimeout(abortTimeout);
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        appendLog('error', extractErrorMessage(payload, 'Stop failed'));
        return;
      }

      if (payload?.commandDispatched === false) {
        appendLog('warn', payload?.warning || 'Scene disabled, but OFF command was not dispatched.');
      } else {
        appendLog('ok', 'Scene stopped and OFF command dispatched.');
      }
      playAfterStopHintRef.current = true;

      stopRuntimePolling();
      const data = await fetchRuntimeOnce(targetDeviceId);
      if (data) setRuntime(data);
    } catch (err) {
      clearTimeout(abortTimeout);
      if (err?.name === 'AbortError') {
        appendLog('error', 'Stop timed out (8 s). Check network and try again.');
      } else {
        appendLog('error', 'Stop failed (network or unknown error).');
      }
    } finally {
      isStoppingRef.current = false;
      setIsStopping(false);
    }
  }, [appendLog, authedFetch, coreApiBaseUrl, fetchRuntimeOnce, isBuilding, isPlaying, stopRuntimePolling, targetDeviceId]);

  const handleVersionChange = useCallback(async (newVersion) => {
    if (newVersion === currentVersion) return;
    if (isDirty) {
      const proceed = window.confirm('Unsaved changes will be discarded. Switch version anyway?');
      if (!proceed) return;
    }

    appendLog('info', `Switching to v${newVersion}…`);
    const versionDoc = await loadVersionYaml(newVersion);
    if (!versionDoc?.yamlSource) return;

    setYamlSource(versionDoc.yamlSource);
    setSavedYamlSource(versionDoc.yamlSource);
    setCurrentVersion(newVersion);

    if (versionDoc.compileStatus === 'ok') {
      const activateRes = await authedFetch(`${coreApiBaseUrl}/scenes/${sceneId}/activate-version/${newVersion}`, {
        method: 'POST',
      });
      if (activateRes.ok) {
        setActiveVersion(newVersion);
        appendLog('ok', `Switched to v${newVersion} (active).`);
      } else {
        appendLog('warn', `Loaded v${newVersion} but activation failed.`);
      }
    } else {
      appendLog('warn', `Loaded v${newVersion} (compile status: ${versionDoc.compileStatus}). Not activated.`);
    }

    await loadVersionsList();
  }, [appendLog, authedFetch, coreApiBaseUrl, currentVersion, isDirty, loadVersionYaml, loadVersionsList, sceneId]);

  const handleCreateVersion = useCallback(async () => {
    if (!coreApiBaseUrl) return;
    appendLog('info', 'Creating new version snapshot…');
    const response = await authedFetch(`${coreApiBaseUrl}/scenes/${sceneId}/versions`, {
      method: 'POST',
      body: JSON.stringify({ yamlSource }),
    });
    const payload = await parseJsonSafe(response);
    if (!response.ok) {
      appendLog('error', extractErrorMessage(payload, 'Failed to create version'));
      return;
    }
    appendLog('ok', `Created v${payload.version} (compile: ${payload.compileStatus}).`);
    setCurrentVersion(payload.version);
    setSavedYamlSource(yamlSource);
    await loadVersionsList();
  }, [appendLog, authedFetch, coreApiBaseUrl, loadVersionsList, sceneId, yamlSource]);

  const handleDeleteScene = useCallback(async () => {
    if (!coreApiBaseUrl || !sceneId || isDeleting) return;

    setIsDeleting(true);
    setPageError('');

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/scenes/${sceneId}`, {
        method: 'DELETE',
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setPageError(extractErrorMessage(payload, 'Failed to delete scene'));
        return;
      }

      try {
        window.localStorage.removeItem(targetDeviceStorageKey(sceneId));
      } catch {
        // ignore storage errors
      }

      router.push('/portal/admin/scenes');
      router.refresh();
    } catch {
      setPageError('Failed to delete scene');
    } finally {
      setIsDeleting(false);
      setIsDeleteModalOpen(false);
    }
  }, [authedFetch, coreApiBaseUrl, isDeleting, router, sceneId]);

  if (auth.isLoading) return <Spinner />;

  if (!isAdmin) {
    return <p className={styles.message}>This section is available only for admin users.</p>;
  }

  return (
    <div className={styles.sceneEditorShell} >
      <header className={styles.sceneEditorHeader}>
        <div className={styles.sceneEditorHeaderLeft}>
          <Link href="/portal/admin/scenes" className={styles.sceneEditorBackLink}>
            <FiArrowLeft size={14} aria-hidden="true" />
            <span>Scenes</span>
          </Link>
          <h2 className={styles.sceneEditorTitle}>Scene editor</h2>
          <span className={styles.sceneEditorSceneId}>{sceneId || 'n/a'}</span>
        </div>
        <div className={styles.bsFormActions}>
          <button
            type="button"
            className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger}`}
            onClick={() => setIsDeleteModalOpen(true)}
            disabled={isDeleting || isBuilding || isPlaying || isStopping}
          >
            Delete scene
          </button>
        </div>
        {pageError ? <p className={styles.message}>{pageError}</p> : null}
      </header>

      {sceneDescription ? (
        <p className={styles.sceneEditorDescRow}>{sceneDescription}</p>
      ) : null}

      <SceneEditorToolbar
        isDirty={isDirty}
        isBuilding={isBuilding}
        isPlaying={isPlaying}
        isStopping={isStopping}
        onBuild={handleBuild}
        onPlay={handlePlay}
        onStop={handleStop}
        devices={devices}
        targetDeviceId={targetDeviceId}
        onTargetDeviceChange={setTargetDeviceId}
        versions={versions}
        activeVersion={activeVersion}
        currentVersion={currentVersion}
        onVersionChange={handleVersionChange}
        onCreateVersion={handleCreateVersion}
      />

      <div className={styles.sceneEditorBody}>
        {isInitialLoading ? (
          <div className={styles.sceneEditorLoading}>Loading editor…</div>
        ) : (
          <SceneCodeEditor value={yamlSource} onChange={setYamlSource} />
        )}
      </div>

      <div className={styles.sceneEditorGradientPreview}>
        <div className={styles.sceneEditorGradientPreviewHead}>
          <span>Transition preview</span>
          <span>
            {gradientPreview.eventCount > 0
              ? `${gradientPreview.eventCount} color points · ${gradientPreview.windowLabel}`
              : 'Add schedule colors to preview transitions'}
          </span>
        </div>
        <div
          className={styles.sceneEditorGradientPreviewBar}
          style={{ backgroundImage: gradientPreview.gradient }}
          aria-label="Scene transition gradient preview"
        >
          <div
            className={styles.sceneEditorGradientPreviewMarker}
            style={{ left: `${previewMarkerPercent}%` }}
            title={`Now ${previewNow.nowTime} (${previewNow.timezone})`}
            aria-label={`Now ${previewNow.nowTime} (${previewNow.timezone})`}
          >
            <div className={styles.sceneEditorGradientPreviewMarkerDot} />
          </div>
        </div>
        <div className={styles.sceneEditorGradientPreviewNowRow}>
          <span>Now</span>
          <span>{previewNow.nowTime} · {previewNow.timezone}</span>
        </div>
      </div>

      <SceneOutputPanel
        logs={logs}
        runtime={runtime}
        onClear={() => setLogs([])}
        collapsed={outputCollapsed}
        onToggleCollapsed={() => setOutputCollapsed((prev) => !prev)}
      />

      <PortalModalShell
        isOpen={isDeleteModalOpen}
        onClose={() => {
          if (!isDeleting) setIsDeleteModalOpen(false);
        }}
        closeDisabled={isDeleting}
        titleId="scene-delete-title"
        kicker="Destructive action"
        title="Delete scene"
        icon={<FiAlertTriangle size={18} aria-hidden="true" />}
        iconToneClassName="rgbVerifyIconError"
        footer={(
          <>
            <button
              type="button"
              className={styles.ghostButton}
              onClick={() => setIsDeleteModalOpen(false)}
              disabled={isDeleting}
            >
              Cancel
            </button>
            <button
              type="button"
              className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger}`}
              onClick={handleDeleteScene}
              disabled={isDeleting}
            >
              {isDeleting ? 'Deleting...' : 'Delete scene'}
            </button>
          </>
        )}
      >
        <p className={styles.deviceConfirmModalText}>
          This will permanently delete this scene together with all its versions, compiled plans, assignments, and runtime state.
        </p>
        <div className={styles.deviceConfirmModalMeta}>
          <span className={styles.deviceConfirmModalMetaLabel}>Scene ID</span>
          <span className={styles.deviceConfirmModalMetaValue}>{sceneId || 'n/a'}</span>
        </div>
        {isDirty ? (
          <p className={styles.message}>Unsaved editor changes will be lost.</p>
        ) : null}
      </PortalModalShell>
    </div>
  );
}
