'use client';

import { FiAlertTriangle, FiLink2 } from 'react-icons/fi';
import styles from '../portal.module.css';
import PortalModalShell from './PortalModalShell';

export default function UnassignDeviceModal({
  isOpen,
  onClose,
  onConfirm,
  isSubmitting,
  biosystemName,
}) {
  return (
    <PortalModalShell
      isOpen={isOpen}
      onClose={onClose}
      closeDisabled={isSubmitting}
      titleId="unassign-device-title"
      kicker="Biosystem assignment"
      title="Remove Device from Biosystem"
      icon={<FiAlertTriangle size={18} aria-hidden="true" />}
      iconToneClassName="rgbVerifyIconError"
      footer={
        <>
          <button
            type="button"
            className={styles.ghostButton}
            onClick={onClose}
            disabled={isSubmitting}
          >
            Cancel
          </button>
          <button
            type="button"
            className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger}`}
            onClick={onConfirm}
            disabled={isSubmitting}
          >
            <FiLink2 size={14} aria-hidden="true" />
            <span>{isSubmitting ? 'Removing...' : 'Yes, Remove from Biosystem'}</span>
          </button>
        </>
      }
    >
      <p id="unassign-device-description" className={styles.deviceConfirmModalText}>
        This only removes biosystem assignment. Device ownership remains on your account.
      </p>
      {biosystemName ? (
        <div className={styles.deviceConfirmModalMeta}>
          <span className={styles.deviceConfirmModalMetaLabel}>Current biosystem</span>
          <span className={styles.deviceConfirmModalMetaValue}>{biosystemName}</span>
        </div>
      ) : null}
    </PortalModalShell>
  );
}