import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';

export const metadata = {
  title: 'Developers - Phasmida',
  description: 'Build on top of Smart Cloud with our API and developer tools.',
};

export default function DevelopersPage() {
  return (
    <>
      <Header />
      <main style={{ minHeight: '100vh', padding: '48px 24px', maxWidth: '1200px', margin: '0 auto', backgroundColor: '#ffffff' }}>
      <h1 style={{ fontSize: '2.5rem', marginBottom: '24px' }}>For Developers</h1>
      <p style={{ fontSize: '1.125rem', color: '#5a5a54', marginBottom: '32px' }}>
        A focused API for telemetry, integrations, and controlled integrations.
      </p>
      <section style={{ marginBottom: '48px' }}>
        <h2 style={{ fontSize: '1.875rem', marginBottom: '16px' }}>API Documentation</h2>
        <p>Access real-time device telemetry and manage your Smart Cloud deployments programmatically.</p>
        <pre style={{
          background: '#1c1c1a',
          color: '#e8e6e1',
          padding: '16px',
          borderRadius: '8px',
          overflow: 'auto',
          marginTop: '16px'
        }}>
{`GET /v1/devices/{deviceId}/telemetry
Authorization: Bearer <api_key>

200 OK
{
  "temperature": 26.4,
  "humidity": 78.2,
  "timestamp": "2026-04-26T10:42:00Z"
}`}
        </pre>
      </section>
    </main>
      <Footer />
    </>
  );
}
