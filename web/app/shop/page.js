import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';

export const metadata = {
  title: 'Shop - Phasmida',
  description: 'Smart Cloud devices and bio supplies for terrarium monitoring.',
};

export default function ShopPage() {
  return (
    <>
      <Header />
      <main style={{ minHeight: '100vh', padding: '48px 24px', maxWidth: '1200px', margin: '0 auto', backgroundColor: '#ffffff' }}>
        <h1 style={{ fontSize: '2.5rem', marginBottom: '24px' }}>Shop</h1>
        <p style={{ fontSize: '1.125rem', color: '#5a5a54', marginBottom: '48px' }}>
          Everything you need for your terrariums - smart devices and premium bio supplies.
        </p>

        <section style={{ marginBottom: '64px' }}>
          <h2 style={{ fontSize: '1.875rem', marginBottom: '16px' }}>Smart Components</h2>
          <p style={{ marginBottom: '24px' }}>Phasmida firmware. Smart Cloud-ready. Pre-release waitlist is open.</p>
          <p>Live telemetry and reliable enclosure awareness for your terrariums.</p>
        </section>

        <section style={{ marginBottom: '48px' }}>
          <h2 style={{ fontSize: '1.875rem', marginBottom: '16px' }}>Bio Supplies</h2>
          <p style={{ marginBottom: '24px' }}>
            Premium bio supplies for healthy enclosures. Substrates, oak leaf litter, springtails, and isopods packed in signature yellow pouches.
          </p>
          <p>Carefully selected and tested for quality and effectiveness.</p>
        </section>
      </main>
      <Footer />
    </>
  );
}
