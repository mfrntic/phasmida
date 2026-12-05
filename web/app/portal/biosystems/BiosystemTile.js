'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FiArrowRight, FiCpu, FiActivity, FiGitBranch } from 'react-icons/fi';
import { MdOutlineSensors } from 'react-icons/md';
import styles from '../portal.module.css';
import { BIOSYSTEM_TYPE_LABELS } from './constants';
import { relativeTime } from './utils';
import { toMetricLabel } from '../utils/metrics';
import DerivedBiosystemsList from './DerivedBiosystemsList';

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

export default function BiosystemTile({ biosystem: bs, tileIndex = 0, gridDensity = '2', derivedChildren = [] }) {
  const router = useRouter();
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
  const deviceTotal = Number(bs.device_count) || 0;
  const devicesOnline = Math.min(Number(bs._devices_online) || 0, deviceTotal);
  const devicesOffline = deviceTotal - devicesOnline;
  const typeLabel = BIOSYSTEM_TYPE_LABELS[bs.biosystem_type] || bs.biosystem_type || '—';
  const [imageLoaded, setImageLoaded] = useState(!heroImageUrl);
  const coverClassName = `${styles.biosystemTileCover} ${heroImageUrl ? styles.biosystemTileCoverWithImage : ''}`;
  const hasDerivedChildren = Array.isArray(derivedChildren) && derivedChildren.length > 0;

  return (
    <article className={`${styles.biosystemTile} ${online ? '' : styles.biosystemTileOffline}`}>
      {/* Cover */}
      <header className={coverClassName}>
        {heroImageUrl ? (
          <>
            {!imageLoaded ? <div className={styles.biosystemTileCoverPlaceholder} aria-hidden="true" /> : null}
            <Image
              src={heroImageUrl}
              alt=""
              fill
              className={styles.biosystemTileCoverImage}
              sizes={gridDensity === '1' ? '(max-width: 1100px) 100vw, 100vw' : '(max-width: 1100px) 100vw, 50vw'}
              priority={tileIndex < 2}
              onLoad={() => setImageLoaded(true)}
              onError={() => setImageLoaded(true)}
            />
          </>
        ) : null}
        <span className={`${styles.statusPill} ${online ? styles.statusPillOnline : styles.statusPillOffline}`}>
          <span className={`${styles.statusDot} ${online ? styles.statusOnline : styles.statusOffline}`} />
          {online ? 'Online' : 'Offline'}
        </span>
        <div className={styles.biosystemTileCoverText}>
          {bs.species ? <p className={styles.biosystemTileSpecies}>{bs.species}</p> : null}
          <h3 className={styles.biosystemTileTitle}>
            <Link href={`/portal/biosystems/${bs.id}`} className={styles.biosystemTileTitleLink}>
              {bs.label}
            </Link>
          </h3>
        </div>
      </header>

      {/* Tags */}
      <div className={styles.biosystemTileTags}>
        <span className={styles.biosystemTypeTag}>{typeLabel}</span>
        {bs._parent_label ? (
          <span className={styles.deviceCountBadge}>
            <FiGitBranch aria-hidden="true" size={11} />
            Derived from {bs._parent_label}
          </span>
        ) : null}
        {bs._child_count > 0 ? (
          <span className={styles.deviceCountBadge}>
            <FiGitBranch aria-hidden="true" size={11} />
            {bs._child_count} derived
          </span>
        ) : null}
        <span className={styles.deviceCountBadge} title={`${deviceTotal} ${deviceTotal === 1 ? 'device' : 'devices'}`}>
          <FiCpu aria-hidden="true" size={11} />
          {devicesOnline} online
          <span className={styles.deviceCountBadgeDim}>/ {devicesOffline} offline</span>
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
                <p className={styles.biosystemTileMetricLabel}>{toMetricLabel(t.metric)}</p>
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

      {hasDerivedChildren ? (
        <section className={styles.biosystemDerivedSection}>
          <p className={styles.biosystemTileSectionTitle}>
            <FiGitBranch aria-hidden="true" size={13} /> Derived Biosystems
          </p>
          <DerivedBiosystemsList items={derivedChildren} />
        </section>
      ) : null}

      {/* Footer */}
      <footer className={styles.biosystemTileFoot}>
        <span>Last activity {relativeTime(bs._activity_at || bs.updated_at)}</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            className={styles.linkChip}
            onClick={() => {
              router.push(`/portal/biosystems/new?deriveFrom=${encodeURIComponent(bs.id)}`);
            }}
          >
            Derive
          </button>
          <Link href={`/portal/biosystems/${bs.id}`} className={styles.linkChip}>
            <span className={styles.tileOpen}>
              Open <FiArrowRight aria-hidden="true" />
            </span>
          </Link>
        </span>
      </footer>
    </article>
  );
}
