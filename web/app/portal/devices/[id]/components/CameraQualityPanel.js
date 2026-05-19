'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FiCheckCircle, FiAlertCircle, FiSliders, FiZap, FiActivity, FiWifi } from 'react-icons/fi';
import styles from './CameraQualityPanel.module.css';
import SectionHeaderRow from '../../../components/SectionHeaderRow';
import Spinner from '../../../components/Spinner';

const FRAME_SIZE_OPTIONS = [
  { value: 5, label: 'QVGA', dims: '320×240' },
  { value: 8, label: 'VGA', dims: '640×480' },
  { value: 9, label: 'SVGA', dims: '800×600' },
  { value: 10, label: 'XGA', dims: '1024×768' }
];

const QUALITY_PRESETS = [
  {
    key: 'high',
    label: 'High Quality',
    icon: FiZap,
    description: 'Best image, more bandwidth',
    jpegQuality: 8,
    frameSize: 10
  },
  {
    key: 'balanced',
    label: 'Balanced',
    icon: FiActivity,
    description: 'Good image, moderate bandwidth',
    jpegQuality: 12,
    frameSize: 9
  },
  {
    key: 'low',
    label: 'Low Bandwidth',
    icon: FiWifi,
    description: 'Save bandwidth, smaller frame',
    jpegQuality: 20,
    frameSize: 5
  }
];

const DEFAULT_QUALITY = { jpegQuality: 12, frameSize: 9 };
const ACK_POLL_INTERVAL_MS = 600;
const ACK_TIMEOUT_MS = 12000;

function clampQuality(value) {
  if (!Number.isFinite(value)) return DEFAULT_QUALITY.jpegQuality;
  return Math.max(0, Math.min(63, Math.round(value)));
}

function normalizeFrameSize(value) {
  const numeric = Number(value);
  return FRAME_SIZE_OPTIONS.some((opt) => opt.value === numeric)
    ? numeric
    : DEFAULT_QUALITY.frameSize;
}

function matchPresetKey(jpegQuality, frameSize) {
  const match = QUALITY_PRESETS.find(
    (preset) => preset.jpegQuality === jpegQuality && preset.frameSize === frameSize
  );
  return match?.key || null;
}

function formatFrameSize(frameSize) {
  return FRAME_SIZE_OPTIONS.find((opt) => opt.value === frameSize)?.label || `#${frameSize}`;
}

export default function CameraQualityPanel({
  deviceId,
  authedFetch,
  coreApiBaseUrl,
  isOnline = true
}) {
  const [hydrating, setHydrating] = useState(true);
  const [jpegQuality, setJpegQuality] = useState(DEFAULT_QUALITY.jpegQuality);
  const [frameSize, setFrameSize] = useState(DEFAULT_QUALITY.frameSize);
  const [appliedQuality, setAppliedQuality] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const pollTimerRef = useRef(null);
  const pollDeadlineRef = useRef(0);

  const clearPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearPolling(), [clearPolling]);

  // Hydrate current quality settings from device document
  useEffect(() => {
    let cancelled = false;
    const loadCurrent = async () => {
      if (!deviceId || !coreApiBaseUrl || typeof authedFetch !== 'function') {
        if (!cancelled) setHydrating(false);
        return;
      }
      try {
        const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}`);
        if (!response.ok) {
          if (!cancelled) setHydrating(false);
          return;
        }
        const payload = await response.json().catch(() => null);
        const quality = payload?.camera?.quality;
        if (!cancelled && quality && Number.isFinite(quality.jpegQuality) && quality.frameSize) {
          const jq = clampQuality(quality.jpegQuality);
          const fs = normalizeFrameSize(quality.frameSize);
          setJpegQuality(jq);
          setFrameSize(fs);
          setAppliedQuality({ jpegQuality: jq, frameSize: fs });
        }
      } catch {
        // ignore hydration errors
      } finally {
        if (!cancelled) setHydrating(false);
      }
    };
    void loadCurrent();
    return () => {
      cancelled = true;
    };
  }, [authedFetch, coreApiBaseUrl, deviceId]);

  const activePresetKey = useMemo(
    () => matchPresetKey(jpegQuality, frameSize),
    [jpegQuality, frameSize]
  );

  const isDirty = !appliedQuality
    || appliedQuality.jpegQuality !== jpegQuality
    || appliedQuality.frameSize !== frameSize;

  const handlePresetClick = (preset) => {
    if (pending) return;
    setJpegQuality(preset.jpegQuality);
    setFrameSize(preset.frameSize);
    setError('');
    setNotice('');
  };

  const handleSliderChange = (event) => {
    setJpegQuality(clampQuality(Number(event.target.value)));
    setError('');
    setNotice('');
  };

  const handleFrameSizeClick = (value) => {
    if (pending) return;
    setFrameSize(normalizeFrameSize(value));
    setError('');
    setNotice('');
  };

  const pollAckStatus = useCallback(async (cmdId) => {
    if (!cmdId || !deviceId || !coreApiBaseUrl || typeof authedFetch !== 'function') return null;
    try {
      const response = await authedFetch(
        `${coreApiBaseUrl}/devices/${deviceId}/commands/${cmdId}`
      );
      if (!response.ok) return null;
      return await response.json().catch(() => null);
    } catch {
      return null;
    }
  }, [authedFetch, coreApiBaseUrl, deviceId]);

  const scheduleAckPoll = useCallback((cmdId, requestedParams) => {
    clearPolling();
    pollDeadlineRef.current = Date.now() + ACK_TIMEOUT_MS;

    const tick = async () => {
      const result = await pollAckStatus(cmdId);
      const ackStatus = result?.status;

      if (ackStatus && ackStatus !== 'sent') {
        clearPolling();
        setPending(false);
        if (ackStatus === 'ok' || ackStatus === 'success') {
          setAppliedQuality(requestedParams);
          setNotice('Camera updated successfully');
          setError('');
        } else {
          setError(result?.error?.message || `Camera did not acknowledge (status: ${ackStatus})`);
          setNotice('');
        }
        return;
      }

      if (Date.now() >= pollDeadlineRef.current) {
        clearPolling();
        setPending(false);
        setError('Timed out waiting for camera acknowledgement');
        return;
      }

      pollTimerRef.current = setTimeout(() => { void tick(); }, ACK_POLL_INTERVAL_MS);
    };

    pollTimerRef.current = setTimeout(() => { void tick(); }, ACK_POLL_INTERVAL_MS);
  }, [clearPolling, pollAckStatus]);

  const handleApply = useCallback(async () => {
    if (pending || !deviceId || !coreApiBaseUrl || typeof authedFetch !== 'function') return;

    setPending(true);
    setError('');
    setNotice('');

    const requestedParams = { jpegQuality, frameSize };

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/commands/set-camera-quality`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestedParams)
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        const message = payload?.error?.message || payload?.message || `Request failed (${response.status})`;
        setError(message);
        setPending(false);
        return;
      }

      const payload = await response.json().catch(() => null);
      const cmdId = payload?.cmdId;
      if (!cmdId) {
        setPending(false);
        setError('Command dispatched but no command id returned');
        return;
      }

      scheduleAckPoll(cmdId, requestedParams);
    } catch (err) {
      setPending(false);
      setError(err?.message || 'Failed to dispatch command');
    }
  }, [authedFetch, coreApiBaseUrl, deviceId, frameSize, jpegQuality, pending, scheduleAckPoll]);

  const canInteract = isOnline && !hydrating;

  return (
    <section className={styles.cameraQualitySection}>
      <SectionHeaderRow
        title="Camera Quality"
        rightContent={(
          <span className={styles.cameraQualityHeaderHint}>
            <FiSliders size={12} aria-hidden="true" />
            <span>{isOnline ? 'Live tuning' : 'Camera offline'}</span>
          </span>
        )}
      />

      <div className={styles.cameraQualityBody}>
        {!isOnline ? (
          <p className={styles.cameraQualityError}>
            Camera is offline — quality changes cannot be applied right now.
          </p>
        ) : null}

        <div className={styles.cameraQualityPresets} role="group" aria-label="Quality presets">
          {QUALITY_PRESETS.map((preset) => {
            const Icon = preset.icon;
            const isActive = activePresetKey === preset.key;
            return (
              <button
                key={preset.key}
                type="button"
                className={`${styles.cameraQualityPreset} ${isActive ? styles.cameraQualityPresetActive : ''}`}
                onClick={() => handlePresetClick(preset)}
                disabled={!canInteract || pending}
                aria-pressed={isActive}
              >
                <Icon size={16} aria-hidden="true" />
                <span className={styles.cameraQualityPresetLabel}>{preset.label}</span>
                <span className={styles.cameraQualityPresetMeta}>
                  Q{preset.jpegQuality} · {formatFrameSize(preset.frameSize)}
                </span>
              </button>
            );
          })}
        </div>

        <div className={styles.cameraQualityControlGroup}>
          <div className={styles.cameraQualityControlHead}>
            <label htmlFor="camera-jpeg-quality" className={styles.cameraQualityLabel}>
              JPEG Quality
            </label>
            <span className={styles.cameraQualityValue}>
              {jpegQuality}
              <span className={styles.cameraQualityValueHint}>
                {jpegQuality <= 10 ? 'best' : jpegQuality <= 20 ? 'good' : 'compressed'}
              </span>
            </span>
          </div>
          <input
            id="camera-jpeg-quality"
            type="range"
            min={0}
            max={63}
            step={1}
            value={jpegQuality}
            onChange={handleSliderChange}
            disabled={!canInteract || pending}
            className={styles.cameraQualitySlider}
            aria-label="JPEG quality (0 best, 63 worst)"
          />
          <div className={styles.cameraQualityScale} aria-hidden="true">
            <span>0 · best</span>
            <span>63 · smallest</span>
          </div>
        </div>

        <div className={styles.cameraQualityControlGroup}>
          <div className={styles.cameraQualityControlHead}>
            <span className={styles.cameraQualityLabel}>Frame Size</span>
            <span className={styles.cameraQualityValue}>{formatFrameSize(frameSize)}</span>
          </div>
          <div className={styles.cameraQualityFrameOptions} role="group" aria-label="Frame size">
            {FRAME_SIZE_OPTIONS.map((option) => {
              const isActive = option.value === frameSize;
              return (
                <button
                  key={option.value}
                  type="button"
                  className={`${styles.cameraQualityFrameOption} ${isActive ? styles.cameraQualityFrameOptionActive : ''}`}
                  onClick={() => handleFrameSizeClick(option.value)}
                  disabled={!canInteract || pending}
                  aria-pressed={isActive}
                >
                  <span className={styles.cameraQualityFrameOptionLabel}>{option.label}</span>
                  <span className={styles.cameraQualityFrameOptionDims}>{option.dims}</span>
                </button>
              );
            })}
          </div>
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
            ) : appliedQuality ? (
              <span className={styles.cameraQualityStatusMuted}>
                Current: Q{appliedQuality.jpegQuality} · {formatFrameSize(appliedQuality.frameSize)}
              </span>
            ) : hydrating ? (
              <span className={styles.cameraQualityStatusMuted}>Loading current settings…</span>
            ) : (
              <span className={styles.cameraQualityStatusMuted}>No settings applied yet</span>
            )}
          </div>

          <button
            type="button"
            className={styles.cameraQualityApplyBtn}
            onClick={() => { void handleApply(); }}
            disabled={!canInteract || pending || !isDirty}
          >
            {pending ? (
              <>
                <Spinner size={10} />
                <span>Applying…</span>
              </>
            ) : (
              <span>{isDirty ? 'Apply' : 'Applied'}</span>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
