import Button from '@/app/components/Button';
import styles from '../page.module.css';

export default function AboutSection() {
  return (
    <section className={styles.section} id="about">
      <div className={`${styles.container} ${styles.split}`}>
        <div className={styles.cardImage} style={{ minHeight: 320, backgroundImage: "url('/assets/images/founder.jpg')" }} />
        <div>
          <p className={styles.sectionLabel}>WHO WE ARE</p>
          <h2 className={styles.sectionTitle}>An enthusiast crew, not a corporation.</h2>
          <p className={styles.sectionBody}>
            Phasmida is a tiny passion project. We write the cloud, the firmware and the docs ourselves, in the evenings and weekends, between feedings and misting. We keep terrariums, we breed species, and we are building the tool we always wanted &mdash; in the open, with anyone who wants to join in.
          </p>
          <div style={{ marginTop: '24px' }}>
            <Button variant="ghostDark" size="md" href="/about">
              Meet the crew
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
