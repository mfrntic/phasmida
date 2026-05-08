'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FiClock, FiZap, FiDroplet, FiTrash2, FiHeart, FiFileText } from 'react-icons/fi';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import { relativeTime } from '../biosystems/utils';
import AddCareEntryModal from './AddCareEntryModal';
import styles from '../portal.module.css';
import { usePortalPolling } from '@/lib/use-portal-polling';

const TAG_META = {
  feed: { label: 'Fed', icon: FiDroplet },
  clean: { label: 'Cleaned', icon: FiTrash2 },
  vet: { label: 'Vet visit', icon: FiHeart },
  note: { label: 'Note', icon: FiFileText },
};

export default function CareLogPanel({ biosystemId }) {
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const [entries, setEntries] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const inFlightRef = useRef(false);

  const fetchEntries = useCallback(async () => {
    if (!biosystemId || !coreApiBaseUrl) return;
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const res = await authedFetch(`${coreApiBaseUrl}/biosystem/${biosystemId}/care-log?limit=5`);
      if (res.ok) {
        const body = await res.json();
        setEntries(body.entries ?? []);
      }
    } finally {
      inFlightRef.current = false;
    }
  }, [biosystemId, authedFetch, coreApiBaseUrl]);

  useEffect(() => {
    queueMicrotask(() => {
      setIsLoading(true);
      void fetchEntries().finally(() => setIsLoading(false));
    });
  }, [fetchEntries]);

  usePortalPolling({
    enabled: !!biosystemId,
    intervalMs: 30000,
    run: fetchEntries,
    refreshOnVisible: true,
  });

  const handleSuccess = useCallback((newEntry) => {
    if (newEntry && newEntry.id) {
      setEntries((prev) => [newEntry, ...prev].slice(0, 5));
    }
    setShowModal(false);
  }, []);

  return (
    <>
      <article className={styles.activityCard}>
        <header className={styles.alertsHead}>
          <p className={styles.panelTitle}><FiClock aria-hidden="true" /> Quick care log</p>
        </header>

        {isLoading ? (
          <ul className={styles.timeline}>
            {[0, 1, 2].map((i) => (
              <li key={i} className={styles.timelineItem} style={{ opacity: 0.4 }}>
                <span className={styles.timelineDot} />
                <span>Loading…</span>
              </li>
            ))}
          </ul>
        ) : entries.length === 0 ? (
          <p style={{ fontSize: '13px', color: 'var(--portal-text-muted)', margin: 0 }}>
            No care entries yet.
          </p>
        ) : (
          <ul className={styles.timeline}>
            {entries.map((entry) => {
              const meta = TAG_META[entry.tag] ?? TAG_META.note;
              const Icon = meta.icon;
              return (
                <li key={entry.id} className={styles.timelineItem}>
                  <span className={styles.timelineDot} />
                  <Icon aria-hidden="true" style={{ flexShrink: 0 }} />
                  <span style={{ flex: 1 }}>
                    <strong>{meta.label}</strong>
                    {entry.note ? (
                      <span
                        title={entry.note}
                        style={{ marginLeft: '6px', opacity: 0.75 }}
                      >
                        {entry.note.length > 60 ? `${entry.note.slice(0, 60)}…` : entry.note}
                      </span>
                    ) : null}
                  </span>
                  <span style={{ fontSize: '11px', opacity: 0.55, flexShrink: 0 }}>
                    {relativeTime(entry.occurred_at)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        <button
          type="button"
          className={styles.ghostButton}
          onClick={() => setShowModal(true)}
          disabled={!biosystemId}
        >
          <FiZap aria-hidden="true" /> Add care entry
        </button>
      </article>

      {showModal && biosystemId ? (
        <AddCareEntryModal
          biosystemId={biosystemId}
          onSuccess={handleSuccess}
          onClose={() => setShowModal(false)}
        />
      ) : null}
    </>
  );
}
