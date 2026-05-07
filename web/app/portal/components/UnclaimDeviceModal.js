'use client';

import { FiAlertTriangle, FiLink2 } from 'react-icons/fi';
import styles from '../portal.module.css';
import PortalModalShell from './PortalModalShell';

export default function UnclaimDeviceModal({
  isOpen,
  onClose,
  onConfirm,
  isSubmitting,
}) {
  return (
    <PortalModalShell
      isOpen={isOpen}
      onClose={onClose}
      closeDisabled={isSubmitting}
      titleId="unclaim-device-title"
      kicker="Ownership action"
      title="Release Device Ownership"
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
            <span>{isSubmitting ? 'Releasing...' : 'Yes, Release Ownership'}</span>
          </button>
        </>
      }
    >
      <p id="unclaim-device-description" className={styles.deviceConfirmModalText}>
        This releases ownership of the device and returns it to an unclaimed state. Another user can claim it with a valid pairing code.
      </p>
      <p className={styles.deviceConfirmModalText}>
        This is different from Reset Hardware Binding. Reset keeps ownership but only clears the MAC binding.
      </p>
    </PortalModalShell>
  );
}