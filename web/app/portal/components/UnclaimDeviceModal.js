'use client';

import { FiAlertTriangle, FiInfo, FiLink2, FiUserX, FiX } from 'react-icons/fi';
import styles from '../portal.module.css';
import modalStyles from './UnclaimDeviceModal.module.css';
import PortalModalShell from './PortalModalShell';

const CONSEQUENCES = [
  'You will lose ownership and access to this device.',
  'Telemetry, alerts, and care log entries stop flowing to your account.',
  'Another user can claim the device with a valid pairing code.',
];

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
      modalClassName={modalStyles.unclaimModalShell}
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
            <span>{isSubmitting ? 'Releasing…' : 'Yes, Release Ownership'}</span>
          </button>
        </>
      }
    >
      <p id="unclaim-device-description" className={modalStyles.unclaimLead}>
        Releasing ownership returns this device to an <strong>unclaimed state</strong>. This action cannot be undone from here — you will need a valid pairing code to claim it again.
      </p>

      <ul className={modalStyles.unclaimConsequences} aria-label="Consequences of releasing ownership">
        {CONSEQUENCES.map((text, index) => (
          <li key={index} className={modalStyles.unclaimConsequenceItem}>
            <span className={modalStyles.unclaimConsequenceIcon} aria-hidden="true">
              <FiX size={12} />
            </span>
            <span>{text}</span>
          </li>
        ))}
      </ul>

      <div className={modalStyles.unclaimInfoCallout}>
        <FiInfo size={16} aria-hidden="true" className={modalStyles.unclaimInfoIcon} />
        <p className={modalStyles.unclaimInfoText}>
          Looking to re-pair the same device after a hardware swap? Use <strong>Reset Hardware Binding</strong> instead — it keeps your ownership and only clears the MAC binding.
        </p>
      </div>
    </PortalModalShell>
  );
}
