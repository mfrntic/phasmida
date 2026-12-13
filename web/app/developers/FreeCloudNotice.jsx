import styles from './FreeCloudNotice.module.css';

export default function FreeCloudNotice({ className = '' }) {
  return (
    <section className={`${styles.disclaimer} ${className}`.trim()} aria-label="Smart Cloud is free">
      <div className={styles.disclaimerGlow} aria-hidden="true" />
      <div className={styles.disclaimerHeader}>
        <span className={styles.disclaimerBadge}>
          <span className={styles.disclaimerBadgeDot} aria-hidden="true" />
          Early Access
        </span>
        <h2 className={styles.disclaimerTitle}>Smart Cloud is free for everyone</h2>
        <p className={styles.disclaimerLead}>
          Create an account and get the full cloud experience. No subscription, no paid tier.
        </p>
      </div>

      <ul className={styles.disclaimerList}>
        <li className={styles.disclaimerItem}>
          <span className={styles.disclaimerIcon} aria-hidden="true">🎁</span>
          <div>
            <strong className={styles.disclaimerItemTitle}>Every cloud feature, free</strong>
            <p className={styles.disclaimerItemText}>
              Dashboard, history, camera stream, alerts and API keys are free for every account.
              You only need to sign up and start using it.
            </p>
          </div>
        </li>
        <li className={styles.disclaimerItem}>
          <span className={styles.disclaimerIcon} aria-hidden="true">🔧</span>
          <div>
            <strong className={styles.disclaimerItemTitle}>Bring your own hardware</strong>
            <p className={styles.disclaimerItemText}>
              All core features are free. Get the M5Stack parts from our{' '}
              <a href="/smartcloud#parts" style={{ color: 'inherit', textDecoration: 'underline' }}>parts list</a>,
              flash the public firmware from GitHub (free for personal and hobby use),
              and claim your device in Smart Cloud.
            </p>
          </div>
        </li>
      </ul>
    </section>
  );
}