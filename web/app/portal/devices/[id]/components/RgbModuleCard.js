'use client';

import { useState } from 'react';
import { FiAlertTriangle, FiCpu, FiRotateCcw, FiTrash2, FiX, FiZap } from 'react-icons/fi';
import styles from '../../../portal.module.css';

function buildStatusCopy(rgbStatus) {
  if (rgbStatus === 'enabled') {
    return {
      title: 'RGB control is ready',
      body: 'Module is verified and scene commands are available for this device.',
      hint: 'Open verification any time if you change hardware or want to re-check capability.',
      badge: 'Enabled',
      cta: 'Run verification again',
      tone: 'enabled',
    };
  }

  if (rgbStatus === 'pending_verification') {
    return {
      title: 'Verification is in progress',
      body: 'Device is waiting for confirmation from the RGB wizard.',
      hint: 'Keep the device online, then open verification to complete or withdraw this run.',
      badge: 'Pending',
      cta: 'Open verification',
      tone: 'pending',
    };
  }

  if (rgbStatus === 'error') {
    return {
      title: 'Last verification failed',
      body: 'The previous check returned an error and capability is not confirmed.',
      hint: 'Start a new verification to retry detection with a fresh session window.',
      badge: 'Error',
      cta: 'Retry verification',
      tone: 'error',
    };
  }

  if (rgbStatus === 'disabled') {
    return {
      title: 'RGB capability not confirmed',
      body: 'Module was rejected or timed out before confirmation completed.',
      hint: 'Run verification again to enable lighting controls for this device.',
      badge: 'Not confirmed',
      cta: 'Start verification',
      tone: 'disabled',
    };
  }

  return {
    title: 'RGB module not configured',
    body: 'Connect the module and run verification to enable lighting controls.',
    hint: 'Verification checks hardware presence and confirms command handshake.',
    badge: 'Inactive',
    cta: 'Activate RGB module',
    tone: 'unknown',
  };
}

export default function RgbModuleCard({ rgbStatus, onOpen, onWithdraw, isWithdrawing, onReset, isResetting }) {
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(false);

  const statusCopy = buildStatusCopy(rgbStatus);
  const statusClass =
    statusCopy.tone === 'enabled'
      ? styles.rgbModuleBadgeEnabled
      : statusCopy.tone === 'pending'
        ? styles.rgbModuleBadgePending
        : statusCopy.tone === 'error'
          ? styles.rgbModuleBadgeError
          : styles.rgbModuleBadgeIdle;

  const canRemove = rgbStatus === 'enabled' || rgbStatus === 'disabled' || rgbStatus === 'error';

  return (
    <section className={styles.rgbModuleCard}>
      <div className={styles.rgbModuleHeader}>
        <span className={styles.rgbModuleIconWrap}>
          <FiCpu size={17} aria-hidden="true" />
        </span>
        <div className={styles.rgbModuleHeaderText}>
          <p className={styles.rgbModuleKicker}>Lighting capability</p>
          <h3 className={styles.rgbModuleTitle}>RGB Light Module</h3>
        </div>
        <span className={`${styles.statusPill} ${statusClass}`}>{statusCopy.badge}</span>
      </div>

      <div className={styles.rgbModuleMessage}>
        <p className={styles.rgbModuleCompactText}>
          <span className={styles.rgbModuleCompactLabel}>Status</span>
          <span className={styles.rgbModuleCompactTitle}>{statusCopy.title}.</span> {statusCopy.body}
        </p>
        <p className={styles.rgbModuleMessageHint}>
          <span className={styles.rgbModuleCompactLabel}>Next step</span>
          {statusCopy.hint}
        </p>
      </div>

      {showRemoveConfirm ? (
        <div className={styles.rgbRemoveConfirm}>
          <div className={styles.rgbRemoveConfirmInner}>
            <span className={styles.rgbRemoveConfirmIcon}>
              <FiAlertTriangle size={15} aria-hidden="true" />
            </span>
            <div>
              <p className={styles.rgbRemoveConfirmTitle}>Remove RGB module?</p>
              <p className={styles.rgbRemoveConfirmBody}>
                This resets capability status to inactive. You can re-verify the module at any time.
              </p>
            </div>
          </div>
          <div className={styles.rgbRemoveConfirmActions}>
            <button
              type="button"
              className={styles.rgbModuleActionBtn}
              onClick={() => setShowRemoveConfirm(false)}
              disabled={isResetting}
            >
              <span className={styles.rgbModuleActionIcon}><FiX size={12} aria-hidden="true" /></span>
              Cancel
            </button>
            <button
              type="button"
              className={`${styles.rgbModuleActionBtn} ${styles.rgbModuleActionBtnDanger}`}
              onClick={() => { onReset(); setShowRemoveConfirm(false); }}
              disabled={isResetting}
            >
              <span className={styles.rgbModuleActionIcon}><FiRotateCcw size={12} aria-hidden="true" /></span>
              {isResetting ? 'Removing...' : 'Yes, remove module'}
            </button>
          </div>
        </div>
      ) : null}

      <div className={styles.rgbModuleActions}>
        <button type="button" className={styles.rgbModuleActionBtn} onClick={onOpen}>
          <span className={styles.rgbModuleActionIcon}><FiZap size={13} aria-hidden="true" /></span>
          <span>{statusCopy.cta}</span>
        </button>
        {rgbStatus === 'pending_verification' ? (
          <button
            type="button"
            className={`${styles.rgbModuleActionBtn} ${styles.rgbModuleActionBtnDanger}`}
            onClick={onWithdraw}
            disabled={isWithdrawing}
          >
            <span className={styles.rgbModuleActionIcon}><FiTrash2 size={13} aria-hidden="true" /></span>
            <span>{isWithdrawing ? 'Withdrawing...' : 'Withdraw verification'}</span>
          </button>
        ) : null}
        {canRemove && !showRemoveConfirm ? (
          <button
            type="button"
            className={`${styles.rgbModuleActionBtn} ${styles.rgbModuleActionBtnDanger}`}
            onClick={() => setShowRemoveConfirm(true)}
            disabled={isResetting}
          >
            <span className={styles.rgbModuleActionIcon}><FiRotateCcw size={13} aria-hidden="true" /></span>
            <span>{isResetting ? 'Removing...' : 'Remove RGB module'}</span>
          </button>
        ) : null}
      </div>
    </section>
  );
}
