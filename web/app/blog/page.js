import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';

export const metadata = {
  title: 'Blog - Phasmida',
  description: 'Terrarium care guides and knowledge articles from Phasmida.',
};

export default function BlogPage() {
  return (
    <>
      <Header />
      <main style={{ minHeight: '100vh', padding: '48px 24px', maxWidth: '1200px', margin: '0 auto', backgroundColor: '#ffffff' }}>
      <h1 style={{ fontSize: '2.5rem', marginBottom: '24px' }}>Knowledge Hub</h1>
      <p style={{ fontSize: '1.125rem', color: '#5a5a54', marginBottom: '32px' }}>
        Terrarium care guides, cultivation tips, and species-specific insights.
      </p>
      <section style={{ marginBottom: '48px' }}>
        <h2 style={{ fontSize: '1.875rem', marginBottom: '16px' }}>Featured Articles</h2>
        <p>Practical guidance with clear steps and no noise.</p>
      </section>
    </main>
      <Footer />
    </>
  );
}
