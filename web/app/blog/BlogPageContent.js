'use client';

import { useState, useMemo } from 'react';
import BlogPostCard from './BlogPostCard';
import styles from './page.module.css';

export default function BlogPageContent({ initialPosts, categories }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');

  // Filter posts based on search and category
  const filteredPosts = useMemo(() => {
    let filtered = initialPosts;

    // Filter by category
    if (activeCategory !== 'all') {
      filtered = filtered.filter((post) => post.category === activeCategory);
    }

    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (post) =>
          post.title.toLowerCase().includes(query) ||
          post.excerpt.toLowerCase().includes(query) ||
          post.body.toLowerCase().includes(query)
      );
    }

    return filtered;
  }, [initialPosts, searchQuery, activeCategory]);

  const hasResults = filteredPosts.length > 0;

  return (
    <>
      {/* Search & Filter Section */}
      <div className={styles.filterSection}>
        <div className={styles.searchBox}>
          <input
            type="text"
            placeholder="Search articles..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search blog posts"
          />
        </div>
      </div>

      {/* Category Tabs */}
      <div className={styles.categoryTabs}>
        <button
          className={`${styles.categoryTab} ${activeCategory === 'all' ? styles.active : ''} ${styles.categoryTabAll}`}
          onClick={() => setActiveCategory('all')}
        >
          All articles
        </button>
        {categories.map((cat) => (
          <button
            key={cat.slug}
            className={`${styles.categoryTab} ${activeCategory === cat.slug ? styles.active : ''}`}
            onClick={() => setActiveCategory(cat.slug)}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* All Posts Grid */}
      <section className={styles.allPostsSection}>
        {searchQuery || activeCategory !== 'all' ? (
          <> 
            <h2 className={styles.allPostsTitle}>
              {searchQuery
                ? `Search results for "${searchQuery}"`
                : categories.find((c) => c.slug === activeCategory)?.name || 'Articles'}
            </h2>
          </>
        ) : (
          <>
            <h2 className={styles.allPostsTitle}>Browse all posts</h2>
          </>
        )}

        {hasResults ? (
          <div className={styles.postsGrid}>
            {filteredPosts.map((post) => (
              <BlogPostCard key={post._id} post={post} featured={false} />
            ))}
          </div>
        ) : (
          <div style={{ padding: '48px 24px', textAlign: 'center', color: '#5a5a54' }}>
            <p style={{ fontSize: '1.125rem' }}>No articles found.</p>
            <button
              onClick={() => {
                setSearchQuery('');
                setActiveCategory('all');
              }}
              style={{
                marginTop: '12px',
                padding: '8px 16px',
                background: '#3d5a3e',
                color: '#ffffff',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '0.95rem',
                fontWeight: '500',
              }}
            >
              Clear filters
            </button>
          </div>
        )}
      </section>
    </>
  );
}
