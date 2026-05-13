'use client';

import { MdOutlineSensors } from 'react-icons/md';
import styles from '../../portal.module.css';
import MetricCard from '../../components/MetricCard';
import SectionHeaderRow from '../../components/SectionHeaderRow';

export default function ActiveProbeMetricsSection({
  activeProbeEntries,
  activeTargets,
  getMetricIcon,
  toMetricLabel,
  relativeTime,
}) {
  return (
    <section className={styles.attachedDevicesSection}>
      <SectionHeaderRow label="Active Probe Metrics" title="Metrics" />
      {activeProbeEntries.length === 0 ? (
        <div className={styles.noDataState}>
          <p className={styles.noDataStateTitle}>No active probes</p>
          <p className={styles.noDataStateSub}>Active probes will appear here as soon as fresh telemetry arrives.</p>
        </div>
      ) : (
        <div className={styles.probeStack}>
          {activeProbeEntries.map((entry) => (
            <section key={entry.key} className={styles.probeBlock}>
              <div className={styles.probeBlockHeader}>
                <span className={styles.probeBlockTitle}>
                  <MdOutlineSensors aria-hidden="true" /> {entry.probeLabel}
                </span>
                <span className={styles.probeBlockTime}>
                  {entry.device.label || entry.device.device_type}
                  {entry.timestamp ? ` · ${relativeTime(entry.timestamp)}` : ''}
                </span>
              </div>
              {entry.orderedKeys.length === 0 ? (
                <p className={styles.message}>No numeric readings.</p>
              ) : (
                <div className={styles.biosystemMetricsRow}>
                  {entry.orderedKeys.map((metric) => (
                    <MetricCard
                      key={`${entry.key}:${metric}`}
                      icon={getMetricIcon(metric)}
                      metricKey={metric}
                      label={toMetricLabel(metric)}
                      value={entry.metrics[metric]}
                      unit={activeTargets?.[metric.toLowerCase()]?.unit ?? ''}
                      unitFactor={activeTargets?.[metric.toLowerCase()]?.unitFactor ?? 1}
                      target={activeTargets?.[metric.toLowerCase()]}
                      format={activeTargets?.[metric.toLowerCase()]?.precision ?? 1}
                    />
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </section>
  );
}