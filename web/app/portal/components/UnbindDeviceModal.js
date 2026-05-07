'use client';

import { FiAlertTriangle, FiSlash } from 'react-icons/fi';
import styles from '../portal.module.css';
import PortalModalShell from './PortalModalShell';

export default function UnbindDeviceModal({
  isOpen,
  onClose,
  onConfirm,
  isSubmitting,
  macAddress,
}) {
  return (
    <PortalModalShell
      isOpen={isOpen}
      onClose={onClose}
      closeDisabled={isSubmitting}
      titleId="unbind-device-title"
      kicker="Reset hardware binding"
      title="Reset Hardware Binding"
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
            <FiSlash size={14} aria-hidden="true" />
            <span>{isSubmitting ? 'Resetting Binding...' : 'Yes, Reset Binding'}</span>
          </button>
        </>
      }
    >
      <p id="unbind-device-description" className={styles.deviceConfirmModalText}>
        This removes the current MAC binding from this device record. Use it when you move the device key to different hardware or when the binding needs to be reset.
      </p>
      <p className={styles.deviceConfirmModalText}>
        The device is not unclaimed. Ownership, settings, and telemetry history stay intact. The firmware will bind again automatically on its next successful connection.
      </p>
      {macAddress ? (
        <div className={styles.deviceConfirmModalMeta}>
          <span className={styles.deviceConfirmModalMetaLabel}>Current MAC</span>
          <span className={styles.deviceConfirmModalMetaValue}>{macAddress}</span>
        </div>
      ) : null}
    </PortalModalShell>
  );
}