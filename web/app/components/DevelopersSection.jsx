import Button from '@/app/components/Button';
import styles from '../page.module.css';

export default function DevelopersSection() {
  return (
    <section className={`${styles.section} ${styles.developersSection}`} id="developers">
      <div className={`${styles.container} ${styles.split}`}>
        <div>
          <p className={styles.sectionLabel}>FOR DEVELOPERS</p>
          <h2 className={styles.sectionTitle}>Open API. Your Data Is Yours.</h2>
          <p className={styles.sectionBody}>
            Pull telemetry into your own dashboards. Bring your own hardware. We are developers too - we hate locked ecosystems as much as you do.
          </p>
          <Button variant="ghostDark" size="md" href="/developers">
            Read the API docs
          </Button>
        </div>
        <pre className={styles.cardBody} style={{ background: '#1c1c1a', color: '#e8e6e1', borderRadius: 10 }}>
{`GET /v1/devices/{deviceId}/telemetry
Authorization: Bearer <api_key>

200 OK
{
  "temperature": 26.4,
  "humidity": 78.2,
  "timestamp": "2026-04-26T10:42:00Z"
}`}
        </pre>
      </div>
    </section>
  );
}
