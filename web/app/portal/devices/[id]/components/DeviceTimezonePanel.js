'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FiAlertCircle, FiCheckCircle, FiChevronDown, FiChevronUp, FiClock } from 'react-icons/fi';
import SectionHeaderRow from '../../../components/SectionHeaderRow';
import {
  DEFAULT_LOCAL_POSIX,
  mapIanaToPosix,
  resolvePreferredLocalTimezone,
  SUPPORTED_LOCAL_TIMEZONES,
  isKnownPosixTimezone,
} from '../../../../../lib/timezone-mapping';
import styles from '../../../portal.module.css';

const ACK_POLL_INTERVAL_MS = 600;
const ACK_TIMEOUT_MS = 12000;
const DEFAULT_TTL_MS = 30000;
const PRINTABLE_ASCII_RE = /^[\x20-\x7E]+$/;

function buildCmdId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tz-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function validatePosixTimezone(input) {
  const value = typeof input === 'string' ? input.trim() : '';

  if (value.length === 0) {
    return { ok: false, message: 'Timezone is required.' };
  }
  if (value.length > 64) {
    return { ok: false, message: 'Timezone must be at most 64 characters.' };
  }
  if (!PRINTABLE_ASCII_RE.test(value)) {
    return { ok: false, message: 'Timezone must contain only printable ASCII characters.' };
  }

  return { ok: true, value };
}

function isAckTerminalStatus(status) {
  return Boolean(status) && status !== 'sent';
}

function isAckSuccess(status) {
  return !status || status === 'ok' || status === 'success';
}

export default function DeviceTimezonePanel({
  deviceId,
  authedFetch,
  coreApiBaseUrl,
  initialPosixTz,
  isTimezoneInitialized,
  isTimezoneConfirmed,
  onTimezoneConfirmed,
}) {
  const preferredLocalTimezone = resolvePreferredLocalTimezone();
  const initialValue = typeof initialPosixTz === 'string' ? initialPosixTz.trim() : '';
  const initialLooksLikeMappedLocal = isKnownPosixTimezone(initialValue);
  const initialUsesManualMode = initialValue.length > 0 && !initialLooksLikeMappedLocal;

  const [selectedMode, setSelectedMode] = useState(initialUsesManualMode ? 'manual' : 'local');
  const [selectedLocalTimezone, setSelectedLocalTimezone] = useState(preferredLocalTimezone);
  const [draftPosixTz, setDraftPosixTz] = useState(initialValue || DEFAULT_LOCAL_POSIX);
  const [showAdvanced, setShowAdvanced] = useState(initialUsesManualMode);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const pollTimerRef = useRef(null);
  const pollDeadlineRef = useRef(0);

  const canInteract = Boolean(deviceId) && Boolean(coreApiBaseUrl) && typeof authedFetch === 'function' && !pending;

  const clearPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearPolling(), [clearPolling]);

  const pollAckStatus = useCallback(async (cmdId) => {
    if (!cmdId || !deviceId || !coreApiBaseUrl || typeof authedFetch !== 'function') return null;
    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/commands/${cmdId}`);
      if (!response.ok) return null;
      return await response.json().catch(() => null);
    } catch {
      return null;
    }
  }, [authedFetch, coreApiBaseUrl, deviceId]);

  const scheduleAckPoll = useCallback((cmdId, submittedPosixTz) => {
    clearPolling();
    pollDeadlineRef.current = Date.now() + ACK_TIMEOUT_MS;

    const tick = async () => {
      const result = await pollAckStatus(cmdId);
      const ackStatus = result?.status;

      if (isAckTerminalStatus(ackStatus)) {
        clearPolling();
        setPending(false);

        if (isAckSuccess(ackStatus)) {
          setError('');
          setNotice('Timezone has been applied. Clock mode is now local.');
          if (typeof onTimezoneConfirmed === 'function') {
            onTimezoneConfirmed(submittedPosixTz);
          }
          return;
        }

        if (ackStatus === 'rejected') {
          setNotice('');
          setError(result?.error?.message || 'Timezone command was rejected by device.');
          return;
        }

        if (ackStatus === 'error') {
          setNotice('');
          setError('Applying timezone on device failed.');
          return;
        }

        setNotice('');
        setError(result?.error?.message || `Device did not acknowledge timezone command (status: ${ackStatus}).`);
        return;
      }

      if (Date.now() >= pollDeadlineRef.current) {
        clearPolling();
        setPending(false);
        setNotice('');
        setError('Timed out waiting for timezone acknowledgement. You can retry.');
        return;
      }

      pollTimerRef.current = setTimeout(() => {
        void tick();
      }, ACK_POLL_INTERVAL_MS);
    };

    pollTimerRef.current = setTimeout(() => {
      void tick();
    }, ACK_POLL_INTERVAL_MS);
  }, [clearPolling, onTimezoneConfirmed, pollAckStatus]);

  const handleSubmit = useCallback(async (event) => {
    event.preventDefault();
    if (!canInteract) return;

    let resolvedPosixTz = '';

    if (selectedMode === 'local') {
      resolvedPosixTz = mapIanaToPosix(selectedLocalTimezone);
      if (!resolvedPosixTz) {
        setError('Selected local timezone is not supported yet. Use Advanced settings.');
        setNotice('');
        return;
      }
    }

    if (selectedMode === 'manual') {
      const validation = validatePosixTimezone(draftPosixTz);
      if (!validation.ok) {
        setError(validation.message);
        setNotice('');
        return;
      }
      resolvedPosixTz = validation.value;
    }

    const cmdId = buildCmdId();
    const issuedAt = Date.now();

    setPending(true);
    setError('');
    setNotice('');

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/commands/set-timezone`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cmdId,
          issuedAt,
          ttlMs: DEFAULT_TTL_MS,
          type: 'set-timezone',
          params: { posixTz: resolvedPosixTz },
        }),
      });

      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        const message = payload?.error?.message || payload?.message || `Request failed (${response.status}).`;
        setPending(false);
        setError(message);
        return;
      }

      const ackCmdId = payload?.cmdId || cmdId;
      scheduleAckPoll(ackCmdId, resolvedPosixTz);
    } catch (submitError) {
      setPending(false);
      setError(submitError?.message || 'Failed to dispatch timezone command.');
    }
  }, [authedFetch, canInteract, coreApiBaseUrl, deviceId, draftPosixTz, scheduleAckPoll, selectedLocalTimezone, selectedMode]);

  return (
    <section className={styles.deviceTimezonePanel} aria-labelledby="device-timezone-title">
      <SectionHeaderRow
        title="Apply Device Time"
        rightContent={<span className={styles.deviceTimezoneHint}><FiClock size={12} aria-hidden="true" /><span>Clock</span></span>}
      />

      <form className={styles.deviceTimezoneForm} onSubmit={handleSubmit}>
        {!isTimezoneInitialized ? (
          <div className={styles.deviceTimezoneWarningBox} role="status" aria-live="polite">
            <span className={styles.deviceTimezoneWarningIcon}><FiAlertCircle size={14} aria-hidden="true" /></span>
            <p className={styles.deviceTimezoneWarningText}>
              Device clock is not synchronized yet. Apply the selected time to align the clock.
            </p>
          </div>
        ) : null}

        <label className={styles.deviceTimezoneLabel} htmlFor="device-timezone-local-select">Select timezone</label>
        <select
          id="device-timezone-local-select"
          className={styles.deviceTimezoneSelect}
          value={selectedLocalTimezone}
          onChange={(event) => {
            setSelectedMode('local');
            setSelectedLocalTimezone(event.target.value);
            if (error) setError('');
            if (notice) setNotice('');
          }}
          disabled={!canInteract}
        >
          {SUPPORTED_LOCAL_TIMEZONES.map((tz) => (
            <option key={tz} value={tz}>{tz}</option>
          ))}
        </select>
        <p className={styles.deviceTimezoneHelper}>Choosing a city automatically applies the correct device time rule. Current choice: {selectedLocalTimezone}</p>

        <button
          type="button"
          className={styles.deviceTimezoneAdvancedToggle}
          onClick={() => setShowAdvanced((prev) => !prev)}
          disabled={!canInteract}
          aria-expanded={showAdvanced}
        >
          {showAdvanced ? <FiChevronUp size={13} aria-hidden="true" /> : <FiChevronDown size={13} aria-hidden="true" />}
          <span>Advanced timezone settings (POSIX)</span>
        </button>

        {showAdvanced ? (
          <div className={styles.deviceTimezoneAdvancedSection}>
            <label className={styles.deviceTimezoneLabel} htmlFor="device-timezone-input">Manual POSIX timezone</label>
            <input
              id="device-timezone-input"
              type="text"
              className={styles.deviceTimezoneInput}
              value={draftPosixTz}
              onChange={(event) => {
                setSelectedMode('manual');
                setDraftPosixTz(event.target.value);
                if (error) setError('');
                if (notice) setNotice('');
              }}
              placeholder={DEFAULT_LOCAL_POSIX}
              maxLength={64}
              disabled={!canInteract}
            />
            <p className={styles.deviceTimezoneHelperSmall}>Use this only if your timezone is not in the local list above.</p>
          </div>
        ) : null}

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
            ) : isTimezoneConfirmed ? (
              <span className={styles.deviceTimezoneStatusMuted}>Selected device time is synchronized</span>
            ) : (
              <span className={styles.deviceTimezoneStatusMuted}>Selected device time is waiting to be applied</span>
            )}
          </div>

          <button
            type="submit"
            className={`${styles.primaryButton} ${styles.deviceTimezoneActionButton}`}
            disabled={!canInteract}
          >
            {pending ? 'Applying...' : (selectedMode === 'manual' ? 'Apply Manual Time' : 'Apply Selected Time')}
          </button>
        </div>
      </form>
    </section>
  );
}
