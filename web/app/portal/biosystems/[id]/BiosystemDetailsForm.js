'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FiPlus, FiSave, FiX, FiTrash2, FiRotateCcw, FiCheck } from 'react-icons/fi';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import styles from '../../portal.module.css';

const BIOSYSTEM_TYPES = [
  { value: '', label: '— None —' },
  { value: 'bioactive', label: 'Bioactive' },
  { value: 'standard', label: 'Standard' },
  { value: 'arboreal', label: 'Arboreal' },
  { value: 'aquatic', label: 'Aquatic' },
  { value: 'desert', label: 'Desert' },
];

const TARGET_PRESETS = [
  { metric: 'temperature', min: 20, max: 30, unit: '°C' },
  { metric: 'humidity', min: 40, max: 80, unit: '%' },
  { metric: 'soil_moisture', min: 30, max: 60, unit: '%' },
  { metric: 'light', min: 0, max: 1000, unit: 'lx' },
];

function parseOneSpecies(part) {
  const paren = part.match(/^([^()]+)\(([^)]+)\)$/);
  if (paren) {
    return { latin: paren[1].trim(), common: paren[2].trim() };
  }
  const dash = part.split(' - ').map((p) => p.trim()).filter(Boolean);
  if (dash.length === 2) {
    return { latin: dash[0], common: dash[1] };
  }
  return { latin: part, common: '' };
}

function parseSpecies(raw) {
  return String(raw || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .map(parseOneSpecies);
}

function speciesArrayToString(arr) {
  return arr
    .map((s) => (s.common ? `${s.latin} (${s.common})` : s.latin))
    .join(', ');
}

function buildInitialState(biosystem) {
  return {
    label: biosystem?.label || biosystem?.name || '',
    speciesList: parseSpecies(biosystem?.species),
    biosystem_type: biosystem?.biosystem_type || '',
    description: biosystem?.description || '',
    targets: Array.isArray(biosystem?.targets)
      ? biosystem.targets.map((t) => ({
        metric: t.metric ?? '',
        min: t.min ?? '',
        max: t.max ?? '',
        unit: t.unit ?? '',
      }))
      : [],
  };
}

function toNumberOrNull(value) {
  if (value === '' || value === null || value === undefined) return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export default function BiosystemDetailsForm({ biosystem, onSaved }) {
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const initial = useMemo(() => buildInitialState(biosystem), [biosystem]);
  const [form, setForm] = useState(initial);
  const [speciesDraft, setSpeciesDraft] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedFlash, setSavedFlash] = useState(false);

  useEffect(() => {
    setForm(initial);
    setSpeciesDraft('');
    setError('');
  }, [initial]);

  const isDirty = useMemo(
    () => JSON.stringify(form) !== JSON.stringify(initial),
    [form, initial]
  );

  const setField = useCallback((key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  }, []);

  const commitSpeciesDraft = useCallback(() => {
    const trimmed = speciesDraft.trim();
    if (!trimmed) return;
    const parsed = parseOneSpecies(trimmed);
    setForm((prev) => ({ ...prev, speciesList: [...prev.speciesList, parsed] }));
    setSpeciesDraft('');
  }, [speciesDraft]);

  const removeSpecies = useCallback((index) => {
    setForm((prev) => ({
      ...prev,
      speciesList: prev.speciesList.filter((_, i) => i !== index),
    }));
  }, []);

  const handleSpeciesKey = useCallback((event) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      commitSpeciesDraft();
    } else if (event.key === 'Backspace' && !speciesDraft) {
      setForm((prev) => ({
        ...prev,
        speciesList: prev.speciesList.slice(0, -1),
      }));
    }
  }, [commitSpeciesDraft, speciesDraft]);

  const setTargetField = useCallback((index, key, value) => {
    setForm((prev) => {
      const next = prev.targets.slice();
      next[index] = { ...next[index], [key]: value };
      return { ...prev, targets: next };
    });
  }, []);

  const addTarget = useCallback((preset) => {
    setForm((prev) => ({
      ...prev,
      targets: [...prev.targets, preset ? { ...preset } : { metric: '', min: '', max: '', unit: '' }],
    }));
  }, []);

  const removeTarget = useCallback((index) => {
    setForm((prev) => ({
      ...prev,
      targets: prev.targets.filter((_, i) => i !== index),
    }));
  }, []);

  const handleReset = useCallback(() => {
    setForm(initial);
    setSpeciesDraft('');
    setError('');
  }, [initial]);

  const handleSubmit = useCallback(async (event) => {
    event.preventDefault();
    setError('');

    let speciesList = form.speciesList;
    const draft = speciesDraft.trim();
    if (draft) {
      speciesList = [...speciesList, parseOneSpecies(draft)];
    }

    const label = form.label.trim();
    if (!label) {
      setError('Label is required');
      return;
    }

    const cleanedTargets = form.targets
      .map((t) => ({
        metric: String(t.metric || '').trim(),
        min: toNumberOrNull(t.min),
        max: toNumberOrNull(t.max),
        unit: String(t.unit || '').trim() || null,
      }))
      .filter((t) => t.metric);

    const payload = {
      label,
      species: speciesArrayToString(speciesList) || null,
      biosystem_type: form.biosystem_type || null,
      description: form.description.trim() || null,
      targets: cleanedTargets,
    };

    setIsSaving(true);
    try {
      const res = await authedFetch(`${coreApiBaseUrl}/biosystem/${biosystem.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.error?.message || body?.message || 'Failed to save biosystem');
        return;
      }
      const updated = await res.json().catch(() => null);
      setSpeciesDraft('');
      onSaved?.(updated || { ...biosystem, ...payload });
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 1800);
    } catch {
      setError('Network error — please try again');
    } finally {
      setIsSaving(false);
    }
  }, [authedFetch, coreApiBaseUrl, biosystem, form, speciesDraft, onSaved]);

  const availablePresets = TARGET_PRESETS.filter(
    (p) => !form.targets.some((t) => t.metric === p.metric)
  );

  return (
    <form onSubmit={handleSubmit} className={styles.bsForm}>
      <header className={styles.bsFormHeader}>
        <div className={styles.bsFormHeaderTitle}>
          <span className={styles.bsFormHeaderEyebrow}>Biosystem details</span>
          <span className={styles.bsFormHeaderHint}>
            Edit identification, environment targets and notes.
          </span>
        </div>
        <div className={styles.bsFormActions}>
          {savedFlash ? (
            <span className={styles.bsSavedBadge}>
              <FiCheck aria-hidden="true" /> Saved
            </span>
          ) : null}
          <button
            type="button"
            className={styles.bsSecondaryBtn}
            onClick={handleReset}
            disabled={!isDirty || isSaving}
            title="Discard changes"
          >
            <FiRotateCcw aria-hidden="true" /> Reset
          </button>
          <button
            type="submit"
            className={styles.bsPrimaryBtn}
            disabled={!isDirty || isSaving}
          >
            <FiSave aria-hidden="true" /> {isSaving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </header>

      <div className={styles.bsBody}>
        <div className={styles.bsRow2}>
          <div className={styles.bsField}>
            <label className={styles.bsLabel} htmlFor="bs-label">Label</label>
            <input
              id="bs-label"
              type="text"
              className={styles.bsInput}
              value={form.label}
              onChange={(e) => setField('label', e.target.value)}
              maxLength={120}
              required
            />
          </div>
          <div className={styles.bsField}>
            <label className={styles.bsLabel} htmlFor="bs-type">Type</label>
            <select
              id="bs-type"
              className={styles.bsSelect}
              value={form.biosystem_type}
              onChange={(e) => setField('biosystem_type', e.target.value)}
            >
              {BIOSYSTEM_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className={styles.bsField}>
          <label className={styles.bsLabel}>Species</label>
          <div className={styles.bsTagList}>
            {form.speciesList.map((sp, idx) => (
              <span key={`${sp.latin}-${idx}`} className={styles.bsTag}>
                <span className={styles.bsTagLatin}>{sp.latin}</span>
                {sp.common ? <span className={styles.bsTagCommon}>{sp.common}</span> : null}
                <button
                  type="button"
                  className={styles.bsTagRemove}
                  onClick={() => removeSpecies(idx)}
                  aria-label={`Remove ${sp.latin}`}
                >
                  <FiX aria-hidden="true" />
                </button>
              </span>
            ))}
            <input
              type="text"
              className={styles.bsTagInput}
              value={speciesDraft}
              onChange={(e) => setSpeciesDraft(e.target.value)}
              onKeyDown={handleSpeciesKey}
              onBlur={commitSpeciesDraft}
              placeholder={form.speciesList.length === 0 ? 'Add species, e.g. Phasmida (Stick insect)' : 'Add another…'}
            />
          </div>
          <span className={styles.bsHint}>
            Press <code>Enter</code> or <code>,</code> to add. Format: <code>Latin (Common)</code> or <code>Latin - Common</code>.
          </span>
        </div>

        <div className={styles.bsField}>
          <label className={styles.bsLabel} htmlFor="bs-description">Description</label>
          <textarea
            id="bs-description"
            className={styles.bsTextarea}
            value={form.description}
            onChange={(e) => setField('description', e.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Optional notes about substrate, plants, location…"
          />
        </div>

        <div className={styles.bsField}>
          <div className={styles.bsTargetsHead}>
            <label className={styles.bsLabel}>Target ranges</label>
            <button
              type="button"
              className={styles.bsSecondaryBtn}
              onClick={() => addTarget(null)}
            >
              <FiPlus aria-hidden="true" /> Custom
            </button>
          </div>

          {availablePresets.length > 0 ? (
            <div className={styles.bsPresetRow}>
              {availablePresets.map((p) => (
                <button
                  key={p.metric}
                  type="button"
                  className={styles.bsPresetChip}
                  onClick={() => addTarget(p)}
                >
                  <FiPlus aria-hidden="true" /> {p.metric}
                </button>
              ))}
            </div>
          ) : null}

          {form.targets.length === 0 ? (
            <div className={styles.bsTargetsEmpty}>
              No targets defined. Add a preset above or a custom metric.
            </div>
          ) : (
            <div className={styles.bsTargetGrid}>
              {form.targets.map((target, index) => (
                <div key={index} className={styles.bsTargetCard}>
                  <div className={styles.bsTargetCardHead}>
                    <input
                      type="text"
                      className={styles.bsTargetMetric}
                      value={target.metric}
                      onChange={(e) => setTargetField(index, 'metric', e.target.value)}
                      placeholder="metric name"
                    />
                    <button
                      type="button"
                      className={styles.bsTargetRemove}
                      onClick={() => removeTarget(index)}
                      aria-label="Remove target"
                    >
                      <FiTrash2 aria-hidden="true" />
                    </button>
                  </div>
                  <div className={styles.bsTargetRange}>
                    <input
                      type="number"
                      className={styles.bsTargetNum}
                      value={target.min}
                      onChange={(e) => setTargetField(index, 'min', e.target.value)}
                      placeholder="min"
                      step="any"
                    />
                    <span className={styles.bsTargetDash}>–</span>
                    <input
                      type="number"
                      className={styles.bsTargetNum}
                      value={target.max}
                      onChange={(e) => setTargetField(index, 'max', e.target.value)}
                      placeholder="max"
                      step="any"
                    />
                    <input
                      type="text"
                      className={styles.bsTargetUnit}
                      value={target.unit}
                      onChange={(e) => setTargetField(index, 'unit', e.target.value)}
                      placeholder="unit"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {error ? <p className={styles.bsError}>{error}</p> : null}
      </div>
    </form>
  );
}
