import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';

export const metadata = {
  title: 'About - Phasmida',
  description: 'The story behind Phasmida Smart Cloud and terrarium monitoring.',
};

export default function AboutPage() {
  return (
    <>
      <Header />
      <main style={{ minHeight: '100vh', padding: '48px 24px', maxWidth: '1200px', margin: '0 auto', backgroundColor: '#ffffff' }}>
      <h1 style={{ fontSize: '2.5rem', marginBottom: '24px' }}>About Phasmida</h1>
      <p style={{ fontSize: '1.125rem', color: '#5a5a54', marginBottom: '32px' }}>
        Built by someone who actually keeps terrariums.
      </p>
      <section style={{ marginBottom: '48px' }}>
        <h2 style={{ fontSize: '1.875rem', marginBottom: '16px' }}>Our Story</h2>
        <p>Phasmida began with species-first field experience, not trend-chasing hardware. We understand what it takes to keep terrariums healthy and thriving.</p>
      </section>
      <section style={{ marginBottom: '48px' }}>
        <h2 style={{ fontSize: '1.875rem', marginBottom: '16px' }}>Our Values</h2>
        <ul style={{ listStyle: 'disc', paddingLeft: '24px', lineHeight: '1.8' }}>
          <li>EU-native orientation: Built and operated from within the EU</li>
          <li>Phasmida firmware: Every device ships with validated software</li>
          <li>Quality process: Devices are tested before shipping</li>
          <li>Real support: You are talking to the people who built it</li>
        </ul>
      </section>
    </main>
      <Footer />
    </>
  );
}
