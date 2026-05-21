import Button from '@/app/components/Button';
import styles from '../page.module.css';

export default function FinalCtaSection() {
  return (
    <section className={styles.ctaFinal}>
      <div className={styles.container}>
        <p className={styles.sectionLabel}>JOIN US</p>
        <h2 className={styles.sectionTitle}>Come build the cloud for keepers with us.</h2>
        <p className={styles.sectionBody} style={{ maxWidth: 680, margin: '0 auto 32px' }}>
          Whether you want to try Smart Cloud, grab a free API key, or partner up &mdash; we would love to hear from you. This project grows with every person who shows up.
        </p>
        <div className={styles.ctaRow}>
          <Button variant="primary" size="lg" href="/smartcloud">
            Open Smart Cloud
          </Button>
          <Button variant="ghostLight" size="lg" href="/register">
            Get a free API key
          </Button>
          <Button variant="ghostLight" size="lg" href="/shop">
            Have a look around
          </Button>
        </div>
      </div>
    </section>
  );
}
