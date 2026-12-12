'use client';

import { useRef, useState } from 'react';
import { FiAlertTriangle, FiCheckCircle, FiCpu, FiFileText, FiLink, FiShield, FiUploadCloud, FiX } from 'react-icons/fi';
import PortalModalShell from '../../../components/PortalModalShell';
import styles from '../../../portal.module.css';
import a from '../firmware-admin.module.css';

const EMPTY = { fwTarget: '', version: '', url: '', size: '', sha256: '', signature: '', channel: 'dev', notes: '', verifyDownload: true };

// Same rule as the API (services/firmware/constants.js) and OtaUpdater on the device.
const VERSION_RE = /^(\d{1,6})\.(\d{1,6})\.(\d{1,6})(-.+)?$/;
const SHA256_RE = /^[0-9a-f]{64}$/;

function formatBytes(n) {
  return n >= 1048576 ? `${(n / 1048576).toFixed(2)} MB` : `${Math.round(n / 1024)} KB`;
}

function compareVersions(x, y) {
  const mx = VERSION_RE.exec(x);
  const my = VERSION_RE.exec(y);
  if (!mx || !my) return null;
  for (let i = 1; i <= 3; i += 1) {
    const d = Number(mx[i]) - Number(my[i]);
    if (d) return Math.sign(d);
  }
  if (mx[4] && !my[4]) return -1;
  if (!mx[4] && my[4]) return 1;
  return 0;
}

async function sha256Hex(file) {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function isManifestFile(f) {
  return /\.json$/i.test(f.name) || f.type === 'application/json';
}

function FileCard({ icon, name, detail, tone, onRemove, disabled }) {
  return (
    <div className={`${a.fileCard} ${tone === 'error' ? a.fileCardError : ''}`}>
      <span className={a.fileCardIcon}>{icon}</span>
      <span className={a.fileCardBody}>
        <span className={a.fileCardName}>{name}</span>
        <span className={a.fileCardDetail}>{detail}</span>
      </span>
      <button type="button" className={a.fileCardRemove} onClick={onRemove} disabled={disabled} aria-label={`Remove ${name}`} title="Remove">
        <FiX aria-hidden="true" />
      </button>
    </div>
  );
}

/**
 * Adds a release. Upload mode: the .bin goes to the API, which computes size
 * and SHA-256, checks the signature and hosts the image for the devices.
 * URL mode: the image is already hosted elsewhere. Either way the signature
 * comes from `tools/ota_sign.py sign` (or the firmware.ota.json written by
 * `tools/ota_release.py`); the portal never signs anything.
 */
export default function RegisterReleaseModal({ isOpen, onClose, config, releases = [], onSubmit, onUpload }) {
  const canUpload = Boolean(config?.imageUpload && onUpload);
  const [mode, setMode] = useState(canUpload ? 'upload' : 'url');
  const [form, setForm] = useState(EMPTY);
  const [file, setFile] = useState(null);
  const [fileInfo, setFileInfo] = useState(null);
  const [manifest, setManifest] = useState(null);
  const [manifestName, setManifestName] = useState('');
  const [isHashing, setIsHashing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  const uploadMode = canUpload && mode === 'upload';
  const targets = config?.targets || [];
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const target = targets.find((t) => t.name === form.fwTarget);

  async function takeImage(f) {
    setFile(f);
    setFileInfo(null);
    setIsHashing(true);
    try {
      const head = new Uint8Array(await f.slice(0, 1).arrayBuffer());
      setFileInfo({ size: f.size, sha256: await sha256Hex(f), esp32: head[0] === 0xE9 });
    } finally {
      setIsHashing(false);
    }
  }

  async function takeManifest(f) {
    try {
      const m = JSON.parse(await f.text());
      if (!m || typeof m.fwTarget !== 'string' || typeof m.version !== 'string' || typeof m.signature !== 'string') {
        throw new Error('missing fields');
      }
      setManifest(m);
      setManifestName(f.name);
      setForm((cur) => ({
        ...cur,
        fwTarget: m.fwTarget,
        version: m.version,
        signature: m.signature,
        size: m.size != null ? String(m.size) : cur.size,
        sha256: typeof m.sha256 === 'string' ? m.sha256 : cur.sha256,
      }));
    } catch {
      setError(`${f.name} is not a firmware.ota.json from tools/ota_release.py.`);
    }
  }

  // Accepts firmware.bin and firmware.ota.json together, in any order.
  async function takeFiles(list) {
    const files = [...(list || [])];
    if (!files.length) return;
    setError('');
    const manifests = files.filter(isManifestFile);
    const images = files.filter((f) => !isManifestFile(f));
    if (images.length && !uploadMode) {
      setError('Hosted URL mode only takes the firmware.ota.json; switch to Upload image to send the .bin.');
    }
    if (manifests[0]) await takeManifest(manifests[0]);
    if (images[0] && uploadMode) await takeImage(images[0]);
  }

  function removeImage() {
    setFile(null);
    setFileInfo(null);
  }

  function removeManifest() {
    setManifest(null);
    setManifestName('');
    setForm((cur) => ({ ...cur, signature: '' }));
  }

  async function submit() {
    setIsSubmitting(true);
    setError('');
    const common = {
      fwTarget: form.fwTarget,
      version: form.version.trim(),
      signature: form.signature.trim(),
      channel: form.channel,
      notes: form.notes.trim(),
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
    onClose();
  }

  // --- checks -----------------------------------------------------------
  const version = form.version.trim();
  const versionValid = !version || VERSION_RE.test(version);
  const sameTarget = releases.filter((r) => r.fwTarget === form.fwTarget);
  const duplicate = Boolean(version && sameTarget.some((r) => r.version === version));
  const newest = sameTarget.reduce((best, r) => (!best || compareVersions(r.version, best) > 0 ? r.version : best), null);
  const olderThanNewest = Boolean(versionValid && version && newest && !duplicate && compareVersions(version, newest) < 0);

  const slotLimit = Math.min(target?.slotBytes || Infinity, config?.imageMaxBytes || Infinity);
  const tooLarge = Boolean(fileInfo && fileInfo.size > slotLimit);
  const mismatch = Boolean(uploadMode && manifest && fileInfo && (manifest.size !== fileInfo.size || manifest.sha256 !== fileInfo.sha256));
  const targetUnknown = Boolean(manifest && targets.length && !targets.some((t) => t.name === manifest.fwTarget));
  const editedAfterManifest = Boolean(manifest && (form.fwTarget !== manifest.fwTarget || version !== manifest.version || form.signature.trim() !== manifest.signature));
  const sha256Valid = !form.sha256 || SHA256_RE.test(form.sha256.trim().toLowerCase());
  const sizeValid = !form.size || /^\d+$/.test(form.size.trim());

  // First thing still missing, shown next to the disabled button.
  let missing = '';
  if (uploadMode && !file) missing = 'Add firmware.bin';
  else if (uploadMode && isHashing) missing = 'Reading the image…';
  else if (uploadMode && fileInfo && !fileInfo.esp32) missing = 'The .bin is not an ESP32 app image';
  else if (tooLarge) missing = 'The image does not fit the OTA slot';
  else if (mismatch) missing = 'Manifest and image do not match';
  else if (!form.fwTarget) missing = 'Choose a target';
  else if (!version) missing = 'Enter a version';
  else if (!versionValid) missing = 'Version must look like 1.2.3';
  else if (duplicate) missing = 'This version already exists';
  else if (!uploadMode && !form.url.trim()) missing = 'Enter the image URL';
  else if (!uploadMode && (!form.size || !sizeValid)) missing = 'Enter the size in bytes';
  else if (!uploadMode && (!form.sha256 || !sha256Valid)) missing = 'Enter a 64-character SHA-256';
  else if (!form.signature.trim()) missing = 'Add the signature';
  const complete = !missing;

  let busyLabel = 'Registering…';
  if (uploadMode) busyLabel = 'Uploading…';
  else if (form.verifyDownload) busyLabel = 'Downloading & checking…';

  const imageDetail = () => {
    if (isHashing || !fileInfo) return `${formatBytes(file.size)} · reading…`;
    const parts = [formatBytes(fileInfo.size), <span key="sha" className={a.mono} title={fileInfo.sha256}>sha256 {fileInfo.sha256.slice(0, 12)}…</span>];
    if (!fileInfo.esp32) parts.push('not an ESP32 app image');
    if (tooLarge) parts.push(`larger than the ${formatBytes(slotLimit)} slot`);
    if (mismatch) parts.push('differs from the manifest');
    return parts.flatMap((p, i) => (i ? [' · ', p] : [p]));
  };
  const imageTone = fileInfo && (!fileInfo.esp32 || tooLarge || mismatch) ? 'error' : 'ok';

  const manifestDetail = () => {
    const parts = [`${manifest.fwTarget} ${manifest.version}`];
    if (targetUnknown) parts.push('unknown target');
    if (uploadMode && fileInfo && !mismatch) parts.push('matches the image');
    return parts.join(' · ');
  };

  return (
    <PortalModalShell
      isOpen={isOpen}
      onClose={() => { if (!isSubmitting) onClose(); }}
      closeDisabled={isSubmitting}
      titleId="register-release-title"
      kicker="Firmware"
      title="Add release"
      icon={<FiUploadCloud size={18} aria-hidden="true" />}
      modalClassName={a.releaseModal}
      bodyClassName={a.releaseScroll}
      footer={(
        <>
          <span className={a.footerHint} aria-live="polite">{isSubmitting ? '' : missing}</span>
          <button type="button" className={styles.ghostButton} onClick={onClose} disabled={isSubmitting}>Cancel</button>
          <button type="button" className={styles.primaryButton} onClick={() => { void submit(); }} disabled={isSubmitting || !complete}>
            {isSubmitting ? busyLabel : <>{uploadMode ? <FiUploadCloud aria-hidden="true" /> : <FiCheckCircle aria-hidden="true" />} {uploadMode ? 'Upload release' : 'Register release'}</>}
          </button>
        </>
      )}
    >
      <div className={a.releaseBody}>
        {canUpload ? (
          <div className={a.segmented} role="tablist" aria-label="Image source">
            <button type="button" role="tab" aria-selected={mode === 'upload'} className={`${a.segment} ${mode === 'upload' ? a.segmentActive : ''}`} disabled={isSubmitting} onClick={() => setMode('upload')}>
              <FiUploadCloud aria-hidden="true" /> Upload image
            </button>
            <button type="button" role="tab" aria-selected={mode === 'url'} className={`${a.segment} ${mode === 'url' ? a.segmentActive : ''}`} disabled={isSubmitting} onClick={() => setMode('url')}>
              <FiLink aria-hidden="true" /> Hosted URL
            </button>
          </div>
        ) : null}

        <section className={a.step}>
          <h3 className={a.stepTitle}>Files</h3>
          <div
            className={`${a.dropZone} ${(uploadMode && file) || manifest ? a.dropZoneCompact : ''} ${isDragging ? a.dropZoneActive : ''}`}
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click(); } }}
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => { e.preventDefault(); setIsDragging(false); if (!isSubmitting) void takeFiles(e.dataTransfer.files); }}
            aria-disabled={isSubmitting}
          >
            <FiUploadCloud className={a.dropIcon} aria-hidden="true" />
            <span className={a.dropTitle}>
              {uploadMode
                ? <>Drop <span className={a.mono}>firmware.bin</span> and <span className={a.mono}>firmware.ota.json</span> here</>
                : <>Drop <span className={a.mono}>firmware.ota.json</span> here</>}
            </span>
            <span className={a.dim}>
              or <span className={a.linkish}>browse</span> · both are in <span className={a.mono}>.pio/build/&lt;target&gt;/</span>
            </span>
            <input
              ref={inputRef}
              type="file"
              hidden
              multiple={uploadMode}
              accept={uploadMode ? '.bin,.json,application/octet-stream,application/json' : '.json,application/json'}
              onChange={(e) => { const { files } = e.target; void takeFiles(files).finally(() => { e.target.value = ''; }); }}
              disabled={isSubmitting}
            />
          </div>

          {(uploadMode && file) || manifest ? (
            <div className={a.fileList}>
              {uploadMode && file ? (
                <FileCard icon={<FiCpu aria-hidden="true" />} name={file.name} detail={imageDetail()} tone={imageTone} onRemove={removeImage} disabled={isSubmitting} />
              ) : null}
              {manifest ? (
                <FileCard icon={<FiFileText aria-hidden="true" />} name={manifestName} detail={manifestDetail()} tone={targetUnknown || mismatch ? 'error' : 'ok'} onRemove={removeManifest} disabled={isSubmitting} />
              ) : null}
            </div>
          ) : null}
          {!manifest ? (
            <p className={a.dim}>The manifest is optional: it fills target, version and signature for you.</p>
          ) : null}
        </section>

        <section className={a.step}>
          <h3 className={a.stepTitle}>Release</h3>
          <div className={a.grid3}>
            <label className={a.field}>
              <span className={a.label}>Target</span>
              <select className={a.control} value={form.fwTarget} onChange={set('fwTarget')} disabled={isSubmitting}>
                <option value="">Choose…</option>
                {targets.map((t) => <option key={t.name} value={t.name}>{t.label}</option>)}
              </select>
              <span className={a.hint}>
                {target ? <><span className={a.mono}>{target.name}</span> · slot {formatBytes(target.slotBytes)}</> : ' '}
              </span>
            </label>
            <label className={a.field}>
              <span className={a.label}>Version</span>
              <input
                className={`${a.control} ${a.mono} ${!versionValid || duplicate ? a.controlError : ''}`}
                value={form.version}
                onChange={set('version')}
                placeholder={newest ? `newer than ${newest}` : '1.1.0'}
                spellCheck={false}
                disabled={isSubmitting}
              />
              <span className={!versionValid || duplicate ? `${a.hint} ${a.error}` : `${a.hint} ${olderThanNewest ? a.warn : ''}`}>
                {!versionValid ? 'Use X.Y.Z, optionally -suffix'
                  : duplicate ? 'Already registered for this target'
                    : olderThanNewest ? `Older than the latest (${newest})`
                      : newest ? `Latest: ${newest}` : ' '}
              </span>
            </label>
            <label className={a.field}>
              <span className={a.label}>Channel</span>
              <select className={a.control} value={form.channel} onChange={set('channel')} disabled={isSubmitting}>
                {(config?.channels || ['dev', 'beta', 'stable']).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <span className={a.hint}>{' '}</span>
            </label>
          </div>

          {!uploadMode ? (
            <div className={a.grid3}>
              <label className={`${a.field} ${a.span3}`}>
                <span className={a.label}>Image URL</span>
                <input className={a.control} value={form.url} onChange={set('url')} placeholder="https://fw.phasmida.eu/core_s3/1.1.0/firmware.bin" disabled={isSubmitting} />
              </label>
              <label className={a.field}>
                <span className={a.label}>Size (bytes)</span>
                <input className={`${a.control} ${a.mono} ${sizeValid ? '' : a.controlError}`} value={form.size} onChange={set('size')} inputMode="numeric" disabled={isSubmitting} />
              </label>
              <label className={`${a.field} ${a.span2}`}>
                <span className={a.label}>SHA-256</span>
                <input className={`${a.control} ${a.mono} ${sha256Valid ? '' : a.controlError}`} value={form.sha256} onChange={set('sha256')} spellCheck={false} disabled={isSubmitting} />
              </label>
            </div>
          ) : null}

          <label className={a.field}>
            <span className={a.label}>
              Signature (base64)
              {manifest && !editedAfterManifest ? <span className={a.badge}><FiCheckCircle aria-hidden="true" /> from manifest</span> : null}
            </span>
            <textarea
              className={`${a.control} ${a.mono} ${a.textarea}`}
              rows={2}
              value={form.signature}
              onChange={set('signature')}
              placeholder="Output of tools/ota_sign.py sign"
              spellCheck={false}
              disabled={isSubmitting}
            />
            {editedAfterManifest ? (
              <span className={`${a.hint} ${a.warn}`}>Target, version or signature differ from the manifest, so the signature will likely not verify.</span>
            ) : null}
          </label>

          <label className={a.field}>
            <span className={a.label}>Notes <span className={a.dim}>(optional)</span></span>
            <textarea className={`${a.control} ${a.textarea}`} rows={2} value={form.notes} onChange={set('notes')} placeholder="What changed in this build" disabled={isSubmitting} />
          </label>

          {!uploadMode ? (
            <label className={a.checkRow}>
              <input type="checkbox" checked={form.verifyDownload} onChange={set('verifyDownload')} disabled={isSubmitting} />
              <span>Download the image once now and check size and SHA-256</span>
            </label>
          ) : null}
        </section>

        <p className={`${a.notice} ${config?.signatureCheck ? '' : a.noticeWarn}`}>
          {config?.signatureCheck ? <FiShield aria-hidden="true" /> : <FiAlertTriangle aria-hidden="true" />}
          <span>
            {config?.signatureCheck
              ? 'The signature is checked against the server public key before the release is saved.'
              : 'No public key on the server: only the devices check the signature.'}
            {uploadMode ? ' The API computes size and SHA-256 and hosts the image.' : ' Upload the image to your firmware host first.'}
          </span>
        </p>

        {error ? <p className={`${a.notice} ${a.noticeError}`} role="alert"><FiAlertTriangle aria-hidden="true" /><span>{error}</span></p> : null}
      </div>
    </PortalModalShell>
  );
}
