'use client';

import { FiLink2, FiX } from 'react-icons/fi';
import styles from '../../portal.module.css';

export default function AssignDeviceModal({
  show,
  isAssignMutating,
  assignableDevices,
  assignDeviceId,
  onAssignDeviceIdChange,
  onClose,
  onAssign,
  assignError,
}) {
  if (!show) return null;

  return (
    <div
      className={styles.deviceModalOverlay}
      onClick={(event) => {
        if (event.target === event.currentTarget && !isAssignMutating) {
          onClose();
        }
      }}
    >
      <div
        className={styles.deviceConfirmModal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="assign-device-title"
        aria-describedby="assign-device-description"
      >
        <header className={styles.deviceConfirmModalHeader}>
          <div className={styles.deviceConfirmModalTitleWrap}>
            <span className={styles.deviceConfirmModalIcon}>
              <FiLink2 size={16} aria-hidden="true" />
            </span>
            <div>
              <p id="assign-device-title" className={styles.panelTitle}>Assign Device</p>
              <p className={styles.deviceConfirmModalKicker}>Attach an active claimed device</p>
            </div>
          </div>
          <button
            type="button"
            className={styles.ghostButton}
            onClick={onClose}
            aria-label="Close dialog"
            disabled={isAssignMutating}
          >
            <FiX aria-hidden="true" />
          </button>
        </header>

        <div className={styles.deviceConfirmModalBody}>
          {assignableDevices.length === 0 ? (
            <p id="assign-device-description" className={styles.deviceConfirmModalText}>
              There are no eligible devices to assign. Claim a device first, and ensure it is active and not already assigned to another biosystem.
            </p>
          ) : (
            <>
              <p id="assign-device-description" className={styles.deviceConfirmModalText}>
                Select one of your unassigned active devices and attach it to this biosystem.
              </p>
              <label className={styles.bsField}>
                <span className={styles.bsLabel}>Available device</span>
                <select
                  className={styles.bsSelect}
                  value={assignDeviceId}
                  onChange={(event) => onAssignDeviceIdChange(event.target.value)}
                  disabled={isAssignMutating}
                >
                  {assignableDevices.map((device, index) => {
                    const resolvedDeviceId = device?.id ?? device?._id ?? device?.mac_address ?? `assign-device-${index}`;
                    return (
                    <option key={resolvedDeviceId} value={resolvedDeviceId}>
                      {device.label || device.device_type} ({device.device_type})
                    </option>
                    );
                  })}
                </select>
              </label>
            </>
          )}

          {assignError ? <p className={styles.message}>{assignError}</p> : null}

          <div className={styles.deviceConfirmModalActions}>
            <button
              type="button"
              className={styles.ghostButton}
              onClick={onClose}
              disabled={isAssignMutating}
            >
              Cancel
            </button>
            <button
              type="button"
              className={styles.ghostButton}
              onClick={onAssign}
              disabled={isAssignMutating || assignableDevices.length === 0 || !assignDeviceId}
            >
              <FiLink2 size={14} aria-hidden="true" />
              <span>{isAssignMutating ? 'Assigning...' : 'Assign Device'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}