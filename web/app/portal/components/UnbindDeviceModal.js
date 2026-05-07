'use client';

import { FiAlertTriangle, FiSlash, FiX } from 'react-icons/fi';
import styles from '../portal.module.css';

export default function UnbindDeviceModal({
  isOpen,
  onClose,
  onConfirm,
  isSubmitting,
  macAddress,
}) {
  if (!isOpen) return null;

  return (
    <div
      className={styles.deviceModalOverlay}
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div
        className={styles.deviceConfirmModal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="unbind-device-title"
        aria-describedby="unbind-device-description"
      >
        <header className={styles.deviceConfirmModalHeader}>
          <div className={styles.deviceConfirmModalTitleWrap}>
            <span className={styles.deviceConfirmModalIcon}>
              <FiAlertTriangle size={16} aria-hidden="true" />
            </span>
            <div>
              <p id="unbind-device-title" className={styles.panelTitle}>Unbind Device</p>
              <p className={styles.deviceConfirmModalKicker}>Reset hardware binding</p>
            </div>
          </div>
          <button
            type="button"
            className={styles.ghostButton}
            onClick={onClose}
            aria-label="Close dialog"
            disabled={isSubmitting}
          >
            <FiX aria-hidden="true" />
          </button>
        </header>

        <div className={styles.deviceConfirmModalBody}>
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
        </div>

        <div className={styles.deviceConfirmModalActions}>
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
            <span>{isSubmitting ? 'Unbinding...' : 'Yes, Unbind Device'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}