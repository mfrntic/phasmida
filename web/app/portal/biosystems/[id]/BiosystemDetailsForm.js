'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FiSave, FiX, FiRotateCcw, FiCheck, FiSettings, FiSliders } from 'react-icons/fi';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import styles from '../../portal.module.css';
import TargetRangesField from './TargetRangesField';
import { TARGET_PRESETS } from './targetPresets';
import BiosystemHeroBanner from './BiosystemHeroBanner';

const BIOSYSTEM_TYPES = [
  { value: '', label: '— None —' },
  { value: 'bioactive', label: 'Bioactive' },
  { value: 'standard', label: 'Standard' },
  { value: 'arboreal', label: 'Arboreal' },
  { value: 'aquatic', label: 'Aquatic' },
  { value: 'desert', label: 'Desert' },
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
    parent_id: biosystem?.parent_id || null,
    derived_at: biosystem?.derived_at ? String(biosystem.derived_at).slice(0, 10) : '',
    derivation_note: biosystem?.derivation_note || '',
    speciesList: parseSpecies(biosystem?.species),
    biosystem_type: biosystem?.biosystem_type || '',
    description: biosystem?.description || '',
    dayStart: biosystem?.climate_day_window?.start || '08:00',
    dayEnd: biosystem?.climate_day_window?.end || '20:00',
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

export default function BiosystemDetailsForm({
  biosystem,
  onSaved,
  onCancel,
  cameraDevice,
  showHero = true,
  mode = 'edit',
  parentOptions = [],
  lineageBanner = '',
  showLineageFields = true,
}) {
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();
  const isCreateMode = mode === 'create';

  const initial = useMemo(() => buildInitialState(biosystem), [biosystem]);
  const [form, setForm] = useState(initial);
  const [activeTab, setActiveTab] = useState('general');
  const [speciesDraft, setSpeciesDraft] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedFlash, setSavedFlash] = useState(false);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setForm(initial);
      setSpeciesDraft('');
      setError('');
      setSavedFlash(false);
    });

    return () => {
      cancelled = true;
    };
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
    setSavedFlash(false);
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
        ...(showLineageFields ? { parent_id: form.parent_id || null } : { parent_id: null }),
        ...(showLineageFields ? { derived_at: form.derived_at || null } : { derived_at: null }),
        ...(showLineageFields ? { derivation_note: form.derivation_note.trim() || null } : { derivation_note: null }),
      species: speciesArrayToString(speciesList) || null,
      biosystem_type: form.biosystem_type || null,
      description: form.description.trim() || null,
      targets: cleanedTargets,
      // Day/night split for climate statistics (lights on). Edit mode only:
      // the create endpoint does not take it.
      ...(!isCreateMode && form.dayStart && form.dayEnd && form.dayStart !== form.dayEnd
        ? { climate_day_window: { start: form.dayStart, end: form.dayEnd } }
        : {}),
    };

    setIsSaving(true);
    try {
      const endpoint = isCreateMode
        ? `${coreApiBaseUrl}/biosystem/`
        : `${coreApiBaseUrl}/biosystem/${biosystem.id}`;
      const res = await authedFetch(endpoint, {
        method: isCreateMode ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.error?.message || body?.message || (isCreateMode ? 'Failed to create biosystem' : 'Failed to save biosystem'));
        return;
      }
      const result = await res.json().catch(() => null);
      setSpeciesDraft('');
      onSaved?.(result || (isCreateMode ? { ...payload } : { ...biosystem, ...payload }));
      if (!isCreateMode) {
        setSavedFlash(true);
        setTimeout(() => setSavedFlash(false), 1800);
      }
    } catch {
      setError(isCreateMode ? 'Network error — please try again' : 'Network error — please try again');
    } finally {
      setIsSaving(false);
    }
  }, [authedFetch, biosystem, coreApiBaseUrl, form, isCreateMode, onSaved, speciesDraft]);

  const handleHeroImageUpload = useCallback((newHeroImageUrl) => {
    onSaved?.({ ...biosystem, hero_image_url: newHeroImageUrl });
  }, [biosystem, onSaved]);

  const availablePresets = TARGET_PRESETS.filter(
    (p) => !form.targets.some((t) => t.metric === p.metric)
  );

  const normalizedParentOptions = useMemo(() => {
    return parentOptions
      .map((option, index) => {
        const optionId = String(option?.id ?? option?._id ?? option?.value ?? '').trim();
        const optionLabel = String((option?.label ?? option?.name ?? optionId) || 'Untitled');
        return {
          id: optionId,
          label: optionLabel,
          key: optionId || `parent-option-${index}`,
        };
      })
      .filter((option) => option.id.length > 0);
  }, [parentOptions]);

  const primaryButtonLabel = isCreateMode
    ? (isSaving ? 'Creating…' : 'Create biosystem')
    : (isSaving ? 'Saving…' : 'Save changes');

  const secondaryButtonLabel = isCreateMode ? 'Cancel' : 'Reset';
  const secondaryButtonIcon = isCreateMode ? <FiX aria-hidden="true" /> : <FiRotateCcw aria-hidden="true" />;

  const handleSecondaryAction = useCallback(() => {
    if (isCreateMode && typeof onCancel === 'function') {
      onCancel();
      return;
    }
    handleReset();
  }, [handleReset, isCreateMode, onCancel]);

  return (
    <form onSubmit={handleSubmit} className={`${styles.bsForm} ${styles.bsFormFlushTop}`}>
      <div className={styles.bsBody}>
        {!isCreateMode && showHero ? (
          <BiosystemHeroBanner
            biosystemId={biosystem?.id}
            biosystem={biosystem}
            authedFetch={authedFetch}
            coreApiBaseUrl={coreApiBaseUrl}
            heroImageUrl={biosystem?.hero_image_url}
            onUploadSuccess={handleHeroImageUpload}
            cameraDevice={cameraDevice}
          />
        ) : null}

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

            {showLineageFields ? (
              <>
                {lineageBanner ? <p className={styles.bsHint}>{lineageBanner}</p> : null}

                <div className={styles.bsRow2}>
                  <div className={styles.bsField}>
                    <label className={styles.bsLabel} htmlFor="bs-parent">Parent biosystem</label>
                    <select
                      id="bs-parent"
                      className={styles.bsSelect}
                      value={form.parent_id || ''}
                      onChange={(e) => setField('parent_id', e.target.value || null)}
                    >
                      <option value="">— Root biosystem —</option>
                      {normalizedParentOptions.map((option) => (
                        <option key={option.key} value={option.id}>{option.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className={styles.bsField}>
                    <label className={styles.bsLabel} htmlFor="bs-derived-at">Derived at</label>
                    <input
                      id="bs-derived-at"
                      type="date"
                      className={styles.bsInput}
                      value={form.derived_at}
                      onChange={(e) => setField('derived_at', e.target.value)}
                    />
                  </div>
                </div>

                <div className={styles.bsField}>
                  <label className={styles.bsLabel} htmlFor="bs-derivation-note">Derivation note</label>
                  <textarea
                    id="bs-derivation-note"
                    className={styles.bsTextarea}
                    value={form.derivation_note}
                    onChange={(e) => setField('derivation_note', e.target.value)}
                    maxLength={500}
                    rows={2}
                    placeholder="Optional note about split/propagation"
                  />
                </div>
              </>
            ) : null}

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

            {!isCreateMode ? (
              <div className={styles.bsRow2}>
                <div className={styles.bsField}>
                  <label className={styles.bsLabel} htmlFor="bs-day-start">Day starts (lights on)</label>
                  <input
                    id="bs-day-start"
                    type="time"
                    className={styles.bsInput}
                    value={form.dayStart}
                    onChange={(e) => setField('dayStart', e.target.value)}
                  />
                </div>
                <div className={styles.bsField}>
                  <label className={styles.bsLabel} htmlFor="bs-day-end">Night starts (lights off)</label>
                  <input
                    id="bs-day-end"
                    type="time"
                    className={styles.bsInput}
                    value={form.dayEnd}
                    onChange={(e) => setField('dayEnd', e.target.value)}
                  />
                  <span className={styles.bsHint}>Used to split day and night averages on the Climate tab.</span>
                </div>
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
          {!isCreateMode && savedFlash ? (
            <span className={styles.bsSavedBadge}>
              <FiCheck aria-hidden="true" /> Saved
            </span>
          ) : null}
          <button
            type="button"
            className={styles.bsSecondaryBtn}
            onClick={handleSecondaryAction}
            disabled={isSaving}
            title={isCreateMode ? 'Cancel' : 'Discard changes'}
          >
            {secondaryButtonIcon} {secondaryButtonLabel}
          </button>
          <button
            type="submit"
            className={styles.bsPrimaryBtn}
            disabled={isSaving || (!isCreateMode && !isDirty)}
          >
            <FiSave aria-hidden="true" /> {primaryButtonLabel}
          </button>
        </div>
      </div>
    </form>
  );
}
