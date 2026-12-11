'use client';

import { useState } from 'react';
import { FiSend } from 'react-icons/fi';
import { SKIP_REASON_LABELS } from '@/lib/firmware-ota';
import PortalModalShell from '../../../components/PortalModalShell';
import { settingsStyles as st } from '../../../components/SettingsList';
import styles from '../../../portal.module.css';
import a from '../firmware-admin.module.css';

function compareVersions(x, y) {
  const parse = (v) => {
    const m = /^(\d+)\.(\d+)\.(\d+)(-.+)?$/.exec(v || '');
    return m ? { p: [Number(m[1]), Number(m[2]), Number(m[3])], pre: Boolean(m[4]) } : null;
  };
  const va = parse(x);
  const vb = parse(y);
  if (!va || !vb) return null;
  for (let i = 0; i < 3; i++) if (va.p[i] !== vb.p[i]) return va.p[i] < vb.p[i] ? -1 : 1;
  if (va.pre !== vb.pre) return va.pre ? -1 : 1;
  return 0;
}

/**
 * Starts a rollout of one release. Devices are only offered when their last
 * reported fwTarget equals the release target, never by hardware model.
 */
export default function NewRolloutModal({ isOpen, onClose, releases, devices, config, initialReleaseId = '', onSubmit }) {
  const [releaseId, setReleaseId] = useState(initialReleaseId);
  const [mode, setMode] = useState('all');
  const [picked, setPicked] = useState(() => new Set());
  const [batchSize, setBatchSize] = useState('');
  const [canary, setCanary] = useState(true);
  const [threshold, setThreshold] = useState(String(config?.defaultFailureThresholdPct ?? 20));
  const [force, setForce] = useState(false);
  const [forceConfirmed, setForceConfirmed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [excluded, setExcluded] = useState(null);

  const sendable = releases.filter((r) => !r.revoked);
  const release = sendable.find((r) => r.id === releaseId) || null;
  const matching = release ? devices.filter((d) => d.firmware?.target === release.fwTarget) : [];
  const newerCount = release ? matching.filter((d) => { const c = compareVersions(release.version, d.firmware?.version); return c === null || c > 0; }).length : 0;

  function toggle(id) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  async function submit() {
    setIsSubmitting(true);
    setError('');
    setExcluded(null);
    const body = {
      releaseId,
      selection: mode === 'all' ? { mode: 'all' } : { mode: picked.size === 1 ? 'single' : 'list', deviceIds: [...picked] },
      canary,
      failureThresholdPct: Number(threshold),
      force,
    };
    if (Number(batchSize) > 0) body.batchSize = Number(batchSize);
    const result = await onSubmit(body);
    setIsSubmitting(false);
    if (result?.error) {
      setError(result.error);
      setExcluded(result.excluded || null);
      return;
    }
    onClose();
  }

  const canSubmit = release && (mode === 'all' || picked.size > 0) && (!force || forceConfirmed)
    && Number.isFinite(Number(threshold)) && Number(threshold) >= 0 && Number(threshold) <= 100;

  return (
    <PortalModalShell
      isOpen={isOpen}
      onClose={() => { if (!isSubmitting) onClose(); }}
      closeDisabled={isSubmitting}
      titleId="new-rollout-title"
      kicker="Firmware"
      title="New rollout"
      icon={<FiSend size={18} aria-hidden="true" />}
      footer={(
        <>
          <button type="button" className={styles.ghostButton} onClick={onClose} disabled={isSubmitting}>Cancel</button>
          <button
            type="button"
            className={`${styles.ghostButton} ${force ? styles.deviceClaimButtonDanger : ''}`}
            onClick={() => { void submit(); }}
            disabled={isSubmitting || !canSubmit}
          >
            {isSubmitting ? 'Starting…' : 'Start rollout'}
          </button>
        </>
      )}
    >
      <div className={a.form}>
        <label className={`${a.field} ${a.fieldWide}`}>
          Release
          <select className={st.select} value={releaseId} onChange={(e) => { setReleaseId(e.target.value); setPicked(new Set()); }}>
            <option value="">Choose…</option>
            {sendable.map((r) => <option key={r.id} value={r.id}>{r.fwTarget} {r.version} ({r.channel})</option>)}
          </select>
        </label>

        {release ? (
          <>
            <div className={`${a.field} ${a.fieldWide}`}>
              Devices
              <label className={a.checkRow}>
                <input type="radio" name="rollout-mode" checked={mode === 'all'} onChange={() => setMode('all')} />
                <span>All {release.fwTarget} devices ({matching.length}, {newerCount} on an older version)</span>
              </label>
              <label className={a.checkRow}>
                <input type="radio" name="rollout-mode" checked={mode === 'list'} onChange={() => setMode('list')} />
                <span>Chosen devices</span>
              </label>
              {mode === 'list' ? (
                <div className={a.deviceList}>
                  {matching.length === 0 ? <span className={a.dim}>No device reports {release.fwTarget}.</span> : null}
                  {matching.map((d) => (
                    <label key={d.id} className={a.checkRow}>
                      <input type="checkbox" checked={picked.has(d.id)} onChange={() => toggle(d.id)} />
                      <span>
                        {d.label || d.macAddress} <span className={a.dim}>{d.firmware?.version || '?'} · {d.online ? 'online' : 'offline'}{d.ownerEmail ? ` · ${d.ownerEmail}` : ''}</span>
                      </span>
                    </label>
                  ))}
                </div>
              ) : null}
            </div>

            <label className={a.field}>
              Batch size
              <input className={st.input} value={batchSize} onChange={(e) => setBatchSize(e.target.value)} inputMode="numeric" placeholder="all at once" />
            </label>
            <label className={a.field}>
              Pause when more than … % of a batch fails
              <input className={st.input} value={threshold} onChange={(e) => setThreshold(e.target.value)} inputMode="numeric" />
            </label>
            <label className={`${a.checkRow} ${a.fieldWide}`}>
              <input type="checkbox" checked={canary} onChange={(e) => setCanary(e.target.checked)} />
              <span>Start with one canary device; the rest follows only if it succeeds</span>
            </label>
            <label className={`${a.checkRow} ${a.fieldWide}`}>
              <input type="checkbox" checked={force} onChange={(e) => { setForce(e.target.checked); setForceConfirmed(false); }} />
              <span>Force: also install on devices that run the same or a newer version (reinstall / downgrade)</span>
            </label>
            {force ? (
              <label className={`${a.warnBox} ${a.checkRow} ${a.fieldWide}`}>
                <input type="checkbox" checked={forceConfirmed} onChange={(e) => setForceConfirmed(e.target.checked)} />
                <span>I understand that devices on a newer version will be downgraded to {release.version}, which can bring back fixed bugs.</span>
              </label>
            ) : null}
            <p className={`${a.dim} ${a.fieldWide}`}>Offline devices wait and receive the update when they reconnect. Each device has 10 minutes after accepting to report a result.</p>
          </>
        ) : null}
      </div>
      {error ? <p className={a.error} role="alert">{error}</p> : null}
      {excluded?.length ? (
        <ul className={a.dim}>
          {excluded.slice(0, 10).map((e) => (
            <li key={e.deviceId}>{devices.find((d) => d.id === e.deviceId)?.label || e.deviceId}: {SKIP_REASON_LABELS[e.reason] || e.reason}</li>
          ))}
        </ul>
      ) : null}
    </PortalModalShell>
  );
}
