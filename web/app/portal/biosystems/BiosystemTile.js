'use client';

import Link from 'next/link';
import { FiArrowRight, FiCpu, FiActivity } from 'react-icons/fi';
import { MdOutlineSensors } from 'react-icons/md';
import styles from '../portal.module.css';
import { BIOSYSTEM_TYPE_LABELS } from './constants';
import { relativeTime } from './utils';

function metricLabel(metric) {
  return (metric || '')
    .replace(/[_.-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function numericOrNull(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function scaledTarget(target) {
  const factor = numericOrNull(target?.unitFactor) ?? 1;
  const min = numericOrNull(target?.min);
  const max = numericOrNull(target?.max);
  const  result = {
    ...target,
    minScaled: min == null ? null : min * factor,
    maxScaled: max == null ? null : max * factor,
  }; 
  return result;
}

function formatTargetValue(value) {
  if (!Number.isFinite(value)) return '—';
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.00$/, '');
}

function hasTargetRange(target) {
  const min = numericOrNull(target?.minScaled);
  const max = numericOrNull(target?.maxScaled);
  return (min != null && min !== 0) || (max != null && max !== 0);
}

function normalizeProbeName(probeName) {
  return String(probeName || '').trim();
}

export default function BiosystemTile({ biosystem: bs }) {
  const online = bs._online;
  const heroImageUrl = String(bs.hero_image_url || '').trim();
  const targets = Array.isArray(bs.targets)
    ? bs.targets.map((target) => scaledTarget(target))
    : [];
  const probes = Array.isArray(bs._probes) ? bs._probes : [];
  const availableProbes = [...new Set(
    probes
      .map((p) => normalizeProbeName(p.probe))
      .filter(Boolean)
  )];
  const typeLabel = BIOSYSTEM_TYPE_LABELS[bs.biosystem_type] || bs.biosystem_type || '—';
  const isWide = targets.length > 2 || probes.length > 3;
  const tileCoverStyle = heroImageUrl
    ? { '--biosystem-cover-image': `url("${heroImageUrl}")` }
    : undefined;

  return (
    <Link
      href={`/portal/biosystems/${bs.id}`}
      className={`${styles.biosystemTile} ${online ? '' : styles.biosystemTileOffline} ${isWide ? styles.biosystemTileWide : ''}`}
    >
      {/* Cover */}
      <header
        className={`${styles.biosystemTileCover} ${heroImageUrl ? styles.biosystemTileCoverWithImage : ''}`}
        style={tileCoverStyle}
      >
        <span className={`${styles.statusPill} ${online ? styles.statusPillOnline : styles.statusPillOffline}`}>
          <span className={`${styles.statusDot} ${online ? styles.statusOnline : styles.statusOffline}`} />
          {online ? 'Online' : 'Offline'}
        </span>
        <div className={styles.biosystemTileCoverText}>
          {bs.species ? <p className={styles.biosystemTileSpecies}>{bs.species}</p> : null}
          <h3 className={styles.biosystemTileTitle}>{bs.label}</h3>
        </div>
      </header>

      {/* Tags */}
      <div className={styles.biosystemTileTags}>
        <span className={styles.biosystemTypeTag}>{typeLabel}</span>
        <span className={styles.deviceCountBadge}>
          <FiCpu aria-hidden="true" size={11} />
          {bs.device_count} {bs.device_count === 1 ? 'device' : 'devices'}
        </span>
        {probes.length > 0 ? (
          <span className={styles.deviceCountBadge}>
            <MdOutlineSensors aria-hidden="true" size={12} />
            {probes.length} {probes.length === 1 ? 'probe' : 'probes'}
          </span>
        ) : null}
      </div>

      {availableProbes.length > 0 ? (
        <div className={styles.biosystemTileAvailableProbeTypes}>
          <p className={styles.biosystemTileSectionTitle}>
            <MdOutlineSensors aria-hidden="true" size={13} /> Available Probes
          </p>
          <div className={styles.biosystemTileTags}>
            {availableProbes.map((probeName) => (
              <span
                key={`available-${probeName}`}
                className={`${styles.deviceTypeBadge} ${styles.deviceTypeBadgeDefault}`}
              >
                {probeName}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {/* Targets — hide section completely if none */}
      {targets.length > 0 ? (
        <div className={styles.biosystemTileTargets}>
          <p className={styles.biosystemTileSectionTitle}>
            <FiActivity aria-hidden="true" size={13} /> Available Measurements & Targets
          </p>
          <div className={styles.biosystemTileTargetGrid}>
            {targets.map((t, i) => (
              <div key={`${t.metric}-${i}`} className={styles.biosystemTileMetric}>
                <p className={styles.biosystemTileMetricLabel}>{metricLabel(t.metric)}</p>
                {hasTargetRange(t) ? (
                  <p className={styles.biosystemTileTargetRange}>
                    {formatTargetValue(t.minScaled)}–{formatTargetValue(t.maxScaled)}
                    <span className={styles.biosystemTileMetricUnit}>{t.unit}</span>
                  </p>
                ) : (
                  <p className={styles.biosystemTileTargetRange}>
                    <span className={styles.biosystemTileMetricUnit}>{t.unit || '—'}</span>
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Description */}
      {bs.description ? (
        <p className={styles.biosystemTileDesc}>{bs.description}</p>
      ) : null}

      {/* Footer */}
      <footer className={styles.biosystemTileFoot}>
        <span>Last activity {relativeTime(bs._activity_at || bs.updated_at)}</span>
        <span className={styles.tileOpen}>
          Open <FiArrowRight aria-hidden="true" />
        </span>
      </footer>
    </Link>
  );
}
