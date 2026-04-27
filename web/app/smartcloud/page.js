import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';

export const metadata = {
  title: 'Smart Cloud - Phasmida',
  description: 'Real-time terrarium monitoring. Built for what lives inside the glass.',
};

export default function SmartCloudPage() {
  return (
    <>
      <Header />
      <main style={{ minHeight: '100vh', padding: '48px 24px', maxWidth: '1200px', margin: '0 auto', backgroundColor: '#ffffff' }}>
      <h1 style={{ fontSize: '2.5rem', marginBottom: '24px' }}>Smart Cloud</h1>
      <p style={{ fontSize: '1.125rem', color: '#5a5a54', marginBottom: '32px' }}>
        Real-time terrarium monitoring with intelligent insights and live dashboards.
      </p>
      <section style={{ marginBottom: '48px' }}>
        <h2 style={{ fontSize: '1.875rem', marginBottom: '16px' }}>Features</h2>
        <p>Terrarium-specific sensing, reliable daily insights, easy pairing, and continuous awareness.</p>
      </section>
      <section>
        <h2 style={{ fontSize: '1.875rem', marginBottom: '16px' }}>Getting Started</h2>
        <p>Power on your Smart Cloud device, connect to Wi-Fi, and start monitoring in seconds.</p>
      </section>
    </main>
      <Footer />
    </>
  );
}
