'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { SettingsRow, settingsStyles as st } from '../../../components/SettingsList';
import {
  DEFAULT_LOCAL_POSIX,
  mapIanaToPosix,
  resolvePreferredLocalTimezone,
  SUPPORTED_LOCAL_TIMEZONES,
  isKnownPosixTimezone,
} from '../../../../../lib/timezone-mapping';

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

  const statusText = error ? (
    <span className={st.statusError}>{error}</span>
  ) : notice ? (
    <span className={st.statusOk}>{notice}</span>
  ) : !isTimezoneInitialized ? (
    <span className={st.statusWarn}>Device clock is not synchronized yet. Apply a time zone.</span>
  ) : isTimezoneConfirmed ? (
    'Synchronized'
  ) : (
    'Not applied yet'
  );

  return (
    <form id="device-timezone" onSubmit={handleSubmit}>
        <SettingsRow
          label="Time zone"
          description={(
            <>
              <span aria-live="polite">{statusText}</span>
              {' · '}
              <button
                type="button"
                className={st.linkButton}
                onClick={() => setShowAdvanced((prev) => !prev)}
                disabled={!canInteract}
                aria-expanded={showAdvanced}
              >
                {showAdvanced ? 'Hide POSIX' : 'POSIX'}
              </button>
            </>
          )}
        >
          <select
            id="device-timezone-local-select"
            className={st.select}
            value={selectedLocalTimezone}
            onChange={(event) => {
              setSelectedMode('local');
              setSelectedLocalTimezone(event.target.value);
              if (error) setError('');
              if (notice) setNotice('');
            }}
            disabled={!canInteract}
            aria-label="Time zone"
          >
            {SUPPORTED_LOCAL_TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>{tz}</option>
            ))}
          </select>
          <button type="submit" className={`${st.button} ${st.buttonPrimary}`} disabled={!canInteract}>
            {pending ? 'Applying…' : 'Apply'}
          </button>
        </SettingsRow>

        {showAdvanced ? (
          <SettingsRow label="POSIX time zone" description="Only if your time zone is not in the list.">
            <input
              id="device-timezone-input"
              type="text"
              className={st.input}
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
              aria-label="POSIX time zone"
            />
          </SettingsRow>
        ) : null}
    </form>
  );
}
