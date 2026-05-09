'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FiCalendar, FiInfo, FiPlus, FiTrash2, FiX } from 'react-icons/fi';
import { MdOutlineLightbulb } from 'react-icons/md';
import Spinner from '../../../components/Spinner';
import styles from '../../../portal.module.css';

const ALL_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const DAY_LABELS = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
const HH_MM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

function formatTimeRange(start, end) {
  return `${start}–${end}`;
}

function isSlotActiveNow(slot) {
  const now = new Date();
  const h = now.getUTCHours().toString().padStart(2, '0');
  const m = now.getUTCMinutes().toString().padStart(2, '0');
  const nowTime = `${h}:${m}`;
  const day = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][now.getUTCDay()];
  if (!slot.enabled) return false;
  if (!slot.days?.includes(day)) return false;
  const { startTime, endTime } = slot;
  if (startTime < endTime) return nowTime >= startTime && nowTime < endTime;
  return nowTime >= startTime || nowTime < endTime;
}

function extractSuggestedTimeRangeFromYaml(yamlSource) {
  if (typeof yamlSource !== 'string' || yamlSource.trim().length === 0) return null;

  const fromMatch = yamlSource.match(/^\s*from\s*:\s*['"]?([0-2]\d:[0-5]\d)['"]?\s*$/im);
  const untilMatch = yamlSource.match(/^\s*until\s*:\s*['"]?([0-2]\d:[0-5]\d)['"]?\s*$/im);

  const startTime = fromMatch?.[1] || null;
  const endTime = untilMatch?.[1] || null;

  if (!startTime || !endTime) return null;
  if (!HH_MM_RE.test(startTime) || !HH_MM_RE.test(endTime)) return null;
  if (startTime === endTime) return null;

  return { startTime, endTime };
}

// ── Slot Modal ────────────────────────────────────────────────────────────────
function SlotModal({ slot, scenes, onSave, onClose, loadSceneTimeSuggestion }) {
  const isEdit = !!slot?.slotId;
  const [sceneId, setSceneId] = useState(slot?.sceneId ? String(slot.sceneId) : (scenes[0]?.id ?? ''));
  const [startTime, setStartTime] = useState(slot?.startTime ?? '06:00');
  const [endTime, setEndTime] = useState(slot?.endTime ?? '20:00');
  const [days, setDays] = useState(slot?.days ?? [...ALL_DAYS]);
  const [enabled, setEnabled] = useState(slot?.enabled !== false);
  const [timeTouched, setTimeTouched] = useState(!!slot?.slotId);
  const [suggestion, setSuggestion] = useState(null);
  const [isSuggestionLoading, setIsSuggestionLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isEdit || !sceneId) return;

    let isMounted = true;
    const loadSuggestion = async () => {
      setIsSuggestionLoading(true);
      try {
        const suggested = await loadSceneTimeSuggestion(sceneId);
        if (!isMounted) return;
        setSuggestion(suggested);
        if (suggested && !timeTouched) {
          setStartTime(suggested.startTime);
          setEndTime(suggested.endTime);
        }
      } catch {
        if (isMounted) setSuggestion(null);
      } finally {
        if (isMounted) setIsSuggestionLoading(false);
      }
    };

    void loadSuggestion();
    return () => {
      isMounted = false;
    };
  }, [isEdit, loadSceneTimeSuggestion, sceneId, timeTouched]);

  function toggleDay(d) {
    setDays(prev => prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d]);
  }

  async function handleSave() {
    if (!sceneId) { setError('Select a scene'); return; }
    if (startTime === endTime) { setError('Start and end time must differ'); return; }
    if (days.length === 0) { setError('Select at least one day'); return; }
    setSaving(true);
    setError('');
    try {
      await onSave({ sceneId, startTime, endTime, days, enabled });
    } catch (e) {
      setError(e.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.deviceModalOverlay} onClick={onClose}>
      <div
        className={styles.slotModal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="slot-modal-title"
        onClick={e => e.stopPropagation()}
      >
        <div className={styles.slotModalHeader}>
          <h2 className={styles.slotModalTitle} id="slot-modal-title">
            {isEdit ? 'Edit scene schedule term' : 'Add scene schedule term'}
          </h2>
          <button type="button" className={styles.iconGhostButton} aria-label="Close" onClick={onClose}>
            <FiX size={16} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.slotModalBody}>
          <label className={styles.slotFieldLabel}>Scene</label>
          <select
            className={styles.slotFieldSelect}
            value={sceneId}
            onChange={e => setSceneId(e.target.value)}
          >
            {scenes.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>

          <div className={styles.slotTimeRow}>
            <div className={styles.slotTimeField}>
              <label className={styles.slotFieldLabel}>From</label>
              <input
                className={styles.slotFieldInput}
                type="time"
                value={startTime}
                onChange={e => {
                  setTimeTouched(true);
                  setStartTime(e.target.value);
                }}
              />
            </div>
            <div className={styles.slotTimeField}>
              <label className={styles.slotFieldLabel}>Until</label>
              <input
                className={styles.slotFieldInput}
                type="time"
                value={endTime}
                onChange={e => {
                  setTimeTouched(true);
                  setEndTime(e.target.value);
                }}
              />
            </div>
          </div>

          {!isEdit && suggestion ? (
            <p className={styles.bsHint}>
              Suggested from scene YAML: {suggestion.startTime}-{suggestion.endTime}{' '}
              <button
                type="button"
                className={styles.scheduleSlotEditBtn}
                onClick={() => {
                  setStartTime(suggestion.startTime);
                  setEndTime(suggestion.endTime);
                  setTimeTouched(false);
                }}
              >
                Apply
              </button>
            </p>
          ) : null}
          {!isEdit && isSuggestionLoading ? (
            <p className={styles.bsHint}>Checking scene YAML for FROM/UNTIL suggestion...</p>
          ) : null}

          <label className={styles.slotFieldLabel}>Days</label>
          <div className={styles.slotDayRow}>
            {ALL_DAYS.map(d => (
              <button
                key={d}
                type="button"
                className={`${styles.slotDayChip} ${days.includes(d) ? styles.slotDayChipOn : ''}`}
                onClick={() => toggleDay(d)}
              >
                {DAY_LABELS[d]}
              </button>
            ))}
          </div>

          <div className={styles.slotEnabledRow}>
            <span className={styles.slotFieldLabel} style={{ marginBottom: 0 }}>Enabled</span>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              className={`${styles.rgbBarToggle} ${enabled ? styles.rgbBarToggleOn : ''}`}
              onClick={() => setEnabled(v => !v)}
            >
              <span className={styles.rgbBarToggleThumb} />
            </button>
          </div>

          {error ? <p className={styles.slotError}>{error}</p> : null}
        </div>

        <div className={styles.slotModalFooter}>
          <button type="button" className={styles.slotCancelBtn} onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="button" className={styles.slotSaveBtn} onClick={handleSave} disabled={saving}>
            {saving ? <Spinner size={12} /> : isEdit ? 'Save changes' : 'Add term'}
          </button>
        </div>
      </div>
    </div>
  );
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
            lighting. Each device runs a <strong>scene</strong> — a script that defines
            the colour, brightness and transition schedule throughout the day.
          </p>

          <div className={styles.rgbInfoSection}>
            <p className={styles.rgbInfoSectionTitle}>How scenes work</p>
            <p>
              A scene is a time-based schedule executed automatically by a background
              worker. Once started, the scene refreshes every few minutes and sends the
              device the appropriate lighting command for the current time of day —
              no further user action required.
            </p>
          </div>

          <div className={styles.rgbInfoSection}>
            <p className={styles.rgbInfoSectionTitle}>Scene schedule</p>
            <p>
              Use the <strong>Schedule</strong> section to define daily time slots, each
              running a different scene. The schedule overrides the manual scene toggle —
              the active slot&apos;s scene is used automatically at the right time of day.
              Overnight slots (e.g. 19:00–06:00) are supported.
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
                <strong>Sunrise</strong> — active only in the early morning hours;
                simulates a gradual sunrise.
              </li>
              <li>
                <strong>Dusk</strong> — active only in the evening; warmer tones
                and decreasing brightness toward night.
              </li>
              <li>
                <strong>Night minimum</strong> — constant low warm light throughout
                the night with no daytime changes.
              </li>
            </ul>
          </div>

          <div className={styles.rgbInfoSection}>
            <p className={styles.rgbInfoSectionTitle}>Manual control</p>
            <p>
              Use the toggle on the bar to manually start or stop scene execution.
              Stopping sends a light-off command and pauses the automatic schedule
              until you turn the scene back on.
            </p>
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

  const [selectedSceneId, setSelectedSceneId] = useState('');
  const [isActive, setIsActive] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [actionError, setActionError] = useState('');
  const [showInfo, setShowInfo] = useState(false);

  const [scheduleSlots, setScheduleSlots] = useState([]);
  const [isScheduleLoading, setIsScheduleLoading] = useState(false);
  const [showSlotModal, setShowSlotModal] = useState(false);
  const [editingSlot, setEditingSlot] = useState(null);
  const [scheduleError, setScheduleError] = useState('');

  const initialLoad = useRef(true);

  useEffect(() => {
    if (!coreApiBaseUrl) return;

    let isMounted = true;

    const fetchInitialState = async () => {
      setIsScheduleLoading(true);
      try {
        const [scenesResponse, assignmentResponse, scheduleResponse] = await Promise.all([
          authedFetch(`${coreApiBaseUrl}/scenes?status=active`),
          authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/scene-assignment`),
          authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/scene-schedule`),
        ]);

        const scenesPayload = await scenesResponse.json();

        if (!isMounted) return;

        const list = Array.isArray(scenesPayload?.data) ? scenesPayload.data : Array.isArray(scenesPayload) ? scenesPayload : [];
        setScenes(list);

        if (assignmentResponse.ok) {
          const assignment = await assignmentResponse.json();
          const activeSceneId = assignment?.sceneId ? String(assignment.sceneId) : '';
          const isEnabled = assignment?.enabled === true;

          if (activeSceneId) {
            setSelectedSceneId(activeSceneId);
          } else if (initialLoad.current && list.length > 0) {
            setSelectedSceneId(list[0].id);
          }
          setIsActive(isEnabled);
        } else {
          if (initialLoad.current && list.length > 0) {
            setSelectedSceneId(list[0].id);
          }
        }

        if (scheduleResponse.ok) {
          const schedulePayload = await scheduleResponse.json();
          setScheduleSlots(Array.isArray(schedulePayload?.slots) ? schedulePayload.slots : []);
        }

        initialLoad.current = false;
      } catch {
        if (isMounted) {
          initialLoad.current = false;
        }
      } finally {
        if (isMounted) setIsScheduleLoading(false);
      }
    };

    fetchInitialState();

    return () => {
      isMounted = false;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggle = useCallback(async (nextActive) => {
    if (isMutating) return;
    setIsMutating(true);
    setActionError('');
    try {
      if (nextActive) {
        if (!selectedSceneId) return;
        const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/scene-assignment`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sceneId: selectedSceneId }),
        });
        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          setActionError(payload?.message || payload?.error || 'Failed to start scene');
          return;
        }
      } else {
        const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/scene-stop`, {
          method: 'POST',
        });
        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          setActionError(payload?.message || payload?.error || 'Failed to stop scene');
          return;
        }
      }
      setIsActive(nextActive);
    } catch {
      setActionError('Communication error');
    } finally {
      setIsMutating(false);
    }
  }, [authedFetch, coreApiBaseUrl, deviceId, isMutating, selectedSceneId]);

  const handleSaveSlot = useCallback(async (data) => {
    setScheduleError('');
    if (editingSlot?.slotId) {
      const response = await authedFetch(
        `${coreApiBaseUrl}/devices/${deviceId}/scene-schedule/slots/${editingSlot.slotId}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      );
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload?.message || payload?.error || 'Failed to update slot');
      }
      setScheduleSlots(prev => prev.map(s =>
        s.slotId === editingSlot.slotId ? { ...s, ...data } : s
      ));
    } else {
      const response = await authedFetch(
        `${coreApiBaseUrl}/devices/${deviceId}/scene-schedule/slots`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      );
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload?.message || payload?.error || 'Failed to add slot');
      }
      const created = await response.json();
      setScheduleSlots(prev => [...prev, created]);
    }
    setShowSlotModal(false);
    setEditingSlot(null);
  }, [authedFetch, coreApiBaseUrl, deviceId, editingSlot]);

  const handleDeleteSlot = useCallback(async (slotId) => {
    setScheduleError('');
    const response = await authedFetch(
      `${coreApiBaseUrl}/devices/${deviceId}/scene-schedule/slots/${slotId}`,
      { method: 'DELETE' }
    );
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      setScheduleError(payload?.message || payload?.error || 'Failed to delete slot');
      return;
    }
    setScheduleSlots(prev => prev.filter(s => s.slotId !== slotId));
  }, [authedFetch, coreApiBaseUrl, deviceId]);

  const loadSceneTimeSuggestion = useCallback(async (sceneId) => {
    if (!sceneId || !coreApiBaseUrl) return null;

    const selectedScene = scenes.find(s => String(s.id) === String(sceneId));
    const activeVersion = selectedScene?.activeVersion;
    if (!activeVersion) return null;

    const response = await authedFetch(
      `${coreApiBaseUrl}/scenes/${sceneId}/versions/${activeVersion}`
    );
    if (!response.ok) return null;

    const payload = await response.json().catch(() => ({}));
    return extractSuggestedTimeRangeFromYaml(payload?.yamlSource);
  }, [authedFetch, coreApiBaseUrl, scenes]);

  function getSceneName(sceneId) {
    return scenes.find(s => String(s.id) === String(sceneId))?.name ?? String(sceneId);
  }

  const hasScheduleSlots = scheduleSlots.length > 0;

  return (
    <>
      <div className={styles.scheduleSection}>
        <div className={styles.scheduleSectionHeader}>
          <MdOutlineLightbulb size={12} aria-hidden="true" className={styles.scheduleSectionIcon} />
          <span className={styles.scheduleSectionLabel}>RGB Light Units</span>
        </div>

        <div className={styles.rgbPanelBlock}>
          <div className={styles.rgbPanelSubheader}>
            <span className={styles.rgbPanelSubLabel}>Manual Scene</span>
            <span className={styles.rgbPanelSubHint}>
              {hasScheduleSlots
                ? 'Fallback when no schedule slot is active'
                : 'Active control when schedule is empty'}
            </span>
          </div>

          <div className={styles.rgbBar}>
            <span className={styles.rgbBarIcon} aria-hidden="true">
              <MdOutlineLightbulb size={14} />
            </span>
            <span className={styles.rgbBarLabel}>Scene</span>

            {isScenesLoading ? (
              <span className={styles.rgbBarSpinner}><Spinner size={12} /></span>
            ) : scenes.length > 0 ? (
              <select
                className={styles.rgbBarSelect}
                value={selectedSceneId}
                onChange={(e) => {
                  setSelectedSceneId(e.target.value);
                  setActionError('');
                  if (isActive) setIsActive(false);
                }}
                disabled={isMutating}
                aria-label="Select scene"
              >
                {scenes.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            ) : (
              <span className={styles.rgbBarEmpty}>No active scenes</span>
            )}

            {actionError ? (
              <span className={styles.rgbBarError}>{actionError}</span>
            ) : null}

            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              aria-label={isActive ? 'Stop scene' : 'Start scene'}
              className={`${styles.rgbBarToggle} ${isActive ? styles.rgbBarToggleOn : ''}`}
              onClick={() => { void handleToggle(!isActive); }}
              disabled={isMutating || (scenes.length === 0 && !isActive)}
            >
              {isMutating ? (
                <Spinner size={10} />
              ) : (
                <span className={styles.rgbBarToggleThumb} />
              )}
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
        </div>

        <div className={styles.rgbPanelDivider} />

        <div className={styles.rgbPanelBlock}>
          <div className={styles.rgbPanelSubheader}>
            <span className={styles.rgbPanelSubLabel}>Scene Schedule</span>
            <span className={styles.rgbPanelSubHint}>Define when each scene runs (scene + from/until + days)</span>
            <button
              type="button"
              className={styles.scheduleAddBtn}
              aria-label="Add scene schedule term"
              onClick={() => { setEditingSlot(null); setShowSlotModal(true); }}
              disabled={scenes.length === 0}
            >
              <FiPlus size={12} aria-hidden="true" />
              Add term
            </button>
          </div>

          <p className={styles.bsHint}>
            Each row below is one scene term: <strong>Scene + Time range + Days</strong>.
          </p>

          {scheduleError ? <p className={styles.scheduleError}>{scheduleError}</p> : null}

          {isScheduleLoading ? (
            <div className={styles.scheduleEmpty}><Spinner size={14} /></div>
          ) : scheduleSlots.length === 0 ? (
            <p className={styles.scheduleEmpty}>
              No scene terms yet. Manual scene currently controls the light until you add schedule terms.
            </p>
          ) : (
            <ul className={styles.scheduleSlotList}>
              {scheduleSlots.map(slot => {
                const activeNow = isSlotActiveNow(slot);
                return (
                  <li key={slot.slotId} className={`${styles.scheduleSlot} ${!slot.enabled ? styles.scheduleSlotDisabled : ''}`}>
                    <div className={styles.scheduleSlotMain}>
                      <span className={styles.scheduleSlotTime}>
                        {formatTimeRange(slot.startTime, slot.endTime)}
                      </span>
                      <span className={styles.scheduleSlotName}>{getSceneName(slot.sceneId)}</span>
                      {activeNow ? <span className={styles.scheduleSlotActiveBadge}>ACTIVE</span> : null}
                    </div>
                    <div className={styles.scheduleSlotDays}>
                      {ALL_DAYS.map(d => (
                        <span key={d} className={`${styles.scheduleSlotDay} ${slot.days?.includes(d) ? styles.scheduleSlotDayOn : ''}`}>
                          {DAY_LABELS[d]}
                        </span>
                      ))}
                    </div>
                    <div className={styles.scheduleSlotActions}>
                      <button
                        type="button"
                        className={styles.scheduleSlotEditBtn}
                        aria-label="Edit term"
                        onClick={() => { setEditingSlot(slot); setShowSlotModal(true); }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className={styles.scheduleSlotDeleteBtn}
                        aria-label="Delete slot"
                        onClick={() => handleDeleteSlot(slot.slotId)}
                      >
                        <FiTrash2 size={12} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {showInfo ? <RgbInfoModal onClose={() => setShowInfo(false)} /> : null}

      {showSlotModal ? (
        <SlotModal
          slot={editingSlot}
          scenes={scenes}
          onSave={handleSaveSlot}
          loadSceneTimeSuggestion={loadSceneTimeSuggestion}
          onClose={() => { setShowSlotModal(false); setEditingSlot(null); }}
        />
      ) : null}
    </>
  );
}

