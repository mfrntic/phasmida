'use client';

import { useMemo, useState } from 'react';
import { FiPower } from 'react-icons/fi';
import styles from '../../../portal.module.css';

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
    <section className={`${styles.scheduleSection} ${styles.bottomStripCard}`}>
      <div className={styles.scheduleSectionHeader}>
        <FiPower size={12} aria-hidden="true" className={styles.scheduleSectionIcon} />
        <span className={styles.scheduleSectionLabel}>Bottom Strip LED</span>

        <button
          type="button"
          role="switch"
          aria-checked={active}
          aria-label={active ? 'Turn bottom strip off' : 'Turn bottom strip on'}
          className={`${styles.rgbBarToggle} ${active ? styles.rgbBarToggleOn : ''}`}
          onClick={() => {
            void handleToggle(!active);
          }}
          disabled={isMutating}
        >
          <span className={styles.rgbBarToggleThumb} />
        </button>
      </div>

      {error ? <p className={styles.bottomStripError}>{error}</p> : null}

      <div className={styles.bottomStripBody}>
        <p className={styles.scheduleEmpty}>Base WS2812 strip control (no scheduler).</p>
        <label className={styles.bottomStripControlItem}>
          <div className={styles.bottomStripInlineRow}>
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
              className={styles.scheduleAddBtn}
              onClick={() => {
                void handleSubmit();
              }}
              disabled={isMutating}
            >
              <span>{isMutating ? 'Applying...' : 'Apply color'}</span>
            </button>
          </div>
        </label>
      </div>

      {notice ? <p className={styles.bottomStripNotice}>{notice}</p> : null}
    </section>
  );
}
