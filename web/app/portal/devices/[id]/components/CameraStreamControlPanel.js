'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FiAlertCircle, FiCheckCircle, FiPlay, FiSquare } from 'react-icons/fi';
import SectionHeaderRow from '../../../components/SectionHeaderRow';
import Spinner from '../../../components/Spinner';
import styles from './CameraQualityPanel.module.css';

const ACK_POLL_INTERVAL_MS = 600;
const ACK_TIMEOUT_MS = 12000;

function normalizeStreamState(rawState) {
  if (rawState === 'running' || rawState === 'stopped' || rawState === 'error') {
    return rawState;
  }
  return 'unknown';
}

function isAckTerminalStatus(status) {
  return Boolean(status) && status !== 'sent';
}

function isAckSuccess(status) {
  return !status || status === 'ok' || status === 'success';
}

export default function CameraStreamControlPanel({
  deviceId,
  streamState,
  authedFetch,
  coreApiBaseUrl,
  isCameraOnline,
  onApplied
}) {
  const [pendingAction, setPendingAction] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const pollTimerRef = useRef(null);
  const pollDeadlineRef = useRef(0);

  const normalizedState = normalizeStreamState(streamState);
  const nextAction = normalizedState === 'running' ? 'stop' : 'start';
  const canInteract = Boolean(deviceId) && Boolean(coreApiBaseUrl) && typeof authedFetch === 'function';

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

  const scheduleAckPoll = useCallback((cmdId, action) => {
    clearPolling();
    pollDeadlineRef.current = Date.now() + ACK_TIMEOUT_MS;

    const tick = async () => {
      const result = await pollAckStatus(cmdId);
      const ackStatus = result?.status;

      if (isAckTerminalStatus(ackStatus)) {
        clearPolling();
        setPendingAction(null);

        if (isAckSuccess(ackStatus)) {
          const nextState = action === 'start' ? 'running' : 'stopped';
          setError('');
          setNotice(action === 'start' ? 'Stream start acknowledged.' : 'Stream stop acknowledged.');
          if (typeof onApplied === 'function') {
            onApplied({ nextState, ack: result });
          }
        } else {
          setNotice('');
          setError(result?.error?.message || `Camera command failed (${ackStatus}).`);
        }
        return;
      }

      if (Date.now() >= pollDeadlineRef.current) {
        clearPolling();
        setPendingAction(null);
        setNotice('');
        setError('Timed out waiting for camera acknowledgement.');
        return;
      }

      pollTimerRef.current = setTimeout(() => { void tick(); }, ACK_POLL_INTERVAL_MS);
    };

    pollTimerRef.current = setTimeout(() => { void tick(); }, ACK_POLL_INTERVAL_MS);
  }, [clearPolling, onApplied, pollAckStatus]);

  const handleApplyAction = useCallback(async (action) => {
    if (!canInteract || pendingAction) return;

    setPendingAction(action);
    setError('');
    setNotice('');

    try {
      const endpoint = action === 'start' ? 'stream-start' : 'stream-stop';
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/commands/${endpoint}`, {
        method: 'POST'
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        const message = payload?.error?.message || payload?.message || `Request failed (${response.status})`;
        setPendingAction(null);
        setError(message);
        return;
      }

      const payload = await response.json().catch(() => null);
      const cmdId = payload?.cmdId;
      if (!cmdId) {
        setPendingAction(null);
        setError('Command dispatched but no command id was returned.');
        return;
      }

      scheduleAckPoll(cmdId, action);
    } catch (err) {
      setPendingAction(null);
      setError(err?.message || 'Failed to dispatch stream command.');
    }
  }, [authedFetch, canInteract, coreApiBaseUrl, deviceId, pendingAction, scheduleAckPoll]);

  const statusText = normalizedState === 'running'
    ? 'Running'
    : normalizedState === 'stopped'
      ? 'Stopped'
      : normalizedState === 'error'
        ? 'Error'
        : 'Unknown';

  const actionLabel = nextAction === 'start' ? 'Start stream' : 'Stop stream';

  return (
    <section className={styles.cameraStreamSection}>
      <SectionHeaderRow
        title="Stream Control"
        rightContent={<span className={styles.cameraStreamStatusBadge}>State: {statusText}</span>}
      />

      <div className={styles.cameraStreamBody}>
        {!isCameraOnline ? (
          <p className={styles.cameraStreamHint}>Camera WebSocket is offline. Start command can still be sent if device MQTT is online.</p>
        ) : null}

        <div className={styles.cameraStreamActions}>
          <button
            type="button"
            className={styles.cameraStreamActionBtn}
            onClick={() => { void handleApplyAction(nextAction); }}
            disabled={!canInteract || Boolean(pendingAction)}
          >
            {pendingAction ? (
              <>
                <Spinner size={8} />
                <span>Sending…</span>
              </>
            ) : (
              <>
                {nextAction === 'start' ? <FiPlay size={13} aria-hidden="true" /> : <FiSquare size={13} aria-hidden="true" />}
                <span>{actionLabel}</span>
              </>
            )}
          </button>
        </div>

        <div className={styles.cameraStreamFooter} aria-live="polite">
          {error ? (
            <span className={`${styles.cameraStreamFeedback} ${styles.cameraStreamFeedbackError}`}>
              <FiAlertCircle size={12} aria-hidden="true" />
              <span>{error}</span>
            </span>
          ) : notice ? (
            <span className={`${styles.cameraStreamFeedback} ${styles.cameraStreamFeedbackOk}`}>
              <FiCheckCircle size={12} aria-hidden="true" />
              <span>{notice}</span>
            </span>
          ) : (
            <span className={`${styles.cameraStreamFeedback} ${styles.cameraStreamFeedbackMuted}`}>Start or stop the live camera stream.</span>
          )}
        </div>
      </div>
    </section>
  );
}