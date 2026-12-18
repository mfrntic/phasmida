'use client';

import { useState } from 'react';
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

function joinNames(items) {
  const names = items.map((item) => `“${item.name}”`);
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function hhmm(minute) {
  if (!Number.isFinite(minute)) return '—';
  const m = ((Math.round(minute) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/**
 * What following the sun means for this device's scheduled scenes right now:
 * scenes with sun events always follow it; fixed-time scenes follow it only
 * when Follow the sun is on (stretched to today's daylight).
 */
function describeSunUse(scheduledScenes, location, followSun) {
  if (!Array.isArray(scheduledScenes) || scheduledScenes.length === 0) return [];
  const sunScenes = scheduledScenes.filter((scene) => scene.usesSun);
  const fixedScenes = scheduledScenes.filter((scene) => !scene.usesSun);
  const verb = (items, one, many) => (items.length === 1 ? one : many);
  const lines = [];

  if (fixedScenes.length > 0) {
    const stretch = fixedScenes.find((scene) => scene.stretch)?.stretch;
    if (followSun && stretch) {
      lines.push(
        `${joinNames(fixedScenes)} ${verb(fixedScenes, 'is', 'are')} stretched to today’s daylight: `
        + `made for an average day here (sunrise ${hhmm(stretch.reference.sunrise)}, sunset ${hhmm(stretch.reference.sunset)}), `
        + `today the day runs ${hhmm(stretch.today.sunrise)}–${hhmm(stretch.today.sunset)}. `
        + 'Longer days stretch the day phase, shorter days squeeze it; the night phase gets the rest.'
      );
    } else if (followSun) {
      lines.push(`${joinNames(fixedScenes)} will be stretched to today’s daylight once a location is known.`);
    } else {
      lines.push(
        `${joinNames(fixedScenes)} ${verb(fixedScenes, 'runs', 'run')} on fixed clock times all year. `
        + 'Turn on Follow the sun to stretch it proportionally between the real sunrise and sunset.'
      );
    }
  }

  if (sunScenes.length > 0) {
    let text = `${joinNames(sunScenes)} ${verb(sunScenes, 'has', 'have')} its own sunrise and sunset events and always ${verb(sunScenes, 'follows', 'follow')} the sun`;
    if (location) {
      text += ' here.';
    } else {
      const first = sunScenes[0];
      text += first.locationSource === 'scene'
        ? ' at the scene’s own location.'
        : ` at the ${first.timezone || 'timezone'} reference city.`;
    }
    lines.push(text);
  }

  const usesCity = !location && (followSun || sunScenes.length > 0);
  if (usesCity) {
    lines.push('Set this tank’s location for exact local sun times; until then the timezone’s reference city is used.');
  }
  return lines;
}

/**
 * Where this device's sun-following scenes (sunrise, sunset, dawn, dusk) are
 * calculated. Without a device location the scene's location, or its timezone's
 * reference city, is used.
 */
export default function SunLocationCard({ deviceId, coreApiBaseUrl, authedFetch, location, sunToday, followSun, scheduledScenes, onSaved }) {
  const sunUse = describeSunUse(scheduledScenes, location, followSun);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState({ label: '', lat: '', lon: '' });
  const [isSaving, setIsSaving] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [error, setError] = useState('');

  const startEditing = () => {
    setDraft({
      label: location?.label || '',
      lat: location ? String(location.lat) : '',
      lon: location ? String(location.lon) : '',
    });
    setError('');
    setIsEditing(true);
  };

  const patch = async (body) => {
    if (!coreApiBaseUrl) return;
    setIsSaving(true);
    setError('');
    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/capabilities/lighting/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(payload?.error?.message || payload?.message || 'Failed to save');
        return false;
      }
      onSaved?.({
        location: payload?.location ?? null,
        sunToday: payload?.sunToday ?? null,
        followSun: payload?.followSun === true,
      });
      return true;
    } catch {
      setError('Communication error while saving');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const save = async (nextLocation) => {
    if (await patch({ location: nextLocation })) setIsEditing(false);
  };

  const toggleFollowSun = () => {
    void patch({ followSun: !followSun });
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const lat = parseCoordinate(draft.lat, -90, 90);
    const lon = parseCoordinate(draft.lon, -180, 180);
    if (lat == null || lon == null) {
      setError('Latitude must be -90…90 and longitude -180…180 (e.g. 45.815, 15.982).');
      return;
    }
    const label = draft.label.trim();
    void save({ lat, lon, ...(label ? { label } : {}) });
  };

  const fillFromBrowserLocation = () => {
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
  };

  return (
    <section className={styles.lsCard}>
      <header className={styles.lsCardHead}>
        <button
          type="button"
          role="switch"
          aria-checked={followSun}
          aria-label={followSun ? 'Stop following the sun' : 'Follow the sun'}
          className={`${styles.rgbBarToggle} ${followSun ? styles.rgbBarToggleOn : ''}`}
          onClick={toggleFollowSun}
          disabled={isSaving}
        >
          <span className={styles.rgbBarToggleThumb} />
        </button>
        <h4 className={styles.lsCardTitle}>Follow the sun</h4>
        <span className={`${styles.lsStatusPill} ${followSun ? styles.lsStatusPillOn : ''}`}>
          {followSun ? 'On' : 'Off'}
        </span>
        {isSaving ? <Spinner size={10} /> : null}
        {!isEditing ? (
          <button
            type="button"
            className={`${styles.scheduleAddBtn} ${styles.lsCardHeadEnd}`}
            onClick={startEditing}
          >
            <FiMapPin size={12} aria-hidden="true" />
            {location ? 'Change location' : 'Set location'}
          </button>
        ) : null}
      </header>

      {!isEditing && sunUse.length > 0 ? (
        <div className={styles.sunLocationSummary}>
          {sunUse.map((line) => <p key={line} className={styles.lsCardMeta}>{line}</p>)}
        </div>
      ) : null}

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

      {!isEditing && !location && sunUse.length === 0 ? (
        <p className={styles.lsCardMeta}>
          Follow the sun stretches fixed-time scenes between the real sunrise and sunset.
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
            <button type="button" className={styles.scheduleAddBtn} onClick={fillFromBrowserLocation} disabled={isLocating || isSaving}>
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
