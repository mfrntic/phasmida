import Button from '@/app/components/Button';
import { pillars } from '@/app/homepage-content';
import styles from '../page.module.css';

export default function SmartCloudSection() {
  return (
    <section className={styles.section} id="smart-cloud">
      <div className={styles.container}>
        <p className={styles.sectionLabel}>WHY SMART CLOUD</p>
        <h2 className={styles.sectionTitle}>Smart Cloud &mdash; Built Around Your Whole Collection.</h2>
        <div className={styles.grid4}>
          {pillars.map((pillar) => (
            <article className={styles.card} key={pillar.title}>
              <div className={styles.cardImage} style={{ backgroundImage: `url(${pillar.image})` }} />
              <div className={styles.cardBody}>
                <h3 className={styles.cardTitle}>{pillar.title}</h3>
                <p className={styles.sectionBody}>{pillar.text}</p>
              </div>
            </article>
          ))}
        </div>
        <div style={{ textAlign: 'center', marginTop: '32px' }}>
          <Button variant="primary" size="md" href="/smartcloud">
            Explore Smart Cloud
          </Button>
        </div>
      </div>
    </section>
  );
}
