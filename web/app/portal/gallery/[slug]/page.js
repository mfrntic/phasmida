'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import styles from '../gallery.module.css';

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function targetLabel(target) {
  const metric = String(target?.metric || '').replace(/[_.-]+/g, ' ').trim();
  return metric ? metric.replace(/\b\w/g, (char) => char.toUpperCase()) : 'Metric';
}

export default function PortalGalleryDetailPage() {
  const authedFetch = useAuthenticatedFetch();
  const params = useParams();
  const slug = params?.slug;

  const [biosystem, setBiosystem] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const run = async () => {
      if (!slug) return;
      const coreApiBaseUrl = getCoreApiBaseUrl();
      if (!coreApiBaseUrl) {
        setError('Core API URL is not configured.');
        setIsLoading(false);
        return;
      }

      try {
        const response = await authedFetch(`${coreApiBaseUrl}/biosystem/gallery/${encodeURIComponent(slug)}`, {
          method: 'GET',
          cache: 'no-store'
        });
        const payload = await parseJsonSafe(response);

        if (!response.ok) {
          setError(payload?.error?.message || payload?.message || 'Biosystem not found.');
          return;
        }

        setBiosystem(payload);
      } catch {
        setError('Failed to load biosystem.');
      } finally {
        setIsLoading(false);
      }
    };

    void run();
  }, [authedFetch, slug]);

  const targets = useMemo(() => Array.isArray(biosystem?.targets) ? biosystem.targets : [], [biosystem]);

  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        <Link href="/portal/gallery" className={styles.backLink}>Back to Gallery</Link>

        {isLoading ? <p className={styles.loading}>Loading biosystem...</p> : null}
        {error ? <p className={styles.error}>{error}</p> : null}

        {!isLoading && !error && biosystem ? (
          <>
            <header className={styles.hero}>
              <p className={styles.eyebrow}>Shared Biosystem</p>
              <h1 className={styles.title}>{biosystem.label}</h1>
              <p className={styles.sub}>
                by {biosystem.public_author_name || 'Community Member'}
                {biosystem.species ? ` · ${biosystem.species}` : ''}
              </p>
              <div className={styles.banner}>
                Portal read-only view. Only the owner can edit this biosystem.
              </div>
            </header>

            <div className={styles.cover}>
              {biosystem.hero_image_url ? (
                <img src={biosystem.hero_image_url} alt={`${biosystem.label} hero`} />
              ) : (
                <div className={styles.placeholder}>No hero image</div>
              )}
            </div>

            <section className={styles.detailGrid}>
              <article className={styles.panel}>
                <p className={styles.label}>Description</p>
                <p className={styles.value}>{biosystem.description || 'No description provided.'}</p>
              </article>

              <article className={styles.panel}>
                <p className={styles.label}>Connected devices</p>
                <p className={styles.value}>{biosystem.device_count || 0}</p>
              </article>

              <article className={styles.panel}>
                <p className={styles.label}>Targets</p>
                {targets.length === 0 ? (
                  <p className={styles.value}>No target ranges defined.</p>
                ) : (
                  <div>
                    {targets.map((target, index) => (
                      <p key={`${target.metric}-${index}`} className={styles.value}>
                        {targetLabel(target)}: {target.min ?? '-'} to {target.max ?? '-'} {target.unit || ''}
                      </p>
                    ))}
                  </div>
                )}
              </article>
            </section>
          </>
        ) : null}
      </div>
    </main>
  );
}
