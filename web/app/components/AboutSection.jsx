import Button from '@/app/components/Button';
import styles from '../page.module.css';

export default function AboutSection() {
  return (
    <section className={styles.section} id="about">
      <div className={`${styles.container} ${styles.split}`}>
        <div className={styles.cardImage} style={{ minHeight: 320, backgroundImage: "url('/assets/images/founder.jpg')" }} />
        <div>
          <p className={styles.sectionLabel}>WHO WE ARE</p>
          <h2 className={styles.sectionTitle}>A Software Studio. Run by Keepers.</h2>
          <p className={styles.sectionBody}>
            Phasmida is a small software company. We build Smart Cloud, write the firmware, design the hardware, and answer support emails ourselves. We keep terrariums and breed species - which is why we knew exactly what was missing.
          </p>
          <div style={{ marginTop: '24px' }}>
            <Button variant="ghostDark" size="md" href="/about">
              Meet the studio
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
