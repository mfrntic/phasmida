'use client';

import { useState } from 'react';
import { FiUploadCloud } from 'react-icons/fi';
import PortalModalShell from '../../../components/PortalModalShell';
import { settingsStyles as st } from '../../../components/SettingsList';
import styles from '../../../portal.module.css';
import a from '../firmware-admin.module.css';

const EMPTY = { fwTarget: '', version: '', url: '', size: '', sha256: '', signature: '', channel: 'dev', notes: '', verifyDownload: true };

function formatBytes(n) {
  return n >= 1048576 ? `${(n / 1048576).toFixed(2)} MB` : `${Math.round(n / 1024)} KB`;
}

async function sha256Hex(file) {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Adds a release. Upload mode: the .bin goes to the API, which computes size
 * and SHA-256, checks the signature and hosts the image for the devices.
 * URL mode: the image is already hosted elsewhere. Either way the signature
 * comes from `tools/ota_sign.py sign`; the portal never signs anything.
 */
export default function RegisterReleaseModal({ isOpen, onClose, config, onSubmit, onUpload }) {
  const canUpload = Boolean(config?.imageUpload && onUpload);
  const [mode, setMode] = useState(canUpload ? 'upload' : 'url');
  const [form, setForm] = useState(EMPTY);
  const [file, setFile] = useState(null);
  const [fileInfo, setFileInfo] = useState(null);
  const [manifest, setManifest] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const uploadMode = canUpload && mode === 'upload';
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const target = (config?.targets || []).find((t) => t.name === form.fwTarget);

  async function pickFile(e) {
    const f = e.target.files?.[0] || null;
    setFile(f);
    setFileInfo(null);
    setError('');
    if (!f) return;
    const head = new Uint8Array(await f.slice(0, 1).arrayBuffer());
    setFileInfo({ size: f.size, sha256: await sha256Hex(f), esp32: head[0] === 0xE9 });
  }

  // firmware.ota.json written by tools/ota_release.py next to firmware.bin.
  async function pickManifest(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setError('');
    try {
      const m = JSON.parse(await f.text());
      if (!m || typeof m.fwTarget !== 'string' || typeof m.version !== 'string' || typeof m.signature !== 'string') {
        throw new Error('missing fields');
      }
      setManifest(m);
      setForm((cur) => ({
        ...cur,
        fwTarget: m.fwTarget,
        version: m.version,
        signature: m.signature,
        size: m.size != null ? String(m.size) : cur.size,
        sha256: typeof m.sha256 === 'string' ? m.sha256 : cur.sha256,
      }));
    } catch {
      setManifest(null);
      setError('That is not a firmware.ota.json from tools/ota_release.py.');
    }
  }

  async function submit() {
    setIsSubmitting(true);
    setError('');
    const common = {
      fwTarget: form.fwTarget,
      version: form.version.trim(),
      signature: form.signature.trim(),
      channel: form.channel,
      notes: form.notes,
    };
    const result = uploadMode
      ? await onUpload(common, file)
      : await onSubmit({
        ...common,
        url: form.url.trim(),
        size: Number(form.size),
        sha256: form.sha256.trim().toLowerCase(),
        verifyDownload: form.verifyDownload,
      });
    setIsSubmitting(false);
    if (result?.error) {
      setError(result.error);
      return;
    }
    setForm(EMPTY);
    setFile(null);
    setFileInfo(null);
    setManifest(null);
    onClose();
  }

  const tooLarge = Boolean(fileInfo && ((target && fileInfo.size > target.slotBytes) || (config?.imageMaxBytes && fileInfo.size > config.imageMaxBytes)));
  const mismatch = Boolean(uploadMode && manifest && fileInfo && (manifest.size !== fileInfo.size || manifest.sha256 !== fileInfo.sha256));
  const targetUnknown = Boolean(manifest && config?.targets && !config.targets.some((t) => t.name === manifest.fwTarget));
  const complete = !mismatch && form.fwTarget && form.version && form.signature && (uploadMode
    ? Boolean(file && fileInfo?.esp32 && !tooLarge)
    : Boolean(form.url && form.size && form.sha256));

  let busyLabel = 'Registering…';
  if (uploadMode) busyLabel = 'Uploading…';
  else if (form.verifyDownload) busyLabel = 'Downloading & checking…';

  return (
    <PortalModalShell
      isOpen={isOpen}
      onClose={() => { if (!isSubmitting) onClose(); }}
      closeDisabled={isSubmitting}
      titleId="register-release-title"
      kicker="Firmware"
      title="Add release"
      icon={<FiUploadCloud size={18} aria-hidden="true" />}
      footer={(
        <>
          <button type="button" className={styles.ghostButton} onClick={onClose} disabled={isSubmitting}>Cancel</button>
          <button type="button" className={styles.ghostButton} onClick={() => { void submit(); }} disabled={isSubmitting || !complete}>
            {isSubmitting ? busyLabel : (uploadMode ? 'Upload' : 'Register')}
          </button>
        </>
      )}
    >
      {canUpload ? (
        <div className={a.actions} role="tablist" aria-label="Image source">
          <button type="button" role="tab" aria-selected={mode === 'upload'} className={styles.ghostButton} disabled={mode === 'upload' || isSubmitting} onClick={() => setMode('upload')}>Upload .bin</button>
          <button type="button" role="tab" aria-selected={mode === 'url'} className={styles.ghostButton} disabled={mode === 'url' || isSubmitting} onClick={() => setMode('url')}>Hosted URL</button>
        </div>
      ) : null}
      <p className={a.dim}>
        {uploadMode
          ? <>Choose <span className={a.mono}>.pio/build/&lt;target&gt;/firmware.bin</span> and the <span className={a.mono}>firmware.ota.json</span> the release build wrote next to it (or paste the signature from <span className={a.mono}>tools/ota_sign.py sign</span>). The API computes size and SHA-256 and serves the image to the devices.</>
          : <>Upload the image to your firmware host first, then paste what <span className={a.mono}>tools/ota_sign.py sign</span> printed.</>}
        {config?.signatureCheck ? ' The signature is checked against the configured public key.' : ' No public key is configured on the server, so the signature is only checked by the devices.'}
      </p>
      <div className={a.form}>
        <label className={`${a.field} ${a.fieldWide}`}>
          Signed manifest (firmware.ota.json, optional)
          <input type="file" accept=".json,application/json" onChange={(e) => { void pickManifest(e); }} disabled={isSubmitting} />
          {manifest ? (
            <span className={mismatch || targetUnknown ? a.error : a.dim}>
              {manifest.fwTarget} {manifest.version}
              {targetUnknown ? ' · unknown target' : ''}
              {mismatch ? ' · does not match the chosen image (size or SHA-256 differ)' : ''}
              {uploadMode && fileInfo && !mismatch ? ' · matches the image' : ''}
            </span>
          ) : <span className={a.dim}>Fills target, version and signature from the file the build wrote next to firmware.bin.</span>}
        </label>
        <label className={a.field}>
          Target
          <select className={st.select} value={form.fwTarget} onChange={set('fwTarget')}>
            <option value="">Choose…</option>
            {(config?.targets || []).map((t) => <option key={t.name} value={t.name}>{t.name} — {t.label}</option>)}
          </select>
        </label>
        <label className={a.field}>
          Version
          <input className={st.input} value={form.version} onChange={set('version')} placeholder="1.1.0" />
        </label>
        {uploadMode ? (
          <label className={`${a.field} ${a.fieldWide}`}>
            Image (firmware.bin)
            <input type="file" accept=".bin,application/octet-stream" onChange={(e) => { void pickFile(e); }} disabled={isSubmitting} />
            {fileInfo ? (
              <span className={fileInfo.esp32 && !tooLarge ? a.dim : a.error}>
                {formatBytes(fileInfo.size)} · sha256 <span className={a.mono}>{fileInfo.sha256}</span>
                {!fileInfo.esp32 ? ' · not an ESP32 app image' : ''}
                {tooLarge ? ' · larger than the OTA slot' : ''}
              </span>
            ) : null}
          </label>
        ) : (
          <>
            <label className={`${a.field} ${a.fieldWide}`}>
              Image URL
              <input className={st.input} value={form.url} onChange={set('url')} placeholder="https://fw.phasmida.eu/core_s3/1.1.0/firmware.bin" />
            </label>
            <label className={a.field}>
              Size (bytes)
              <input className={st.input} value={form.size} onChange={set('size')} inputMode="numeric" />
            </label>
          </>
        )}
        <label className={a.field}>
          Channel
          <select className={st.select} value={form.channel} onChange={set('channel')}>
            {(config?.channels || ['dev', 'beta', 'stable']).map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        {!uploadMode ? (
          <label className={`${a.field} ${a.fieldWide}`}>
            SHA-256
            <input className={`${st.input} ${a.mono}`} value={form.sha256} onChange={set('sha256')} />
          </label>
        ) : null}
        <label className={`${a.field} ${a.fieldWide}`}>
          Signature (base64)
          <input className={`${st.input} ${a.mono}`} value={form.signature} onChange={set('signature')} />
        </label>
        <label className={`${a.field} ${a.fieldWide}`}>
          Notes
          <textarea className={st.input} rows={3} value={form.notes} onChange={set('notes')} />
        </label>
        {!uploadMode ? (
          <label className={`${a.checkRow} ${a.fieldWide}`}>
            <input type="checkbox" checked={form.verifyDownload} onChange={set('verifyDownload')} />
            <span>Download the image once now and check size and SHA-256</span>
          </label>
        ) : null}
      </div>
      {error ? <p className={a.error} role="alert">{error}</p> : null}
    </PortalModalShell>
  );
}
