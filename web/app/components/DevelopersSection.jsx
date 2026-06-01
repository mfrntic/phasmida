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
            Free API keys for hobbyists, students, makers and partners who want to pull telemetry into their own dashboards, wire up their own hardware, or build something new on top of Phasmida.
          </p>
          <div style={{ marginTop: 24, display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <Button variant="primary" size="md" href="/register">
              Grab a free API key
            </Button>
            <Button
              variant="ghostDark"
              size="md"
              href="https://api.phasmida.eu/swagger"
              target="_blank"
              rel="noopener noreferrer"
            >
              Open Swagger
            </Button>
          </div>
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
