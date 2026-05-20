'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FiClock, FiPlus, FiDroplet, FiTrash2, FiHeart, FiFileText, FiX, FiEdit2 } from 'react-icons/fi';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import { relativeTime } from '../biosystems/utils';
import AddCareEntryModal from './AddCareEntryModal';
import styles from '../portal.module.css';

const PANEL_LIMIT = 5;

function sortEntriesNewestFirst(list) {
  if (!Array.isArray(list)) return [];
  return [...list].sort((a, b) => new Date(b?.occurred_at || 0).getTime() - new Date(a?.occurred_at || 0).getTime());
}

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
  const [editingEntry, setEditingEntry] = useState(null);
  const [deletingEntryId, setDeletingEntryId] = useState(null);
  const inFlightRef = useRef(false);

  const fetchEntries = useCallback(async () => {
    if (!biosystemId || !coreApiBaseUrl) return;
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const res = await authedFetch(`${coreApiBaseUrl}/biosystem/${biosystemId}/care-log?limit=${PANEL_LIMIT}`);
      if (res.ok) {
        const body = await res.json();
        setEntries(sortEntriesNewestFirst(body.entries ?? []).slice(0, PANEL_LIMIT));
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

  const handleSuccess = useCallback((newEntry) => {
    if (newEntry && newEntry.id) {
      setEntries((prev) => {
        const withoutExisting = prev.filter((entry) => entry.id !== newEntry.id);
        return sortEntriesNewestFirst([newEntry, ...withoutExisting]).slice(0, PANEL_LIMIT);
      });
    }
    setEditingEntry(null);
    setShowModal(false);
  }, []);

  const openCreateModal = useCallback(() => {
    setEditingEntry(null);
    setShowModal(true);
  }, []);

  const openEditModal = useCallback((entry) => {
    if (!entry?.id) return;
    setEditingEntry(entry);
    setShowModal(true);
  }, []);

  const handleDeleteEntry = useCallback(async (entryId) => {
    if (!entryId || !coreApiBaseUrl || !biosystemId) return;
    setDeletingEntryId(entryId);
    try {
      const response = await authedFetch(`${coreApiBaseUrl}/biosystem/${biosystemId}/care-log/${entryId}`, {
        method: 'DELETE'
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        const message = payload?.error?.message || 'Failed to delete entry';
        throw new Error(message);
      }
      setEntries((prev) => prev.filter((entry) => entry.id !== entryId));
    } catch (err) {
      console.error('Failed to delete care log entry:', err);
    } finally {
      setDeletingEntryId(null);
    }
  }, [authedFetch, coreApiBaseUrl, biosystemId]);

  return (
    <>
      <article className={styles.activityCard}>
        <header className={styles.alertsHead}>
          <p className={styles.panelTitle}><FiClock aria-hidden="true" /> Quick care log</p>
          <button
            type="button"
            className={styles.careLogAddButton}
            onClick={openCreateModal}
            disabled={!biosystemId}
            aria-label="Add care entry"
            title="Add care entry"
          >
            <FiPlus aria-hidden="true" />
            <span>ADD LOG ENTRY</span>
          </button>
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
                <li
                  key={entry.id}
                  className={styles.timelineItem}
                  onDoubleClick={() => openEditModal(entry)}
                  title="Double click to edit"
                >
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
                  <button
                    type="button"
                    className={styles.timelineDeleteButton}
                    onClick={() => openEditModal(entry)}
                    aria-label="Edit entry"
                    title="Edit"
                  >
                    <FiEdit2 aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={styles.timelineDeleteButton}
                    onClick={() => handleDeleteEntry(entry.id)}
                    disabled={deletingEntryId === entry.id}
                    aria-label="Delete entry"
                    title="Delete"
                  >
                    <FiX aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </article>

      {showModal && biosystemId ? (
        <AddCareEntryModal
          biosystemId={biosystemId}
          onSuccess={handleSuccess}
          onClose={() => {
            setShowModal(false);
            setEditingEntry(null);
          }}
          initialEntry={editingEntry}
        />
      ) : null}
    </>
  );
}
