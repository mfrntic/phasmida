'use client';

import { FiThermometer, FiActivity } from 'react-icons/fi';
import { MdOutlineWaterDrop } from 'react-icons/md';
import styles from '../portal.module.css';
import MetricCard from './MetricCard';
import TelemetryChart from './TelemetryChart';

const METRIC_ICONS = {
  temperature: FiThermometer,
  humidity: MdOutlineWaterDrop,
};

function getIcon(metric) {
  return METRIC_ICONS[metric] ?? FiActivity;
}

function toMetricLabel(metric) {
  return metric
    .replace(/[_.-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

const RANGES = [
  { key: '6h', label: '6h' },
  { key: '24h', label: '24h' },
  { key: '7d', label: '7d' },
];

/**
 * Content panel for a single probe tab.
 *
 * Props:
 *   probeLabel      – string, displayed in chart header
 *   measurements    – object of metric → number (e.g. { temperature: 24.1, humidity: 65 })
 *   targets         – { temperature: { min, max, unit }, humidity: { min, max, unit } }
 *   chartPoints     – array of { timestamp, temperature?, humidity? }
 *   isLoadingChart  – boolean
 *   range           – active range key ('6h' | '24h' | '7d')
 *   onRangeChange   – (key: string) => void
 *   chartHeight     – number (default 280)
 */
export default function ProbeTabPanel({
  probeLabel,
  measurements = {},
  targets,
  chartPoints = [],
  isLoadingChart = false,
  range,
  onRangeChange,
  chartHeight = 280,
}) {
  const metricEntries = Object.entries(measurements).filter(([, value]) => typeof value === 'number');

  return (
    <div>
      {/* Metric cards (fully dynamic for all numeric telemetry values) */}
      <div className={styles.biosystemMetricsRow} style={{ marginBottom: '16px' }}>
        {metricEntries.length === 0 ? (
          <article className={styles.miniCard}>
            <p className={styles.miniLabel}>Metrics</p>
            <p className={styles.miniValue}>—</p>
            <p className={styles.miniMeta}>No readings yet</p>
          </article>
        ) : metricEntries.map(([metric, val]) => (
          <MetricCard
            key={metric}
            icon={getIcon(metric)}
            label={toMetricLabel(metric)}
            value={val}
            unit={targets?.[metric]?.unit ?? ''}
            unitFactor={targets?.[metric]?.unitFactor ?? 1}
            target={targets?.[metric]}
            format={targets?.[metric]?.precision ?? 1}
          />
        ))}
      </div>

      {/* Telemetry chart */}
      <article className={styles.chartCard}>
        <header className={styles.chartHead}>
          <div>
            <p className={styles.panelTitle}>Telemetry · {probeLabel}</p>
            <p className={styles.chartSub}>Telemetry trends · target ranges shaded when configured</p>
          </div>
          <div className={styles.rangeRow} role="tablist" aria-label="Time range">
            {RANGES.map((r) => (
              <button
                key={r.key}
                type="button"
                role="tab"
                aria-selected={range === r.key}
                onClick={() => onRangeChange(r.key)}
                className={`${styles.rangeButton} ${range === r.key ? styles.rangeButtonActive : ''}`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </header>
        {isLoadingChart ? (
          <p className={styles.message}>Loading chart...</p>
        ) : chartPoints.length === 0 ? (
          <p className={styles.message}>No telemetry in selected range.</p>
        ) : (
          <TelemetryChart points={chartPoints} targets={targets} height={chartHeight} />
        )}
      </article>
    </div>
  );
}
