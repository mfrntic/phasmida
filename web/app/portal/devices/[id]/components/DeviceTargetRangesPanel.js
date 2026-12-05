'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { FiCheck, FiChevronDown, FiChevronUp, FiRotateCcw, FiSave, FiSliders } from 'react-icons/fi';
import styles from '../../../portal.module.css';
import TargetRangesField from '../../../biosystems/[id]/TargetRangesField';
import { TARGET_PRESETS, cleanTargets, toEditableTargets } from '../../../biosystems/[id]/targetPresets';

/**
 * Target ranges live on the biosystem, but are edited here too so the user
 * does not have to leave the device. Saving updates the biosystem, so every
 * device in it shares the same ranges.
 */
export default function DeviceTargetRangesPanel({ biosystem, authedFetch, coreApiBaseUrl, onSaved }) {
  const initial = useMemo(() => toEditableTargets(biosystem?.targets), [biosystem?.targets]);
  const [targets, setTargets] = useState(initial);
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedFlash, setSavedFlash] = useState(false);

  // Pick up changes saved elsewhere (biosystem page, websocket refresh) while
  // the user has no unsaved edits of their own here.
  const [syncedFrom, setSyncedFrom] = useState(initial);
  if (syncedFrom !== initial) {
    const hadEdits = JSON.stringify(targets) !== JSON.stringify(syncedFrom);
    setSyncedFrom(initial);
    if (!hadEdits) setTargets(initial);
  }

  useEffect(() => {
    if (!savedFlash) return undefined;
    const timer = setTimeout(() => setSavedFlash(false), 1800);
    return () => clearTimeout(timer);
  }, [savedFlash]);

  const isDirty = JSON.stringify(targets) !== JSON.stringify(initial);

  const setTargetField = useCallback((index, key, value) => {
    setTargets((prev) => {
      const next = prev.slice();
      next[index] = { ...next[index], [key]: value };
      return next;
    });
  }, []);

  const addTarget = useCallback((preset) => {
    setTargets((prev) => [
      ...prev,
      preset ? { ...preset } : { metric: '', min: '', max: '', unit: '', unitFactor: null, precision: null },
    ]);
  }, []);

  const removeTarget = useCallback((index) => {
    setTargets((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const handleSave = useCallback(async () => {
    if (!biosystem?.id || !coreApiBaseUrl) return;
    setError('');
    setIsSaving(true);
    try {
      const res = await authedFetch(`${coreApiBaseUrl}/biosystem/${biosystem.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ targets: cleanTargets(targets) }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error?.message || body?.message || 'Failed to save target ranges');
        return;
      }
      onSaved?.(body || { ...biosystem, targets: cleanTargets(targets) });
      setSavedFlash(true);
    } catch {
      setError('Network error — please try again');
    } finally {
      setIsSaving(false);
    }
  }, [authedFetch, biosystem, coreApiBaseUrl, onSaved, targets]);

  if (!biosystem?.id) return null;

  const availablePresets = TARGET_PRESETS.filter((p) => !targets.some((t) => t.metric === p.metric));
  const biosystemName = biosystem.label || biosystem.name || 'this biosystem';
  const count = initial.length;

  return (
    <section className={styles.deviceTimezonePanel} aria-label="Target ranges">
      <div className={styles.deviceTargetsHead}>
        <div>
          <p className={styles.deviceTargetsTitle}>
            <FiSliders aria-hidden="true" /> Target ranges
            <span className={styles.deviceTargetsCount}>
              {count === 0 ? 'none set' : `${count} ${count === 1 ? 'metric' : 'metrics'}`}
            </span>
          </p>
          <p className={styles.deviceTimezoneHint}>
            Shared by all devices in{' '}
            <Link href={`/portal/biosystems/${biosystem.id}`}>{biosystemName}</Link>.
          </p>
        </div>
        <button
          type="button"
          className={styles.bsSecondaryBtn}
          onClick={() => setIsOpen((v) => !v)}
          aria-expanded={isOpen}
        >
          {isOpen ? <FiChevronUp aria-hidden="true" /> : <FiChevronDown aria-hidden="true" />}
          {isOpen ? 'Close' : 'Edit'}
        </button>
      </div>

      {isOpen ? (
        <>
          <TargetRangesField
            targets={targets}
            availablePresets={availablePresets}
            addTarget={addTarget}
            removeTarget={removeTarget}
            setTargetField={setTargetField}
          />

          {error ? <p className={styles.bsError}>{error}</p> : null}

          <div className={styles.bsFormActions}>
            {savedFlash ? (
              <span className={styles.bsSavedBadge}>
                <FiCheck aria-hidden="true" /> Saved
              </span>
            ) : null}
            <button
              type="button"
              className={styles.bsSecondaryBtn}
              onClick={() => { setTargets(initial); setError(''); }}
              disabled={isSaving || !isDirty}
            >
              <FiRotateCcw aria-hidden="true" /> Reset
            </button>
            <button
              type="button"
              className={styles.bsPrimaryBtn}
              onClick={() => { void handleSave(); }}
              disabled={isSaving || !isDirty}
            >
              <FiSave aria-hidden="true" /> {isSaving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </>
      ) : null}
    </section>
  );
}
