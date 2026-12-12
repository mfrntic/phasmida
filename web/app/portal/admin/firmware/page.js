'use client';

import { Fragment, useCallback, useEffect, useState } from 'react';
import { FiArrowUpCircle, FiPause, FiPlay, FiPlus, FiSend, FiSlash, FiSquare, FiX } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import { usePortalPolling } from '@/lib/use-portal-polling';
import { describeUpdate, firmwareErrorMessage, formatBytes, SKIP_REASON_LABELS, updateTone } from '@/lib/firmware-ota';
import styles from '../../portal.module.css';
import Spinner from '../../components/Spinner';
import { extractErrorMessage, parseJsonSafe } from '../../utils/api';
import RegisterReleaseModal from './_components/RegisterReleaseModal';
import NewRolloutModal from './_components/NewRolloutModal';
import a from './firmware-admin.module.css';

const ACTIVE_POLL_MS = 5000;
const IDLE_POLL_MS = 30000;

const ROLLOUT_STATE_LABELS = { running: 'Running', paused: 'Paused', stopped: 'Stopped', completed: 'Completed' };
const NOTICE_MS = 4000;
// Devices on firmware older than OTA do not report a target.
const UNREPORTED_TARGET = 'unknown';

function formatDate(value) {
  return value ? new Date(value).toLocaleString('hr-HR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
}

function rolloutStateClass(rollout) {
  if (rollout.state === 'running') return a.busy;
  if (rollout.state === 'completed') return a.ok;
  if (rollout.state === 'paused' && rollout.pausedReason === 'failure_threshold') return a.error;
  return a.muted;
}

/** Devices of a target not yet on its latest release (0 without a release). */
function behindLatest(target) {
  const latest = target.latestRelease?.version;
  if (!latest) return 0;
  const onLatest = target.versions.find((v) => v.version === latest)?.count || 0;
  return Math.max(0, target.total - onLatest);
}

/** "all devices on it" / "2 of 5 on it" for the latest release of a target. */
function latestCoverage(target) {
  if (!target.latestRelease || !target.total) return '';
  const behind = behindLatest(target);
  return behind === 0 ? 'all devices on it' : `${target.total - behind} of ${target.total} on it`;
}

function imageName(url) {
  return url.split('/').pop() || url;
}

function RolloutBar({ counts, total }) {
  if (!total) return null;
  const ok = counts.success || 0;
  const err = (counts.failed || 0) + (counts['rolled-back'] || 0) + (counts.timeout || 0);
  const busy = (counts.sent || 0) + (counts.accepted || 0) + (counts.downloading || 0);
  const pct = (n) => `${(n / total) * 100}%`;
  return (
    <div className={a.bar} aria-hidden="true">
      <div className={a.barOk} style={{ width: pct(ok) }} />
      <div className={a.barErr} style={{ width: pct(err) }} />
      <div className={a.barBusy} style={{ width: pct(busy) }} />
    </div>
  );
}

function countsLine(counts) {
  const parts = [];
  const add = (n, label) => { if (n) parts.push(`${n} ${label}`); };
  add(counts.success, 'installed');
  add((counts.sent || 0) + (counts.accepted || 0) + (counts.downloading || 0), 'in progress');
  add(counts.queued, 'waiting');
  add(counts.failed, 'failed');
  add(counts['rolled-back'], 'rolled back');
  add(counts.timeout, 'timed out');
  add((counts.cancelled || 0) + (counts.skipped || 0), 'not sent');
  return parts.join(' · ') || '—';
}

/**
 * Fleet firmware: what runs where, rollouts in progress, and the release
 * registry. One screen per job: device-level updates live on the device page.
 */
export default function PortalAdminFirmwarePage() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();
  const isAdmin = auth.user?.role === 'admin';

  const [config, setConfig] = useState(null);
  const [fleet, setFleet] = useState({ targets: [], devices: [] });
  const [releases, setReleases] = useState([]);
  const [rollouts, setRollouts] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [rolloutDetail, setRolloutDetail] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showRegister, setShowRegister] = useState(false);
  const [rolloutDialog, setRolloutDialog] = useState(null); // { releaseId } when open
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(''), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const api = useCallback(async (path, init) => {
    const res = await authedFetch(`${coreApiBaseUrl}${path}`, init);
    const payload = await parseJsonSafe(res);
    return { ok: res.ok, status: res.status, payload };
  }, [authedFetch, coreApiBaseUrl]);

  const load = useCallback(async () => {
    if (!isAdmin || !coreApiBaseUrl || typeof authedFetch !== 'function') return;
    try {
      const [c, f, r, ro] = await Promise.all([
        config ? Promise.resolve({ ok: true, payload: config }) : api('/admin/firmware/config'),
        api('/admin/firmware/fleet'),
        api('/admin/firmware/releases'),
        api('/admin/firmware/rollouts'),
      ]);
      if (c.ok) setConfig(c.payload);
      if (f.ok) setFleet(f.payload);
      if (r.ok) setReleases(r.payload.items || []);
      if (ro.ok) setRollouts(ro.payload.items || []);
      if (!f.ok || !r.ok || !ro.ok) setError(extractErrorMessage(f.payload || r.payload || ro.payload, 'Failed to load firmware data'));
      if (expanded) {
        const d = await api(`/admin/firmware/rollouts/${expanded}`);
        if (d.ok) setRolloutDetail(d.payload);
      }
    } catch {
      setError('Failed to load firmware data');
    } finally {
      setLoaded(true);
    }
  }, [api, authedFetch, config, coreApiBaseUrl, expanded, isAdmin]);

  const anyRunning = rollouts.some((r) => r.state === 'running') || fleet.devices.some((d) => d.activeUpdate);
  usePortalPolling({
    enabled: isAdmin && Boolean(coreApiBaseUrl) && typeof authedFetch === 'function',
    intervalMs: anyRunning ? ACTIVE_POLL_MS : IDLE_POLL_MS,
    run: load,
    label: 'admin-firmware',
  });

  async function rolloutAction(id, action) {
    setBusyId(id);
    setError('');
    setNotice('');
    const res = await api(`/admin/firmware/rollouts/${id}/${action}`, { method: 'POST' });
    setBusyId(null);
    if (!res.ok) setError(extractErrorMessage(res.payload, `Could not ${action} the rollout`));
    await load();
  }

  async function revokeRelease(release) {
    const reason = window.prompt(`Revoke ${release.fwTarget} ${release.version}? It can never be sent again and open rollouts of it stop.\n\nReason (optional):`, '');
    if (reason === null) return;
    setBusyId(release.id);
    const res = await api(`/admin/firmware/releases/${release.id}/revoke`, { method: 'POST', body: JSON.stringify({ reason }) });
    setBusyId(null);
    if (!res.ok) setError(extractErrorMessage(res.payload, 'Could not revoke the release'));
    else setNotice(`${release.version} revoked${res.payload.stoppedRollouts ? `, ${res.payload.stoppedRollouts} rollout(s) stopped` : ''}.`);
    await load();
  }

  async function registerRelease(body) {
    const res = await api('/admin/firmware/releases', { method: 'POST', body: JSON.stringify(body) });
    if (!res.ok) return { error: extractErrorMessage(res.payload, 'Could not register the release') };
    setNotice(`${res.payload.fwTarget} ${res.payload.version} registered.`);
    await load();
    return {};
  }

  async function uploadRelease(fields, file) {
    const query = new URLSearchParams(Object.entries(fields).filter(([, v]) => v !== '' && v != null));
    const res = await api(`/admin/firmware/releases/upload?${query}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file,
    });
    if (!res.ok) {
      if (res.status === 413) return { error: 'The image is larger than the API accepts (OTA_IMAGE_MAX_BYTES).' };
      return { error: extractErrorMessage(res.payload, 'Could not upload the release') };
    }
    setNotice(`${res.payload.fwTarget} ${res.payload.version} uploaded.`);
    await load();
    return {};
  }

  async function startRollout(body) {
    const res = await api('/admin/firmware/rollouts', { method: 'POST', body: JSON.stringify(body) });
    if (!res.ok) {
      return { error: extractErrorMessage(res.payload, 'Could not start the rollout'), excluded: res.payload?.error?.details?.excluded };
    }
    const skipped = res.payload.excluded?.length || 0;
    setNotice(`Rollout started for ${res.payload.total} device(s)${skipped ? `; ${skipped} left out` : ''}.`);
    setExpanded(res.payload.id);
    await load();
    return {};
  }

  async function toggleExpanded(id) {
    if (expanded === id) {
      setExpanded(null);
      setRolloutDetail(null);
      return;
    }
    setExpanded(id);
    setRolloutDetail(null);
    const d = await api(`/admin/firmware/rollouts/${id}`);
    if (d.ok) setRolloutDetail(d.payload);
  }

  if (auth.isLoading) return <Spinner />;
  if (!isAdmin) return <p className={styles.message}>This section is available only for admin users.</p>;
  if (!loaded) return <Spinner />;

  return (
    <>
      <h2 className={styles.heading}>Firmware</h2>
      <p className={styles.subheading}>
        Remote updates over MQTT. Releases are matched on the firmware target each device reports, never on the hardware model.
      </p>

      {error ? (
        <p className={`${a.notice} ${a.noticeError} ${a.pageAlert}`} role="alert">
          <span className={a.grow}>{error}</span>
          <button type="button" className={a.dismiss} onClick={() => setError('')} aria-label="Dismiss"><FiX aria-hidden="true" /></button>
        </p>
      ) : null}
      {notice ? <div className={styles.toastNotice} role="status" aria-live="polite">{notice}</div> : null}

      <section className={a.section} aria-label="Versions per target">
        <div className={a.sectionHead}>
          <h3 className={a.sectionTitle}>Fleet</h3>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr><th>Target</th><th>Devices</th><th>Versions</th><th>Latest release</th><th className={styles.tableActionsHeader} /></tr>
            </thead>
            <tbody>
              {fleet.targets.length === 0 ? <tr><td colSpan={5}>No device has reported its firmware yet.</td></tr> : null}
              {fleet.targets.map((t) => (
                <tr key={t.fwTarget}>
                  <td>
                    {t.fwTarget === UNREPORTED_TARGET ? (
                      <>
                        <span className={a.muted}>Not reported</span>
                        <div className={a.dim}>older firmware, no remote updates</div>
                      </>
                    ) : <span className={a.mono}>{t.fwTarget}</span>}
                  </td>
                  <td>{t.total} <span className={a.dim}>({t.online} online)</span></td>
                  <td>
                    <div className={a.chips}>
                      {t.versions.map((v) => (
                        <span key={v.version} className={`${a.chip} ${t.latestRelease?.version === v.version ? a.chipLatest : ''}`} title={`${v.online} online`}>
                          {v.version} <span className={a.dim}>×{v.count}</span>
                        </span>
                      ))}
                    </div>
                  </td>
                  <td>
                    {t.latestRelease ? (
                      <>
                        {t.latestRelease.version} <span className={a.badge}>{t.latestRelease.channel}</span>
                        <div className={a.dim}>{latestCoverage(t)}</div>
                      </>
                    ) : <span className={a.dim}>—</span>}
                  </td>
                  <td className={styles.tableActionsCell}>
                    {behindLatest(t) > 0 ? (
                      <button
                        type="button"
                        className={styles.ghostButton}
                        title={`Roll out ${t.latestRelease.version} to the devices of this target that run something else`}
                        onClick={() => setRolloutDialog({ releaseId: t.latestRelease.id })}
                      >
                        <FiArrowUpCircle aria-hidden="true" /> Update {behindLatest(t)} device{behindLatest(t) === 1 ? '' : 's'}
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={a.section} aria-label="Rollouts">
        <div className={a.sectionHead}>
          <h3 className={a.sectionTitle}>Rollouts</h3>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr><th>Release</th><th>State</th><th>Progress</th><th>Batch</th><th>Started</th><th className={styles.tableActionsHeader} /></tr>
            </thead>
            <tbody>
              {rollouts.length === 0 ? <tr><td colSpan={6}>No rollouts yet. Start one with Roll out on a release below.</td></tr> : null}
              {rollouts.map((r) => (
                <Fragment key={r.id}>
                  <tr onClick={() => { void toggleExpanded(r.id); }} style={{ cursor: 'pointer' }} aria-expanded={expanded === r.id}>
                    <td>
                      <span className={a.caret} aria-hidden="true">{expanded === r.id ? '▾' : '▸'}</span>
                      <span className={a.mono}>{r.fwTarget}</span> {r.version}{r.force ? <span className={a.dim}> · force</span> : null}
                    </td>
                    <td>
                      <span className={rolloutStateClass(r)}>
                        {ROLLOUT_STATE_LABELS[r.state] || r.state}
                      </span>
                      {r.pausedReason === 'failure_threshold' && r.halt ? (
                        <div className={a.dim}>{r.halt.failed} of {r.halt.attempted} failed in batch {r.halt.batch + 1}</div>
                      ) : null}
                      {r.stopReason === 'release_revoked' ? <div className={a.dim}>release revoked</div> : null}
                    </td>
                    <td>
                      <div className={a.stack}>
                        <RolloutBar counts={r.counts} total={r.total} />
                        <span className={a.dim}>{countsLine(r.counts)}</span>
                      </div>
                    </td>
                    <td>{Math.min(r.currentBatch + 1, r.batchCount)} / {r.batchCount}{r.canary ? <span className={a.dim}> · canary</span> : null}</td>
                    <td>{formatDate(r.createdAt)}<div className={a.dim}>{r.createdBy || ''}</div></td>
                    <td className={styles.tableActionsCell} onClick={(e) => e.stopPropagation()}>
                      <div className={a.actions}>
                        {r.state === 'running' ? <button type="button" className={styles.ghostButton} disabled={busyId === r.id} onClick={() => { void rolloutAction(r.id, 'pause'); }}><FiPause aria-hidden="true" /> Pause</button> : null}
                        {r.state === 'paused' ? <button type="button" className={styles.ghostButton} disabled={busyId === r.id || r.releaseRevoked} onClick={() => { void rolloutAction(r.id, 'resume'); }}><FiPlay aria-hidden="true" /> {r.pausedReason === 'failure_threshold' ? 'Continue anyway' : 'Resume'}</button> : null}
                        {r.state === 'running' || r.state === 'paused' ? <button type="button" className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger}`} disabled={busyId === r.id} onClick={() => { void rolloutAction(r.id, 'stop'); }}><FiSquare aria-hidden="true" /> Stop</button> : null}
                      </div>
                    </td>
                  </tr>
                  {expanded === r.id ? (
                    <tr className={a.detailRow}>
                      <td colSpan={6}>
                        {!rolloutDetail ? <span className={a.dim}>Loading…</span> : (
                          <table className={styles.table}>
                            <thead><tr><th>Device</th><th>Batch</th><th>From → to</th><th>State</th><th>Updated</th></tr></thead>
                            <tbody>
                              {rolloutDetail.devices.map((d) => (
                                <tr key={d.id}>
                                  <td>{d.label || d.macAddress} <span className={a.dim}>{d.online ? 'online' : 'offline'}</span></td>
                                  <td>{d.batch + 1}</td>
                                  <td>{d.fromVersion || '?'} → {d.toVersion}</td>
                                  <td>
                                    <span className={a[updateTone(d.state)]}>{describeUpdate(d)}</span>
                                    {d.error && updateTone(d.state) === 'error' ? <div className={a.dim}>{firmwareErrorMessage(d.error)}</div> : null}
                                  </td>
                                  <td>{formatDate(d.finishedAt || d.progress?.at || d.acceptedAt || d.sentAt || d.queuedAt)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                        {rolloutDetail?.excluded?.length ? (
                          <p className={a.dim}>
                            Left out: {rolloutDetail.excluded.map((e) => `${fleet.devices.find((d) => d.id === e.deviceId)?.label || e.deviceId} (${SKIP_REASON_LABELS[e.reason] || e.reason})`).join(', ')}
                          </p>
                        ) : null}
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={a.section} aria-label="Releases">
        <div className={a.sectionHead}>
          <h3 className={a.sectionTitle}>Releases</h3>
          <button type="button" className={styles.primaryButton} onClick={() => setShowRegister(true)}>
            <FiPlus aria-hidden="true" /> Add release
          </button>
        </div>
        {config && !config.signatureCheck ? (
          <p className={a.dim}>OTA_SIGNING_PUBKEY_PEM is not set on the API, so signatures are only checked by the devices.</p>
        ) : null}
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr><th>Target</th><th>Version</th><th>Channel</th><th>Image</th><th>Registered</th><th className={styles.tableActionsHeader} /></tr>
            </thead>
            <tbody>
              {releases.length === 0 ? <tr><td colSpan={6}>No releases registered.</td></tr> : null}
              {releases.map((r) => (
                <tr key={r.id}>
                  <td className={a.mono}>{r.fwTarget}</td>
                  <td>
                    {r.version}
                    {r.revoked ? <div className={a.error}>revoked{r.revokedReason ? `: ${r.revokedReason}` : ''}</div> : null}
                    {r.notes ? <div className={a.dim} title={r.notes}>{r.notes.split('\n')[0].slice(0, 80)}</div> : null}
                  </td>
                  <td><span className={a.badge}>{r.channel}</span></td>
                  <td>
                    <div className={a.stack}>
                      <a href={r.url} className={a.mono} target="_blank" rel="noopener noreferrer" title={r.url}>{imageName(r.url)}</a>
                      <span className={a.dim}>
                        {formatBytes(r.size)} · sha256 {r.sha256.slice(0, 12)}…
                        {r.signatureVerified === true ? ' · signature ✓' : r.signatureVerified === null ? ' · signature not checked' : ''}
                        {r.downloadVerifiedAt ? ' · download ✓' : ''}
                        {r.hosted ? ' · hosted here' : ''}
                      </span>
                    </div>
                  </td>
                  <td>{formatDate(r.createdAt)}<div className={a.dim}>{r.createdBy || ''}</div></td>
                  <td className={styles.tableActionsCell}>
                    {!r.revoked ? (
                      <div className={a.actions}>
                        <button type="button" className={styles.ghostButton} onClick={() => setRolloutDialog({ releaseId: r.id })}><FiSend aria-hidden="true" /> Roll out</button>
                        <button type="button" className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger}`} disabled={busyId === r.id} onClick={() => { void revokeRelease(r); }}><FiSlash aria-hidden="true" /> Revoke</button>
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {showRegister ? (
        <RegisterReleaseModal isOpen onClose={() => setShowRegister(false)} config={config} releases={releases} onSubmit={registerRelease} onUpload={uploadRelease} />
      ) : null}
      {rolloutDialog ? (
        <NewRolloutModal
          key={rolloutDialog.releaseId}
          isOpen
          onClose={() => setRolloutDialog(null)}
          releases={releases}
          devices={fleet.devices}
          config={config}
          initialReleaseId={rolloutDialog.releaseId}
          onSubmit={startRollout}
        />
      ) : null}
    </>
  );
}
