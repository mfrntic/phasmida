'use client';

import Link from 'next/link';
import styles from './page.module.css';

export default function BlogPostCard({ post, featured = false }) {
  const formattedDate = new Date(post.publishedAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  if (featured) {
    return (
      <div className={styles.cardFeatured}>
        <div className={styles.cardFeaturedImage} style={{ backgroundImage: `url(${post.image})` }} />
        <div className={styles.cardFeaturedBody}>
          <div className={styles.cardFeaturedMeta}>
            <span className={styles.cardBadge}>{post.category}</span>
            <span className={styles.cardDate}>{formattedDate}</span>
          </div>
          <h3 className={styles.cardFeaturedTitle}>{post.title}</h3>
          <p className={styles.cardExcerpt}>{post.excerpt}</p>
          <div className={styles.cardFooter}>
            <Link href={`/blog/${post.slug}`} className={styles.cardLink}>
              Read more →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.card}>
      <div className={styles.cardImage} style={{ backgroundImage: `url(${post.image})` }} />
      <div className={styles.cardBody}>
        <div className={styles.cardMeta}>
          <span className={styles.cardDate}>{formattedDate}</span>
          <span>·</span>
          <span>{post.category}</span>
        </div>
        <h3 className={styles.cardTitle}>{post.title}</h3>
        <p className={styles.cardText}>{post.excerpt}</p>
        <Link href={`/blog/${post.slug}`} className={styles.cardLink}>
          Read more →
        </Link>
      </div>
    </div>
  );
}
