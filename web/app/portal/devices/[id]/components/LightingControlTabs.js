'use client';

import BottomStripCard from './BottomStripCard';
import RgbLightPanel from './RgbLightPanel';
import styles from '../../../portal.module.css';
import SectionHeaderRow from '../../../components/SectionHeaderRow';

export default function LightingControlTabs({
  deviceId,
  deviceLabel,
  authedFetch,
  coreApiBaseUrl,
  canForceLight,
  bottomStripActive,
  bottomStripColor,
  isBottomStripMutating,
  bottomStripError,
  bottomStripNotice,
  onBottomStripApply,
}) {
  return (
    <section>
      <SectionHeaderRow
        title="Lighting controls"
        label={deviceLabel || null}
        wrapperClassName={styles.lightingTabsRow}
      />

      <RgbLightPanel
        deviceId={deviceId}
        authedFetch={authedFetch}
        coreApiBaseUrl={coreApiBaseUrl}
        canForceLight={canForceLight}
      >
        <BottomStripCard
          initialActive={bottomStripActive}
          initialColor={bottomStripColor}
          isMutating={isBottomStripMutating}
          error={bottomStripError}
          notice={bottomStripNotice}
          onApply={onBottomStripApply}
        />
      </RgbLightPanel>
    </section>
  );
}
