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
    <section>
      <div className={styles.lightingTabsRow} role="tablist" aria-label="Lighting control tabs">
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
        <span className={styles.tabRowLabel} aria-hidden="true">Lighting Controls</span>
      </div>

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
    </section>
  );
}
