'use client';

import styles from '../../../portal.module.css';

export default function SceneAssignPanel({
  form,
  isSubmitting,
  onFieldChange,
  onSubmit,
}) {
  return (
    <form className={styles.bsForm} onSubmit={onSubmit}>
      <div className={styles.bsFormHeader}>
        <div className={styles.bsFormHeaderTitle}>
          <p className={styles.bsFormHeaderEyebrow}>Runtime</p>
          <h3>Assign scene to device</h3>
        </div>
        <p className={styles.bsFormHeaderHint}>Triggers immediate worker tick after successful assignment.</p>
      </div>

      <div className={styles.bsBody}>
        <div className={styles.bsField}>
          <label className={styles.bsLabel} htmlFor="assign-device-id">Device ID</label>
          <input
            id="assign-device-id"
            className={styles.bsInput}
            value={form.deviceId}
            onChange={(event) => onFieldChange('deviceId', event.target.value)}
            placeholder="Mongo ObjectId"
            disabled={isSubmitting}
            required
          />
        </div>

        <div className={styles.bsRow2}>
          <div className={styles.bsField}>
            <label className={styles.bsLabel} htmlFor="assign-policy">Version policy</label>
            <select
              id="assign-policy"
              className={styles.bsSelect}
              value={form.sceneVersionPolicy}
              onChange={(event) => onFieldChange('sceneVersionPolicy', event.target.value)}
              disabled={isSubmitting}
            >
              <option value="follow_active">follow_active</option>
              <option value="pinned">pinned</option>
            </select>
          </div>

          <div className={styles.bsField}>
            <label className={styles.bsLabel} htmlFor="assign-version">Pinned version (optional)</label>
            <input
              id="assign-version"
              type="number"
              min="1"
              className={styles.bsInput}
              value={form.sceneVersion}
              onChange={(event) => onFieldChange('sceneVersion', event.target.value)}
              placeholder="Required for pinned"
              disabled={isSubmitting}
            />
          </div>
        </div>
      </div>

      <div className={styles.bsFormActions}>
        <button type="submit" className={styles.bsPrimaryBtn} disabled={isSubmitting}>
          {isSubmitting ? 'Assigning...' : 'Assign to Device'}
        </button>
      </div>
    </form>
  );
}
