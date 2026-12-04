'use client';

import { useCallback, useState } from 'react';
import { FiDroplet, FiTrash2, FiHeart, FiFileText, FiFeather, FiLayers, FiX } from 'react-icons/fi';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import styles from '../portal.module.css';

const TAGS = [
  { value: 'feed', label: 'Fed', icon: FiDroplet },
  { value: 'clean', label: 'Cleaned', icon: FiTrash2 },
  { value: 'soil_change', label: 'Soil change', icon: FiLayers },
  { value: 'planting', label: 'Planting', icon: FiFeather },
  { value: 'vet', label: 'Vet visit', icon: FiHeart },
  { value: 'note', label: 'Note', icon: FiFileText },
];

function nowLocalDatetime() {
  const now = new Date();
  now.setSeconds(0, 0);
  const timezoneOffsetMs = now.getTimezoneOffset() * 60 * 1000;
  return new Date(now.getTime() - timezoneOffsetMs).toISOString().slice(0, 16);
}

function toLocalDatetime(isoString) {
  if (!isoString) return nowLocalDatetime();
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return nowLocalDatetime();
  parsed.setSeconds(0, 0);
  const timezoneOffsetMs = parsed.getTimezoneOffset() * 60 * 1000;
  return new Date(parsed.getTime() - timezoneOffsetMs).toISOString().slice(0, 16);
}

export default function AddCareEntryModal({ biosystemId, onSuccess, onClose, initialEntry = null }) {
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();
  const isEditMode = Boolean(initialEntry?.id);

  const [selectedTag, setSelectedTag] = useState(
    initialEntry?.tag && TAGS.some((tag) => tag.value === initialEntry.tag)
      ? initialEntry.tag
      : 'feed'
  );
  const [note, setNote] = useState(initialEntry?.note ?? '');
  const [occurredAt, setOccurredAt] = useState(toLocalDatetime(initialEntry?.occurred_at));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = useCallback(async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError('');
    try {
      const endpoint = isEditMode
        ? `${coreApiBaseUrl}/biosystem/${biosystemId}/care-log/${initialEntry.id}`
        : `${coreApiBaseUrl}/biosystem/${biosystemId}/care-log`;

      const res = await authedFetch(endpoint, {
        method: isEditMode ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tag: selectedTag,
          note: note.trim() || null,
          occurred_at: new Date(occurredAt).toISOString(),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.error?.message || 'Failed to save entry');
        return;
      }
      const entry = await res.json();
      onSuccess({ ...entry, id: entry.id });
    } catch {
      setError(`Network error — failed to ${isEditMode ? 'update' : 'save'} entry`);
    } finally {
      setIsSubmitting(false);
    }
  }, [authedFetch, coreApiBaseUrl, biosystemId, selectedTag, note, occurredAt, onSuccess, isEditMode, initialEntry?.id]);

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '16px',
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        style={{
          background: 'var(--portal-card-bg)', border: '1px solid var(--portal-border)',
          borderRadius: 'var(--radius-md)', padding: '20px 22px', width: '100%', maxWidth: '380px',
          display: 'grid', gap: '14px',
        }}
      >
        <header className={styles.alertsHead}>
          <p className={styles.panelTitle}>{isEditMode ? 'Edit care entry' : 'Add care entry'}</p>
          <button type="button" className={styles.ghostButton} onClick={onClose} aria-label="Close">
            <FiX aria-hidden="true" />
          </button>
        </header>

        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '14px' }}>
          {/* Tag selector */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {TAGS.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                className={styles.ghostButton}
                onClick={() => setSelectedTag(value)}
                style={selectedTag === value ? {
                  borderColor: 'var(--portal-accent)',
                  background: 'color-mix(in oklab, var(--portal-accent) 12%, transparent)',
                  color: 'var(--portal-accent)',
                } : {}}
              >
                <Icon aria-hidden="true" /> {label}
              </button>
            ))}
          </div>

          {/* Note */}
          <div style={{ display: 'grid', gap: '4px' }}>
            <label style={{ fontSize: '12px', color: 'var(--portal-text-muted)' }}>
              Note <span style={{ opacity: 0.6 }}>(optional)</span>
            </label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="e.g. Fed 3 medium crickets"
              style={{
                background: 'var(--portal-surface-soft)', border: '1px solid var(--portal-border)',
                borderRadius: 'var(--radius-sm)', padding: '8px 10px', color: 'var(--portal-text)',
                fontSize: '13px', resize: 'vertical', fontFamily: 'inherit',
              }}
            />
            <span style={{ fontSize: '11px', color: 'var(--portal-text-muted)', textAlign: 'right' }}>
              {note.length}/500
            </span>
          </div>

          {/* When */}
          <div style={{ display: 'grid', gap: '4px' }}>
            <label style={{ fontSize: '12px', color: 'var(--portal-text-muted)' }}>
              When? <span style={{ opacity: 0.6 }}>(optional)</span>
            </label>
            <input
              type="datetime-local"
              value={occurredAt}
              onChange={(e) => setOccurredAt(e.target.value)}
              style={{
                background: 'var(--portal-surface-soft)', border: '1px solid var(--portal-border)',
                borderRadius: 'var(--radius-sm)', padding: '8px 10px', color: 'var(--portal-text)',
                fontSize: '13px', fontFamily: 'inherit',
              }}
            />
          </div>

          {error ? (
            <p style={{ fontSize: '12px', color: 'var(--portal-alert-critical, #e05)', margin: 0 }}>{error}</p>
          ) : null}

          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
            <button type="button" className={styles.ghostButton} onClick={onClose} disabled={isSubmitting}>
              Cancel
            </button>
            <button
              type="submit"
              className={styles.ghostButton}
              disabled={isSubmitting}
              style={{
                borderColor: 'var(--portal-accent)',
                background: 'color-mix(in oklab, var(--portal-accent) 12%, transparent)',
                color: 'var(--portal-accent)',
              }}
            >
              {isSubmitting ? (isEditMode ? 'Saving…' : 'Creating…') : (isEditMode ? 'Save changes' : 'Save entry')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
