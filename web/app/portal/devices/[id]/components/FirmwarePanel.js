'use client';

import { useCallback, useState } from 'react';
import { FiCpu } from 'react-icons/fi';
import { usePortalPolling } from '@/lib/use-portal-polling';
import {
  describeUpdate,
  firmwareErrorMessage,
  formatBytes,
  isActiveUpdate,
  updatePercent,
  updateTone,
} from '@/lib/firmware-ota';
import { SettingsRow, settingsStyles as st } from '../../../components/SettingsList';
import PortalModalShell from '../../../components/PortalModalShell';
import portalStyles from '../../../portal.module.css';
import fw from './firmware.module.css';

const ACTIVE_POLL_MS = 3000;
const IDLE_POLL_MS = 60000;

function formatDate(value) {
  return value ? new Date(value).toLocaleString('hr-HR') : '—';
}

function ProgressBar({ entry }) {
  const tone = updateTone(entry.state);
  return (
    <div className={fw.progress} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={updatePercent(entry)}>
      <div
        className={`${fw.progressBar} ${tone === 'error' ? fw.progressError : ''}`}
        style={{ width: `${updatePercent(entry)}%` }}
      />
    </div>
  );
}

/**
 * Settings row "Firmware": what the device runs, a live progress line while an
 * update runs, and a dialog with the update history. Admins pick a release
 * there (only releases for the device's own fwTarget are offered).
 */
export default function FirmwarePanel({ deviceId, authedFetch, coreApiBaseUrl }) {
  const [state, setState] = useState(null);
  const [isOpen, setIsOpen] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [forceConfirmed, setForceConfirmed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const canLoad = Boolean(deviceId) && Boolean(coreApiBaseUrl) && typeof authedFetch === 'function';

  const load = useCallback(async () => {
    if (!canLoad) return;
    try {
      const res = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/firmware`);
      if (!res.ok) return;
      setState({ ...(await res.json()), fetchedAt: Date.now() });
    } catch {
      // keep the last state; the next tick retries
    }
  }, [authedFetch, canLoad, coreApiBaseUrl, deviceId]);

  const active = state?.active || null;
  usePortalPolling({
    enabled: canLoad,
    intervalMs: isActiveUpdate(active) ? ACTIVE_POLL_MS : IDLE_POLL_MS,
    run: load,
    label: 'device-firmware',
  });

  if (!state) return null;

  const current = state.current || {};
  const releases = state.releases || [];
  const selected = releases.find((r) => r.id === selectedId) || null;
  const needsForce = Boolean(selected) && selected.comparison !== 'newer';
  const lastFinished = !active ? (state.history || [])[0] : null;
  const recentFailure = lastFinished && updateTone(lastFinished.state) === 'error'
    && state.fetchedAt - new Date(lastFinished.finishedAt || 0).getTime() < 24 * 3600 * 1000
    ? lastFinished
    : null;

  const description = current.version
    ? `${current.version}${current.target ? ` · ${current.target}` : ''}`
    : 'Not reported yet — the device reports its version when it connects.';

  function openDialog() {
    setError('');
    setNotice('');
    setSelectedId('');
    setForceConfirmed(false);
    setIsOpen(true);
  }

  async function handleUpdate() {
    if (!selected) return;
    if (needsForce && !forceConfirmed) return;
    setIsSubmitting(true);
    setError('');
    setNotice('');
    try {
      const res = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/firmware/update`, {
        method: 'POST',
        body: JSON.stringify({ releaseId: selected.id, force: needsForce }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        setError(payload?.error?.message || `Request failed (${res.status}).`);
        return;
      }
      setNotice(payload?.update?.state === 'queued'
        ? 'The device is offline. The update is sent as soon as it comes online.'
        : 'Update sent to the device.');
      setSelectedId('');
      await load();
    } catch (err) {
      setError(err?.message || 'Failed to start the update.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCancel() {
    setIsSubmitting(true);
    setError('');
    try {
      const res = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/firmware/cancel`, { method: 'POST' });
      const payload = await res.json().catch(() => null);
      if (!res.ok) setError(payload?.error?.message || 'Could not cancel the update.');
      await load();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <SettingsRow label="Firmware" description={description}>
        {active ? (
          <div className={fw.rowStatus} aria-live="polite">
            <span className={fw.busy}>{describeUpdate(active)} → {active.toVersion}</span>
            <ProgressBar entry={active} />
          </div>
        ) : recentFailure ? (
          <span className={`${fw.rowStatus} ${fw.error}`} title={firmwareErrorMessage(recentFailure.error)}>
            {describeUpdate(recentFailure)}: {recentFailure.toVersion}
          </span>
        ) : null}
        <button type="button" className={st.button} onClick={openDialog}>
          {state.canUpdate ? 'Update…' : 'Details'}
        </button>
      </SettingsRow>

      <PortalModalShell
        isOpen={isOpen}
        onClose={() => { if (!isSubmitting) setIsOpen(false); }}
        closeDisabled={isSubmitting}
        titleId="firmware-dialog-title"
        kicker={current.target || 'Firmware'}
        title={current.version ? `Firmware ${current.version}` : 'Firmware'}
        icon={<FiCpu size={18} aria-hidden="true" />}
        footer={state.canUpdate ? (
          <>
            <button type="button" className={portalStyles.ghostButton} onClick={() => setIsOpen(false)} disabled={isSubmitting}>
              Close
            </button>
            {active?.state === 'queued' ? (
              <button type="button" className={portalStyles.ghostButton} onClick={() => { void handleCancel(); }} disabled={isSubmitting}>
                Cancel pending update
              </button>
            ) : null}
            <button
              type="button"
              className={`${portalStyles.ghostButton} ${needsForce ? portalStyles.deviceClaimButtonDanger : ''}`}
              onClick={() => { void handleUpdate(); }}
              disabled={isSubmitting || !selected || Boolean(active) || (needsForce && !forceConfirmed)}
            >
              {isSubmitting ? 'Sending…' : needsForce ? `Force ${selected.comparison === 'same' ? 'reinstall' : 'downgrade'} to ${selected.version}` : selected ? `Update to ${selected.version}` : 'Update'}
            </button>
          </>
        ) : null}
      >
        <div className={fw.section}>
          <p className={fw.sectionTitle}>Running</p>
          <div className={st.info} style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <div><dt>Version</dt><dd>{current.version || '—'}</dd></div>
            <div><dt>Target</dt><dd className={st.mono}>{current.target || '—'}</dd></div>
            <div><dt>Build</dt><dd className={st.mono}>{current.build || '—'}</dd></div>
            <div><dt>Reported</dt><dd>{formatDate(current.reportedAt)}</dd></div>
          </div>
        </div>

        {active ? (
          <div className={fw.section} aria-live="polite">
            <p className={fw.sectionTitle}>Update in progress</p>
            <span>{describeUpdate(active)} → {active.toVersion}{active.progress?.total ? ` (${formatBytes(active.progress.bytes)} / ${formatBytes(active.progress.total)})` : ''}</span>
            <ProgressBar entry={active} />
            {active.state === 'queued' ? <span className={fw.muted}>The device is offline; the command is sent when it reconnects.</span> : null}
            {active.progress?.phase === 'rebooting' ? <span className={fw.muted}>The new version has up to 3 minutes to reconnect before the device rolls back.</span> : null}
          </div>
        ) : null}

        {state.canUpdate && !active ? (
          <div className={fw.section}>
            <p className={fw.sectionTitle}>Update to</p>
            {!current.target ? (
              <span className={fw.muted}>The device has not reported its firmware target, so no release can be matched.</span>
            ) : releases.length === 0 ? (
              <span className={fw.muted}>No releases registered for {current.target}.</span>
            ) : (
              <div className={fw.releaseList} role="radiogroup" aria-label="Release">
                {releases.map((r) => (
                  <label key={r.id} className={`${fw.releaseOption} ${r.id === selectedId ? fw.releaseOptionSelected : ''}`}>
                    <input
                      type="radio"
                      name="firmware-release"
                      value={r.id}
                      checked={r.id === selectedId}
                      onChange={() => { setSelectedId(r.id); setForceConfirmed(false); }}
                    />
                    <span className={fw.releaseMeta}>
                      <span>
                        <strong>{r.version}</strong>
                        <span className={fw.tag}>{r.channel}</span>
                        {r.comparison === 'same' ? <span className={`${fw.tag} ${fw.tagWarn}`}>installed</span> : null}
                        {r.comparison === 'older' ? <span className={`${fw.tag} ${fw.tagWarn}`}>older</span> : null}
                      </span>
                      <span className={fw.muted}>{formatBytes(r.size)} · {formatDate(r.createdAt)}</span>
                      {r.notes ? <span className={fw.releaseNotes}>{r.notes}</span> : null}
                    </span>
                  </label>
                ))}
              </div>
            )}
            {needsForce ? (
              <label className={fw.forceBox}>
                <input type="checkbox" checked={forceConfirmed} onChange={(e) => setForceConfirmed(e.target.checked)} />
                <span>
                  {selected.comparison === 'same'
                    ? `The device already runs ${selected.version}. Reinstall it anyway?`
                    : `${selected.version} is older than ${current.version}. Downgrading can bring back fixed bugs. Install it anyway?`}
                </span>
              </label>
            ) : null}
            {!state.online ? <span className={fw.muted}>The device is offline; an update is queued until it reconnects.</span> : null}
          </div>
        ) : null}

        {error ? <p className={`${fw.error}`} role="alert">{error}</p> : null}
        {notice ? <p className={fw.ok}>{notice}</p> : null}

        <div className={fw.section}>
          <p className={fw.sectionTitle}>History</p>
          {(state.history || []).length === 0 ? (
            <span className={fw.muted}>No remote updates yet.</span>
          ) : (
            <ul className={fw.history}>
              {state.history.map((h) => (
                <li key={h.id} title={h.error ? firmwareErrorMessage(h.error) : undefined}>
                  <span>
                    {h.fromVersion || '?'} → {h.toVersion}{h.force ? ' (forced)' : ''}
                    {h.error && updateTone(h.state) === 'error' ? <><br /><span className={fw.muted}>{firmwareErrorMessage(h.error)}</span></> : null}
                  </span>
                  <span className={fw[updateTone(h.state)]}>
                    {describeUpdate(h)} · {formatDate(h.finishedAt || h.sentAt || h.queuedAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </PortalModalShell>
    </>
  );
}
