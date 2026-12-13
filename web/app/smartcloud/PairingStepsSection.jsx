import styles from './page.module.css';

export default function PairingStepsSection({ pairingSteps }) {
  return (
    <section className={styles.section}>
      <div className={styles.container}>
        <p className={styles.sectionLabel}>HOW IT WORKS</p>
        <h2 className={styles.sectionTitle}>Plug in. Flash. Pair. Live.</h2>
        <p className={styles.sectionBody}>
          No soldering and no keys to copy into code. Flash the firmware once, then the device
          pairs itself with your account using a short code.
        </p>
        <div className={styles.steps}>
          {pairingSteps.map((step, index) => (
            <div className={styles.stepPanel} key={step.n}>
              <div className={styles.stepIllustration}>{step.illustration}</div>
              <div className={styles.stepNumberBadge}>{index + 1}</div>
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
