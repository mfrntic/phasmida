'use client';

import { useState } from 'react';
import { FiAlertTriangle, FiClock, FiSend } from 'react-icons/fi';
import { SKIP_REASON_LABELS } from '@/lib/firmware-ota';
import PortalModalShell from '../../../components/PortalModalShell';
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

/** True when the release is newer than what the device reports (or the device version is unknown). */
function wouldUpdate(release, device) {
  const c = compareVersions(release.version, device.firmware?.version);
  return c === null || c > 0;
}

function plural(n, one, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * Starts a rollout of one release. Devices are only offered when their last
 * reported fwTarget equals the release target, never by hardware model.
 */
export default function NewRolloutModal({ isOpen, onClose, releases, devices, config, initialReleaseId = '', onSubmit }) {
  const [releaseId, setReleaseId] = useState(initialReleaseId);
  const [mode, setMode] = useState('all');
  const [picked, setPicked] = useState(() => new Set());
  const [query, setQuery] = useState('');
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

  // Releases grouped by target, newest first, for the <optgroup>s.
  const groups = new Map();
  for (const r of sendable) {
    if (!groups.has(r.fwTarget)) groups.set(r.fwTarget, []);
    groups.get(r.fwTarget).push(r);
  }
  for (const list of groups.values()) list.sort((x, y) => (compareVersions(y.version, x.version) ?? 0));
  const releaseGroups = [...groups.entries()].sort(([x], [y]) => x.localeCompare(y));

  const matching = release ? devices.filter((d) => d.firmware?.target === release.fwTarget) : [];
  const updatable = release ? matching.filter((d) => wouldUpdate(release, d)) : [];
  const onlineCount = matching.filter((d) => d.online).length;

  const q = query.trim().toLowerCase();
  const visible = q
    ? matching.filter((d) => [d.label, d.macAddress, d.ownerEmail, d.firmware?.version].some((v) => v && String(v).toLowerCase().includes(q)))
    : matching;

  // Devices that will actually receive the image.
  const targetDevices = mode === 'all' ? matching : matching.filter((d) => picked.has(d.id));
  const receiving = force ? targetDevices.length : targetDevices.filter((d) => wouldUpdate(release, d)).length;

  function toggle(id) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function pickAll(list) {
    setPicked((prev) => new Set([...prev, ...list.map((d) => d.id)]));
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

  const batchValid = batchSize.trim() === '' || /^[1-9]\d*$/.test(batchSize.trim());
  const thresholdNum = Number(threshold);
  const thresholdValid = threshold.trim() !== '' && Number.isFinite(thresholdNum) && thresholdNum >= 0 && thresholdNum <= 100;

  let missing = '';
  if (!release) missing = 'Choose a release';
  else if (mode === 'list' && picked.size === 0) missing = 'Pick at least one device';
  else if (receiving === 0) missing = force ? 'No device selected' : 'Every selected device is already up to date';
  else if (!batchValid) missing = 'Batch size must be a whole number';
  else if (!thresholdValid) missing = 'Failure threshold must be 0–100 %';
  else if (force && !forceConfirmed) missing = 'Confirm the forced install';

  let summary = '';
  if (release && !missing) {
    const batch = Number(batchSize) > 0 && Number(batchSize) < receiving ? `in batches of ${batchSize}` : 'all at once';
    summary = canary && receiving > 1
      ? `${plural(receiving, 'device')}: canary first, then ${batch}`
      : `${plural(receiving, 'device')}, ${batch}`;
  }

  return (
    <PortalModalShell
      isOpen={isOpen}
      onClose={() => { if (!isSubmitting) onClose(); }}
      closeDisabled={isSubmitting}
      titleId="new-rollout-title"
      kicker="Firmware"
      title="New rollout"
      icon={<FiSend size={18} aria-hidden="true" />}
      modalClassName={a.releaseModal}
      bodyClassName={a.releaseScroll}
      footer={(
        <>
          <span className={a.footerHint} aria-live="polite">{isSubmitting ? '' : (missing || summary)}</span>
          <button type="button" className={styles.ghostButton} onClick={onClose} disabled={isSubmitting}>Cancel</button>
          <button
            type="button"
            className={force ? `${styles.ghostButton} ${styles.dangerButton}` : styles.primaryButton}
            onClick={() => { void submit(); }}
            disabled={isSubmitting || Boolean(missing)}
          >
            {isSubmitting ? 'Starting…' : <><FiSend aria-hidden="true" /> {force ? 'Force rollout' : 'Start rollout'}</>}
          </button>
        </>
      )}
    >
      <div className={a.releaseBody}>
        <section className={a.step}>
          <h3 className={a.stepTitle}>Release</h3>
          <label className={a.field}>
            <select
              className={a.control}
              value={releaseId}
              onChange={(e) => { setReleaseId(e.target.value); setPicked(new Set()); setQuery(''); }}
              disabled={isSubmitting}
              aria-label="Release"
            >
              <option value="">Choose a release…</option>
              {releaseGroups.map(([fwTarget, list]) => (
                <optgroup key={fwTarget} label={fwTarget}>
                  {list.map((r) => <option key={r.id} value={r.id}>{r.version} · {r.channel}</option>)}
                </optgroup>
              ))}
            </select>
            {release ? (
              <span className={a.hint}>
                <span className={a.mono}>{release.fwTarget}</span> · {release.channel}
                {release.notes ? ` · ${release.notes}` : ''}
              </span>
            ) : null}
          </label>
        </section>

        {release ? (
          <>
            <section className={a.step}>
              <h3 className={a.stepTitle}>Devices</h3>
              <div className={a.choiceGrid} role="radiogroup" aria-label="Devices">
                <label className={`${a.choice} ${mode === 'all' ? a.choiceActive : ''}`}>
                  <input type="radio" name="rollout-mode" checked={mode === 'all'} onChange={() => setMode('all')} disabled={isSubmitting} />
                  <span className={a.choiceBody}>
                    <span className={a.choiceTitle}>All {release.fwTarget} devices</span>
                    <span className={a.choiceDetail}>
                      {plural(matching.length, 'device')} · {updatable.length} older · {onlineCount} online
                    </span>
                  </span>
                </label>
                <label className={`${a.choice} ${mode === 'list' ? a.choiceActive : ''}`}>
                  <input type="radio" name="rollout-mode" checked={mode === 'list'} onChange={() => setMode('list')} disabled={isSubmitting} />
                  <span className={a.choiceBody}>
                    <span className={a.choiceTitle}>Chosen devices</span>
                    <span className={a.choiceDetail}>{picked.size ? `${picked.size} selected` : 'Pick from the list'}</span>
                  </span>
                </label>
              </div>

              {mode === 'list' ? (
                <div className={a.pickList}>
                  {matching.length > 0 ? (
                    <div className={a.pickToolbar}>
                      <input
                        className={a.control}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Filter by name, MAC, owner or version"
                        aria-label="Filter devices"
                      />
                      <button type="button" className={a.textButton} onClick={() => pickAll(visible.filter((d) => force || wouldUpdate(release, d)))}>
                        Select {force ? 'all' : 'older'}
                      </button>
                      <button type="button" className={a.textButton} onClick={() => setPicked(new Set())} disabled={!picked.size}>Clear</button>
                    </div>
                  ) : null}
                  <div className={a.pickRows}>
                    {matching.length === 0 ? <p className={a.pickEmpty}>No device reports <span className={a.mono}>{release.fwTarget}</span> yet.</p> : null}
                    {matching.length > 0 && visible.length === 0 ? <p className={a.pickEmpty}>No device matches the filter.</p> : null}
                    {visible.map((d) => {
                      const current = !wouldUpdate(release, d);
                      return (
                        <label key={d.id} className={`${a.pickRow} ${current && !force ? a.pickRowMuted : ''}`}>
                          <input type="checkbox" checked={picked.has(d.id)} onChange={() => toggle(d.id)} disabled={isSubmitting} />
                          <span className={`${a.dot} ${d.online ? a.dotOnline : ''}`} title={d.online ? 'Online' : 'Offline'} />
                          <span className={a.pickName}>
                            {d.label || d.macAddress}
                            {d.ownerEmail ? <span className={a.pickOwner}>{d.ownerEmail}</span> : null}
                          </span>
                          <span className={`${a.versionTag} ${current ? '' : a.versionTagOld}`}>
                            {d.firmware?.version || '?'}{current ? ' · up to date' : ''}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </section>

            <section className={a.step}>
              <h3 className={a.stepTitle}>Strategy</h3>
              <div className={a.grid2}>
                <label className={a.field}>
                  <span className={a.label}>Batch size</span>
                  <span className={a.suffixWrap}>
                    <input
                      className={`${a.control} ${batchValid ? '' : a.controlError}`}
                      value={batchSize}
                      onChange={(e) => setBatchSize(e.target.value)}
                      inputMode="numeric"
                      placeholder="All at once"
                      disabled={isSubmitting}
                    />
                    <span className={a.suffix}>devices</span>
                  </span>
                  <span className={a.hint}>How many devices update at the same time.</span>
                </label>
                <label className={a.field}>
                  <span className={a.label}>Failure threshold</span>
                  <span className={a.suffixWrap}>
                    <input
                      className={`${a.control} ${thresholdValid ? '' : a.controlError}`}
                      value={threshold}
                      onChange={(e) => setThreshold(e.target.value)}
                      inputMode="numeric"
                      disabled={isSubmitting}
                    />
                    <span className={a.suffix}>%</span>
                  </span>
                  <span className={a.hint}>Pause when more of a batch than this fails.</span>
                </label>
              </div>

              <label className={`${a.optionRow} ${canary ? a.optionRowOn : ''}`}>
                <input type="checkbox" checked={canary} onChange={(e) => setCanary(e.target.checked)} disabled={isSubmitting} />
                <span className={a.choiceBody}>
                  <span className={a.choiceTitle}>Canary first</span>
                  <span className={a.choiceDetail}>One device updates first; the rest follows only if it succeeds.</span>
                </span>
              </label>

              <label className={`${a.optionRow} ${force ? a.optionRowDanger : ''}`}>
                <input type="checkbox" checked={force} onChange={(e) => { setForce(e.target.checked); setForceConfirmed(false); }} disabled={isSubmitting} />
                <span className={a.choiceBody}>
                  <span className={a.choiceTitle}>Force install</span>
                  <span className={a.choiceDetail}>Also install on devices that run the same or a newer version (reinstall or downgrade).</span>
                </span>
              </label>
              {force ? (
                <label className={`${a.notice} ${a.noticeDanger}`}>
                  <input type="checkbox" checked={forceConfirmed} onChange={(e) => setForceConfirmed(e.target.checked)} disabled={isSubmitting} />
                  <span>Devices on a newer version will be downgraded to {release.version}, which can bring back bugs that were fixed. I understand.</span>
                </label>
              ) : null}
            </section>

            <p className={a.notice}>
              <FiClock aria-hidden="true" />
              <span>Offline devices get the update when they reconnect. Each device has 10 minutes after accepting to report a result.</span>
            </p>
          </>
        ) : null}

        {error ? (
          <div className={`${a.notice} ${a.noticeError}`} role="alert">
            <FiAlertTriangle aria-hidden="true" />
            <span>
              {error}
              {excluded?.length ? (
                <ul className={a.excludedList}>
                  {excluded.slice(0, 10).map((e) => (
                    <li key={e.deviceId}>{devices.find((d) => d.id === e.deviceId)?.label || e.deviceId}: {SKIP_REASON_LABELS[e.reason] || e.reason}</li>
                  ))}
                  {excluded.length > 10 ? <li>…and {excluded.length - 10} more</li> : null}
                </ul>
              ) : null}
            </span>
          </div>
        ) : null}
      </div>
    </PortalModalShell>
  );
}
