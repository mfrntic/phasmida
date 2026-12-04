'use client';

import { FiTrash2 } from 'react-icons/fi';
import styles from '../../portal.module.css';

export default function TargetRow({ target, index, setTargetField, removeTarget }) {
  return (
    <tr className={styles.bsTargetRow}>
      <td>
        <input
          type="text"
          className={styles.bsTargetMetric}
          value={target.metric}
          onChange={(e) => setTargetField(index, 'metric', e.target.value)}
          placeholder="metric name"
          aria-label="Metric name"
        />
      </td>
      <td>
        <input
          type="number"
          className={styles.bsTargetMetaNum}
          value={target.min}
          onChange={(e) => setTargetField(index, 'min', e.target.value)}
          placeholder="min"
          step="any"
          aria-label="Min value"
        />
      </td>
      <td>
        <input
          type="number"
          className={styles.bsTargetMetaNum}
          value={target.max}
          onChange={(e) => setTargetField(index, 'max', e.target.value)}
          placeholder="max"
          step="any"
          aria-label="Max value"
        />
      </td>
      <td>
        <input
          type="text"
          className={styles.bsTargetMetaNum}
          value={target.unit ?? ''}
          onChange={(e) => setTargetField(index, 'unit', e.target.value)}
          placeholder="unit"
          aria-label="Display unit"
        />
      </td>
      <td>
        <input
          type="number"
          className={styles.bsTargetMetaNum}
          value={target.unitFactor ?? ''}
          onChange={(e) => setTargetField(index, 'unitFactor', e.target.value)}
          placeholder="1"
          step="any"
          aria-label="Unit factor"
        />
      </td>
      <td>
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
      </td>
      <td className={styles.bsTargetActionCell}>
        <button
          type="button"
          className={styles.bsTargetRemove}
          onClick={() => removeTarget(index)}
          aria-label="Remove target"
        >
          <FiTrash2 aria-hidden="true" />
        </button>
      </td>
    </tr>
  );
}
