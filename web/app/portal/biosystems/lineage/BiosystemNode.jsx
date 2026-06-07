'use client';

import { memo } from 'react';
import Image from 'next/image';
import { Handle, Position } from '@xyflow/react';
import { FiCpu, FiGitBranch, FiThermometer, FiDroplet } from 'react-icons/fi';
import styles from './lineage.module.css';
import { BIOSYSTEM_TYPE_LABELS } from '../constants';
import { pickPrimaryMetrics } from './buildTree';
import { toMetricLabel } from '../../utils/metrics';

function metricIconFor(metric) {
  if (metric.key === 'temperature') return <FiThermometer className={styles.metricIcon} size={12} aria-hidden="true" />;
  if (metric.key === 'humidity') return <FiDroplet className={styles.metricIcon} size={12} aria-hidden="true" />;
  return null;
}

function formatMetricValue(value) {
  if (!Number.isFinite(value)) return '—';
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function BiosystemNode({ data }) {
  const bs = data?.biosystem || {};
  const online = !!bs._online;
  const heroUrl = String(bs.hero_image_url || '').trim();
  const typeLabel = BIOSYSTEM_TYPE_LABELS[bs.biosystem_type] || bs.biosystem_type || null;
  const metrics = pickPrimaryMetrics(bs._metrics, 2);

  const className = [
    styles.node,
    online ? '' : styles.nodeOffline,
    data?.focused ? styles.nodeFocused : '',
    data?.dimmed ? styles.nodeDimmed : '',
  ].filter(Boolean).join(' ');

  return (
    <div className={className} title={bs.label}>
      <Handle type="target" position={Position.Top} className={styles.handle} />

      <div className={styles.nodeCover}>
        {heroUrl ? (
          <Image
            src={heroUrl}
            alt=""
            fill
            sizes="248px"
            className={styles.nodeCoverImage}
          />
        ) : null}
        <span className={styles.nodeCoverScrim} aria-hidden="true" />
        <span className={styles.nodeStatus}>
          <span
            className={`${styles.nodeStatusDot} ${online ? styles.nodeStatusDotOnline : styles.nodeStatusDotOffline}`}
          />
          {online ? 'Online' : 'Offline'}
        </span>
        {typeLabel ? <span className={styles.nodeTypeChip}>{typeLabel}</span> : null}
      </div>

      <div className={styles.nodeBody}>
        {bs.species ? <p className={styles.nodeSpecies}>{bs.species}</p> : null}
        <h3 className={styles.nodeTitle}>{bs.label}</h3>

        {metrics.length > 0 ? (
          <div className={styles.nodeMetrics}>
            {metrics.map((metric) => (
              <span key={metric.key} className={styles.metricChip} title={toMetricLabel(metric.label)}>
                {metricIconFor(metric)}
                {formatMetricValue(metric.value)}
                {metric.unit ? <span className={styles.metricUnit}>{metric.unit}</span> : null}
              </span>
            ))}
          </div>
        ) : null}

        <div className={styles.nodeFooter}>
          <span className={styles.nodeFooterItem}>
            <FiCpu size={11} aria-hidden="true" />
            {bs.device_count} {bs.device_count === 1 ? 'device' : 'devices'}
          </span>
          {bs.child_count > 0 ? (
            <span className={`${styles.nodeFooterItem} ${styles.nodeFooterItemAccent}`}>
              <FiGitBranch size={11} aria-hidden="true" />
              {bs.child_count} derived
            </span>
          ) : null}
        </div>
      </div>

      <Handle type="source" position={Position.Bottom} className={styles.handle} />
    </div>
  );
}

export default memo(BiosystemNode);
