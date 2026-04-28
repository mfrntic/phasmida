import Button from '@/app/components/Button';
import styles from '../page.module.css';

export default function WhyBuiltSection() {
  return (
    <section className={`${styles.section} ${styles.sectionAlt}`}>
      <div className={`${styles.container} ${styles.split}`}>
        <div>
          <p className={styles.sectionLabel}>WHY WE BUILT THIS</p>
          <h2 className={styles.sectionTitle}>Precise Readings. Live View. From Anywhere.</h2>
          <p className={styles.sectionBody}>
            We wanted to know what is actually happening inside our bioactive setups &mdash; exact temperature, exact humidity &mdash; and see it from wherever we are. That is the whole idea. Smart Cloud makes it work.
          </p>
          <div style={{ marginTop: '32px' }}>
            <Button variant="ghostDark" size="md" href="/smartcloud">
              Explore Smart Cloud
            </Button>
          </div>
        </div>
        <div className={styles.visualCard}>
          <div className={styles.liveReadout}>
            <span className={styles.liveDot} />
            <span>26.4&deg;C</span>
            <span className={styles.liveReadoutSep}>&middot;</span>
            <span>78% RH</span>
            <span className={styles.liveReadoutSep}>&middot;</span>
            <span>Live</span>
          </div>
        </div>
      </div>
    </section>
  );
}
