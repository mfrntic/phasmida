'use client';

import styles from '../../../portal.module.css';

export default function SceneYamlEditor({ yamlSource, isSubmitting, onChange, onPrefillTemplate, onSubmit }) {
  return (
    <form className={styles.bsForm} onSubmit={onSubmit}>
      <div className={styles.bsFormHeader}>
        <div className={styles.bsFormHeaderTitle}>
          <p className={styles.bsFormHeaderEyebrow}>Versioning</p>
          <h3>YAML Version Editor</h3>
        </div>
        <p className={styles.bsFormHeaderHint}>Upload YAML as a new scene version and compile immediately.</p>
      </div>

      <div className={styles.bsBody}>
        <div className={styles.bsField}>
          <label className={styles.bsLabel} htmlFor="scene-yaml-source">YAML source</label>
          <textarea
            id="scene-yaml-source"
            className={styles.bsTextarea}
            value={yamlSource}
            onChange={(event) => onChange(event.target.value)}
            disabled={isSubmitting}
            rows={16}
            required
          />
          <p className={styles.bsHint}>mode: fixed uses HH:mm times; solar uses sun events (dawn, sunrise-30m, noon, sunset+20m, dusk+1h); mixed allows both. Sun events follow the real sky every day; each device&apos;s Sun location wins, then location: { lat, lon }, then the timezone&apos;s city.</p>
        </div>
      </div>

      <div className={styles.bsFormActions}>
        <button type="button" className={styles.bsSecondaryBtn} onClick={onPrefillTemplate} disabled={isSubmitting}>
          Prefill sample YAML
        </button>
        <button type="submit" className={styles.bsPrimaryBtn} disabled={isSubmitting}>
          {isSubmitting ? 'Saving...' : 'Save as New Version'}
        </button>
      </div>
    </form>
  );
}
