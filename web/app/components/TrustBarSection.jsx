import styles from '../page.module.css';

export default function TrustBarSection() {
  return (
    <section className={styles.trustBar}>
      <div className={`${styles.container} ${styles.trustGrid}`}>
        <article>
          <h3 className={styles.trustTitle}>Made in the EU</h3>
          <p>Designed, assembled and shipped from within the EU.</p>
        </article>
        <article>
          <h3 className={styles.trustTitle}>Phasmida firmware</h3>
          <p>Our own software. No third-party cloud lock-in.</p>
        </article>
        <article>
          <h3 className={styles.trustTitle}>Tested before shipping</h3>
          <p>Each device runs through our bench before it leaves.</p>
        </article>
        <article>
          <h3 className={styles.trustTitle}>Talk to the makers</h3>
          <p>Support replies come from the people who built it.</p>
        </article>
      </div>
    </section>
  );
}
