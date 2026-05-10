'use client';

import { FiKey, FiShield } from 'react-icons/fi';
import styles from '../../portal.module.css';

export default function ProfileSecuritySection({ onOpenChangePassword }) {
  return (
    <section className={`${styles.bsForm} ${styles.profileSecurityCard}`}>
      <header className={styles.bsFormHeader}>
        <div className={styles.bsFormHeaderTitle}>
          <span className={styles.bsFormHeaderEyebrow}>Security</span>
          <span className={styles.bsFormHeaderHint}>Sign-in & account safety.</span>
        </div>
      </header>

      <div className={`${styles.bsBody} ${styles.profileSecurityBody}`}>
        <div className={styles.profileSecurityRow}>
          <div className={styles.profileSecurityRowIcon}>
            <FiShield aria-hidden="true" />
          </div>
          <div className={styles.profileSecurityRowText}>
            <p className={styles.profileSecurityRowTitle}>Account password</p>
            <p className={styles.profileSecurityRowHint}>
              Used to sign in. We recommend changing it periodically.
            </p>
          </div>
          <button
            type="button"
            className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger} ${styles.profileDangerBtn}`}
            onClick={onOpenChangePassword}
          >
            <FiKey aria-hidden="true" />
            Change password
          </button>
        </div>
      </div>
    </section>
  );
}
