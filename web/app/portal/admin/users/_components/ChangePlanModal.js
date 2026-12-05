'use client';

import { useEffect, useState } from 'react';
import { FiCreditCard, FiX } from 'react-icons/fi';
import styles from '../../../portal.module.css';
import { PLAN_OPTIONS } from '../../../components/plans';

export default function ChangePlanModal({ user, isSaving, error, onClose, onSubmit }) {
  const [plan, setPlan] = useState(user.plan || 'free');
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
        setLocalError('Override must be an integer between 0 and 1000, or empty');
        return;
      }
      quota = Number(trimmed);
    }
    setLocalError('');
    onSubmit({ plan, api_keys_quota_override: quota });
  }

  const selected = PLAN_OPTIONS.find((o) => o.value === plan);

  return (
    <div className={styles.deviceModalOverlay} role="presentation" onClick={() => !isSaving && onClose()}>
      <section
        className={styles.deviceConfirmModal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="change-plan-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className={styles.deviceConfirmModalHeader}>
          <div className={styles.deviceConfirmModalTitleWrap}>
            <span className={styles.deviceConfirmModalIcon}>
              <FiCreditCard aria-hidden="true" />
            </span>
            <div>
              <h3 id="change-plan-title">Change plan</h3>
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
            <span className={styles.bsLabel}>Plan</span>
            <select className={styles.bsSelect} value={plan} onChange={(e) => setPlan(e.target.value)} autoFocus>
              {PLAN_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label} ({o.keys} {o.keys === 1 ? 'key' : 'keys'})</option>
              ))}
            </select>
          </label>

          <label className={styles.bsField}>
            <span className={styles.bsLabel}>API keys quota override</span>
            <input
              type="number"
              min="0"
              max="1000"
              className={styles.bsInput}
              value={override}
              onChange={(e) => setOverride(e.target.value)}
              placeholder={`Plan default (${selected?.keys ?? 1})`}
            />
          </label>

          {localError || error ? <p className={styles.bsError}>{localError || error}</p> : null}

          <div className={styles.deviceConfirmModalActions}>
            <button type="button" className={styles.bsSecondaryBtn} onClick={onClose} disabled={isSaving}>
              Cancel
            </button>
            <button type="submit" className={styles.bsPrimaryBtn} disabled={isSaving}>
              {isSaving ? 'Saving...' : 'Save plan'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
