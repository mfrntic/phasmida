import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';
import BlogPageContent from './BlogPageContent';
import PageHero from '@/app/components/PageHero';
import styles from './page.module.css';

export const metadata = {
  title: 'Blog - Phasmida',
  description: 'Terrarium care guides and knowledge articles from Phasmida.',
};

export const dynamic = 'force-dynamic';

async function loadBlogData() {
  try {
    const [postsRes, categoriesRes] = await Promise.all([
      fetch(`${process.env.NEXTAUTH_URL || 'http://localhost:3000'}/api/v1/blog/posts?locale=en&limit=100`, {
        cache: 'no-store',
      }),
      fetch(`${process.env.NEXTAUTH_URL || 'http://localhost:3000'}/api/v1/blog/categories`, {
        cache: 'no-store',
      }),
    ]);

    if (!postsRes.ok || !categoriesRes.ok) {
      throw new Error('Failed to fetch blog data');
    }

    const postsData = await postsRes.json();
    const categoriesData = await categoriesRes.json();

    return {
      posts: Array.isArray(postsData.data) ? postsData.data : [],
      categories: Array.isArray(categoriesData.data) ? categoriesData.data : [],
    };
  } catch (error) {
    console.error('[BlogPage] Failed to load blog data:', error?.message || error);
    return {
      posts: [],
      categories: [],
    };
  }
}

export default async function BlogPage() {
  const { posts, categories } = await loadBlogData();

  // Sort by date descending
  const sortedPosts = [...posts].sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
  const allPosts = sortedPosts;

  return (
    <>
      <Header />
      <PageHero 
        eyebrow="KNOWLEDGE HUB"
        title="Terrarium Care Guides & Insights"
      />
      <main className={styles.page}>
        <div className={styles.container}>
          <BlogPageContent
            initialPosts={allPosts}
            categories={categories}
          />
        </div>
      </main>
      <Footer />
    </>
  );
}
