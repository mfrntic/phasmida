import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';
import Hero from '@/app/components/Hero';
import WhyBuiltSection from '@/app/components/WhyBuiltSection';
import AudienceSection from '@/app/components/AudienceSection';
import SmartCloudSection from '@/app/components/SmartCloudSection';
import HardwareSection from '@/app/components/HardwareSection';
import DevelopersSection from '@/app/components/DevelopersSection';
import AboutSection from '@/app/components/AboutSection';
import TrustBarSection from '@/app/components/TrustBarSection';
import FinalCtaSection from '@/app/components/FinalCtaSection';
import { getDatabase } from '@/lib/mongo';
import styles from './page.module.css';

// ISR: revalidate homepage data from DB every hour
export const revalidate = 3600;

export default async function HomePage() {
  // Fetch live data from MongoDB directly (server component - no HTTP round-trip)
  let products = [];
  let homeDataAvailable = true;

  try {
    const db = await getDatabase();
    products = await db
      .collection('web.products')
      .find({
        category: 'smart-components',
        locale: 'en',
        $or: [{ available: true }, { waitlistOnly: true }],
      })
      .sort({ sortOrder: 1, createdAt: -1 })
      .limit(6)
      .toArray();
  } catch (error) {
    homeDataAvailable = false;
    console.error('[HomePage] Failed to load MongoDB homepage data:', error?.message || error);
  }

  return (
    <div className={styles.page}>
      <Header />

      <main>
        <Hero />
        <WhyBuiltSection />
        <AudienceSection />
        {/* <SmartCloudSection /> */}
        <HardwareSection products={products} homeDataAvailable={homeDataAvailable} />
        <DevelopersSection />
        <AboutSection />
        <TrustBarSection />
        <FinalCtaSection />
      </main>

      <Footer />
    </div>
  );
}
