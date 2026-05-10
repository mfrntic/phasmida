'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FiInfo, FiPlus, FiTrash2, FiX } from 'react-icons/fi';
import { MdOutlineLightbulb } from 'react-icons/md';
import Spinner from '../../../components/Spinner';
import styles from '../../../portal.module.css';

const ALL_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const HH_MM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const ALL_DAY_START = '00:00';
const ALL_DAY_END = '23:59';

function isSlotActiveNow(slot) {
  if (!slot?.enabled) return false;
  const { nowTime, day } = getSlotWallClock(new Date(), slot.timezone);
  if (!slot.days?.includes(day)) return false;
  const { startTime, endTime } = slot;
  if (startTime < endTime) return nowTime >= startTime && nowTime < endTime;
  return nowTime >= startTime || nowTime < endTime;
}

function getSlotWallClock(now, timezone) {
  const requestedTimezone = typeof timezone === 'string' && timezone.trim().length > 0
    ? timezone.trim()
    : 'UTC';

  const tryBuild = (tz) => {
    const timeParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
    const hour = timeParts.find(p => p.type === 'hour')?.value ?? '00';
    const minute = timeParts.find(p => p.type === 'minute')?.value ?? '00';
    const day = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: tz }).format(now).toLowerCase();
    return { nowTime: `${hour}:${minute}`, day };
  };

  try {
    return tryBuild(requestedTimezone);
  } catch {
    return tryBuild('UTC');
  }
}

function normalizeSceneId(sceneId) {
  if (!sceneId) return '';
  if (typeof sceneId === 'string') return sceneId;
  if (typeof sceneId === 'object' && sceneId !== null && typeof sceneId.toString === 'function') {
    return sceneId.toString();
  }
  return String(sceneId);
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
export default function RgbLightPanel({ deviceId, authedFetch, coreApiBaseUrl }) {
  const [scenes, setScenes] = useState([]);
  const [isScenesLoading, setIsScenesLoading] = useState(false);

  const [isActive, setIsActive] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [actionError, setActionError] = useState('');
  const [showInfo, setShowInfo] = useState(false);

  const [scheduleSlots, setScheduleSlots] = useState([]);
  const [isScheduleLoading, setIsScheduleLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState('');
  const [pendingRowId, setPendingRowId] = useState(null);

  const initialLoad = useRef(true);
  const debounceTimers = useRef(new Map());

  useEffect(() => {
    if (!coreApiBaseUrl) return;

    let isMounted = true;
    const timerMap = debounceTimers.current;

    const fetchInitialState = async () => {
      setIsScheduleLoading(true);
      setIsScenesLoading(true);
      try {
        const [scenesResponse, assignmentResponse, scheduleResponse] = await Promise.all([
          authedFetch(`${coreApiBaseUrl}/scenes?status=active`),
          authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/scene-assignment`),
          authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/scene-schedule`),
        ]);

        const scenesPayload = await scenesResponse.json();
        if (!isMounted) return;

        const list = Array.isArray(scenesPayload?.data)
          ? scenesPayload.data
          : Array.isArray(scenesPayload) ? scenesPayload : [];
        setScenes(list);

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
            const defaultBody = {
              sceneId: list[0].id,
              startTime: ALL_DAY_START,
              endTime: ALL_DAY_END,
              days: [...ALL_DAYS],
              enabled: true,
            };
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
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const handleAddRow = useCallback(async () => {
    if (scenes.length === 0) return;
    setScheduleError('');
    setPendingRowId('__new__');
    try {
      // Default new row: first scene, all-day, all days, enabled.
      const body = {
        sceneId: scenes[0].id,
        startTime: ALL_DAY_START,
        endTime: ALL_DAY_END,
        days: [...ALL_DAYS],
        enabled: true,
      };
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
  }, [authedFetch, coreApiBaseUrl, deviceId, scenes]);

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

  return (
    <>
      <div className={styles.scheduleSection}>
        <div className={styles.scheduleSectionHeader}>
          <MdOutlineLightbulb size={12} aria-hidden="true" className={styles.scheduleSectionIcon} />
          <span className={styles.scheduleSectionLabel}>RGB Light Units</span>

          {actionError ? (
            <span className={styles.rgbBarError}>{actionError}</span>
          ) : null}

          <button
            type="button"
            role="switch"
            aria-checked={isActive}
            aria-label={isActive ? 'Stop scenes' : 'Start scenes'}
            className={`${styles.rgbBarToggle} ${isActive ? styles.rgbBarToggleOn : ''}`}
            onClick={() => { void handleToggle(!isActive); }}
            disabled={isMutating || !canToggle}
          >
            {isMutating ? <Spinner size={10} /> : <span className={styles.rgbBarToggleThumb} />}
          </button>

          <button
            type="button"
            className={styles.rgbBarInfoBtn}
            aria-label="About RGB scenes"
            onClick={() => setShowInfo(true)}
          >
            <FiInfo size={13} aria-hidden="true" />
          </button>
        </div>

        {scheduleError ? <p className={styles.scheduleError}>{scheduleError}</p> : null}

        {isScheduleLoading || isScenesLoading ? (
          <div className={styles.scheduleEmpty}><Spinner size={14} /></div>
        ) : scenes.length === 0 ? (
          <p className={styles.scheduleEmpty}>No active scenes available.</p>
        ) : scheduleSlots.length === 0 ? (
          <div className={styles.scheduleEmpty}><Spinner size={14} /></div>
        ) : (
          <ul className={styles.rgbSceneList}>
            {scheduleSlots.map(slot => {
              const activeNow = isActive && isSlotActiveNow(slot);
              const timesDisabled = isSingleRow;
              return (
                <li
                  key={slot.slotId}
                  className={`${styles.rgbSceneRow} ${activeNow ? styles.rgbSceneRowActive : ''}`}
                >
                  <select
                    className={styles.rgbSceneRowSelect}
                    value={String(slot.sceneId ?? scenes[0]?.id ?? '')}
                    onChange={(e) => updateRow(slot.slotId, { sceneId: e.target.value })}
                    disabled={pendingRowId === slot.slotId}
                    aria-label="Scene"
                  >
                    {scenes.map(s => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>

                  {timesDisabled ? (
                    <span className={styles.rgbSceneRowAlways} aria-label="All day">All day</span>
                  ) : (
                    <>
                      <input
                        type="time"
                        className={styles.rgbSceneRowTime}
                        value={slot.startTime}
                        onChange={(e) => updateRow(slot.slotId, { startTime: e.target.value })}
                        disabled={pendingRowId === slot.slotId}
                        aria-label="From"
                      />
                      <input
                        type="time"
                        className={styles.rgbSceneRowTime}
                        value={slot.endTime}
                        onChange={(e) => updateRow(slot.slotId, { endTime: e.target.value })}
                        disabled={pendingRowId === slot.slotId}
                        aria-label="Until"
                      />
                    </>
                  )}

                  {timesDisabled ? <span /> : null /* keep grid alignment */}

                  <button
                    type="button"
                    className={styles.rgbSceneRowDelete}
                    aria-label="Remove scene row"
                    onClick={() => handleDeleteRow(slot.slotId)}
                    disabled={pendingRowId === slot.slotId || isSingleRow}
                  >
                    {pendingRowId === slot.slotId ? <Spinner size={10} /> : <FiTrash2 size={13} aria-hidden="true" />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {scenes.length > 0 ? (
          <div className={styles.rgbSceneAddRow}>
            <button
              type="button"
              className={styles.scheduleAddBtn}
              onClick={handleAddRow}
              disabled={pendingRowId === '__new__'}
            >
              {pendingRowId === '__new__' ? <Spinner size={10} /> : <FiPlus size={12} aria-hidden="true" />}
              Add scene
            </button>
          </div>
        ) : null}
      </div>

      {showInfo ? <RgbInfoModal onClose={() => setShowInfo(false)} /> : null}
    </>
  );
}
