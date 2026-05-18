'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FiCamera, FiKey, FiLink2, FiRefreshCw, FiVideoOff } from 'react-icons/fi';
import styles from '../portal.module.css';
import modalStyles from './ClaimDeviceModal.module.css';
import PortalModalShell from './PortalModalShell';

const PAIRING_CODE_PATTERN = /^[A-Z2-9]{8}$/;
const PAIRING_CODE_EXTRACT_PATTERN = /[A-Z2-9]{8}/;

function sanitizePairingCode(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

function parsePairingCodeFromQrPayload(rawValue) {
  if (typeof rawValue !== 'string') return '';

  const compact = sanitizePairingCode(rawValue);
  if (PAIRING_CODE_PATTERN.test(compact)) return compact;

  try {
    const parsed = new URL(rawValue);
    const urlCandidate = sanitizePairingCode(
      parsed.searchParams.get('pairing_code') ||
      parsed.searchParams.get('pairingCode') ||
      parsed.searchParams.get('code') ||
      ''
    );
    if (PAIRING_CODE_PATTERN.test(urlCandidate)) return urlCandidate;
  } catch {
    // QR payload is not a URL in many cases.
  }

  const matched = String(rawValue).toUpperCase().match(PAIRING_CODE_EXTRACT_PATTERN);
  return matched ? sanitizePairingCode(matched[0]) : '';
}

function stopMediaTracks(stream) {
  if (!stream) return;
  stream.getTracks().forEach(track => track.stop());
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
  const [pairingCode, setPairingCode] = useState(sanitizePairingCode(initialPairingCode || pairingCodePreview));
  const [localError, setLocalError] = useState('');
  const [canScanQr, setCanScanQr] = useState(false);
  const [isCheckingScanner, setIsCheckingScanner] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scannerError, setScannerError] = useState('');
  const [scannerStatus, setScannerStatus] = useState('');

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const scanRafRef = useRef(null);
  const detectorRef = useRef(null);

  const cleanupScannerResources = useCallback(() => {
    if (scanRafRef.current) {
      window.cancelAnimationFrame(scanRafRef.current);
      scanRafRef.current = null;
    }

    stopMediaTracks(streamRef.current);
    streamRef.current = null;

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const stopScanner = useCallback(() => {
    cleanupScannerResources();
    setIsScanning(false);
  }, [cleanupScannerResources]);

  const probeScannerSupport = useCallback(async () => {
    if (typeof window === 'undefined') {
      setCanScanQr(false);
      return;
    }

    setIsCheckingScanner(true);
    try {
      if (!window.isSecureContext) {
        setCanScanQr(false);
        return;
      }

      const hasMediaApi = typeof navigator !== 'undefined' &&
        navigator.mediaDevices &&
        typeof navigator.mediaDevices.getUserMedia === 'function' &&
        typeof navigator.mediaDevices.enumerateDevices === 'function';
      if (!hasMediaApi) {
        setCanScanQr(false);
        return;
      }

      if (!('BarcodeDetector' in window)) {
        setCanScanQr(false);
        return;
      }

      if (typeof window.BarcodeDetector.getSupportedFormats === 'function') {
        const supportedFormats = await window.BarcodeDetector.getSupportedFormats();
        if (!supportedFormats.includes('qr_code')) {
          setCanScanQr(false);
          return;
        }
      }

      const devices = await navigator.mediaDevices.enumerateDevices();
      const hasVideoInput = devices.some(device => device.kind === 'videoinput');
      setCanScanQr(hasVideoInput);
    } catch {
      setCanScanQr(false);
    } finally {
      setIsCheckingScanner(false);
    }
  }, []);

  const beginScanner = useCallback(async () => {
    if (!canScanQr || isScanning || isSubmitting) return;

    setScannerError('');
    setScannerStatus('Initializing camera…');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false
      });

      const BarcodeDetectorCtor = window.BarcodeDetector;
      if (!detectorRef.current) {
        detectorRef.current = new BarcodeDetectorCtor({ formats: ['qr_code'] });
      }

      streamRef.current = stream;
      if (!videoRef.current) {
        stopMediaTracks(stream);
        throw new Error('VIDEO_ELEMENT_NOT_READY');
      }

      videoRef.current.srcObject = stream;
      await videoRef.current.play();

      setIsScanning(true);
      setScannerStatus('Point your camera at the pairing QR code.');

      const scanFrame = async () => {
        if (!videoRef.current || !detectorRef.current) {
          scanRafRef.current = window.requestAnimationFrame(scanFrame);
          return;
        }

        try {
          const barcodes = await detectorRef.current.detect(videoRef.current);
          for (const barcode of barcodes) {
            const detectedCode = parsePairingCodeFromQrPayload(barcode.rawValue);
            if (PAIRING_CODE_PATTERN.test(detectedCode)) {
              setPairingCode(detectedCode);
              setLocalError('');
              setScannerError('');
              setScannerStatus(`Pairing code detected: ${detectedCode}`);
              stopScanner();
              return;
            }
          }
        } catch {
          setScannerError('Could not decode a valid QR code. You can still enter the pairing code manually.');
          stopScanner();
          return;
        }

        scanRafRef.current = window.requestAnimationFrame(scanFrame);
      };

      scanRafRef.current = window.requestAnimationFrame(scanFrame);
    } catch (err) {
      if (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')) {
        setScannerError('Camera access denied. Enter pairing code manually to continue.');
      } else {
        setScannerError('Camera scanner is unavailable. Enter pairing code manually to continue.');
      }
      stopScanner();
    }
  }, [canScanQr, isScanning, isSubmitting, stopScanner]);

  useEffect(() => {
    if (!isOpen) {
      cleanupScannerResources();
      queueMicrotask(() => {
        setIsScannerOpen(false);
      });
      return;
    }

    queueMicrotask(() => {
      const initialCode = sanitizePairingCode(initialPairingCode || pairingCodePreview);
      if (initialCode) setPairingCode(initialCode);
      setLocalError('');
      setScannerError('');
      setScannerStatus('');
      void probeScannerSupport();
    });
  }, [cleanupScannerResources, initialPairingCode, isOpen, pairingCodePreview, probeScannerSupport]);

  useEffect(() => {
    if (!isScannerOpen || !canScanQr) {
      cleanupScannerResources();
      return;
    }
    queueMicrotask(() => {
      void beginScanner();
    });
  }, [beginScanner, canScanQr, cleanupScannerResources, isScannerOpen]);

  useEffect(() => {
    return () => {
      cleanupScannerResources();
    };
  }, [cleanupScannerResources]);

  const submitForm = useCallback(() => {
    const normalized = sanitizePairingCode(pairingCode);
    if (!PAIRING_CODE_PATTERN.test(normalized)) {
      setLocalError('Enter a valid 8-character pairing code using letters A–Z and digits 2–9.');
      return;
    }
    setLocalError('');
    onSubmit(normalized);
  }, [onSubmit, pairingCode]);

  const isValidCode = PAIRING_CODE_PATTERN.test(pairingCode);
  const inputWrapClass = [
    modalStyles.claimInputWrap,
    isValidCode ? modalStyles.claimInputWrapValid : '',
    (localError || error) ? modalStyles.claimInputWrapInvalid : '',
  ].filter(Boolean).join(' ');

  return (
    <PortalModalShell
      isOpen={isOpen}
      onClose={onClose}
      closeDisabled={isSubmitting}
      titleId="claim-device-title"
      kicker="Pairing"
      title="Claim Device"
      icon={<FiLink2 size={18} aria-hidden="true" />}
      iconToneClassName="rgbVerifyIconIdle"
      modalClassName={modalStyles.claimModalShell}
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
            className={styles.rgbVerifyActionPrimary}
            onClick={submitForm}
            disabled={isSubmitting || !isValidCode}
          >
            <FiLink2 size={14} aria-hidden="true" />
            <span>{isSubmitting ? 'Claiming…' : 'Claim Device'}</span>
          </button>
        </>
      }
    >
      <p id="claim-device-description" className={styles.rgbVerifyBodyText}>
        Enter the 8-character pairing code printed on your device label
        {canScanQr ? ', or scan its QR code with your camera.' : '.'}
      </p>

      <form
        className={modalStyles.claimForm}
        onSubmit={(event) => {
          event.preventDefault();
          submitForm();
        }}
      >
        <label className={modalStyles.claimField}>
          <span className={modalStyles.claimFieldLabel}>Pairing Code</span>
          <div className={inputWrapClass}>
            <span className={modalStyles.claimInputIcon}><FiKey size={16} aria-hidden="true" /></span>
            <input
              type="text"
              value={pairingCode}
              onChange={(event) => {
                setPairingCode(sanitizePairingCode(event.target.value));
                if (localError) setLocalError('');
              }}
              className={modalStyles.claimInput}
              inputMode="text"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              placeholder="ABCDEFGH"
              maxLength={8}
              disabled={isSubmitting}
              aria-invalid={Boolean(localError || error) || undefined}
            />
            <span className={modalStyles.claimInputCounter} aria-hidden="true">
              {pairingCode.length}/8
            </span>
          </div>
          <span className={modalStyles.claimHint}>Use letters A–Z and digits 2–9. Example: AB3DEFGH.</span>
        </label>

        {(localError || error) ? (
          <p className={modalStyles.claimError} role="alert">{localError || error}</p>
        ) : null}
      </form>

      {canScanQr ? (
        <section className={modalStyles.scannerSection} aria-label="QR scanner">
          <div className={modalStyles.scannerHeader}>
            <div className={modalStyles.scannerHeaderText}>
              <span className={modalStyles.scannerKicker}>Optional</span>
              <span className={modalStyles.scannerTitle}>Scan QR from device label</span>
            </div>
            {!isScannerOpen ? (
              <button
                type="button"
                className={modalStyles.scannerToggleBtn}
                onClick={() => {
                  setScannerError('');
                  setScannerStatus('');
                  setIsScannerOpen(true);
                }}
                disabled={isSubmitting || isCheckingScanner}
              >
                <FiCamera size={14} aria-hidden="true" />
                <span>{isCheckingScanner ? 'Checking…' : 'Start scan'}</span>
              </button>
            ) : (
              <div className={modalStyles.scannerToggleGroup}>
                <button
                  type="button"
                  className={modalStyles.scannerToggleBtn}
                  onClick={() => {
                    stopScanner();
                    void beginScanner();
                  }}
                  disabled={isSubmitting}
                >
                  <FiRefreshCw size={14} aria-hidden="true" />
                  <span>Restart</span>
                </button>
                <button
                  type="button"
                  className={`${modalStyles.scannerToggleBtn} ${modalStyles.scannerToggleBtnQuiet}`}
                  onClick={() => {
                    stopScanner();
                    setIsScannerOpen(false);
                    setScannerStatus('');
                  }}
                  disabled={isSubmitting}
                >
                  <FiVideoOff size={14} aria-hidden="true" />
                  <span>Stop</span>
                </button>
              </div>
            )}
          </div>

          {isScannerOpen ? (
            <div className={modalStyles.scannerViewport}>
              <video
                ref={videoRef}
                className={modalStyles.scannerVideo}
                autoPlay
                muted
                playsInline
              />
              <div className={modalStyles.scannerReticle} aria-hidden="true" />
            </div>
          ) : null}

          {(scannerStatus || scannerError) ? (
            <p className={scannerError ? modalStyles.claimError : modalStyles.scannerStatus}>
              {scannerError || scannerStatus}
            </p>
          ) : null}
        </section>
      ) : null}
    </PortalModalShell>
  );
}
