'use client';

import styles from '../../../portal.module.css';

export default function SceneCreateForm({ form, isSubmitting, onChange, onSubmit }) {
  return (
    <form className={styles.bsForm} onSubmit={onSubmit}>
      <div className={styles.bsFormHeader}>
        <div className={styles.bsFormHeaderTitle}>
          <p className={styles.bsFormHeaderEyebrow}>Create</p>
          <h3>Create predefined scene</h3>
        </div>
        <p className={styles.bsFormHeaderHint}>Creates a scene shell before adding YAML versions.</p>
      </div>

      <div className={styles.bsBody}>
        <div className={styles.bsField}>
          <label className={styles.bsLabel} htmlFor="scene-name">Name</label>
          <input
            id="scene-name"
            className={styles.bsInput}
            value={form.name}
            onChange={(event) => onChange('name', event.target.value)}
            placeholder="Simple Day Zagreb"
            maxLength={120}
            disabled={isSubmitting}
            required
          />
        </div>

        <div className={styles.bsField}>
          <label className={styles.bsLabel} htmlFor="scene-description">Description</label>
          <textarea
            id="scene-description"
            className={styles.bsTextarea}
            value={form.description}
            onChange={(event) => onChange('description', event.target.value)}
            placeholder="Morning to evening fixed lighting profile"
            maxLength={400}
            disabled={isSubmitting}
            rows={3}
          />
        </div>

        <div className={styles.bsRow2}>
          <div className={styles.bsField}>
            <label className={styles.bsLabel} htmlFor="scene-timezone">Timezone</label>
            <input
              id="scene-timezone"
              className={styles.bsInput}
              value={form.timezone}
              onChange={(event) => onChange('timezone', event.target.value)}
              placeholder="Europe/Zagreb"
              disabled={isSubmitting}
              required
            />
          </div>

          <div className={styles.bsField}>
            <label className={styles.bsLabel} htmlFor="scene-scope">Scope</label>
            <select
              id="scene-scope"
              className={styles.bsSelect}
              value={form.scope}
              onChange={(event) => onChange('scope', event.target.value)}
              disabled={isSubmitting}
            >
              <option value="global">global</option>
              <option value="user">user</option>
            </select>
          </div>
        </div>
      </div>

      <div className={styles.bsFormActions}>
        <button type="submit" className={styles.bsPrimaryBtn} disabled={isSubmitting}>
          {isSubmitting ? 'Creating...' : 'Create Scene'}
        </button>
      </div>
    </form>
  );
}
