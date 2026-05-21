import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';
import BlogPostDetail from '../BlogPostDetail';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

async function getBlogPost(slug) {
  try {
    const res = await fetch(
      `${process.env.NEXTAUTH_URL || 'http://localhost:3000'}/api/v1/blog/posts/${slug}?locale=en`,
      { cache: 'no-store' }
    );

    if (!res.ok) {
      return null;
    }

    const data = await res.json();
    return data.data;
  } catch (error) {
    console.error('[BlogDetailPage] Failed to fetch post:', error);
    return null;
  }
}

async function getRelatedPosts(post) {
  try {
    const res = await fetch(
      `${process.env.NEXTAUTH_URL || 'http://localhost:3000'}/api/v1/blog/posts?locale=en&category=${post.category}&limit=100`,
      { cache: 'no-store' }
    );

    if (!res.ok) {
      return { prev: null, next: null };
    }

    const data = await res.json();
    const allPosts = Array.isArray(data.data) ? data.data : [];
    const publishedPosts = allPosts.filter((candidate) => {
      if (!candidate || candidate._id === post._id) {
        return false;
      }

      return candidate.published === true || candidate.status === 'published';
    });

    // Sort by date descending
    const sorted = publishedPosts.sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));

    // Find current post index
    const currentIndex = sorted.findIndex((p) => p._id === post._id);

    if (currentIndex === -1) {
      const combined = [...publishedPosts, post].sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
      const combinedIndex = combined.findIndex((p) => p._id === post._id);

      if (combinedIndex === -1) {
        return { prev: null, next: null };
      }

      return {
        prev: combinedIndex > 0 ? combined[combinedIndex - 1] : null,
        next: combinedIndex < combined.length - 1 ? combined[combinedIndex + 1] : null,
      };
    }

    return {
      prev: currentIndex > 0 ? sorted[currentIndex - 1] : null,
      next: currentIndex < sorted.length - 1 ? sorted[currentIndex + 1] : null,
    };
  } catch (error) {
    console.error('[BlogDetailPage] Failed to fetch related posts:', error);
    return { prev: null, next: null };
  }
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const post = await getBlogPost(slug);

  if (!post) {
    return {
      title: 'Post not found - Phasmida',
      description: 'This blog post could not be found.',
    };
  }

  return {
    title: `${post.title} - Phasmida Blog`,
    description: post.excerpt,
    openGraph: {
      title: post.title,
      description: post.excerpt,
      image: post.image,
      type: 'article',
      publishedTime: post.publishedAt,
    },
  };
}

export default async function BlogDetailPage({ params }) {
  const { slug } = await params;
  const post = await getBlogPost(slug);

  if (!post) {
    notFound();
  }

  const { prev, next } = await getRelatedPosts(post);

  return (
    <>
      <Header />
      <BlogPostDetail post={post} prevPost={prev} nextPost={next} />
      <Footer />
    </>
  );
}
