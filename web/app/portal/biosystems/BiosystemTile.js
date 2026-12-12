'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FiArrowRight, FiCpu, FiGitBranch } from 'react-icons/fi';
import { MdOutlineSensors } from 'react-icons/md';
import styles from '../portal.module.css';
import tileStyles from './BiosystemTile.module.css';
import { BIOSYSTEM_TYPE_LABELS } from './constants';
import { relativeTime } from './utils';
import { compareMetricKeys, toMetricLabel } from '../utils/metrics';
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

// Small arc dial: the green arc is the target range, the needle the current
// value. The scale extends half a range on each side of the target.
const DIAL_R = 40;

function dialPoint(fraction, radius) {
  const angle = Math.PI * (1 - fraction);
  return [50 + radius * Math.cos(angle), 50 - radius * Math.sin(angle)];
}

function dialArc(from, to) {
  const [x0, y0] = dialPoint(from, DIAL_R);
  const [x1, y1] = dialPoint(to, DIAL_R);
  return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${DIAL_R} ${DIAL_R} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
}

function TargetDial({ value, min, max, outOfRange }) {
  const lo = Number(min);
  const hi = Number(max);
  const span = hi - lo || Math.abs(hi) || 1;
  const scaleMin = lo - span * 0.5;
  const scaleMax = hi + span * 0.5;
  const frac = (v) => Math.min(1, Math.max(0, (v - scaleMin) / (scaleMax - scaleMin)));
  const needle = value != null ? dialPoint(frac(value), DIAL_R - 6) : null;
  const tone = outOfRange ? tileStyles.dialNeedleOut : tileStyles.dialNeedle;
  return (
    <svg viewBox="0 0 100 58" className={tileStyles.dial} aria-hidden="true">
      <path d={dialArc(0, 1)} className={tileStyles.dialTrack} />
      <path d={dialArc(frac(lo), frac(hi))} className={tileStyles.dialBand} />
      {needle ? (
        <g className={tone}>
          <line x1="50" y1="50" x2={needle[0].toFixed(1)} y2={needle[1].toFixed(1)} />
          <circle cx="50" cy="50" r="4" />
        </g>
      ) : null}
    </svg>
  );
}

export default function BiosystemTile({ biosystem: bs, tileIndex = 0, gridDensity = '2', derivedChildren = [] }) {
  const router = useRouter();
  const online = bs._online;
  const heroImageUrl = String(bs.hero_image_url || '').trim();
  const targets = Array.isArray(bs.targets)
    ? bs.targets.map((target) => scaledTarget(target))
    : [];
  const probes = Array.isArray(bs._probes) ? bs._probes : [];
  const live = bs._live && typeof bs._live === 'object' ? bs._live : {};
  // Pick up to four metrics (targets first, then other live readings), then
  // show them in the standard order: temperature, humidity, air pressure, ...
  const targetByMetric = new Map(targets.map((t) => [String(t.metric || '').toLowerCase(), t]));
  const readingMetrics = [
    ...[...targetByMetric.keys()].filter(Boolean),
    ...Object.keys(live).filter((m) => !targetByMetric.has(m) && !/raw|dry/.test(m)),
  ].slice(0, 4).sort(compareMetricKeys).map((metric) => ({ metric, target: targetByMetric.get(metric) || null }));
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

      {/* Live readings: values load in the background; targets stay as quiet context. */}
      {readingMetrics.length > 0 ? (
        <div className={tileStyles.readings}>
          {readingMetrics.map(({ metric, target }) => {
            const raw = live[metric];
            const factor = numericOrNull(target?.unitFactor) ?? 1;
            const value = typeof raw === 'number' ? raw * factor : null;
            const hasRange = target ? hasTargetRange(target) : false;
            const outOfRange = value != null && hasRange
              && ((target.minScaled != null && value < target.minScaled) || (target.maxScaled != null && value > target.maxScaled));
            const precision = Number.isInteger(target?.precision) ? target.precision : 1;
            return (
              <div key={metric} className={`${tileStyles.reading} ${hasRange ? tileStyles.readingWithDial : ''}`}>
                {hasRange ? <TargetDial value={value} min={target.minScaled} max={target.maxScaled} outOfRange={outOfRange} /> : null}
                <span className={tileStyles.readingText}>
                  <span className={tileStyles.readingLabel}>{toMetricLabel(metric)}</span>
                  <span className={`${tileStyles.readingValue} ${outOfRange ? tileStyles.readingValueOut : ''}`}>
                    {value != null
                      ? <>{value.toFixed(precision)}<span className={tileStyles.readingUnit}>{target?.unit || ''}</span></>
                      : <span className={tileStyles.readingEmpty}>{bs._liveLoaded ? '—' : '…'}</span>}
                  </span>
                  {hasRange ? (
                    <span className={`${tileStyles.readingTarget} ${outOfRange ? tileStyles.readingTargetOut : ''}`}>
                      {formatTargetValue(target.minScaled)}–{formatTargetValue(target.maxScaled)}
                    </span>
                  ) : null}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}

      {availableProbes.length > 0 ? (
        <p className={tileStyles.probeLine}>
          <MdOutlineSensors aria-hidden="true" size={12} /> {availableProbes.join(' · ')}
        </p>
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
