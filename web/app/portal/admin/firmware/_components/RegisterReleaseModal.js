'use client';

import { useState } from 'react';
import { FiUploadCloud } from 'react-icons/fi';
import PortalModalShell from '../../../components/PortalModalShell';
import { settingsStyles as st } from '../../../components/SettingsList';
import styles from '../../../portal.module.css';
import a from '../firmware-admin.module.css';

const EMPTY = { fwTarget: '', version: '', url: '', size: '', sha256: '', signature: '', channel: 'dev', notes: '', verifyDownload: true };

/**
 * Registers an image that is already hosted. Size, SHA-256 and signature come
 * from `tools/ota_sign.py sign` (or CI); the portal never signs anything.
 */
export default function RegisterReleaseModal({ isOpen, onClose, config, onSubmit }) {
  const [form, setForm] = useState(EMPTY);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  async function submit() {
    setIsSubmitting(true);
    setError('');
    const result = await onSubmit({
      ...form,
      size: Number(form.size),
      sha256: form.sha256.trim().toLowerCase(),
      signature: form.signature.trim(),
      url: form.url.trim(),
      version: form.version.trim(),
    });
    setIsSubmitting(false);
    if (result?.error) {
      setError(result.error);
      return;
    }
    setForm(EMPTY);
    onClose();
  }

  const complete = form.fwTarget && form.version && form.url && form.size && form.sha256 && form.signature;

  return (
    <PortalModalShell
      isOpen={isOpen}
      onClose={() => { if (!isSubmitting) onClose(); }}
      closeDisabled={isSubmitting}
      titleId="register-release-title"
      kicker="Firmware"
      title="Register release"
      icon={<FiUploadCloud size={18} aria-hidden="true" />}
      footer={(
        <>
          <button type="button" className={styles.ghostButton} onClick={onClose} disabled={isSubmitting}>Cancel</button>
          <button type="button" className={styles.ghostButton} onClick={() => { void submit(); }} disabled={isSubmitting || !complete}>
            {isSubmitting ? (form.verifyDownload ? 'Downloading & checking…' : 'Registering…') : 'Register'}
          </button>
        </>
      )}
    >
      <p className={a.dim}>
        Upload the image to your firmware host first, then paste what <span className={a.mono}>tools/ota_sign.py sign</span> printed.
        {config?.signatureCheck ? ' The signature is checked against the configured public key.' : ' No public key is configured on the server, so the signature is only checked by the devices.'}
      </p>
      <div className={a.form}>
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
        <label className={`${a.field} ${a.fieldWide}`}>
          Image URL
          <input className={st.input} value={form.url} onChange={set('url')} placeholder="https://fw.phasmida.eu/core_s3/1.1.0/firmware.bin" />
        </label>
        <label className={a.field}>
          Size (bytes)
          <input className={st.input} value={form.size} onChange={set('size')} inputMode="numeric" />
        </label>
        <label className={a.field}>
          Channel
          <select className={st.select} value={form.channel} onChange={set('channel')}>
            {(config?.channels || ['dev', 'beta', 'stable']).map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className={`${a.field} ${a.fieldWide}`}>
          SHA-256
          <input className={`${st.input} ${a.mono}`} value={form.sha256} onChange={set('sha256')} />
        </label>
        <label className={`${a.field} ${a.fieldWide}`}>
          Signature (base64)
          <input className={`${st.input} ${a.mono}`} value={form.signature} onChange={set('signature')} />
        </label>
        <label className={`${a.field} ${a.fieldWide}`}>
          Notes
          <textarea className={st.input} rows={3} value={form.notes} onChange={set('notes')} />
        </label>
        <label className={`${a.checkRow} ${a.fieldWide}`}>
          <input type="checkbox" checked={form.verifyDownload} onChange={set('verifyDownload')} />
          <span>Download the image once now and check size and SHA-256</span>
        </label>
      </div>
      {error ? <p className={a.error} role="alert">{error}</p> : null}
    </PortalModalShell>
  );
}
