'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FiCheckCircle,
  FiAlertCircle,
  FiSliders,
  FiRotateCw,
  FiZap,
  FiActivity,
  FiWifi,
  FiChevronDown,
  FiChevronUp,
  FiEdit3
} from 'react-icons/fi';
import styles from './CameraQualityPanel.module.css';
import SectionHeaderRow from '../../../components/SectionHeaderRow';
import Spinner from '../../../components/Spinner';

const FRAME_SIZE_OPTIONS = [
  { value: 5, label: 'QVGA', dims: '320×240' },
  { value: 8, label: 'VGA', dims: '640×480' },
  { value: 9, label: 'SVGA', dims: '800×600' },
  { value: 10, label: 'XGA', dims: '1024×768' },
  { value: 12, label: 'SXGA', dims: '1280×1024' },
  { value: 13, label: 'UXGA', dims: '1600×1200' }
];

const QUALITY_PRESETS = [
  {
    key: 'high',
    label: 'High Quality',
    icon: FiZap,
    description: 'Best image, more bandwidth',
    jpegQuality: 8,
    frameSize: 12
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

const FRAME_DELAY_PRESETS = [
  { value: 0, label: 'Max FPS' },
  { value: 200, label: '~5 FPS' },
  { value: 500, label: '~2 FPS' },
  { value: 1000, label: '~1 FPS' }
];

const FRAME_DELAY_MIN_BY_SIZE = {
  12: 500,
  13: 700
};

const ADVANCED_DEFAULTS = {
  sharpness: 2,
  denoise: 0,
  lenc: 1,
  rawGma: 1,
  aec2: 1,
  wpc: 1,
  bpc: 1,
  gainCeiling: 3
};

const DEFAULT_QUALITY = {
  jpegQuality: 8,
  frameSize: 12,
  frameDelay: 0,
  ...ADVANCED_DEFAULTS
};

const ACK_POLL_INTERVAL_MS = 600;
const ACK_TIMEOUT_MS = 12000;

const FLAG_OPTIONS = [
  { key: 'lenc', label: 'Lens Correction' },
  { key: 'rawGma', label: 'Raw Gamma' },
  { key: 'aec2', label: 'AEC2' },
  { key: 'wpc', label: 'White Pixel Corr.' },
  { key: 'bpc', label: 'Black Pixel Corr.' }
];

function clampQuality(value) {
  if (!Number.isFinite(value)) return DEFAULT_QUALITY.jpegQuality;
  return Math.max(0, Math.min(63, Math.round(value)));
}

function clampSharpness(value) {
  if (!Number.isFinite(value)) return DEFAULT_QUALITY.sharpness;
  return Math.max(-2, Math.min(2, Math.round(value)));
}

function clampDenoise(value) {
  if (!Number.isFinite(value)) return DEFAULT_QUALITY.denoise;
  return Math.max(0, Math.min(8, Math.round(value)));
}

function clampGainCeiling(value) {
  if (!Number.isFinite(value)) return DEFAULT_QUALITY.gainCeiling;
  return Math.max(0, Math.min(6, Math.round(value)));
}

function clampFrameDelay(value) {
  if (!Number.isFinite(value)) return DEFAULT_QUALITY.frameDelay;
  return Math.max(0, Math.min(2000, Math.round(value)));
}

function normalizeFlag(value, fallback) {
  if (value === 0 || value === 1) return value;
  return fallback;
}

function normalizeFrameSize(value) {
  const numeric = Number(value);
  return FRAME_SIZE_OPTIONS.some((opt) => opt.value === numeric)
    ? numeric
    : DEFAULT_QUALITY.frameSize;
}

function normalizeQualityPayload(raw, fallback = DEFAULT_QUALITY) {
  const source = raw && typeof raw === 'object' ? raw : {};
  return {
    jpegQuality: clampQuality(source.jpegQuality ?? fallback.jpegQuality),
    frameSize: normalizeFrameSize(source.frameSize ?? fallback.frameSize),
    frameDelay: clampFrameDelay(source.frameDelay ?? fallback.frameDelay),
    sharpness: clampSharpness(source.sharpness ?? fallback.sharpness),
    denoise: clampDenoise(source.denoise ?? fallback.denoise),
    lenc: normalizeFlag(source.lenc, fallback.lenc),
    rawGma: normalizeFlag(source.rawGma, fallback.rawGma),
    aec2: normalizeFlag(source.aec2, fallback.aec2),
    wpc: normalizeFlag(source.wpc, fallback.wpc),
    bpc: normalizeFlag(source.bpc, fallback.bpc),
    gainCeiling: clampGainCeiling(source.gainCeiling ?? fallback.gainCeiling)
  };
}

function areQualityEqual(a, b) {
  if (!a || !b) return false;
  return a.jpegQuality === b.jpegQuality
    && a.frameSize === b.frameSize
    && a.frameDelay === b.frameDelay
    && a.sharpness === b.sharpness
    && a.denoise === b.denoise
    && a.lenc === b.lenc
    && a.rawGma === b.rawGma
    && a.aec2 === b.aec2
    && a.wpc === b.wpc
    && a.bpc === b.bpc
    && a.gainCeiling === b.gainCeiling;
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

function formatQualitySummary(quality) {
  if (!quality) return '';
  return `Q${quality.jpegQuality} · ${formatFrameSize(quality.frameSize)} · FD${quality.frameDelay}ms · S${quality.sharpness} · D${quality.denoise} · G${quality.gainCeiling}`;
}

function normalizeOrientation(rawOrientation) {
  const source = rawOrientation && typeof rawOrientation === 'object' ? rawOrientation : {};
  if (source.rotation === 0 || source.rotation === 180) return source.rotation;
  return source.vflip === 1 && source.hmirror === 1 ? 180 : 0;
}

function formatRotation(rotation) {
  return rotation === 180 ? '180°' : '0°';
}

function getRecommendedFrameDelay(frameSize) {
  return FRAME_DELAY_MIN_BY_SIZE[frameSize] ?? 0;
}

function applyHighResStabilityGuard(quality) {
  const recommendedDelay = getRecommendedFrameDelay(quality.frameSize);
  return {
    ...quality,
    frameDelay: recommendedDelay > 0 ? Math.max(quality.frameDelay, recommendedDelay) : quality.frameDelay
  };
}

export default function CameraQualityPanel({
  deviceId,
  orientation,
  authedFetch,
  coreApiBaseUrl,
  isOnline = true,
  onApplied
}) {
  const [hydrating, setHydrating] = useState(true);
  const [draftQuality, setDraftQuality] = useState(DEFAULT_QUALITY);
  const [appliedQuality, setAppliedQuality] = useState(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [offlineGraceActive, setOfflineGraceActive] = useState(false);
  const [draftRotation, setDraftRotation] = useState(normalizeOrientation(orientation));
  const [appliedRotation, setAppliedRotation] = useState(normalizeOrientation(orientation));

  const pollTimerRef = useRef(null);
  const pollDeadlineRef = useRef(0);
  const offlineGraceTimerRef = useRef(null);
  const isEditModeRef = useRef(false);

  useEffect(() => {
    isEditModeRef.current = isEditMode;
  }, [isEditMode]);

  const clearPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const clearOfflineGraceTimer = useCallback(() => {
    if (offlineGraceTimerRef.current) {
      clearTimeout(offlineGraceTimerRef.current);
      offlineGraceTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => {
    clearPolling();
    clearOfflineGraceTimer();
  }, [clearOfflineGraceTimer, clearPolling]);

  const startOfflineGrace = useCallback(() => {
    setOfflineGraceActive(true);
    clearOfflineGraceTimer();
    offlineGraceTimerRef.current = setTimeout(() => {
      setOfflineGraceActive(false);
    }, 1500);
  }, [clearOfflineGraceTimer]);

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
        const quality = payload?.capabilities?.camera?.quality || payload?.camera?.quality;
        const nextOrientation = payload?.capabilities?.camera?.orientation || payload?.camera?.orientation || orientation;
        if (!cancelled && !isEditModeRef.current && quality && Number.isFinite(quality.jpegQuality) && quality.frameSize != null) {
          const normalized = normalizeQualityPayload(quality);
          setDraftQuality(normalized);
          setAppliedQuality(normalized);
        }
        if (!cancelled && !isEditModeRef.current) {
          const normalizedRotation = normalizeOrientation(nextOrientation);
          setDraftRotation(normalizedRotation);
          setAppliedRotation(normalizedRotation);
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
  }, [authedFetch, coreApiBaseUrl, deviceId, orientation]);

  const activePresetKey = useMemo(
    () => matchPresetKey(draftQuality.jpegQuality, draftQuality.frameSize),
    [draftQuality.frameSize, draftQuality.jpegQuality]
  );

  const isQualityDirty = !appliedQuality
    || !areQualityEqual(appliedQuality, draftQuality);

  const handlePresetClick = (preset) => {
    if (pending) return;
    setDraftQuality((prev) => applyHighResStabilityGuard({
      ...prev,
      jpegQuality: preset.jpegQuality,
      frameSize: preset.frameSize
    }));
    setError('');
    if (preset.frameSize === 12 || preset.frameSize === 13) {
      setNotice(`Auto-tuned for stability: minimum ${getRecommendedFrameDelay(preset.frameSize)}ms delay for ${formatFrameSize(preset.frameSize)}.`);
    } else {
      setNotice('');
    }
  };

  const handleSliderChange = (event) => {
    const nextValue = clampQuality(Number(event.target.value));
    setDraftQuality((prev) => ({ ...prev, jpegQuality: nextValue }));
    setError('');
    setNotice('');
  };

  const handleFrameSizeClick = (value) => {
    if (pending) return;
    const nextValue = normalizeFrameSize(value);
    setDraftQuality((prev) => applyHighResStabilityGuard({ ...prev, frameSize: nextValue }));
    setError('');
    const recommendedDelay = getRecommendedFrameDelay(nextValue);
    if (recommendedDelay > 0) {
      setNotice(`Auto-tuned for stability: minimum ${recommendedDelay}ms delay for ${formatFrameSize(nextValue)}.`);
    } else {
      setNotice('');
    }
  };

  const handleAdvancedRangeChange = (key, nextValue) => {
    setDraftQuality((prev) => ({ ...prev, [key]: nextValue }));
    setError('');
    setNotice('');
  };

  const handleFrameDelayPresetClick = (value) => {
    const nextValue = clampFrameDelay(value);
    setDraftQuality((prev) => ({ ...prev, frameDelay: nextValue }));
    setError('');
    setNotice('');
  };

  const handleFlagToggle = (key) => {
    setDraftQuality((prev) => ({
      ...prev,
      [key]: prev[key] === 1 ? 0 : 1
    }));
    setError('');
    setNotice('');
  };

  const handleEditToggle = useCallback(() => {
    if (pending) return;

    setIsEditMode((prev) => {
      const next = !prev;
      if (!next) {
        if (appliedQuality) {
          setDraftQuality(appliedQuality);
        }
        setDraftRotation(appliedRotation);
        setError('');
        setNotice('');
      }
      return next;
    });
  }, [appliedQuality, appliedRotation, pending]);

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
          if (isEditModeRef.current) {
            return;
          }
          const hasResult = result?.result && typeof result.result === 'object';
          const applied = hasResult
            ? normalizeQualityPayload(result.result, requestedParams)
            : requestedParams;

          setAppliedQuality(applied);
          setDraftQuality(applied);
          if (!areQualityEqual(applied, requestedParams)) {
            setNotice(`Applied with fallback: ${formatQualitySummary(applied)}`);
          } else {
            setNotice(`Camera updated: ${formatQualitySummary(applied)}`);
          }
          if (typeof onApplied === 'function') {
            onApplied({ requested: requestedParams, applied, ack: result });
          }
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
  }, [clearPolling, onApplied, pollAckStatus]);

  const handleApply = useCallback(async () => {
    if (pending || !deviceId || !coreApiBaseUrl || typeof authedFetch !== 'function') return;

    setIsEditMode(false);
    startOfflineGrace();
    setPending(true);
    setError('');
    setNotice('');

    const normalizedDraft = normalizeQualityPayload(draftQuality, DEFAULT_QUALITY);
    const requestedParams = applyHighResStabilityGuard(normalizedDraft);
    if (!areQualityEqual(requestedParams, normalizedDraft)) {
      setDraftQuality(requestedParams);
      setNotice(`Stability guard adjusted values before apply: ${requestedParams.frameDelay}ms delay.`);
    }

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
  }, [authedFetch, coreApiBaseUrl, deviceId, draftQuality, pending, scheduleAckPoll, startOfflineGrace]);

  const handleOrientationToggle = useCallback(async () => {
    if (pending || !deviceId || !coreApiBaseUrl || typeof authedFetch !== 'function' || !isOnline) return;

    const requestedRotation = draftRotation === 180 ? 0 : 180;
    startOfflineGrace();
    setPending(true);
    setError('');
    setNotice('');

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/commands/set-camera-orientation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rotation: requestedRotation })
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
        setError('Orientation command dispatched but no command id returned');
        return;
      }

      pollDeadlineRef.current = Date.now() + ACK_TIMEOUT_MS;
      let ackResult = null;
      while (Date.now() < pollDeadlineRef.current) {
        ackResult = await pollAckStatus(cmdId);
        const ackStatus = ackResult?.status;
        if (ackStatus && ackStatus !== 'sent') break;
        await new Promise((resolve) => {
          pollTimerRef.current = setTimeout(resolve, ACK_POLL_INTERVAL_MS);
        });
      }
      clearPolling();

      const ackStatus = ackResult?.status;
      if (!ackStatus || ackStatus === 'sent') {
        setError('Timed out waiting for camera acknowledgement');
        setPending(false);
        return;
      }

      if (ackStatus === 'ok' || ackStatus === 'success') {
        const applied = ackResult?.result?.rotation === 0 || ackResult?.result?.rotation === 180
          ? ackResult.result.rotation
          : requestedRotation;
        setDraftRotation(applied);
        setAppliedRotation(applied);
        setNotice(`Camera orientation updated to ${formatRotation(applied)}.`);
        setError('');
        if (typeof onApplied === 'function') {
          onApplied({ requested: { rotation: requestedRotation }, applied: { rotation: applied }, ack: ackResult });
        }
      } else {
        setError(ackResult?.error?.message || `Camera did not acknowledge (status: ${ackStatus})`);
      }
    } catch (err) {
      setError(err?.message || 'Failed to dispatch orientation command');
    } finally {
      setPending(false);
    }
  }, [authedFetch, clearPolling, coreApiBaseUrl, deviceId, draftRotation, isOnline, onApplied, pending, pollAckStatus, startOfflineGrace]);

  const canInteract = isOnline && !hydrating;
  const canEdit = canInteract && isEditMode;
  const effectiveOnline = isOnline || pending || offlineGraceActive;

  return (
    <section className={styles.cameraQualitySection}>
      <SectionHeaderRow
        title="Camera Quality"
        rightContent={(
          <span className={styles.cameraQualityHeaderHint}>
            <FiSliders size={12} aria-hidden="true" />
            <span>{effectiveOnline ? 'Live tuning' : 'Camera offline'}</span>
          </span>
        )}
      />

      <div className={styles.cameraQualityBody}>
        {!effectiveOnline ? (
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
                disabled={!canEdit || pending}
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
              {draftQuality.jpegQuality}
              <span className={styles.cameraQualityValueHint}>
                {draftQuality.jpegQuality <= 10 ? 'best' : draftQuality.jpegQuality <= 20 ? 'good' : 'compressed'}
              </span>
            </span>
          </div>
          <input
            id="camera-jpeg-quality"
            type="range"
            min={0}
            max={63}
            step={1}
            value={draftQuality.jpegQuality}
            onChange={handleSliderChange}
            disabled={!canEdit || pending}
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
            <span className={styles.cameraQualityValue}>{formatFrameSize(draftQuality.frameSize)}</span>
          </div>
          <div className={styles.cameraQualityFrameOptions} role="group" aria-label="Frame size">
            {FRAME_SIZE_OPTIONS.map((option) => {
              const isActive = option.value === draftQuality.frameSize;
              return (
                <button
                  key={option.value}
                  type="button"
                  className={`${styles.cameraQualityFrameOption} ${isActive ? styles.cameraQualityFrameOptionActive : ''}`}
                  onClick={() => handleFrameSizeClick(option.value)}
                  disabled={!canEdit || pending}
                  aria-pressed={isActive}
                >
                  <span className={styles.cameraQualityFrameOptionLabel}>{option.label}</span>
                  <span className={styles.cameraQualityFrameOptionDims}>{option.dims}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className={styles.cameraQualityControlGroup}>
          <button
            type="button"
            className={styles.cameraQualityAdvancedToggle}
            onClick={() => setShowAdvanced((prev) => !prev)}
            disabled={!canEdit || pending}
            aria-expanded={showAdvanced}
          >
            <span className={styles.cameraQualityLabel}>Advanced tuning</span>
            <span className={styles.cameraQualityAdvancedToggleState}>
              {showAdvanced ? 'Hide' : 'Show'}
              {showAdvanced ? <FiChevronUp size={12} aria-hidden="true" /> : <FiChevronDown size={12} aria-hidden="true" />}
            </span>
          </button>

          {showAdvanced ? (
            <div className={styles.cameraQualityAdvancedBody}>
              <div className={styles.cameraQualityControlGroup}>
                <div className={styles.cameraQualityControlHead}>
                  <span className={styles.cameraQualityLabel}>Frame Delay</span>
                  <span className={styles.cameraQualityValue}>{draftQuality.frameDelay}ms</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2000}
                  step={50}
                  value={draftQuality.frameDelay}
                  onChange={(event) => handleAdvancedRangeChange('frameDelay', clampFrameDelay(Number(event.target.value)))}
                  disabled={!canEdit || pending}
                  className={styles.cameraQualitySlider}
                  aria-label="Frame delay in milliseconds"
                />
                <div className={styles.cameraQualityScale} aria-hidden="true">
                  <span>0ms · max fps</span>
                  <span>2000ms · 0.5 fps</span>
                </div>
                <div className={styles.cameraQualityDelayPresetRow}>
                  {FRAME_DELAY_PRESETS.map((preset) => {
                    const isActive = draftQuality.frameDelay === preset.value;
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        className={`${styles.cameraQualityDelayPreset} ${isActive ? styles.cameraQualityDelayPresetActive : ''}`}
                        onClick={() => handleFrameDelayPresetClick(preset.value)}
                        disabled={!canEdit || pending}
                        aria-pressed={isActive}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={styles.cameraQualityAdvancedGrid}>
                <div className={styles.cameraQualityControlGroup}>
                  <div className={styles.cameraQualityControlHead}>
                    <span className={styles.cameraQualityLabel}>Sharpness</span>
                    <span className={styles.cameraQualityValue}>{draftQuality.sharpness}</span>
                  </div>
                  <input
                    type="range"
                    min={-2}
                    max={2}
                    step={1}
                    value={draftQuality.sharpness}
                    onChange={(event) => handleAdvancedRangeChange('sharpness', clampSharpness(Number(event.target.value)))}
                    disabled={!canEdit || pending}
                    className={styles.cameraQualitySlider}
                    aria-label="Sharpness"
                  />
                </div>

                <div className={styles.cameraQualityControlGroup}>
                  <div className={styles.cameraQualityControlHead}>
                    <span className={styles.cameraQualityLabel}>Denoise</span>
                    <span className={styles.cameraQualityValue}>{draftQuality.denoise}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={8}
                    step={1}
                    value={draftQuality.denoise}
                    onChange={(event) => handleAdvancedRangeChange('denoise', clampDenoise(Number(event.target.value)))}
                    disabled={!canEdit || pending}
                    className={styles.cameraQualitySlider}
                    aria-label="Denoise"
                  />
                </div>

                <div className={styles.cameraQualityControlGroup}>
                  <div className={styles.cameraQualityControlHead}>
                    <span className={styles.cameraQualityLabel}>Gain Ceiling</span>
                    <span className={styles.cameraQualityValue}>{draftQuality.gainCeiling}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={6}
                    step={1}
                    value={draftQuality.gainCeiling}
                    onChange={(event) => handleAdvancedRangeChange('gainCeiling', clampGainCeiling(Number(event.target.value)))}
                    disabled={!canEdit || pending}
                    className={styles.cameraQualitySlider}
                    aria-label="Gain ceiling"
                  />
                </div>
              </div>

              <div className={styles.cameraQualityFlagGrid}>
                <button
                  type="button"
                  className={`${styles.cameraQualityFlagButton} ${draftRotation === 180 ? styles.cameraQualityFlagButtonOn : ''}`}
                  onClick={() => { void handleOrientationToggle(); }}
                  disabled={!canEdit || pending}
                  role="switch"
                  aria-checked={draftRotation === 180}
                >
                  <span className={styles.cameraQualityFlagLabelWrap}>
                    <span>
                      <FiRotateCw size={12} aria-hidden="true" />
                      {' '}Camera Orientation
                    </span>
                    <span className={styles.cameraQualityFlagState}>{formatRotation(draftRotation)}</span>
                  </span>
                  <span className={`${styles.cameraQualitySwitch} ${draftRotation === 180 ? styles.cameraQualitySwitchOn : ''}`} aria-hidden="true">
                    <span className={styles.cameraQualitySwitchThumb} />
                  </span>
                </button>

                {FLAG_OPTIONS.map((flag) => {
                  const enabled = draftQuality[flag.key] === 1;
                  return (
                    <button
                      key={flag.key}
                      type="button"
                      className={`${styles.cameraQualityFlagButton} ${enabled ? styles.cameraQualityFlagButtonOn : ''}`}
                      onClick={() => handleFlagToggle(flag.key)}
                      disabled={!canEdit || pending}
                      role="switch"
                      aria-checked={enabled}
                    >
                      <span className={styles.cameraQualityFlagLabelWrap}>
                        <span>{flag.label}</span>
                        <span className={styles.cameraQualityFlagState}>{enabled ? 'On' : 'Off'}</span>
                      </span>
                      <span className={`${styles.cameraQualitySwitch} ${enabled ? styles.cameraQualitySwitchOn : ''}`} aria-hidden="true">
                        <span className={styles.cameraQualitySwitchThumb} />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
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
                Current: {formatQualitySummary(appliedQuality)} · Rot {formatRotation(appliedRotation)}
              </span>
            ) : hydrating ? (
              <span className={styles.cameraQualityStatusMuted}>Loading current settings…</span>
            ) : (
              <span className={styles.cameraQualityStatusMuted}>No settings applied yet</span>
            )}
          </div>

          <div className={styles.cameraQualityFooterActions}>
            <button
              type="button"
              className={`${styles.cameraQualityEditBtn} ${isEditMode ? styles.cameraQualityEditBtnActive : ''}`}
              onClick={handleEditToggle}
              disabled={!canInteract || pending}
              aria-pressed={isEditMode}
            >
              <FiEdit3 size={12} aria-hidden="true" />
              <span>{isEditMode ? 'Editing' : 'Edit'}</span>
            </button>

            <button
              type="button"
              className={styles.cameraQualityApplyBtn}
              onClick={() => { void handleApply(); }}
              disabled={!canEdit || pending || !isQualityDirty}
            >
              {pending ? (
                <>
                  <Spinner size={10} />
                  <span>Applying…</span>
                </>
              ) : (
                <span>{isQualityDirty ? 'Apply' : 'Applied'}</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
