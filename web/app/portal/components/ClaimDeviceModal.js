'use client';

import { useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { FiKey, FiLink2, FiX } from 'react-icons/fi';
import styles from '../portal.module.css';

const PAIRING_CODE_PATTERN = /^[A-Z2-9]{8}$/;

function sanitizePairingCode(value) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

export default function ClaimDeviceModal({
  isOpen,
  onClose,
  onSubmit,
  isSubmitting,
  error,
  initialPairingCode = '',
  pairingCodePreview = '',
}) {
  const [pairingCode, setPairingCode] = useState(initialPairingCode);
  const [localError, setLocalError] = useState('');

  const qrValue = useMemo(() => {
    if (PAIRING_CODE_PATTERN.test(pairingCode)) return pairingCode;
    if (PAIRING_CODE_PATTERN.test(pairingCodePreview)) return pairingCodePreview;
    return '';
  }, [pairingCode, pairingCodePreview]);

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
        className={styles.deviceClaimModal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="claim-device-title"
        aria-describedby="claim-device-description"
      >
        <header className={styles.deviceConfirmModalHeader}>
          <div className={styles.deviceConfirmModalTitleWrap}>
            <span className={styles.deviceConfirmModalIcon}>
              <FiLink2 size={16} aria-hidden="true" />
            </span>
            <div>
              <p id="claim-device-title" className={styles.panelTitle}>Claim Device</p>
              <p className={styles.deviceConfirmModalKicker}>Enter or verify the pairing code</p>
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

        <div className={styles.deviceClaimModalBody}>
          <div className={styles.deviceClaimInstructions}>
            <p id="claim-device-description" className={styles.deviceConfirmModalText}>
              Find the 8-character pairing code on the device label, printed insert, or packaging. Enter that code below to attach the device to your account.
            </p>
            <ol className={styles.deviceClaimStepList}>
              <li>Locate the pairing code next to the QR label or printed as an 8-character code.</li>
              <li>Enter the code exactly as shown. Letters should be uppercase.</li>
              <li>Submit the form and the device will be added to your account immediately if the code is valid.</li>
            </ol>
            <p className={styles.deviceClaimHint}>
              If your label includes a QR code, it usually contains the same pairing code shown in text.
            </p>
          </div>

          <form
            className={styles.deviceClaimForm}
            onSubmit={(event) => {
              event.preventDefault();
              const normalized = sanitizePairingCode(pairingCode);
              if (!PAIRING_CODE_PATTERN.test(normalized)) {
                setLocalError('Enter a valid 8-character pairing code using letters A-Z and digits 2-9.');
                return;
              }
              setLocalError('');
              onSubmit(normalized);
            }}
          >
            <label className={styles.deviceClaimField}>
              <span className={styles.deviceClaimFieldLabel}>Pairing Code</span>
              <div className={styles.deviceClaimInputWrap}>
                <span className={styles.deviceClaimInputIcon}><FiKey size={15} aria-hidden="true" /></span>
                <input
                  type="text"
                  value={pairingCode}
                  onChange={(event) => {
                    setPairingCode(sanitizePairingCode(event.target.value));
                    if (localError) setLocalError('');
                  }}
                  className={styles.deviceClaimInput}
                  inputMode="text"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="ABCDEFGH"
                  maxLength={8}
                  disabled={isSubmitting}
                />
              </div>
              <span className={styles.deviceClaimHint}>Example: AB3DEFGH</span>
            </label>

            {(localError || error) ? <p className={styles.deviceClaimError}>{localError || error}</p> : null}

            {qrValue ? (
              <div className={styles.deviceClaimQrPanel}>
                <div className={styles.deviceClaimQrCode}>
                  <QRCodeSVG value={qrValue} size={132} bgColor="transparent" fgColor="currentColor" level="M" includeMargin />
                </div>
                <div className={styles.deviceClaimQrMeta}>
                  <span className={styles.deviceClaimQrLabel}>QR Preview</span>
                  <span className={`${styles.deviceInfoValMono} ${styles.deviceClaimCodePreview}`}>{qrValue}</span>
                  <p className={styles.deviceClaimHint}>
                    This QR encodes the same pairing code. It is shown here so the text and QR stay aligned.
                  </p>
                </div>
              </div>
            ) : null}

            <div className={styles.deviceConfirmModalActions}>
              <button type="button" className={styles.ghostButton} onClick={onClose} disabled={isSubmitting}>
                Cancel
              </button>
              <button type="submit" className={styles.ghostButton} disabled={isSubmitting}>
                <FiLink2 size={14} aria-hidden="true" />
                <span>{isSubmitting ? 'Claiming...' : 'Claim Device'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}