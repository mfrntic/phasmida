'use client';

import { FiLock, FiShield } from 'react-icons/fi';
import styles from '../../portal.module.css';
import PortalModalShell from '../../components/PortalModalShell';

export default function ChangePasswordModal({
  isOpen,
  onClose,
  passwordForm,
  onPasswordFieldChange,
  onSubmit,
  isSavingPassword,
  passwordError,
  passwordMessage,
}) {
  const submitDisabled = isSavingPassword
    || !passwordForm.current_password
    || passwordForm.new_password.length < 8
    || passwordForm.new_password !== passwordForm.confirm_password;

  return (
    <PortalModalShell
      isOpen={isOpen}
      onClose={onClose}
      closeDisabled={isSavingPassword}
      titleId="change-password-title"
      kicker="Security action"
      title="Change account password"
      icon={<FiShield size={18} aria-hidden="true" />}
      iconToneClassName="rgbVerifyIconError"
      footer={
        <>
          <button
            type="button"
            className={styles.ghostButton}
            onClick={onClose}
            disabled={isSavingPassword}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="change-password-form"
            className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger}`}
            disabled={submitDisabled}
          >
            <FiLock size={14} aria-hidden="true" />
            <span>{isSavingPassword ? 'Updating…' : 'Update password'}</span>
          </button>
        </>
      }
    >
      <form id="change-password-form" className={styles.changePasswordForm} onSubmit={onSubmit}>
        <div className={styles.bsField}>
          <label className={styles.bsLabel} htmlFor="current-password">Current password</label>
          <input
            id="current-password"
            type="password"
            className={styles.bsInput}
            value={passwordForm.current_password}
            onChange={(event) => onPasswordFieldChange('current_password', event.target.value)}
            autoComplete="current-password"
            required
          />
        </div>

        <div className={styles.bsRow2}>
          <div className={styles.bsField}>
            <label className={styles.bsLabel} htmlFor="new-password">New password</label>
            <input
              id="new-password"
              type="password"
              className={styles.bsInput}
              value={passwordForm.new_password}
              onChange={(event) => onPasswordFieldChange('new_password', event.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
          </div>
          <div className={styles.bsField}>
            <label className={styles.bsLabel} htmlFor="confirm-password">Confirm</label>
            <input
              id="confirm-password"
              type="password"
              className={styles.bsInput}
              value={passwordForm.confirm_password}
              onChange={(event) => onPasswordFieldChange('confirm_password', event.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
          </div>
        </div>

        {passwordError ? <p className={styles.changePasswordError}>{passwordError}</p> : null}
        {passwordMessage ? <p className={styles.changePasswordMessage}>{passwordMessage}</p> : null}

        <p className={styles.changePasswordHint}>
          Use at least 8 characters. We recommend a passphrase with mixed case and a number.
        </p>
      </form>
    </PortalModalShell>
  );
}
