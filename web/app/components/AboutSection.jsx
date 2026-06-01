import Button from '@/app/components/Button';
import styles from '../page.module.css';

export default function AboutSection() {
  return (
    <section className={styles.section} id="about">
      <div className={`${styles.container} ${styles.split}`}>
        <div className={styles.cardImage} style={{ minHeight: 320, backgroundImage: "url('/assets/images/founder.jpg')" }} />
        <div>
          <p className={styles.sectionLabel}>WHO I AM</p>
          <h2 className={styles.sectionTitle}>Built by a lifelong keeper and software developer.</h2>
          <p className={styles.sectionBody}>
            Phasmida is a tiny passion project. I write the cloud, the firmware and the docs myself, in the evenings and weekends, between feedings and misting. I keep terrariums, I breed species, and I am building the tool I always wanted &mdash; in the open, with anyone who wants to join in.
          </p>
          <div style={{ marginTop: '24px' }}>
            <Button variant="ghostDark" size="md" href="/about">
              Meet the founder
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
