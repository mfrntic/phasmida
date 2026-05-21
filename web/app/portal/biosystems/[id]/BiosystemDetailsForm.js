'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FiSave, FiX, FiRotateCcw, FiCheck, FiSettings, FiSliders } from 'react-icons/fi';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import styles from '../../portal.module.css';
import TargetRangesField from './TargetRangesField';
import BiosystemHeroBanner from './BiosystemHeroBanner';

const BIOSYSTEM_TYPES = [
  { value: '', label: '— None —' },
  { value: 'bioactive', label: 'Bioactive' },
  { value: 'standard', label: 'Standard' },
  { value: 'arboreal', label: 'Arboreal' },
  { value: 'aquatic', label: 'Aquatic' },
  { value: 'desert', label: 'Desert' },
];

const TARGET_PRESETS = [
  { metric: 'temperature', min: 20, max: 30, unit: '°C', unitFactor: 2, precision: 1 },
  { metric: 'humidity', min: 40, max: 80, unit: '%', unitFactor: 1, precision: 0 },
  { metric: 'soilmoisture', min: 30, max: 60, unit: '%', unitFactor: 1, precision: 0 },
  { metric: 'light', min: 0, max: 1000, unit: 'lx', unitFactor: 1, precision: 0 },
  { metric: 'pressure', min: 900000, max: 1200000, unit: 'hPa', unitFactor: 0.01, precision: 2 },
  { metric: 'gasresistance', min: 0, max: 0, unit: 'kOhm', unitFactor: 0.01, precision: 2 },
  { metric: 'iaq', min: 0, max: 0, unit: '', unitFactor: 1, precision: 0 },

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
    is_public: biosystem?.is_public === true,
    public_author_name: biosystem?.public_author_name || '',
    targets: Array.isArray(biosystem?.targets)
      ? biosystem.targets.map((t) => ({
        metric: t.metric ?? '',
        min: t.min ?? '',
        max: t.max ?? '',
        unit: t.unit ?? '',
        unitFactor: t.unitFactor ?? null,
        precision: t.precision ?? null,
      }))
      : [],
  };
}

function toNumberOrNull(value) {
  if (value === '' || value === null || value === undefined) return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export default function BiosystemDetailsForm({ biosystem, onSaved, cameraDevice }) {
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const initial = useMemo(() => buildInitialState(biosystem), [biosystem]);
  const [form, setForm] = useState(initial);
  const [activeTab, setActiveTab] = useState('general');
  const [speciesDraft, setSpeciesDraft] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedFlash, setSavedFlash] = useState(false);

  useEffect(() => {
    const set_form = async function () {
      setForm(initial);
      setSpeciesDraft('');
      setError('');
    };
    set_form();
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
      targets: [...prev.targets, preset ? { ...preset } : { metric: '', min: '', max: '', unit: '', unitFactor: null, precision: null }],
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
        unitFactor: toNumberOrNull(t.unitFactor),
        precision: t.precision != null && Number.isInteger(Number(t.precision)) ? Number(t.precision) : null,
      }))
      .filter((t) => t.metric);

    const payload = {
      label,
      species: speciesArrayToString(speciesList) || null,
      biosystem_type: form.biosystem_type || null,
      description: form.description.trim() || null,
      is_public: form.is_public === true,
      public_author_name: form.public_author_name.trim() || null,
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

  const handleHeroImageUpload = useCallback((newHeroImageUrl) => {
    onSaved?.({ ...biosystem, hero_image_url: newHeroImageUrl });
  }, [biosystem, onSaved]);

  const availablePresets = TARGET_PRESETS.filter(
    (p) => !form.targets.some((t) => t.metric === p.metric)
  );

  const publicUrl = biosystem?.public_slug && typeof window !== 'undefined'
    ? `${window.location.origin}/portal/gallery/${biosystem.public_slug}`
    : '';

  return (
    <form onSubmit={handleSubmit} className={`${styles.bsForm} ${styles.bsFormFlushTop}`}>
      <div className={styles.bsBody}>
        <BiosystemHeroBanner
          biosystemId={biosystem?.id}
          biosystem={biosystem}
          authedFetch={authedFetch}
          coreApiBaseUrl={coreApiBaseUrl}
          heroImageUrl={biosystem?.hero_image_url}
          onUploadSuccess={handleHeroImageUpload}
          cameraDevice={cameraDevice}
        />

        <div className={styles.probeTabs} role="tablist" aria-label="Biosystem detail tabs">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'general'}
            className={`${styles.probeTab} ${activeTab === 'general' ? styles.probeTabActive : ''}`}
            onClick={() => setActiveTab('general')}
          >
            <span className={styles.probeTabIcon}><FiSettings aria-hidden="true" /></span>
            <span className={styles.probeTabLabel}>General Biosystem Settings</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'targets'}
            className={`${styles.probeTab} ${activeTab === 'targets' ? styles.probeTabActive : ''}`}
            onClick={() => setActiveTab('targets')}
          >
            <span className={styles.probeTabIcon}><FiSliders aria-hidden="true" /></span>
            <span className={styles.probeTabLabel}>Connected Probe Target Ranges</span>
          </button>
        </div>

        {activeTab === 'general' ? (
          <>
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
              <label className={styles.bsLabel} htmlFor="bs-public-toggle">Public Gallery Sharing</label>
              <label className={styles.deviceHideInactiveLabel} htmlFor="bs-public-toggle">
                <input
                  id="bs-public-toggle"
                  type="checkbox"
                  className={styles.deviceHideInactiveInput}
                  checked={form.is_public}
                  onChange={(e) => setField('is_public', e.target.checked)}
                />
                <span className={styles.deviceHideInactiveSwitch} aria-hidden="true">
                  <span className={styles.deviceHideInactiveThumb} />
                </span>
                <span>Allow everyone to view this biosystem in Gallery (read-only)</span>
              </label>
              <span className={styles.bsHint}>Only owner can change data. Public visitors can only view details.</span>
            </div>

            <div className={styles.bsField}>
              <label className={styles.bsLabel} htmlFor="bs-public-author">Public author name</label>
              <input
                id="bs-public-author"
                type="text"
                className={styles.bsInput}
                value={form.public_author_name}
                onChange={(e) => setField('public_author_name', e.target.value)}
                maxLength={120}
                placeholder="e.g. Maja's Rainforest Terrarium"
              />
            </div>

            {form.is_public ? (
              <div className={styles.bsField}>
                <label className={styles.bsLabel}>Public link</label>
                <input
                  type="text"
                  className={styles.bsInput}
                  value={publicUrl || 'Link will be available after saving.'}
                  readOnly
                />
                <span className={styles.bsHint}>Save changes to create/update your stable gallery link.</span>
              </div>
            ) : null}
          </>
        ) : (
          <TargetRangesField
            targets={form.targets}
            availablePresets={availablePresets}
            addTarget={addTarget}
            removeTarget={removeTarget}
            setTargetField={setTargetField}
          />
        )}

        {error ? <p className={styles.bsError}>{error}</p> : null}
      </div>

      <div className={styles.bsFormActionsFooter}>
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
      </div>
    </form>
  );
}
