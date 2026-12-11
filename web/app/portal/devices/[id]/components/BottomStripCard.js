'use client';

import { useMemo, useState } from 'react';
import styles from '../../../portal.module.css';
import panelStyles from './RgbLightPanel.module.css';

const DEFAULT_COLOR = '#1E90FF';

export default function BottomStripCard({
  initialActive = false,
  initialColor = DEFAULT_COLOR,
  isMutating,
  error,
  notice,
  onApply,
}) {
  const [draftActive, setDraftActive] = useState(null);
  const [draftColor, setDraftColor] = useState(null);

  const baseActive = initialActive === true;
  const baseColor = useMemo(() => (
    typeof initialColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(initialColor)
      ? initialColor.toUpperCase()
      : DEFAULT_COLOR
  ), [initialColor]);

  const active = draftActive ?? baseActive;
  const color = draftColor ?? baseColor;

  const handleSubmit = async () => {
    await onApply({ active, color });
  };

  const handleToggle = async (nextActive) => {
    setDraftActive(nextActive);
    await onApply({ active: nextActive, color });
  };

  return (
    <section className={panelStyles.lsCard}>
      <header className={panelStyles.lsCardHead}>
        <button
          type="button"
          role="switch"
          aria-checked={active}
          aria-label={active ? 'Turn bottom strip off' : 'Turn bottom strip on'}
          className={`${panelStyles.rgbBarToggle} ${active ? panelStyles.rgbBarToggleOn : ''}`}
          onClick={() => { void handleToggle(!active); }}
          disabled={isMutating}
        >
          <span className={panelStyles.rgbBarToggleThumb} />
        </button>
        <h4 className={panelStyles.lsCardTitle}>Bottom strip LED</h4>
        <span className={`${panelStyles.lsStatusPill} ${active ? panelStyles.lsStatusPillOn : ''}`}>
          {active ? 'On' : 'Off'}
        </span>
      </header>

      {error ? <p className={panelStyles.lsError}>{error}</p> : null}

      <div className={panelStyles.lsStripRow}>
        <span className={panelStyles.lsStripLabel}>Colour</span>
        <div className={styles.bottomStripColorInput}>
          <input
            type="color"
            value={color}
            onChange={(event) => setDraftColor(event.target.value.toUpperCase())}
            disabled={isMutating}
            aria-label="Bottom strip color"
            className={styles.bottomStripColorPicker}
          />
          <input
            type="text"
            className={styles.bottomStripColorText}
            value={color}
            onChange={(event) => setDraftColor(event.target.value.toUpperCase())}
            disabled={isMutating}
            maxLength={7}
            placeholder="#1E90FF"
            aria-label="Bottom strip color value"
          />
        </div>
        <button
          type="button"
          className={`${panelStyles.scheduleAddBtn} ${panelStyles.lsCardHeadEnd}`}
          onClick={() => { void handleSubmit(); }}
          disabled={isMutating}
        >
          {isMutating ? 'Applying…' : 'Apply'}
        </button>
      </div>

      {notice && !error ? <p className={panelStyles.lsNotice}>{notice}</p> : null}
    </section>
  );
}
