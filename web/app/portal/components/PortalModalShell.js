'use client';

import { useEffect, useState } from 'react';
import { FiX } from 'react-icons/fi';
import styles from '../portal.module.css';

export default function PortalModalShell({
  isOpen,
  onClose,
  closeDisabled = false,
  titleId,
  kicker,
  title,
  icon,
  iconToneClassName = 'rgbVerifyIconIdle',
  overlayClassName = '',
  modalClassName = '',
  bodyClassName = '',
  footer,
  closeAriaLabel = 'Close dialog',
  children,
}) {
  const [isRendered, setIsRendered] = useState(isOpen);
  const [isVisible, setIsVisible] = useState(isOpen);

  useEffect(() => {
    if (isOpen) {
      setIsRendered(true);
      const rafId = window.requestAnimationFrame(() => setIsVisible(true));
      return () => window.cancelAnimationFrame(rafId);
    }

    setIsVisible(false);
    const timerId = window.setTimeout(() => setIsRendered(false), 190);
    return () => window.clearTimeout(timerId);
  }, [isOpen]);

  if (!isRendered) return null;

  const canClose = !closeDisabled && typeof onClose === 'function';

  return (
    <div
      className={`${styles.deviceModalOverlay} ${overlayClassName} ${isVisible ? styles.modalShellOverlayVisible : styles.modalShellOverlayHidden}`.trim()}
      onClick={(event) => {
        if (event.target === event.currentTarget && canClose && isVisible) {
          onClose();
        }
      }}
    >
      <div
        className={`${styles.rgbVerifyModal} ${isVisible ? styles.rgbVerifyModalEnter : styles.rgbVerifyModalExit} ${modalClassName}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className={styles.rgbVerifyHeader}>
          <div className={`${styles.rgbVerifyIconWrap} ${styles[iconToneClassName] || styles.rgbVerifyIconIdle}`}>
            {icon}
          </div>
          <div className={styles.rgbVerifyTitleBlock}>
            {kicker ? <span className={styles.rgbVerifyKicker}>{kicker}</span> : null}
            <p id={titleId} className={styles.rgbVerifyTitle}>{title}</p>
          </div>
          <button
            type="button"
            className={styles.ghostButton}
            onClick={onClose}
            aria-label={closeAriaLabel}
            disabled={closeDisabled}
          >
            <FiX aria-hidden="true" />
          </button>
        </header>

        <div className={styles.rgbVerifyDivider} />

        <div className={`${styles.rgbVerifyBody} ${bodyClassName}`.trim()}>
          {children}
        </div>

        {footer ? (
          <>
            <div className={styles.rgbVerifyDivider} />
            <div className={styles.rgbVerifyActions}>{footer}</div>
          </>
        ) : null}
      </div>
    </div>
  );
}
