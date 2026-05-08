'use client';

import styles from '../../../portal.module.css';

export default function SceneCompilePanel({
  date,
  version,
  isCompiling,
  isLoadingCompiled,
  onDateChange,
  onVersionChange,
  onCompile,
  onLoadCompiled,
  compiledPlan,
}) {
  return (
    <section className={styles.bsForm}>
      <div className={styles.bsFormHeader}>
        <div className={styles.bsFormHeaderTitle}>
          <p className={styles.bsFormHeaderEyebrow}>Preview</p>
          <h3>Compile and inspect plan</h3>
        </div>
      </div>

      <div className={styles.bsBody}>
        <div className={styles.bsRow2}>
          <div className={styles.bsField}>
            <label className={styles.bsLabel} htmlFor="compile-date">Effective date</label>
            <input
              id="compile-date"
              type="date"
              className={styles.bsInput}
              value={date}
              onChange={(event) => onDateChange(event.target.value)}
              disabled={isCompiling || isLoadingCompiled}
            />
          </div>

          <div className={styles.bsField}>
            <label className={styles.bsLabel} htmlFor="compile-version">Version (optional)</label>
            <input
              id="compile-version"
              type="number"
              min="1"
              className={styles.bsInput}
              value={version}
              onChange={(event) => onVersionChange(event.target.value)}
              placeholder="Active version"
              disabled={isCompiling || isLoadingCompiled}
            />
          </div>
        </div>
      </div>

      <div className={styles.bsFormActions}>
        <button type="button" className={styles.bsPrimaryBtn} onClick={onCompile} disabled={isCompiling || isLoadingCompiled}>
          {isCompiling ? 'Compiling...' : 'Compile for Date'}
        </button>
        <button type="button" className={styles.bsSecondaryBtn} onClick={onLoadCompiled} disabled={isCompiling || isLoadingCompiled}>
          {isLoadingCompiled ? 'Loading...' : 'Load Compiled Plan'}
        </button>
      </div>

      {compiledPlan ? (
        <pre className={styles.sceneJsonViewer}>{JSON.stringify(compiledPlan, null, 2)}</pre>
      ) : null}
    </section>
  );
}
