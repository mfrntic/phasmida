'use client';

import { useCallback, useState } from 'react';
import { FiMapPin, FiNavigation, FiX } from 'react-icons/fi';
import Spinner from '../../../components/Spinner';
import styles from './RgbLightPanel.module.css';

function parseCoordinate(value, min, max) {
  const number = Number.parseFloat(String(value).trim().replace(',', '.'));
  if (!Number.isFinite(number) || number < min || number > max) return null;
  return number;
}

function formatCoordinate(value, positive, negative) {
  return `${Math.abs(value).toFixed(3)}° ${value >= 0 ? positive : negative}`;
}

/**
 * Where this device's sun-following scenes (sunrise, sunset, dawn, dusk) are
 * calculated. Without a device location the scene's location, or its timezone's
 * reference city, is used.
 */
export default function SunLocationCard({ deviceId, coreApiBaseUrl, authedFetch, location, sunToday, onSaved }) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState({ label: '', lat: '', lon: '' });
  const [isSaving, setIsSaving] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [error, setError] = useState('');

  const startEditing = useCallback(() => {
    setDraft({
      label: location?.label || '',
      lat: location ? String(location.lat) : '',
      lon: location ? String(location.lon) : '',
    });
    setError('');
    setIsEditing(true);
  }, [location]);

  const save = useCallback(async (nextLocation) => {
    if (!coreApiBaseUrl) return;
    setIsSaving(true);
    setError('');
    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/capabilities/lighting/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ location: nextLocation }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(payload?.error?.message || payload?.message || 'Failed to save location');
        return;
      }
      onSaved?.({ location: payload?.location ?? null, sunToday: payload?.sunToday ?? null });
      setIsEditing(false);
    } catch {
      setError('Communication error while saving location');
    } finally {
      setIsSaving(false);
    }
  }, [authedFetch, coreApiBaseUrl, deviceId, onSaved]);

  const handleSubmit = useCallback((event) => {
    event.preventDefault();
    const lat = parseCoordinate(draft.lat, -90, 90);
    const lon = parseCoordinate(draft.lon, -180, 180);
    if (lat == null || lon == null) {
      setError('Latitude must be -90…90 and longitude -180…180 (e.g. 45.815, 15.982).');
      return;
    }
    const label = draft.label.trim();
    void save({ lat, lon, ...(label ? { label } : {}) });
  }, [draft, save]);

  const useBrowserLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('This browser cannot share its location. Enter coordinates instead.');
      return;
    }
    setIsLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setIsLocating(false);
        setDraft((prev) => ({
          ...prev,
          lat: position.coords.latitude.toFixed(4),
          lon: position.coords.longitude.toFixed(4),
        }));
      },
      () => {
        setIsLocating(false);
        setError('Location was not shared. Enter coordinates instead.');
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }
    );
  }, []);

  return (
    <section className={styles.lsCard}>
      <header className={styles.lsCardHead}>
        <h4 className={styles.lsCardTitle}>Sun location</h4>
        {isSaving ? <Spinner size={10} /> : null}
        {!isEditing ? (
          <button
            type="button"
            className={`${styles.scheduleAddBtn} ${styles.lsCardHeadEnd}`}
            onClick={startEditing}
          >
            <FiMapPin size={12} aria-hidden="true" />
            {location ? 'Change' : 'Set location'}
          </button>
        ) : null}
      </header>

      {!isEditing && location ? (
        <div className={styles.sunLocationSummary}>
          <p className={styles.sunLocationPlace}>
            {location.label ? <strong>{location.label}</strong> : null}
            <span className={styles.lsCardMeta}>
              {formatCoordinate(location.lat, 'N', 'S')}, {formatCoordinate(location.lon, 'E', 'W')}
            </span>
          </p>
          {sunToday ? (
            <dl className={styles.sunLocationTimes}>
              <div><dt>Dawn</dt><dd>{sunToday.dawn ?? '—'}</dd></div>
              <div><dt>Sunrise</dt><dd>{sunToday.sunrise ?? '—'}</dd></div>
              <div><dt>Sunset</dt><dd>{sunToday.sunset ?? '—'}</dd></div>
              <div><dt>Dusk</dt><dd>{sunToday.dusk ?? '—'}</dd></div>
            </dl>
          ) : null}
          {sunToday?.timezone ? <span className={styles.lsCardMeta}>Today, {sunToday.timezone}</span> : null}
        </div>
      ) : null}

      {!isEditing && !location ? (
        <p className={styles.lsCardMeta}>
          Scenes with sunrise, sunset, dawn or dusk events use the scene&apos;s location or its timezone&apos;s city.
          Set where this tank is for exact local sun times.
        </p>
      ) : null}

      {isEditing ? (
        <form className={styles.sunLocationForm} onSubmit={handleSubmit}>
          <label className={styles.sunLocationField}>
            <span>Place (optional)</span>
            <input
              type="text"
              maxLength={80}
              value={draft.label}
              onChange={(event) => setDraft((prev) => ({ ...prev, label: event.target.value }))}
              placeholder="e.g. Split"
            />
          </label>
          <div className={styles.sunLocationCoords}>
            <label className={styles.sunLocationField}>
              <span>Latitude</span>
              <input
                type="text"
                inputMode="decimal"
                value={draft.lat}
                onChange={(event) => setDraft((prev) => ({ ...prev, lat: event.target.value }))}
                placeholder="45.815"
                required
              />
            </label>
            <label className={styles.sunLocationField}>
              <span>Longitude</span>
              <input
                type="text"
                inputMode="decimal"
                value={draft.lon}
                onChange={(event) => setDraft((prev) => ({ ...prev, lon: event.target.value }))}
                placeholder="15.982"
                required
              />
            </label>
          </div>
          <div className={styles.sunLocationActions}>
            <button type="button" className={styles.scheduleAddBtn} onClick={useBrowserLocation} disabled={isLocating || isSaving}>
              {isLocating ? <Spinner size={10} /> : <FiNavigation size={12} aria-hidden="true" />}
              Use my location
            </button>
            {location ? (
              <button type="button" className={styles.scheduleAddBtn} onClick={() => void save(null)} disabled={isSaving}>
                <FiX size={12} aria-hidden="true" />
                Remove
              </button>
            ) : null}
            <span className={styles.lsCardHeadEnd} />
            <button type="button" className={styles.scheduleAddBtn} onClick={() => { setError(''); setIsEditing(false); }} disabled={isSaving}>
              Cancel
            </button>
            <button type="submit" className={styles.scheduleAddBtn} disabled={isSaving}>
              Save
            </button>
          </div>
        </form>
      ) : null}

      {error ? <p className={styles.lsError}>{error}</p> : null}
    </section>
  );
}
