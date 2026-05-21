'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import styles from './gallery.module.css';

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export default function PortalGalleryPage() {
  const authedFetch = useAuthenticatedFetch();
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [total, setTotal] = useState(0);

  useEffect(() => {
    const run = async () => {
      const coreApiBaseUrl = getCoreApiBaseUrl();
      if (!coreApiBaseUrl) {
        setError('Core API URL is not configured.');
        setIsLoading(false);
        return;
      }

      try {
        const response = await authedFetch(`${coreApiBaseUrl}/biosystem/gallery?limit=24&offset=0`, {
          method: 'GET',
          cache: 'no-store'
        });
        const payload = await parseJsonSafe(response);

        if (!response.ok) {
          setError(payload?.error?.message || payload?.message || 'Failed to load gallery.');
          return;
        }

        setItems(Array.isArray(payload?.items) ? payload.items : []);
        setTotal(Number.isFinite(payload?.total) ? payload.total : 0);
      } catch {
        setError('Failed to load gallery.');
      } finally {
        setIsLoading(false);
      }
    };

    void run();
  }, [authedFetch]);

  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        <header className={styles.hero}>
          <p className={styles.eyebrow}>Community Biosystems</p>
          <h1 className={styles.title}>Gallery</h1>
          <p className={styles.sub}>
            Portal gallery shows shared biosystems to registered users. Data is view-only for non-owners.
          </p>
        </header>

        <div className={styles.toolbar}>
          <p className={styles.meta}>{total} public biosystems</p>
          <Link href="/portal/biosystems" className={styles.backLink}>Back to My Biosystems</Link>
        </div>

        {isLoading ? <p className={styles.loading}>Loading gallery...</p> : null}
        {error ? <p className={styles.error}>{error}</p> : null}

        {!isLoading && !error && items.length === 0 ? (
          <p className={styles.empty}>No shared biosystems yet.</p>
        ) : null}

        {!isLoading && !error && items.length > 0 ? (
          <section className={styles.grid}>
            {items.map((item) => (
              <Link key={item.id} href={`/portal/gallery/${item.public_slug}`} className={styles.card}>
                <div className={styles.cover}>
                  {item.hero_image_url ? (
                    <img src={item.hero_image_url} alt={`${item.label} cover`} />
                  ) : (
                    <div className={styles.placeholder}>No hero image</div>
                  )}
                </div>
                <p className={styles.status}><span className={styles.dot} /> Shared</p>
                <h2 className={styles.cardTitle}>{item.label}</h2>
                <p className={styles.cardMeta}>by {item.public_author_name || 'Community Member'}</p>
                {item.species ? <p className={styles.cardMeta}>Species: {item.species}</p> : null}
                {item.description ? <p className={styles.cardDesc}>{item.description}</p> : null}
              </Link>
            ))}
          </section>
        ) : null}
      </div>
    </main>
  );
}
