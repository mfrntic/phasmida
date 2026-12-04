'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { FiClock, FiEdit2, FiGlobe, FiPause, FiPlay, FiSun, FiTrash2, FiUser } from 'react-icons/fi';
import {
  buildDayGradient,
  displayColor,
  litMinutes,
  minuteToHhMm,
  nowMinuteInTimezone,
  stateAtMinute,
} from './scenePreview';
import styles from '../../../portal.module.css';

const PLAY_DURATION_MS = 8000;
const HOUR_TICKS = [0, 6, 12, 18, 24];

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatDuration(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export default function SceneCard({ scene, onDelete }) {
  const points = useMemo(() => (Array.isArray(scene.preview) ? scene.preview : []), [scene.preview]);
  const hasPreview = points.length > 0;
  const gradient = useMemo(() => buildDayGradient(points), [points]);
  const dailyLit = useMemo(() => litMinutes(points), [points]);

  const [nowMinute, setNowMinute] = useState(() => nowMinuteInTimezone(scene.timezone));
  const [hoverMinute, setHoverMinute] = useState(null);
  const [playMinute, setPlayMinute] = useState(null);
  const rafRef = useRef(null);

  useEffect(() => {
    const id = setInterval(() => setNowMinute(nowMinuteInTimezone(scene.timezone)), 30000);
    return () => clearInterval(id);
  }, [scene.timezone]);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  function togglePlay() {
    if (playMinute != null) {
      cancelAnimationFrame(rafRef.current);
      setPlayMinute(null);
      return;
    }
    const startedAt = performance.now();
    const step = (time) => {
      const progress = (time - startedAt) / PLAY_DURATION_MS;
      if (progress >= 1) {
        setPlayMinute(null);
        return;
      }
      setPlayMinute(Math.floor(progress * 1440));
      rafRef.current = requestAnimationFrame(step);
    };
    setPlayMinute(0);
    rafRef.current = requestAnimationFrame(step);
  }

  function onStripMove(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    setHoverMinute(Math.min(1439, Math.round(ratio * 1440)));
  }

  const focusMinute = playMinute ?? hoverMinute ?? nowMinute;
  const focusState = hasPreview ? stateAtMinute(points, focusMinute) : null;
  const lampColor = displayColor(focusState);
  const isOff = !focusState || focusState.brightness <= 0;
  const focusLabel = playMinute != null ? 'Playing' : hoverMinute != null ? 'At' : 'Now';
  const isGlobal = scene.scope === 'global';
  const isActive = scene.status === 'active';

  return (
    <article className={styles.sceneCard}>
      <div className={styles.scenePreview}>
        <div
          className={styles.sceneStrip}
          style={{ background: gradient || undefined }}
          onMouseMove={hasPreview ? onStripMove : undefined}
          onMouseLeave={() => setHoverMinute(null)}
          role="img"
          aria-label={hasPreview ? `24 hour colour preview of ${scene.name}` : 'No compiled version to preview'}
        >
          {!hasPreview ? <span className={styles.sceneStripEmpty}>No version yet</span> : null}
          {hasPreview ? (
            <span
              className={`${styles.sceneStripMarker} ${playMinute != null || hoverMinute != null ? styles.sceneStripMarkerFocus : ''}`}
              style={{ left: `${(focusMinute / 1440) * 100}%` }}
              aria-hidden="true"
            />
          ) : null}
        </div>
        <div className={styles.sceneStripTicks} aria-hidden="true">
          {HOUR_TICKS.map((h) => (
            <span key={h} style={{ left: `${(h / 24) * 100}%` }}>{String(h).padStart(2, '0')}</span>
          ))}
        </div>
      </div>

      <div className={styles.sceneCardBody}>
        <div className={styles.sceneCardHead}>
          <span
            className={`${styles.sceneLamp} ${isOff ? styles.sceneLampOff : ''}`}
            style={{ '--lamp': lampColor }}
            aria-hidden="true"
          />
          <div className={styles.sceneCardTitleWrap}>
            <Link href={`/portal/admin/scenes/${scene.id}`} className={styles.sceneCardTitle}>
              {scene.name || 'Unnamed scene'}
            </Link>
            <p className={styles.sceneCardNow}>
              {hasPreview ? (
                <>
                  {focusLabel} {minuteToHhMm(focusMinute)} ·{' '}
                  {isOff ? 'off' : <>{focusState.color} · {focusState.brightness}%</>}
                </>
              ) : 'Add a YAML version to see the preview'}
            </p>
          </div>
          {hasPreview ? (
            <button
              type="button"
              className={styles.sceneIconBtn}
              onClick={togglePlay}
              aria-label={playMinute != null ? 'Stop day preview' : 'Play day preview'}
              title={playMinute != null ? 'Stop' : 'Play 24h preview'}
            >
              {playMinute != null ? <FiPause aria-hidden="true" /> : <FiPlay aria-hidden="true" />}
            </button>
          ) : null}
        </div>

        {scene.description ? <p className={styles.sceneCardDesc}>{scene.description}</p> : null}

        <div className={styles.sceneCardMeta}>
          <span className={`${styles.sceneChip} ${isActive ? styles.sceneChipActive : ''}`}>
            {scene.status || 'draft'}
          </span>
          <span className={styles.sceneChip}>
            {isGlobal ? <FiGlobe aria-hidden="true" /> : <FiUser aria-hidden="true" />} {scene.scope || '—'}
          </span>
          <span className={styles.sceneChip}>
            {scene.activeVersion ? `v${scene.activeVersion}` : scene.previewVersion ? `draft v${scene.previewVersion}` : 'no version'}
          </span>
          {hasPreview ? (
            <span className={styles.sceneChip} title="Time per day with the light on">
              <FiSun aria-hidden="true" /> {formatDuration(dailyLit)}
            </span>
          ) : null}
          <span className={styles.sceneChip} title="Scene timezone">
            <FiClock aria-hidden="true" /> {scene.timezone || 'UTC'}
          </span>
        </div>

        <footer className={styles.sceneCardFoot}>
          <span className={styles.sceneCardUpdated}>Updated {formatDate(scene.updatedAt || scene.createdAt)}</span>
          <div className={styles.sceneCardActions}>
            <button
              type="button"
              className={`${styles.sceneIconBtn} ${styles.sceneIconBtnDanger}`}
              onClick={() => onDelete?.(scene)}
              aria-label={`Delete ${scene.name || 'scene'}`}
              title="Delete scene"
            >
              <FiTrash2 aria-hidden="true" />
            </button>
            <Link href={`/portal/admin/scenes/${scene.id}`} className={styles.sceneOpenBtn}>
              <FiEdit2 aria-hidden="true" /> Open
            </Link>
          </div>
        </footer>
      </div>
    </article>
  );
}
