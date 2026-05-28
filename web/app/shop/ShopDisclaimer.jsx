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
        <h2 className={styles.disclaimerTitle}>Join early, get Hobby plan for free</h2>
        <p className={styles.disclaimerLead}>
          Register now as an early access user or tester and unlock the full cloud experience.
        </p>
      </div>

      <ul className={styles.disclaimerList}>
        <li className={styles.disclaimerItem}>
          <span className={styles.disclaimerIcon} aria-hidden="true">🎁</span>
          <div>
            <strong className={styles.disclaimerItemTitle}>Free Hobby plan for all early users</strong>
            <p className={styles.disclaimerItemText}>
              During Early Access, all testers and community members get the Hobby plan at no cost.
              You only need to sign up and start using it.
            </p>
          </div>
        </li>
        <li className={styles.disclaimerItem}>
          <span className={styles.disclaimerIcon} aria-hidden="true">🔧</span>
          <div>
            <strong className={styles.disclaimerItemTitle}>Everything is free except hardware</strong>
            <p className={styles.disclaimerItemText}>
              Phasmida is an open source project and all core features are available for free.
              You can order compatible hardware yourself, flash firmware from our public GitHub,
              claim your device, and connect it with your own API keys.
            </p>
          </div>
        </li>
        <li className={styles.disclaimerItem}>
          <span className={styles.disclaimerIcon} aria-hidden="true">🚀</span>
          <div>
            <strong className={styles.disclaimerItemTitle}>Pick DIY or plug-and-play bundles</strong>
            <p className={styles.disclaimerItemText}>
              If you prefer out-of-the-box, we can order M5Stack hardware, provision device claim,
              install firmware with a bundled API key, pack it, and ship it ready to use.
              If you enjoy tinkering, you can do the same flow yourself with a bit of effort and technical know-how.
            </p>
          </div>
        </li>
      </ul>
    </section>
  );
}