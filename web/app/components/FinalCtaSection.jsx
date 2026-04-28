import Button from '@/app/components/Button';
import styles from '../page.module.css';

export default function FinalCtaSection() {
  return (
    <section className={styles.ctaFinal}>
      <div className={styles.container}>
        <p className={styles.sectionLabel}>GET STARTED</p>
        <h2 className={styles.sectionTitle}>Pick Your Way In.</h2>
        <div className={styles.ctaRow}>
          <Button variant="primary" size="lg" href="/smartcloud">
            Open Smart Cloud
          </Button>
          <Button variant="ghostLight" size="lg" href="/shop">
            Browse the shop
          </Button>
          <Button variant="ghostLight" size="lg" href="/developers">
            Read the API
          </Button>
        </div>
      </div>
    </section>
  );
}
