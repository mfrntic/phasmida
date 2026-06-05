'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FiAlertCircle, FiCheckCircle, FiRotateCw } from 'react-icons/fi';
import SectionHeaderRow from '../../../components/SectionHeaderRow';
import styles from './CameraQualityPanel.module.css';

const ACK_POLL_INTERVAL_MS = 600;
const ACK_TIMEOUT_MS = 12000;

function normalizeOrientation(rawOrientation) {
  const source = rawOrientation && typeof rawOrientation === 'object' ? rawOrientation : {};
  const rotation = source.rotation === 0 || source.rotation === 180
    ? source.rotation
    : (source.vflip === 1 && source.hmirror === 1 ? 180 : 180);

  return {
    rotation,
    vflip: source.vflip === 0 ? 0 : 1,
    hmirror: source.hmirror === 0 ? 0 : 1,
    appliedAt: source.appliedAt ?? null
  };
}

function isAckTerminalStatus(status) {
  return Boolean(status) && status !== 'sent';
}

function isAckSuccess(status) {
  return !status || status === 'ok' || status === 'success';
}

function formatRotation(rotation) {
  return rotation === 0 ? '0°' : '180°';
}

export default function CameraOrientationPanel({
  deviceId,
  orientation,
  authedFetch,
  coreApiBaseUrl,
  isCameraOnline,
  onApplied
}) {
  const initialOrientation = normalizeOrientation(orientation);
  const [draftRotation, setDraftRotation] = useState(initialOrientation.rotation);
  const [appliedOrientation, setAppliedOrientation] = useState(initialOrientation);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const pollTimerRef = useRef(null);
  const pollDeadlineRef = useRef(0);

  const canInteract = Boolean(deviceId) && Boolean(coreApiBaseUrl) && typeof authedFetch === 'function' && !pending;
  const isDirty = draftRotation !== appliedOrientation.rotation;

  const clearPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearPolling(), [clearPolling]);

  useEffect(() => {
    const nextOrientation = normalizeOrientation(orientation);
    if (pending) return;
    const timeoutId = setTimeout(() => {
      setAppliedOrientation(nextOrientation);
      setDraftRotation(nextOrientation.rotation);
    }, 0);

    return () => {
      clearTimeout(timeoutId);
    };
  }, [orientation, pending]);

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

  const scheduleAckPoll = useCallback((cmdId, requestedRotation) => {
    clearPolling();
    pollDeadlineRef.current = Date.now() + ACK_TIMEOUT_MS;

    const tick = async () => {
      const result = await pollAckStatus(cmdId);
      const ackStatus = result?.status;

      if (isAckTerminalStatus(ackStatus)) {
        clearPolling();
        setPending(false);

        if (isAckSuccess(ackStatus)) {
          const resultRotation = result?.result?.rotation === 0 || result?.result?.rotation === 180
            ? result.result.rotation
            : requestedRotation;
          const nextOrientation = {
            rotation: resultRotation,
            vflip: result?.result?.vflip === 0 ? 0 : 1,
            hmirror: result?.result?.hmirror === 0 ? 0 : 1,
            appliedAt: result?.result?.appliedAt ?? new Date().toISOString()
          };
          setAppliedOrientation(nextOrientation);
          setDraftRotation(nextOrientation.rotation);
          setError('');
          setNotice(`Camera orientation updated to ${formatRotation(nextOrientation.rotation)}.`);
          if (typeof onApplied === 'function') {
            onApplied({ requested: requestedRotation, applied: nextOrientation, ack: result });
          }
        } else {
          setNotice('');
          setError(result?.error?.message || `Camera did not acknowledge (status: ${ackStatus}).`);
        }
        return;
      }

      if (Date.now() >= pollDeadlineRef.current) {
        clearPolling();
        setPending(false);
        setNotice('');
        setError('Timed out waiting for camera acknowledgement.');
        return;
      }

      pollTimerRef.current = setTimeout(() => { void tick(); }, ACK_POLL_INTERVAL_MS);
    };

    pollTimerRef.current = setTimeout(() => { void tick(); }, ACK_POLL_INTERVAL_MS);
  }, [clearPolling, onApplied, pollAckStatus]);

  const handleApply = useCallback(async () => {
    if (!canInteract || !isDirty) return;

    setPending(true);
    setError('');
    setNotice('');

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/commands/set-camera-orientation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rotation: draftRotation })
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        const message = payload?.error?.message || payload?.message || `Request failed (${response.status})`;
        setPending(false);
        setError(message);
        return;
      }

      const payload = await response.json().catch(() => null);
      const cmdId = payload?.cmdId;
      if (!cmdId) {
        setPending(false);
        setError('Command dispatched but no command id was returned.');
        return;
      }

      scheduleAckPoll(cmdId, draftRotation);
    } catch (err) {
      setPending(false);
      setError(err?.message || 'Failed to dispatch orientation command.');
    }
  }, [authedFetch, canInteract, coreApiBaseUrl, deviceId, draftRotation, isDirty, scheduleAckPoll]);

  return (
    <section className={styles.cameraQualitySection}>
      <SectionHeaderRow
        title="Camera Orientation"
        rightContent={<span className={styles.cameraQualityHeaderHint}><FiRotateCw size={12} aria-hidden="true" /><span>Rotation</span></span>}
      />

      <div className={styles.cameraQualityBody}>
        {!isCameraOnline ? (
          <p className={styles.cameraQualityError}>Camera is offline — orientation changes cannot be applied right now.</p>
        ) : null}

        <div className={styles.cameraOrientationOptions} role="group" aria-label="Camera orientation">
          {[0, 180].map((rotation) => {
            const isActive = draftRotation === rotation;
            return (
              <button
                key={rotation}
                type="button"
                className={`${styles.cameraQualityPreset} ${isActive ? styles.cameraQualityPresetActive : ''}`}
                onClick={() => {
                  if (!canInteract) return;
                  setDraftRotation(rotation);
                  setError('');
                  setNotice('');
                }}
                disabled={!canInteract}
                aria-pressed={isActive}
              >
                <span className={styles.cameraQualityPresetLabel}>{formatRotation(rotation)}</span>
                <span className={styles.cameraQualityPresetMeta}>
                  {rotation === 0 ? 'Sensor image as captured' : 'Rotate 180 degrees'}
                </span>
              </button>
            );
          })}
        </div>

        <div className={styles.cameraQualityFooter}>
          <div className={styles.cameraQualityStatus} aria-live="polite">
            {error ? (
              <span className={styles.cameraQualityStatusError}>
                <FiAlertCircle size={13} aria-hidden="true" />
                <span>{error}</span>
              </span>
            ) : notice ? (
              <span className={styles.cameraQualityStatusOk}>
                <FiCheckCircle size={13} aria-hidden="true" />
                <span>{notice}</span>
              </span>
            ) : appliedOrientation ? (
              <span className={styles.cameraQualityStatusMuted}>
                Current: {formatRotation(appliedOrientation.rotation)}
              </span>
            ) : (
              <span className={styles.cameraQualityStatusMuted}>No orientation applied yet</span>
            )}
          </div>

          <button
            type="button"
            className={styles.cameraQualityApplyBtn}
            onClick={() => { void handleApply(); }}
            disabled={!canInteract || !isDirty}
          >
            {pending ? 'Applying…' : <span>{isDirty ? 'Apply' : 'Applied'}</span>}
          </button>
        </div>
      </div>
    </section>
  );
}
