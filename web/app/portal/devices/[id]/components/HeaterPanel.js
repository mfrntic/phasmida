'use client';

import { useCallback, useEffect, useState } from 'react';
import { FiAlertCircle, FiAlertTriangle, FiArrowDown, FiArrowUp, FiCheckCircle, FiClock, FiPower, FiX, FiThermometer, FiZap } from 'react-icons/fi';
import { MdOutlineLocalFireDepartment, MdOutlineSettingsInputComponent, MdOutlineThermostatAuto, MdOutlineTune } from 'react-icons/md';
import useDeviceCommand from './useDeviceCommand';
import styles from '../../../portal.module.css';
import heaterStyles from './heater.module.css';

// Mirror firmware / API limits so users get feedback before sending.
const MIN_C = 5;
const MAX_C = 40;
const MIN_HYSTERESIS_C = 0.5;
const DEFAULT_ON_BELOW_C = 20;
const DEFAULT_OFF_ABOVE_C = 25;

const MODE_OPTIONS = [
  { value: 'off', label: 'Off', Icon: FiPower, hint: 'The heater stays off.' },
  { value: 'auto', label: 'Auto', Icon: MdOutlineThermostatAuto, hint: `On below the first value, off above the second (${MIN_C}–${MAX_C} °C, ≥ ${MIN_HYSTERESIS_C} °C apart). Works without internet.` },
  { value: 'on', label: 'On (test)', Icon: FiZap, hint: 'Heater stays on continuously. Use only for testing.' },
];

const REASON_TEXT = {
  manual: 'manual mode',
  'below-threshold': 'below the on threshold',
  'above-threshold': 'above the off threshold',
  'in-band': 'between thresholds, keeping state',
  'no-sensor': 'no temperature sensor',
  'hard-max': 'safety cut-off 42 °C',
  'not-evaluated': 'not evaluated yet',
};

const DEVICE_REJECT_TEXT = {
  invalid_mode: 'The device rejected the mode.',
  threshold_out_of_range: `Thresholds must be between ${MIN_C} and ${MAX_C} °C.`,
  invalid_hysteresis: `"Turn off above" must be at least ${MIN_HYSTERESIS_C} °C higher than "Turn on below".`,
  heater_not_supported: 'The device has no heater relay enabled. On CoreS3 set Port C to "Heater relay" first.',
};

const EVENT_LIMIT = 20;

const PORT_USE_TEXT = { none: 'Nothing', rgb: 'RGB strip', relay: 'Heater relay' };

function describeConfig(evt) {
  if (evt.mode === 'auto') {
    const range = typeof evt.onBelowC === 'number' && typeof evt.offAboveC === 'number'
      ? ` · on below ${evt.onBelowC} °C, off above ${evt.offAboveC} °C`
      : '';
    return `Auto${range}`;
  }
  if (evt.mode === 'on') return 'On (test)';
  if (evt.mode === 'off') return 'Off';
  return 'Settings changed';
}

/** Icon, title, detail line and colour flags for one activity item. */
function describeActivity(evt) {
  if (evt.type === 'heater-config') {
    return { Icon: MdOutlineTune, title: 'Settings changed', detail: describeConfig(evt), tone: 'config' };
  }
  if (evt.type === 'port-config') {
    return { Icon: MdOutlineSettingsInputComponent, title: 'Port C changed', detail: PORT_USE_TEXT[evt.use] || evt.use || null, tone: 'config' };
  }
  const warn = evt.severity === 'warning';
  const on = evt.type === 'heater-on';
  return {
    Icon: warn ? FiAlertTriangle : (on ? MdOutlineLocalFireDepartment : FiPower),
    title: on ? 'Heater on' : 'Heater off',
    detail: describeHeaterReason(evt.reason),
    tone: warn ? 'warn' : (on ? 'on' : 'off'),
  };
}

export function describeHeaterReason(reason) {
  return REASON_TEXT[reason] || null;
}

function formatTemp(value) {
  return typeof value === 'number' && Number.isFinite(value) ? `${value.toFixed(1)} °C` : '—';
}

function toDraftValue(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : String(fallback);
}

function validateThresholds(onBelowRaw, offAboveRaw) {
  const onBelowC = Number(String(onBelowRaw).replace(',', '.'));
  const offAboveC = Number(String(offAboveRaw).replace(',', '.'));
  if (!Number.isFinite(onBelowC) || !Number.isFinite(offAboveC)) {
    return { error: 'Enter both temperatures.' };
  }
  if (onBelowC < MIN_C || onBelowC > MAX_C || offAboveC < MIN_C || offAboveC > MAX_C) {
    return { error: `Temperatures must be between ${MIN_C} and ${MAX_C} °C.` };
  }
  if (offAboveC - onBelowC < MIN_HYSTERESIS_C) {
    return { error: `"Turn off above" must be at least ${MIN_HYSTERESIS_C} °C higher than "Turn on below".` };
  }
  return { onBelowC, offAboveC };
}

export default function HeaterPanel({
  deviceId,
  heater,
  online,
  authedFetch,
  coreApiBaseUrl,
  formatRelativeTime,
  formatAbsoluteTime,
  onApplied,
  simulate = null,
  mockEvents = null,
  mockTag = false,
  portLabel = null,
}) {
  const supported = heater?.supported === true;
  const serverMode = heater?.mode || 'off';
  const serverOnBelow = heater?.onBelowC;
  const serverOffAbove = heater?.offAboveC;

  const [mode, setMode] = useState(serverMode);
  const [onBelow, setOnBelow] = useState(toDraftValue(serverOnBelow, DEFAULT_ON_BELOW_C));
  const [offAbove, setOffAbove] = useState(toDraftValue(serverOffAbove, DEFAULT_OFF_ABOVE_C));
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [fetchedEvents, setEvents] = useState([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const isMock = Array.isArray(mockEvents);
  const events = isMock ? mockEvents : fetchedEvents;

  const { send, pending } = useDeviceCommand({ deviceId, authedFetch, coreApiBaseUrl, commandType: 'set-heater', simulate });

  // Follow the device's config while the user is not editing.
  useEffect(() => {
    if (isDirty) return;
    queueMicrotask(() => {
      setMode(serverMode);
      setOnBelow(toDraftValue(serverOnBelow, DEFAULT_ON_BELOW_C));
      setOffAbove(toDraftValue(serverOffAbove, DEFAULT_OFF_ABOVE_C));
    });
  }, [isDirty, serverMode, serverOnBelow, serverOffAbove]);

  const loadEvents = useCallback(async () => {
    if (isMock) return;
    if (!deviceId || !coreApiBaseUrl || typeof authedFetch !== 'function') return;
    try {
      const res = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/heater/events?limit=${EVENT_LIMIT}`);
      if (!res.ok) return;
      const payload = await res.json().catch(() => null);
      setEvents(Array.isArray(payload?.items) ? payload.items : []);
    } catch {
      // Event history is secondary; ignore transient failures.
    }
  }, [authedFetch, coreApiBaseUrl, deviceId, isMock]);

  // Refresh history whenever the device reports a new heater state.
  useEffect(() => {
    queueMicrotask(() => { void loadEvents(); });
  }, [loadEvents, heater?.reportedAt, heater?.relayOn]);

  useEffect(() => {
    if (!historyOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setHistoryOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [historyOpen]);

  const canEdit = supported && online && !pending;

  let liveText;
  if (!supported) {
    liveText = 'Waiting for the device to report its heater relay…';
  } else if (typeof heater?.relayOn !== 'boolean') {
    liveText = 'State not reported yet';
  } else {
    const reason = describeHeaterReason(heater.reason);
    liveText = `${heater.relayOn ? 'On' : 'Off'}${reason ? ` — ${reason}` : ''}`;
  }

  const isWarningReason = heater?.reason === 'hard-max' || heater?.reason === 'no-sensor';

  function markEdited() {
    setIsDirty(true);
    if (error) setError('');
    if (notice) setNotice('');
  }

  // Mode chips apply immediately (like tabs); threshold edits need Apply.
  async function applySettings(nextMode) {
    if (!canEdit) return;

    const params = { mode: nextMode };
    if (nextMode === 'auto') {
      const checked = validateThresholds(onBelow, offAbove);
      if (checked.error) {
        setError(checked.error);
        return;
      }
      params.onBelowC = checked.onBelowC;
      params.offAboveC = checked.offAboveC;
    }

    setError('');
    setNotice('');
    const outcome = await send(params);

    if (outcome.status === 'ok') {
      setIsDirty(false);
      setNotice(nextMode === 'auto'
        ? `Thermostat set: on below ${params.onBelowC} °C, off above ${params.offAboveC} °C.`
        : `Heater mode set to ${nextMode === 'on' ? 'On (test)' : 'Off'}.`);
      if (typeof onApplied === 'function') onApplied(outcome.result);
      void loadEvents();
      return;
    }

    // Not applied: go back to what the device has.
    setMode(serverMode);
    if (outcome.status === 'rejected') {
      setError(DEVICE_REJECT_TEXT[outcome.error?.code] || outcome.error?.message || 'The device rejected the heater settings.');
      return;
    }
    if (outcome.status === 'timeout') {
      setError('The device did not confirm in time. Check that it is online and retry.');
      return;
    }
    setError(outcome.error?.message || 'Applying heater settings failed.');
  }

  function handleSubmit(event) {
    event.preventDefault();
    void applySettings(mode);
  }

  function handleModeClick(nextMode) {
    if (!canEdit || nextMode === mode) return;
    setMode(nextMode);
    void applySettings(nextMode);
  }

  const selectedMode = MODE_OPTIONS.find((o) => o.value === mode) || MODE_OPTIONS[0];
  const relayOn = heater?.relayOn === true;

  let status = null;
  if (error) {
    status = (
      <span className={styles.deviceTimezoneStatusError}>
        <FiAlertCircle size={12} aria-hidden="true" />
        <span>{error}</span>
      </span>
    );
  } else if (notice) {
    status = (
      <span className={styles.deviceTimezoneStatusOk}>
        <FiCheckCircle size={12} aria-hidden="true" />
        <span>{notice}</span>
      </span>
    );
  } else if (!online) {
    status = <span className={styles.deviceTimezoneStatusMuted}>Device is offline. Settings can be changed when it reconnects.</span>;
  }

  return (
    <div className={heaterStyles.hwBlock}>
      <form className={heaterStyles.hwForm} onSubmit={handleSubmit}>
        <div className={heaterStyles.hwRow}>
          <span className={heaterStyles.portTitle}>
            <MdOutlineLocalFireDepartment size={15} aria-hidden="true" />
            Heater
            {portLabel ? <span className={heaterStyles.portTag} title={`Connected to ${portLabel}`}>{portLabel}</span> : null}
            {mockTag ? <span className={heaterStyles.portTag}>Mock</span> : null}
          </span>

          <div className={heaterStyles.hwMiddle} aria-live="polite">
            <span
              className={`${heaterStyles.relayBadge} ${relayOn ? heaterStyles.relayBadgeOn : ''} ${isWarningReason ? heaterStyles.relayBadgeWarn : ''}`}
            >
              <FiPower size={11} aria-hidden="true" />
              {relayOn ? 'On' : 'Off'}
            </span>
            <span className={heaterStyles.liveTemp}>
              <FiThermometer size={14} aria-hidden="true" />
              {formatTemp(heater?.temperatureC)}
            </span>
            <span className={`${heaterStyles.liveReason} ${isWarningReason ? heaterStyles.liveReasonWarn : ''}`}>
              {isWarningReason ? <FiAlertTriangle size={12} aria-hidden="true" /> : null}
              {supported && typeof heater?.relayOn === 'boolean' ? describeHeaterReason(heater.reason) : liveText}
              {heater?.reportedAt && typeof formatRelativeTime === 'function' ? (
                <span className={heaterStyles.liveMeta} title={typeof formatAbsoluteTime === 'function' ? formatAbsoluteTime(heater.reportedAt) : undefined}>
                  · {formatRelativeTime(heater.reportedAt)}
                </span>
              ) : null}
            </span>
            {supported ? (
              <button
                type="button"
                className={heaterStyles.historyBtn}
                onClick={() => { setHistoryOpen(true); void loadEvents(); }}
                title="Recent heater activity"
              >
                <FiClock size={12} aria-hidden="true" />
                <span>Activity</span>
                {events.length > 0 ? <span className={heaterStyles.eventsCount}>{events.length}</span> : null}
              </button>
            ) : null}
          </div>

          <div className={heaterStyles.hwControls}>
            <div className={`${styles.filterChips} ${heaterStyles.portChips}`} role="radiogroup" aria-label="Heater mode">
              {MODE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={mode === option.value}
                  title={option.hint}
                  className={`${styles.filterChip} ${heaterStyles.portChip} ${heaterStyles[`modeChip_${option.value}`] || ''} ${mode === option.value ? styles.filterChipActive : ''}`}
                  onClick={() => handleModeClick(option.value)}
                  disabled={!canEdit}
                >
                  <option.Icon size={14} aria-hidden="true" />
                  <span>{option.label}</span>
                </button>
              ))}
            </div>

          </div>
        </div>

        {mode === 'auto' ? (
          <div className={heaterStyles.autoRow}>
            <div className={heaterStyles.autoBox}>
              <span className={heaterStyles.autoLabel}>
                <MdOutlineThermostatAuto size={13} aria-hidden="true" />
                Auto thermostat
              </span>
              <label className={heaterStyles.thresholdField}>
                <FiArrowDown size={13} className={heaterStyles.thresholdIconOn} aria-hidden="true" />
                <span>Heat <strong>on</strong> below</span>
                <input
                  type="number"
                  className={`${styles.bsInput} ${heaterStyles.thresholdInput}`}
                  min={MIN_C}
                  max={MAX_C}
                  step={0.5}
                  inputMode="decimal"
                  aria-label="Turn on below (°C)"
                  value={onBelow}
                  onChange={(e) => { setOnBelow(e.target.value); markEdited(); }}
                  disabled={!canEdit}
                />
                <span className={heaterStyles.thresholdUnit}>°C</span>
              </label>
              <label className={heaterStyles.thresholdField}>
                <FiArrowUp size={13} className={heaterStyles.thresholdIconOff} aria-hidden="true" />
                <span><strong>off</strong> above</span>
                <input
                  type="number"
                  className={`${styles.bsInput} ${heaterStyles.thresholdInput}`}
                  min={MIN_C}
                  max={MAX_C}
                  step={0.5}
                  inputMode="decimal"
                  aria-label="Turn off above (°C)"
                  value={offAbove}
                  onChange={(e) => { setOffAbove(e.target.value); markEdited(); }}
                  disabled={!canEdit}
                />
                <span className={heaterStyles.thresholdUnit}>°C</span>
              </label>
              {isDirty ? (
                <button
                  type="submit"
                  className={`${styles.primaryButton} ${heaterStyles.portApply}`}
                  disabled={!canEdit}
                >
                  {pending ? 'Saving…' : 'Save'}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </form>

      {status || pending || (isDirty && mode === 'auto') ? (
        <p className={`${styles.deviceTimezoneHelperSmall} ${heaterStyles.hwNote}`} aria-live="polite">
          {status || (pending ? 'Applying on the device…' : `${selectedMode.hint} Safety cut-off at 42 °C.`)}
        </p>
      ) : null}

      {historyOpen ? (
        <div className={styles.deviceModalOverlay} role="presentation" onClick={() => setHistoryOpen(false)}>
          <section
            className={`${styles.deviceConfirmModal} ${heaterStyles.historyModal}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="heater-history-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className={styles.deviceConfirmModalHeader}>
              <div className={styles.deviceConfirmModalTitleWrap}>
                <span className={styles.deviceConfirmModalIcon}><MdOutlineLocalFireDepartment aria-hidden="true" /></span>
                <div>
                  <h3 id="heater-history-title">Heater activity</h3>
                  <p className={styles.deviceConfirmModalKicker}>Relay switches and setting changes</p>
                </div>
              </div>
              <button
                type="button"
                className={styles.credentialsModalCloseIcon}
                onClick={() => setHistoryOpen(false)}
                aria-label="Close dialog"
              >
                <FiX aria-hidden="true" />
              </button>
            </header>

            {events.length === 0 ? (
              <p className={styles.deviceTimezoneHelper}>No heater activity reported yet.</p>
            ) : (
              <ul className={heaterStyles.eventList}>
                {events.map((evt, index) => {
                  const item = describeActivity(evt);
                  const toneClass = {
                    on: heaterStyles.eventIconOn,
                    warn: heaterStyles.eventIconWarn,
                    config: heaterStyles.eventIconConfig,
                  }[item.tone] || '';
                  return (
                    <li key={`${evt.ts}-${index}`} className={`${heaterStyles.eventItem} ${item.tone === 'config' ? heaterStyles.eventItemConfig : ''}`}>
                      <item.Icon size={14} className={`${heaterStyles.eventIcon} ${toneClass}`} aria-hidden="true" />
                      <span className={heaterStyles.eventBody}>
                        <span className={heaterStyles.eventText}>
                          {item.title}
                          {item.detail ? <span className={heaterStyles.eventReason}> · {item.detail}</span> : null}
                        </span>
                        {evt.by ? <span className={heaterStyles.eventBy}>by {evt.by}</span> : null}
                      </span>
                      {typeof evt.temperatureC === 'number' ? (
                        <span className={heaterStyles.eventTemp}>{evt.temperatureC.toFixed(1)} °C</span>
                      ) : null}
                      <span className={heaterStyles.eventTime} title={typeof formatAbsoluteTime === 'function' ? formatAbsoluteTime(evt.ts) : undefined}>
                        {typeof formatRelativeTime === 'function' ? formatRelativeTime(evt.ts) : new Date(evt.ts).toLocaleString()}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}
