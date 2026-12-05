'use client';

import { useEffect, useState } from 'react';
import { FiKey, FiX } from 'react-icons/fi';
import styles from '../../../portal.module.css';
import { DEFAULT_API_KEY_LIMIT } from '../../../components/fairUse';

/**
 * Phasmida is free; the only per-user setting is the fair-use limit on
 * active API keys. Empty restores the default for everyone.
 */
export default function ApiKeyLimitModal({ user, isSaving, error, onClose, onSubmit }) {
  const [override, setOverride] = useState(
    Number.isInteger(user.api_keys_quota_override) ? String(user.api_keys_quota_override) : ''
  );
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    function handleEscape(event) {
      if (event.key === 'Escape' && !isSaving) onClose();
    }
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isSaving, onClose]);

  function handleSubmit(event) {
    event.preventDefault();
    const trimmed = override.trim();
    let quota = null;
    if (trimmed !== '') {
      if (!/^\d+$/.test(trimmed) || Number(trimmed) > 1000) {
        setLocalError('Enter a whole number between 0 and 1000, or leave empty for the default');
        return;
      }
      quota = Number(trimmed);
    }
    setLocalError('');
    onSubmit({ api_keys_quota_override: quota });
  }

  return (
    <div className={styles.deviceModalOverlay} role="presentation" onClick={() => !isSaving && onClose()}>
      <section
        className={styles.deviceConfirmModal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="api-key-limit-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className={styles.deviceConfirmModalHeader}>
          <div className={styles.deviceConfirmModalTitleWrap}>
            <span className={styles.deviceConfirmModalIcon}>
              <FiKey aria-hidden="true" />
            </span>
            <div>
              <h3 id="api-key-limit-title">API key limit</h3>
              <p className={styles.deviceConfirmModalKicker}>{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            className={styles.credentialsModalCloseIcon}
            onClick={onClose}
            aria-label="Close dialog"
            disabled={isSaving}
          >
            <FiX aria-hidden="true" />
          </button>
        </header>

        <form className={styles.deviceConfirmModalBody} onSubmit={handleSubmit}>
          <label className={styles.bsField}>
            <span className={styles.bsLabel}>Active API keys allowed</span>
            <input
              type="number"
              min="0"
              max="1000"
              className={styles.bsInput}
              value={override}
              onChange={(e) => setOverride(e.target.value)}
              placeholder={`Default (${DEFAULT_API_KEY_LIMIT})`}
              autoFocus
            />
            <span className={styles.bsHint}>
              Fair-use limit, not a paid tier. Leave empty to use the default of {DEFAULT_API_KEY_LIMIT}.
            </span>
          </label>

          {localError || error ? <p className={styles.bsError}>{localError || error}</p> : null}

          <div className={styles.deviceConfirmModalActions}>
            <button type="button" className={styles.bsSecondaryBtn} onClick={onClose} disabled={isSaving}>
              Cancel
            </button>
            <button type="submit" className={styles.bsPrimaryBtn} disabled={isSaving}>
              {isSaving ? 'Saving...' : 'Save limit'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
