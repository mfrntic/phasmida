'use client';

import { FiWifiOff } from 'react-icons/fi';
import ProbeTabs from '../../../components/ProbeTabs';
import ProbeTabPanel from '../../../components/ProbeTabPanel';
import SectionHeaderRow from '../../../components/SectionHeaderRow';
import styles from '../../../portal.module.css';

export default function DeviceTelemetrySection({
  visibleLatestReadings,
  probeTabItems,
  activeProbeKey,
  onProbeChange,
  activeProbeEntry,
  activeProbeLastSeenAt,
  relativeTime,
  formatAbsoluteTime,
  targets,
  telemetryByProbe,
  isLoadingChart,
  range,
  onRangeChange,
  hideInactiveUnits,
  latestReadingsCount,
  online,
}) {
  if (visibleLatestReadings.length === 0) {
    return (
      <div className={styles.noDataState}>
        <FiWifiOff size={32} aria-hidden="true" style={{ color: 'var(--portal-text-dim)', marginBottom: '8px' }} />
        <p className={styles.noDataStateTitle}>
          {hideInactiveUnits && latestReadingsCount > 0
            ? 'No active units visible'
            : online
              ? 'No readings yet'
              : 'Device is offline'}
        </p>
        <p className={styles.noDataStateSub}>
          {hideInactiveUnits && latestReadingsCount > 0
            ? 'All units are currently inactive. Turn off "Hide Inactive Units" to view them.'
            : online
              ? 'The device is online but has not sent any readings yet.'
              : 'No telemetry readings available for this device.'}
        </p>
      </div>
    );
  }

  return (
    <>
      <SectionHeaderRow
        label="Available Probes"
        leftContent={<ProbeTabs probes={probeTabItems} activeKey={activeProbeKey} onChange={onProbeChange} />}
      />
      {activeProbeEntry ? (
        <ProbeTabPanel
          probeLabel={activeProbeEntry.probe || 'Sensor'}
          probeLastSeenRelative={relativeTime(activeProbeLastSeenAt)}
          probeLastSeenAbsolute={formatAbsoluteTime(activeProbeLastSeenAt)}
          measurements={activeProbeEntry.measurements || {}}
          targets={targets}
          chartPoints={telemetryByProbe[activeProbeKey] || []}
          isLoadingChart={isLoadingChart}
          range={range}
          onRangeChange={onRangeChange}
          chartHeight={260}
        />
      ) : null}
    </>
  );
}
