'use client';

import { useCallback, useEffect, useState } from 'react';
import { FiAlertCircle, FiCheckCircle, FiThermometer } from 'react-icons/fi';
import SectionHeaderRow from '../../../components/SectionHeaderRow';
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
  { value: 'off', label: 'Off' },
  { value: 'auto', label: 'Auto' },
  { value: 'on', label: 'On (manual / test)' },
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

const EVENT_LIMIT = 8;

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
  const [events, setEvents] = useState([]);

  const { send, pending } = useDeviceCommand({ deviceId, authedFetch, coreApiBaseUrl, commandType: 'set-heater' });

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
    if (!deviceId || !coreApiBaseUrl || typeof authedFetch !== 'function') return;
    try {
      const res = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/heater/events?limit=${EVENT_LIMIT}`);
      if (!res.ok) return;
      const payload = await res.json().catch(() => null);
      setEvents(Array.isArray(payload?.items) ? payload.items : []);
    } catch {
      // Event history is secondary; ignore transient failures.
    }
  }, [authedFetch, coreApiBaseUrl, deviceId]);

  // Refresh history whenever the device reports a new heater state.
  useEffect(() => {
    queueMicrotask(() => { void loadEvents(); });
  }, [loadEvents, heater?.reportedAt, heater?.relayOn]);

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

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canEdit) return;

    const params = { mode };
    if (mode === 'auto') {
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
      setNotice(mode === 'auto'
        ? `Thermostat set: on below ${params.onBelowC} °C, off above ${params.offAboveC} °C.`
        : `Heater mode set to ${mode === 'on' ? 'On (manual)' : 'Off'}.`);
      if (typeof onApplied === 'function') onApplied(outcome.result);
      void loadEvents();
      return;
    }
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

  return (
    <section className={styles.deviceTimezonePanel} aria-labelledby="device-heater-title">
      <SectionHeaderRow
        title="Heater Thermostat"
        rightContent={(
          <span className={styles.deviceTimezoneHint}>
            <FiThermometer size={12} aria-hidden="true" />
            <span>Runs on the device</span>
          </span>
        )}
      />

      <div className={heaterStyles.liveRow} aria-live="polite">
        <span
          className={`${heaterStyles.relayBadge} ${heater?.relayOn ? heaterStyles.relayBadgeOn : ''} ${isWarningReason ? heaterStyles.relayBadgeWarn : ''}`}
        >
          {heater?.relayOn ? 'Relay ON' : 'Relay OFF'}
        </span>
        <span className={heaterStyles.liveTemp}>{formatTemp(heater?.temperatureC)}</span>
        <span className={isWarningReason ? styles.deviceTimezoneStatusError : styles.deviceTimezoneStatusMuted}>
          {isWarningReason ? <FiAlertCircle size={13} aria-hidden="true" /> : null}
          <span>{liveText}</span>
        </span>
        {heater?.reportedAt && typeof formatRelativeTime === 'function' ? (
          <span className={heaterStyles.liveMeta}>updated {formatRelativeTime(heater.reportedAt)}</span>
        ) : null}
      </div>

      <form className={styles.deviceTimezoneForm} onSubmit={handleSubmit}>
        <div className={styles.filterChips} role="radiogroup" aria-label="Heater mode">
          {MODE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={mode === option.value}
              className={`${styles.filterChip} ${mode === option.value ? styles.filterChipActive : ''}`}
              onClick={() => { setMode(option.value); markEdited(); }}
              disabled={!canEdit}
            >
              {option.label}
            </button>
          ))}
        </div>

        {mode === 'auto' ? (
          <div className={heaterStyles.thresholdGrid}>
            <label className={styles.bsField}>
              <span className={styles.bsLabel}>Turn on below (°C)</span>
              <input
                type="number"
                className={styles.bsInput}
                min={MIN_C}
                max={MAX_C}
                step={0.5}
                inputMode="decimal"
                value={onBelow}
                onChange={(e) => { setOnBelow(e.target.value); markEdited(); }}
                disabled={!canEdit}
              />
            </label>
            <label className={styles.bsField}>
              <span className={styles.bsLabel}>Turn off above (°C)</span>
              <input
                type="number"
                className={styles.bsInput}
                min={MIN_C}
                max={MAX_C}
                step={0.5}
                inputMode="decimal"
                value={offAbove}
                onChange={(e) => { setOffAbove(e.target.value); markEdited(); }}
                disabled={!canEdit}
              />
            </label>
          </div>
        ) : null}

        <p className={styles.deviceTimezoneHelper}>
          {mode === 'auto'
            ? `The device switches the heater on below the first value and off above the second (${MIN_C}–${MAX_C} °C, at least ${MIN_HYSTERESIS_C} °C apart). It keeps regulating without internet. Above 42 °C it always switches off.`
            : mode === 'on'
              ? 'Keeps the heater on continuously — use only for testing. The 42 °C safety cut-off still applies.'
              : 'The heater stays off.'}
        </p>

        <div className={styles.deviceTimezoneFooter}>
          <div className={styles.deviceTimezoneStatus} aria-live="polite">
            {error ? (
              <span className={styles.deviceTimezoneStatusError}>
                <FiAlertCircle size={13} aria-hidden="true" />
                <span>{error}</span>
              </span>
            ) : notice ? (
              <span className={styles.deviceTimezoneStatusOk}>
                <FiCheckCircle size={13} aria-hidden="true" />
                <span>{notice}</span>
              </span>
            ) : !online ? (
              <span className={styles.deviceTimezoneStatusMuted}>Device is offline — settings can be changed when it reconnects.</span>
            ) : null}
          </div>

          <button
            type="submit"
            className={`${styles.primaryButton} ${styles.deviceTimezoneActionButton}`}
            disabled={!canEdit}
          >
            {pending ? 'Applying…' : 'Apply heater settings'}
          </button>
        </div>
      </form>

      {events.length > 0 ? (
        <div className={heaterStyles.events}>
          <span className={styles.bsLabel}>Recent activity</span>
          <ul className={heaterStyles.eventList}>
            {events.map((evt, index) => {
              const reason = describeHeaterReason(evt.reason);
              const warn = evt.severity === 'warning';
              return (
                <li key={`${evt.ts}-${index}`} className={heaterStyles.eventItem}>
                  <span className={`${heaterStyles.eventDot} ${evt.type === 'heater-on' ? heaterStyles.eventDotOn : ''} ${warn ? heaterStyles.eventDotWarn : ''}`} aria-hidden="true" />
                  <span className={heaterStyles.eventText}>
                    {evt.type === 'heater-on' ? 'Switched on' : 'Switched off'}
                    {reason ? ` — ${reason}` : ''}
                    {typeof evt.temperatureC === 'number' ? ` (${evt.temperatureC.toFixed(1)} °C)` : ''}
                  </span>
                  <span className={heaterStyles.liveMeta} title={typeof formatAbsoluteTime === 'function' ? formatAbsoluteTime(evt.ts) : undefined}>
                    {typeof formatRelativeTime === 'function' ? formatRelativeTime(evt.ts) : new Date(evt.ts).toLocaleString()}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
