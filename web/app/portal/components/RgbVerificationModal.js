'use client';

import { FiCheckCircle, FiLoader, FiX } from 'react-icons/fi';
import styles from '../portal.module.css';

const STATUS_COPY = {
  pending_verification: {
    title: 'Verification in progress',
    subtitle: 'Waiting for device confirmation',
    body: 'The RGB test pattern is running. Confirm YES or NO on the device screen.'
  },
  enabled: {
    title: 'RGB activated',
    subtitle: 'Verification completed',
    body: 'RGB capability is now enabled for this device.'
  },
  disabled: {
    title: 'Verification rejected',
    subtitle: 'User rejected the pattern',
    body: 'The device reported that the RGB pattern was not confirmed. You can retry any time.'
  },
  error: {
    title: 'Verification error',
    subtitle: 'Device reported an error',
    body: 'A technical issue occurred while verifying RGB capability. Please retry.'
  },
  unknown: {
    title: 'Verification timeout',
    subtitle: 'No confirmation received',
    body: 'Verification session expired before confirmation. Please retry.'
  }
};

function formatCountdownMs(remainingMs) {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export default function RgbVerificationModal({
  isOpen,
  status,
  remainingMs,
  maxWindowMs,
  isStarting,
  error,
  onClose,
  onStart,
  onCancel,
  isCancelling,
  onRetry
}) {
  if (!isOpen) return null;

  const copy = STATUS_COPY[status] || STATUS_COPY.unknown;
  const statusPending = status === 'pending_verification' || isStarting;
  const expired = !statusPending && status === 'unknown';

  return (
    <div
      className={styles.deviceModalOverlay}
      onClick={(event) => {
        if (event.target === event.currentTarget && !isStarting && !isCancelling) {
          onClose();
        }
      }}
    >
      <div
        className={styles.deviceConfirmModal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rgb-verify-title"
      >
        <header className={styles.deviceConfirmModalHeader}>
          <div className={styles.deviceConfirmModalTitleWrap}>
            <span className={styles.deviceConfirmModalIcon}>
              {statusPending ? <FiLoader size={16} aria-hidden="true" className={styles.rgbSpinIcon} /> : <FiCheckCircle size={16} aria-hidden="true" />}
            </span>
            <div>
              <p id="rgb-verify-title" className={styles.panelTitle}>{copy.title}</p>
              <p className={styles.deviceConfirmModalKicker}>{copy.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            className={styles.ghostButton}
            onClick={onClose}
            aria-label="Close dialog"
            disabled={isStarting || isCancelling}
          >
            <FiX aria-hidden="true" />
          </button>
        </header>

        <div className={styles.deviceConfirmModalBody}>
          <ol className={styles.deviceClaimStepList}>
            <li>Connect RGB module to the dedicated port.</li>
            <li>Start verification from this dialog.</li>
            <li>Confirm YES or NO directly on the device screen.</li>
            <li>Wait for portal status update.</li>
          </ol>

          <p className={styles.deviceConfirmModalText}>{copy.body}</p>

          {statusPending ? (
            <div className={styles.rgbProgressBox}>
              <span>Confirmation window: {formatCountdownMs(remainingMs)}</span>
              <span>Max polling window: {Math.ceil((maxWindowMs || 25000) / 1000)}s</span>
            </div>
          ) : null}

          {error ? <p className={styles.deviceClaimError}>{error}</p> : null}
          {expired ? <p className={styles.deviceClaimHint}>No verification result was confirmed in time.</p> : null}
        </div>

        <div className={styles.deviceConfirmModalActions}>
          {statusPending ? (
            <>
              <button
                type="button"
                className={styles.ghostButton}
                onClick={onCancel}
                disabled={isCancelling}
              >
                {isCancelling ? 'Cancelling...' : 'Cancel'}
              </button>
              <button type="button" className={styles.ghostButton} disabled>
                Waiting for device...
              </button>
            </>
          ) : (
            <>
              <button type="button" className={styles.ghostButton} onClick={onClose}>Close</button>
              <button type="button" className={styles.ghostButton} onClick={onRetry}>
                Retry verification
              </button>
              <button
                type="button"
                className={styles.ghostButton}
                onClick={onStart}
                disabled={isStarting}
              >
                {isStarting ? 'Starting...' : 'Start test'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
