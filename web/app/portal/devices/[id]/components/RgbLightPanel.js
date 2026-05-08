'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FiInfo, FiX } from 'react-icons/fi';
import { MdOutlineLightbulb } from 'react-icons/md';
import Spinner from '../../../components/Spinner';
import styles from '../../../portal.module.css';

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

export default function RgbLightPanel({ deviceId, authedFetch, coreApiBaseUrl }) {
  const [scenes, setScenes] = useState([]);
  const [isScenesLoading, setIsScenesLoading] = useState(false);

  const [selectedSceneId, setSelectedSceneId] = useState('');
  const [isActive, setIsActive] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [actionError, setActionError] = useState('');
  const [showInfo, setShowInfo] = useState(false);
  const initialLoad = useRef(true);

  useEffect(() => {
    if (!coreApiBaseUrl) return;
    
    let isMounted = true;

    const fetchInitialState = async () => {
      try {
        const [scenesResponse, assignmentResponse] = await Promise.all([
          authedFetch(`${coreApiBaseUrl}/scenes?status=active`),
          authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/scene-assignment`),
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

        initialLoad.current = false;
      } catch {
        if (isMounted) {
          initialLoad.current = false;
        }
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

  return (
    <>
      <div className={styles.rgbBar}>
        <span className={styles.rgbBarIcon} aria-hidden="true">
          <MdOutlineLightbulb size={14} />
        </span>
        <span className={styles.rgbBarLabel}>RGB Light Units</span>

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

      {showInfo ? <RgbInfoModal onClose={() => setShowInfo(false)} /> : null}
    </>
  );
}

