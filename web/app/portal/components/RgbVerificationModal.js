'use client';

import { FiAlertTriangle, FiCheckCircle, FiCpu, FiLoader, FiX } from 'react-icons/fi';
import styles from '../portal.module.css';

const STEPS = [
  'Connect the RGB module to the dedicated port.',
  'Start verification from this dialog.',
  'Confirm YES or NO on the device screen.',
];

const STATUS_MAP = {
  pending_verification: {
    kicker: 'Verification active',
    title: 'Awaiting device',
    body: 'The RGB test pattern is running. Confirm YES or NO directly on the device screen.',
    tone: 'pending',
  },
  enabled: {
    kicker: 'Verification complete',
    title: 'RGB activated',
    body: 'RGB capability is now enabled for this device.',
    tone: 'success',
  },
  disabled: {
    kicker: 'Verification rejected',
    title: 'Pattern not confirmed',
    body: 'The device reported that the RGB test pattern was not confirmed. You can retry at any time.',
    tone: 'error',
  },
  error: {
    kicker: 'Verification error',
    title: 'Device reported an error',
    body: 'A technical issue occurred during RGB verification. Please retry.',
    tone: 'error',
  },
};

const IDLE_COPY = {
  kicker: 'RGB Module',
  title: 'Start verification',
  body: 'Follow the steps below to activate the RGB module on this device.',
  tone: 'idle',
};

const TONE_ICON_CLASS = {
  pending: 'rgbVerifyIconPending',
  success: 'rgbVerifyIconSuccess',
  error: 'rgbVerifyIconError',
  idle: 'rgbVerifyIconIdle',
};

function formatCountdownMs(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function IconForTone({ tone, isStarting }) {
  const p = { size: 18, 'aria-hidden': true };
  if (isStarting || tone === 'pending') return <FiLoader {...p} className={styles.rgbSpinIcon} />;
  if (tone === 'success') return <FiCheckCircle {...p} />;
  if (tone === 'error') return <FiAlertTriangle {...p} />;
  return <FiCpu {...p} />;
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
  onRetry,
}) {
  if (!isOpen) return null;

  const isPending = status === 'pending_verification' || isStarting;
  const hasResult = status === 'enabled' || status === 'disabled' || status === 'error';
  const isIdle = !isPending && !hasResult;

  const copy = isPending ? STATUS_MAP.pending_verification : (STATUS_MAP[status] ?? IDLE_COPY);
  const tone = isPending ? 'pending' : (copy.tone ?? 'idle');
  const toneClass = TONE_ICON_CLASS[tone] ?? TONE_ICON_CLASS.idle;

  const progressPct =
    isPending && maxWindowMs > 0 ? Math.max(0, (remainingMs / maxWindowMs) * 100) : 100;

  return (
    <div
      className={`${styles.deviceModalOverlay} ${styles.rgbVerifyOverlay}`}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isStarting && !isCancelling) onClose();
      }}
    >
      <div
        className={`${styles.rgbVerifyModal} ${styles.rgbVerifyModalEnter}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rgb-verify-title"
      >
        {/* Header */}
        <header className={styles.rgbVerifyHeader}>
          <div className={`${styles.rgbVerifyIconWrap} ${styles[toneClass]}`}>
            <IconForTone tone={tone} isStarting={isStarting} />
          </div>
          <div className={styles.rgbVerifyTitleBlock}>
            <span className={styles.rgbVerifyKicker}>{copy.kicker}</span>
            <p id="rgb-verify-title" className={styles.rgbVerifyTitle}>{copy.title}</p>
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

        <div className={styles.rgbVerifyDivider} />

        {/* Body */}
        <div className={styles.rgbVerifyBody}>
          {/* Step guide — only shown in idle state */}
          {isIdle && (
            <ol className={styles.rgbVerifySteps} aria-label="Verification steps">
              {STEPS.map((text, i) => (
                <li key={i} className={styles.rgbVerifyStep}>
                  <span className={styles.rgbVerifyStepNum} aria-hidden="true">{i + 1}</span>
                  <span className={styles.rgbVerifyStepText}>{text}</span>
                </li>
              ))}
            </ol>
          )}

          <p className={styles.rgbVerifyBodyText}>{copy.body}</p>

          {/* Countdown panel — only shown when pending */}
          {isPending && (
            <div className={styles.rgbVerifyCountdown}>
              <div className={styles.rgbVerifyCountdownTop}>
                <div>
                  <span className={styles.rgbVerifyCountdownLabel}>Confirmation window</span>
                  <div className={styles.rgbVerifyCountdownTimer}>{formatCountdownMs(remainingMs)}</div>
                </div>
                <div className={styles.rgbVerifyCountdownMetaItem}>
                  <span className={styles.rgbVerifyCountdownMetaLabel}>Max polling</span>
                  <span className={styles.rgbVerifyCountdownMetaVal}>
                    {Math.ceil((maxWindowMs || 25000) / 1000)}s
                  </span>
                </div>
              </div>
              <div className={styles.rgbVerifyCountdownBarTrack}>
                <div
                  className={styles.rgbVerifyCountdownBarFill}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {error && <p className={styles.deviceClaimError}>{error}</p>}
        </div>

        <div className={styles.rgbVerifyDivider} />

        {/* Actions footer */}
        <div className={styles.rgbVerifyActions}>
          {isPending ? (
            <>
              <button
                type="button"
                className={styles.rgbVerifyActionDanger}
                onClick={onCancel}
                disabled={isCancelling}
              >
                {isCancelling ? 'Cancelling…' : 'Cancel verification'}
              </button>
              <button type="button" className={styles.rgbVerifyActionWaiting} disabled>
                <FiLoader size={13} className={styles.rgbSpinIcon} aria-hidden="true" />
                Awaiting device
              </button>
            </>
          ) : status === 'enabled' ? (
            <button type="button" className={styles.ghostButton} onClick={onClose}>
              Close
            </button>
          ) : hasResult ? (
            <>
              <button type="button" className={styles.ghostButton} onClick={onClose}>Close</button>
              <button type="button" className={styles.rgbVerifyActionPrimary} onClick={onRetry}>
                Retry verification
              </button>
            </>
          ) : (
            <>
              <button type="button" className={styles.ghostButton} onClick={onClose}>Close</button>
              <button
                type="button"
                className={styles.rgbVerifyActionPrimary}
                onClick={onStart}
                disabled={isStarting}
              >
                {isStarting ? (
                  <><FiLoader size={13} className={styles.rgbSpinIcon} aria-hidden="true" /> Starting…</>
                ) : (
                  'Start verification'
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
