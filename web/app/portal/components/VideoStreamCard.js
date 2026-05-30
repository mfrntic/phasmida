'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { FiMaximize2, FiVideoOff, FiCamera } from 'react-icons/fi';
import styles from '../portal.module.css';

async function parseJsonSafe(response) {
  try { return await response.json(); } catch { return null; }
}

function isDeviceRecentlySeen(lastSeenAt) {
  if (!lastSeenAt) return false;
  const timestamp = new Date(lastSeenAt).getTime();
  if (!Number.isFinite(timestamp)) return false;
  return Date.now() - timestamp < 5 * 60 * 1000;
}

const PREVIEW_IMAGE = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop offset="0%" stop-color="%230f1a12"/><stop offset="100%" stop-color="%231b2f22"/></linearGradient></defs><rect width="1280" height="720" fill="url(%23g)"/><circle cx="250" cy="180" r="220" fill="%2336a66a" fill-opacity="0.16"/><circle cx="1030" cy="560" r="260" fill="%234990d6" fill-opacity="0.16"/><text x="640" y="365" font-family="Arial,sans-serif" font-size="52" fill="%23d8f2dd" text-anchor="middle">Live Camera Preview</text></svg>';
const TOKEN_RETRY_BASE_MS = 2500;
const TOKEN_RETRY_MAX_MS = 30000;

export default function VideoStreamCard({ deviceId, terrarium, authedFetch, coreApiBaseUrl, previewMode = false, refreshSignal = 0 }) {
  const refreshTimerRef = useRef(null);
  const retryTimerRef = useRef(null);
  const retryDelayMsRef = useRef(TOKEN_RETRY_BASE_MS);
  const [cameraState, setCameraState] = useState('loading');
  const [cameraDevice, setCameraDevice] = useState(undefined);
  const [tokenData, setTokenData] = useState(null);
  const [tokenRetryTick, setTokenRetryTick] = useState(0);
  const activeCamera = useMemo(
    () => (previewMode ? { id: 'preview-camera', status: 'online', name: 'Preview Camera' } : cameraDevice),
    [cameraDevice, previewMode]
  );

  const clearTokenRefreshTimer = () => {
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }
  };

  const clearRetryTimer = () => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (previewMode) return undefined;

    let cancelled = false;

    const loadCameraDevice = async () => {
      if (!deviceId || !coreApiBaseUrl || typeof authedFetch !== 'function') {
        if (!cancelled) {
          setCameraState('missing-device');
          setCameraDevice(null);
          setTokenData(null);
        }
        return;
      }

      const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}`);
      if (!response.ok) {
        if (!cancelled) {
          setCameraState('error');
          setCameraDevice(null);
          setTokenData(null);
        }
        return;
      }

      const payload = await parseJsonSafe(response);
      const capabilityStatus = payload?.capabilities?.camera?.status;
      const derivedStatus = capabilityStatus === 'online' || capabilityStatus === 'offline' || capabilityStatus === 'unclaimed'
        ? capabilityStatus
        : (isDeviceRecentlySeen(payload?.last_seen_at) ? 'online' : 'offline');
      const camera = payload?.device_type === 'camera' && payload?.id
        ? {
            id: String(payload.id),
            name: payload?.label || 'Camera',
            status: derivedStatus
          }
        : null;
      if (!cancelled) {
        setCameraState(camera ? 'ready' : 'not-camera');
        setCameraDevice(camera);
        if (!camera || camera.status !== 'online') {
          setTokenData(null);
        }
      }
    };

    void loadCameraDevice();
    const interval = setInterval(() => {
      void loadCameraDevice();
    }, 10000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [authedFetch, coreApiBaseUrl, deviceId, previewMode]);

  useEffect(() => {
    if (previewMode) return;

    if (!activeCamera?.id || activeCamera?.status !== 'online' || !coreApiBaseUrl || typeof authedFetch !== 'function') {
      clearTokenRefreshTimer();
      clearRetryTimer();
      return;
    }

    let cancelled = false;
    clearRetryTimer();

    const requestStreamToken = async () => {
      const response = await authedFetch(`${coreApiBaseUrl}/cameras/${activeCamera.id}/stream-token`, {
        method: 'POST'
      });

      if (!response.ok) {
        if (!cancelled) {
          setTokenData(null);
          retryDelayMsRef.current = Math.min(retryDelayMsRef.current * 2, TOKEN_RETRY_MAX_MS);
          retryTimerRef.current = setTimeout(() => {
            setTokenRetryTick((value) => value + 1);
          }, retryDelayMsRef.current);
        }
        return;
      }

      const payload = await parseJsonSafe(response);
      if (!payload?.token || !payload?.expiresAt) {
        if (!cancelled) {
          setTokenData(null);
          retryDelayMsRef.current = Math.min(retryDelayMsRef.current * 2, TOKEN_RETRY_MAX_MS);
          retryTimerRef.current = setTimeout(() => {
            setTokenRetryTick((value) => value + 1);
          }, retryDelayMsRef.current);
        }
        return;
      }

      if (!cancelled) {
        setTokenData(payload);
        retryDelayMsRef.current = TOKEN_RETRY_BASE_MS;
      }
    };

    void requestStreamToken();
    return () => {
      cancelled = true;
      clearRetryTimer();
    };
  }, [activeCamera?.id, activeCamera?.status, authedFetch, coreApiBaseUrl, previewMode, tokenRetryTick]);

  useEffect(() => {
    if (previewMode || !refreshSignal) return;
    const timeoutId = setTimeout(() => {
      retryDelayMsRef.current = TOKEN_RETRY_BASE_MS;
      setTokenRetryTick((value) => value + 1);
    }, 1200);
    return () => clearTimeout(timeoutId);
  }, [previewMode, refreshSignal]);

  useEffect(() => {
    if (previewMode) return;

    clearTokenRefreshTimer();

    if (!tokenData?.expiresAt || !activeCamera?.id) return undefined;

    const expiresAtMs = new Date(tokenData.expiresAt).getTime();
    if (!Number.isFinite(expiresAtMs)) return undefined;

    const refreshToken = async () => {
      const response = await authedFetch(`${coreApiBaseUrl}/cameras/${activeCamera.id}/stream-token`, {
        method: 'POST'
      });

      if (!response.ok) {
        setTokenData(null);
        return;
      }

      const payload = await parseJsonSafe(response);
      if (!payload?.token || !payload?.expiresAt) {
        setTokenData(null);
        return;
      }

      setTokenData(payload);
    };

    const refreshInMs = Math.max(2000, expiresAtMs - Date.now() - 60000);
    refreshTimerRef.current = setTimeout(() => {
      void refreshToken();
    }, refreshInMs);

    return () => clearTokenRefreshTimer();
  }, [activeCamera, authedFetch, coreApiBaseUrl, tokenData, previewMode]);

  useEffect(() => {
    return () => {
      clearTokenRefreshTimer();
      clearRetryTimer();
    };
  }, []);

  const streamUrl = previewMode
    ? PREVIEW_IMAGE
    : tokenData?.token && coreApiBaseUrl
    ? `${coreApiBaseUrl}/cameras/stream/${tokenData.token}`
    : null;

  const snapshotUrl = tokenData?.token && coreApiBaseUrl
    ? `${coreApiBaseUrl}/cameras/snapshot/${tokenData.token}`
    : null;

  const isLive = Boolean(streamUrl) && (previewMode || activeCamera?.status === 'online');

  const handleStreamError = async () => {
    setTokenData(null);
    setCameraDevice((prev) => (prev ? { ...prev, status: 'reconnecting' } : prev));
    retryDelayMsRef.current = TOKEN_RETRY_BASE_MS;
    setTokenRetryTick((value) => value + 1);
  };

  const handleSnapshot = async () => {
    if (previewMode || !snapshotUrl) return;

    try {
      const response = await fetch(snapshotUrl, { cache: 'no-store' });
      if (!response.ok) return;

      const blob = await response.blob();
      const href = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = href;
      anchor.download = `${terrarium?.label || 'biosystem'}-snapshot-${Date.now()}.jpg`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(href);
    } catch {
      // Keep UI stable if snapshot fails.
    }
  };

  const handleFullscreen = () => {
    if (!streamUrl) return;
    window.open(streamUrl, '_blank', 'noopener,noreferrer');
  };

  const offlinePrimaryMessage = activeCamera?.status === 'reconnecting'
    ? 'Reconnecting stream...'
    : cameraState === 'loading'
    ? 'Loading camera status...'
    : 'Stream offline';

  const offlineSecondaryMessage = cameraState === 'missing-device'
    ? 'No device is selected for this biosystem.'
    : cameraState === 'not-camera'
      ? 'Selected device is not a camera device.'
      : cameraState === 'error'
        ? 'Unable to load camera status right now.'
        : activeCamera?.status === 'reconnecting'
          ? 'Applying camera changes and reconnecting stream.'
          : 'Reconnect device to resume the live feed.';

  return (
    <section className={styles.videoCard} aria-label="Live camera stream">
      <div className={styles.videoFrame}>
        {isLive ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- MJPEG stream requires native img element */}
            <img
              className={styles.videoImage}
              src={streamUrl}
              alt={`Live stream for ${terrarium?.label || 'biosystem'}`}
              onError={handleStreamError}
            />
            <div className={styles.videoBadge}>
              <span className={styles.liveDot} aria-hidden="true" />
              Live stream
            </div>
          </>
        ) : (
          <div className={styles.videoOffline} role="status">
            <FiVideoOff aria-hidden="true" />
            <p>{offlinePrimaryMessage}</p>
            <p className={styles.videoOfflineSub}>{offlineSecondaryMessage}</p>
          </div>
        )}
        <div className={styles.videoControls}>
          <button type="button" className={styles.videoControl} title="Snapshot" disabled={!isLive || previewMode} onClick={handleSnapshot} aria-label="Take snapshot">
            <FiCamera aria-hidden="true" />
          </button>
          <button type="button" className={styles.videoControl} title="Fullscreen" onClick={handleFullscreen} aria-label="Expand stream">
            <FiMaximize2 aria-hidden="true" />
          </button>
        </div>
      </div>
      <footer className={styles.videoFoot}>
        <div>
          <p className={styles.videoTitle}>{terrarium?.label}</p>
          <p className={styles.videoSub}>{terrarium?.species}</p>
        </div>
      </footer>
    </section>
  );
}
