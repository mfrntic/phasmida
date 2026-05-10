'use client';

import { useState } from 'react';
import { FiPower } from 'react-icons/fi';
import { MdOutlineLightbulb } from 'react-icons/md';
import BottomStripCard from './BottomStripCard';
import RgbLightPanel from './RgbLightPanel';
import styles from '../../../portal.module.css';

export default function LightingControlTabs({
  deviceId,
  authedFetch,
  coreApiBaseUrl,
  bottomStripActive,
  bottomStripColor,
  isBottomStripMutating,
  bottomStripError,
  bottomStripNotice,
  onBottomStripApply,
}) {
  const [activeTab, setActiveTab] = useState('rgb');

  return (
    <section className={styles.lightingTabsCard}>
      <div className={styles.scheduleSectionHeader}>
        <MdOutlineLightbulb size={12} aria-hidden="true" className={styles.scheduleSectionIcon} />
        <span className={styles.scheduleSectionLabel}>Lighting Controls</span>
      </div>

      <div className={styles.lightingTabsHeader} role="tablist" aria-label="Lighting control tabs">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'rgb'}
          className={`${styles.lightingTabButton} ${activeTab === 'rgb' ? styles.lightingTabButtonActive : ''}`}
          onClick={() => setActiveTab('rgb')}
        >
          <MdOutlineLightbulb size={14} aria-hidden="true" />
          <span>RGB Scene</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'bottom'}
          className={`${styles.lightingTabButton} ${activeTab === 'bottom' ? styles.lightingTabButtonActive : ''}`}
          onClick={() => setActiveTab('bottom')}
        >
          <FiPower size={13} aria-hidden="true" />
          <span>Bottom Strip</span>
        </button>
      </div>

      <div className={styles.lightingTabsPanel}>
        {activeTab === 'rgb' ? (
          <RgbLightPanel
            deviceId={deviceId}
            authedFetch={authedFetch}
            coreApiBaseUrl={coreApiBaseUrl}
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
      </div>
    </section>
  );
}
