'use client';

import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import styles from './page.module.css';

export default function BlogPostDetail({ post, prevPost, nextPost }) {
  const coverImage = post.image || post.images?.find((entry) => entry?.isCover)?.url || post.images?.[0]?.url || null;
  const formattedDate = new Date(post.publishedAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <article className={styles.page}>
      {coverImage && (
        <div className={styles.detailHero} style={{ backgroundImage: `url(${coverImage})` }} />
      )}

      <div className={styles.detailContainer}>
        <header className={styles.detailHeader}>
          <div className={styles.detailMeta}>
            <span className={styles.detailCategory}>{post.category}</span>
            <span>{formattedDate}</span>
            <span>·</span>
            <span className={styles.detailAuthor}>{post.author}</span>
          </div>
          <h1 className={styles.detailTitle}>{post.title}</h1>
        </header>

        <div className={styles.detailContent}>
          <ReactMarkdown remarkPlugins={[remarkGfm]}>
            {post.body}
          </ReactMarkdown>
        </div>

        {(prevPost || nextPost) && (
          <nav className={styles.detailNav}>
            <div className={styles.navTitle}>More Articles</div>
            <div className={styles.navGrid}>
              {prevPost && (
                <Link href={`/blog/${prevPost.slug}`} className={styles.navCard}>
                  <span className={styles.navCardLabel}>← Previous Article</span>
                  <span className={styles.navCardTitle}>{prevPost.title}</span>
                </Link>
              )}
              {nextPost && (
                <Link href={`/blog/${nextPost.slug}`} className={styles.navCard}>
                  <span className={styles.navCardLabel}>Next Article →</span>
                  <span className={styles.navCardTitle}>{nextPost.title}</span>
                </Link>
              )}
            </div>
          </nav>
        )}
      </div>
    </article>
  );
}
