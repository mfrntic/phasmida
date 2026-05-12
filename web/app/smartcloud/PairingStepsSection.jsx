import styles from './page.module.css';

export default function PairingStepsSection({ pairingSteps }) {
  return (
    <section className={styles.section}>
      <div className={styles.container}>
        <p className={styles.sectionLabel}>HOW IT WORKS</p>
        <h2 className={styles.sectionTitle}>Plug in. Connect. Pair. Live in 60 seconds.</h2>
        <p className={styles.sectionBody}>
          No soldering. No config files. Every gadget ships pre-flashed: power it on, connect the
          Core Module to your WiFi once, then enter the pairing code in Smart Cloud.
        </p>
        <div className={styles.steps}>
          {pairingSteps.map((step) => (
            <div className={styles.stepPanel} key={step.n}>
              <div className={styles.stepIllustration}>{step.illustration}</div>
              <div className={styles.stepNumberBadge}>{step.n}</div>
              <div className={styles.stepPanelBody}>
                <h3 className={styles.stepTitle}>{step.title}</h3>
                <p className={styles.stepText}>{step.text}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
