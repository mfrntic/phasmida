'use client';

import styles from '../../portal.module.css';
import TelemetryChart from '../../components/TelemetryChart';
import SectionHeaderRow from '../../components/SectionHeaderRow';

export default function CombinedTelemetrySection({
  activeProbeEntries,
  lastActiveProbeReading,
  ranges,
  range,
  onChangeRange,
  isLoadingChart,
  visibleCombinedChartPoints,
  activeTargets,
}) {
  return (
    <section className={styles.attachedDevicesSection}>
      <SectionHeaderRow title="Temperature & Humidity Trend" />
      <article className={styles.chartCard}>
        <header className={styles.chartHead}>
          <div>
            <p className={styles.panelTitle}>Combined active probe telemetry</p>
            <p className={styles.chartSub}>
              {activeProbeEntries.length} active {activeProbeEntries.length === 1 ? 'probe' : 'probes'}
              {lastActiveProbeReading ? ` · Last reading ${new Date(lastActiveProbeReading).toLocaleString('hr-HR')}` : ''}
            </p>
          </div>
          <div className={styles.rangeRow} role="tablist" aria-label="Time range">
            {ranges.map((option) => (
              <button
                key={option.key}
                type="button"
                role="tab"
                aria-selected={range === option.key}
                onClick={() => onChangeRange(option.key)}
                className={`${styles.rangeButton} ${range === option.key ? styles.rangeButtonActive : ''}`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </header>
        {isLoadingChart ? (
          <p className={styles.message}>Loading telemetry...</p>
        ) : visibleCombinedChartPoints.length === 0 ? (
          <p className={styles.message}>No temperature or humidity telemetry in the selected range.</p>
        ) : (
          <TelemetryChart points={visibleCombinedChartPoints} targets={activeTargets} height={320} />
        )}
      </article>
    </section>
  );
}