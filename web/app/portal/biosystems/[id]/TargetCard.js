'use client';

import { FiTrash2 } from 'react-icons/fi';
import styles from '../../portal.module.css';

export default function TargetCard({ target, index, setTargetField, removeTarget }) {
  return (
    <div className={styles.bsTargetCard}>
      <div className={styles.bsTargetCardHead}>
        <input
          type="text"
          className={styles.bsTargetMetric}
          value={target.metric}
          onChange={(e) => setTargetField(index, 'metric', e.target.value)}
          placeholder="metric name"
        />
        <button
          type="button"
          className={styles.bsTargetRemove}
          onClick={() => removeTarget(index)}
          aria-label="Remove target"
        >
          <FiTrash2 aria-hidden="true" />
        </button>
      </div>

      <div className={styles.bsTargetRange}>
        <label className={styles.bsTargetMetaLabel}>
          <span>Min</span>
          <input
            type="number"
            className={styles.bsTargetMetaNum}
            value={target.min}
            onChange={(e) => setTargetField(index, 'min', e.target.value)}
            placeholder="min"
            step="any"
            aria-label="Min value"
          />
        </label>
        <span className={styles.bsTargetDash}>–</span>
        <label className={styles.bsTargetMetaLabel}>
          <span>Max</span>
          <input
            type="number"
            className={styles.bsTargetMetaNum}
            value={target.max}
            onChange={(e) => setTargetField(index, 'max', e.target.value)}
            placeholder="max"
            step="any"
            aria-label="Max value"
          />
        </label>
        <label className={styles.bsTargetMetaLabel}>
          <span>Unit</span>
          <input
            type="text"
            className={styles.bsTargetMetaNum}
            value={target.unit ?? ''}
            onChange={(e) => setTargetField(index, 'unit', e.target.value)}
            placeholder="unit"
            aria-label="Display unit"
          />
        </label>
      </div>

      <div className={styles.bsTargetMeta}>
        <label className={styles.bsTargetMetaLabel}>
          <span>Factor</span>
          <input
            type="number"
            className={styles.bsTargetMetaNum}
            value={target.unitFactor ?? ''}
            onChange={(e) => setTargetField(index, 'unitFactor', e.target.value)}
            placeholder="1"
            step="any"
            aria-label="Unit factor"
          />
        </label>
        <label className={styles.bsTargetMetaLabel}>
          <span>Precision</span>
          <input
            type="number"
            className={styles.bsTargetMetaNum}
            value={target.precision ?? ''}
            onChange={(e) => setTargetField(index, 'precision', e.target.value)}
            placeholder="0"
            min="0"
            max="10"
            step="1"
            aria-label="Decimal precision"
          />
        </label>
      </div>
    </div>
  );
}
