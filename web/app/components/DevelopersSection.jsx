import Button from '@/app/components/Button';
import styles from '../page.module.css';

export default function DevelopersSection() {
  return (
    <section className={`${styles.section} ${styles.developersSection}`} id="developers">
      <div className={`${styles.container} ${styles.split}`}>
        <div>
          <p className={styles.sectionLabel}>FOR DEVELOPERS & TINKERERS</p>
          <h2 className={styles.sectionTitle}>Free API keys. Your data is yours.</h2>
          <p className={styles.sectionBody}>
            We give out free API keys to anyone curious enough to ask — hobbyists, students, makers, partners. Pull telemetry into your own dashboards, wire up your own hardware, build something weird. We are developers too, and we hate locked ecosystems. Just drop us a line so we can say hi.
          </p>
          <Button variant="ghostDark" size="md" href="/register">
            Grab a free API key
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
