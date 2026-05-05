'use client';

import Link from 'next/link';
import { FiArrowRight, FiFeather } from 'react-icons/fi';
import styles from '../portal.module.css';
import { BIOSYSTEM_TYPE_LABELS } from './constants';
import { relativeTime } from './utils';

export default function BiosystemTile({ biosystem: bs }) {
  const online = bs._online;
  const tempTarget = bs.targets.find((t) => t.metric === 'temperature');
  const humTarget = bs.targets.find((t) => t.metric === 'humidity');
  const typeLabel = BIOSYSTEM_TYPE_LABELS[bs.biosystem_type] || bs.biosystem_type || '—';

  return (
    <Link
      href={`/portal/biosystems/${bs.id}`}
      className={`${styles.biosystemTile} ${online ? '' : styles.biosystemTileOffline}`}
    >
      {/* Cover */}
      <header className={styles.biosystemTileCover}>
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
        {bs._probes && bs._probes.length > 0 ? (
          bs._probes.map((p, i) => (
            <span
              key={`${p.probe ?? '__legacy'}-${i}`}
              className={`${styles.deviceTypeBadge} ${p.sensorType === 'env-pro' ? styles.deviceTypeBadgePro : p.sensorType === 'env-iii' ? styles.deviceTypeBadgeIII : styles.deviceTypeBadgeDefault}`}
            >
              {p.probe || p.sensorType}
            </span>
          ))
        ) : (
          <span className={styles.deviceCountBadge}>
            <FiFeather aria-hidden="true" size={11} />
            {bs.device_count} {bs.device_count === 1 ? 'device' : 'devices'}
          </span>
        )}
      </div>

      {/* Metric cells */}
      <div className={styles.biosystemTileMetrics}>
        {tempTarget ? (
          <div className={styles.biosystemTileMetric}>
            <p className={styles.biosystemTileMetricLabel}>Temperature target</p>
            <p className={styles.biosystemTileMetricRange}>
              {tempTarget.min}–{tempTarget.max}
              <span className={styles.biosystemTileMetricUnit}>{tempTarget.unit}</span>
            </p>
            <p className={styles.biosystemTileMetricSub}>Day range</p>
          </div>
        ) : (
          <div className={styles.biosystemTileMetric}>
            <p className={styles.biosystemTileMetricLabel}>Temperature</p>
            <p className={styles.biosystemTileMetricRange} style={{ color: 'var(--portal-text-dim)', fontSize: '15px' }}>No target set</p>
          </div>
        )}
        {humTarget ? (
          <div className={styles.biosystemTileMetric}>
            <p className={styles.biosystemTileMetricLabel}>Humidity target</p>
            <p className={styles.biosystemTileMetricRange}>
              {humTarget.min}–{humTarget.max}
              <span className={styles.biosystemTileMetricUnit}>{humTarget.unit}</span>
            </p>
            <p className={styles.biosystemTileMetricSub}>Day range</p>
          </div>
        ) : (
          <div className={styles.biosystemTileMetric}>
            <p className={styles.biosystemTileMetricLabel}>Humidity</p>
            <p className={styles.biosystemTileMetricRange} style={{ color: 'var(--portal-text-dim)', fontSize: '15px' }}>No target set</p>
          </div>
        )}
      </div>

      {/* Description */}
      {bs.description ? (
        <p className={styles.biosystemTileDesc}>{bs.description}</p>
      ) : null}

      {/* Footer */}
      <footer className={styles.biosystemTileFoot}>
        <span>Updated {relativeTime(bs.updated_at)}</span>
        <span className={styles.tileOpen}>
          Open <FiArrowRight aria-hidden="true" />
        </span>
      </footer>
    </Link>
  );
}
