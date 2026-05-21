import styles from './ShopDisclaimer.module.css';

export default function ShopDisclaimer({ className = '' }) {
  return (
    <section className={`${styles.disclaimer} ${className}`.trim()} aria-label="Shop disclaimer">
      <div className={styles.disclaimerGlow} aria-hidden="true" />
      <div className={styles.disclaimerHeader}>
        <span className={styles.disclaimerBadge}>
          <span className={styles.disclaimerBadgeDot} aria-hidden="true" />
          Early Access
        </span>
        <h2 className={styles.disclaimerTitle}>Built with passion, not promises</h2>
        <p className={styles.disclaimerLead}>
          A quick heads-up before you explore the shop.
        </p>
      </div>

      <ul className={styles.disclaimerList}>
        <li className={styles.disclaimerItem}>
          <span className={styles.disclaimerIcon} aria-hidden="true">⚙️</span>
          <div>
            <strong className={styles.disclaimerItemTitle}>Under active development</strong>
            <p className={styles.disclaimerItemText}>
              The Phasmida shop and Smart Cloud are evolving fast.
              We don’t offer guarantees on availability or behavior just yet.
            </p>
          </div>
        </li>
        <li className={styles.disclaimerItem}>
          <span className={styles.disclaimerIcon} aria-hidden="true">🔧</span>
          <div>
            <strong className={styles.disclaimerItemTitle}>BYOH — Bring Your Own Hardware</strong>
            <p className={styles.disclaimerItemText}>
              We encourage users to source and own their devices.
              Our firmware and platform are designed to play nicely with what you already have.
            </p>
          </div>
        </li>
        <li className={styles.disclaimerItem}>
          <span className={styles.disclaimerIcon} aria-hidden="true">🌱</span>
          <div>
            <strong className={styles.disclaimerItemTitle}>Enthusiast project, not a corporate product</strong>
            <p className={styles.disclaimerItemText}>
              We build this out of love for terrariums and tech, with limited resources
              and a lot of care. Thanks for being part of the early journey.
            </p>
          </div>
        </li>
      </ul>
    </section>
  );
}