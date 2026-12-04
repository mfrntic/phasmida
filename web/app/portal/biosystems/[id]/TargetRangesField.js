'use client';

import { FiPlus } from 'react-icons/fi';
import styles from '../../portal.module.css';
import TargetRow from './TargetRow';

export default function TargetRangesField({ targets, availablePresets, addTarget, removeTarget, setTargetField }) {
  return (
    <div className={styles.bsField}>
      <div className={styles.bsTargetsHead}>
        <label className={styles.bsLabel}>Target ranges</label>
        <button
          type="button"
          className={styles.bsSecondaryBtn}
          onClick={() => addTarget(null)}
        >
          <FiPlus aria-hidden="true" /> Custom
        </button>
      </div>

      {availablePresets.length > 0 ? (
        <div className={styles.bsPresetRow}>
          {availablePresets.map((p) => (
            <button
              key={p.metric}
              type="button"
              className={styles.bsPresetChip}
              onClick={() => addTarget(p)}
            >
              <FiPlus aria-hidden="true" /> {p.metric}
            </button>
          ))}
        </div>
      ) : null}

      {targets.length === 0 ? (
        <div className={styles.bsTargetsEmpty}>
          No targets defined. Add a preset above or a custom metric.
        </div>
      ) : (
        <div className={styles.bsTargetTableWrap}>
          <table className={styles.bsTargetTable}>
            <thead>
              <tr>
                <th>Metric</th>
                <th>Min</th>
                <th>Max</th>
                <th>Unit</th>
                <th>Factor</th>
                <th>Precision</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {targets.map((target, index) => (
                <TargetRow
                  key={index}
                  target={target}
                  index={index}
                  setTargetField={setTargetField}
                  removeTarget={removeTarget}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
