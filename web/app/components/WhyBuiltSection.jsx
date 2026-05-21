import Button from '@/app/components/Button';
import styles from '../page.module.css';

export default function WhyBuiltSection() {
  return (
    <section className={`${styles.section} ${styles.sectionAlt}`}>
      <div className={`${styles.container} ${styles.split}`}>
        <div>
          <p className={styles.sectionLabel}>WHY WE BUILD THIS</p>
          <h2 className={styles.sectionTitle}>Built with passion, shared with everyone.</h2>
          <p className={styles.sectionBody}>
            We started Phasmida because we wanted to know what was really going on inside our own bioactive setups &mdash; exact temperature, exact humidity, from wherever we are. Then we thought: why keep it to ourselves? Smart Cloud is our love letter to the hobby, and you are invited in.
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
            {/* <span>Environment Data</span>
            <span className={styles.liveReadoutSep}>&middot;</span> */}
            <span>Live</span>
          </div>
        </div>
      </div>
    </section>
  );
}
