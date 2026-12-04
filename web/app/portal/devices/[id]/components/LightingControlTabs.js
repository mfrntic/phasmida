'use client';

import { useState } from 'react';
import { FiPower } from 'react-icons/fi';
import { MdOutlineLightbulb } from 'react-icons/md';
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
  const [activeTab, setActiveTab] = useState('rgb');

  return (
    <section>
      <SectionHeaderRow
        label={deviceLabel ? `Lighting Controls · ${deviceLabel}` : 'Lighting Controls'}
        role="tablist"
        ariaLabel="Lighting control tabs"
        wrapperClassName={styles.lightingTabsRow}
        leftContent={(
          <>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'rgb'}
              className={`${styles.probeTab} ${activeTab === 'rgb' ? styles.probeTabActive : ''}`}
              onClick={() => setActiveTab('rgb')}
            >
              <MdOutlineLightbulb size={14} aria-hidden="true" />
              <span>Light Scene</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'bottom'}
              className={`${styles.probeTab} ${activeTab === 'bottom' ? styles.probeTabActive : ''}`}
              onClick={() => setActiveTab('bottom')}
            >
              <FiPower size={13} aria-hidden="true" />
              <span>Bottom Strip LED</span>
            </button>
          </>
        )}
      />

      {activeTab === 'rgb' ? (
        <RgbLightPanel
          deviceId={deviceId}
          authedFetch={authedFetch}
          coreApiBaseUrl={coreApiBaseUrl}
          canForceLight={canForceLight}
        />
      ) : (
        <BottomStripCard
          initialActive={bottomStripActive}
          initialColor={bottomStripColor}
          isMutating={isBottomStripMutating}
          error={bottomStripError}
          notice={bottomStripNotice}
          onApply={onBottomStripApply}
        />
      )}
    </section>
  );
}
