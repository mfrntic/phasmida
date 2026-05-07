'use client';

import { useState } from 'react';
import { FiAlertTriangle, FiCpu, FiRotateCcw, FiTrash2, FiX, FiZap } from 'react-icons/fi';
import styles from '../../../portal.module.css';

function buildStatusCopy(rgbStatus) {
  if (rgbStatus === 'enabled') {
    return {
      title: 'RGB module is active',
      body: 'Verification is complete and RGB control commands are available for this device.',
      badge: 'Enabled',
      cta: 'Run verification again',
      tone: 'enabled',
    };
  }

  if (rgbStatus === 'pending_verification') {
    return {
      title: 'RGB verification in progress',
      body: 'Device is waiting for on-screen confirmation. Open the wizard to continue or cancel.',
      badge: 'Pending',
      cta: 'Open verification',
      tone: 'pending',
    };
  }

  if (rgbStatus === 'error') {
    return {
      title: 'RGB verification failed',
      body: 'The previous run returned an error. Start a fresh verification to retry module detection.',
      badge: 'Error',
      cta: 'Retry verification',
      tone: 'error',
    };
  }

  if (rgbStatus === 'disabled') {
    return {
      title: 'RGB module is not confirmed',
      body: 'Module was rejected or not confirmed. Run the wizard again to enable RGB capability.',
      badge: 'Not confirmed',
      cta: 'Start verification',
      tone: 'disabled',
    };
  }

  return {
    title: 'RGB module not configured',
    body: 'Connect the RGB module and start verification to unlock lighting controls.',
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
          <h3 className={styles.rgbModuleTitle}>RGB modul</h3>
          <p className={styles.rgbModuleSubtitle}>Capability detection and verification</p>
        </div>
        <span className={`${styles.statusPill} ${statusClass}`}>{statusCopy.badge}</span>
      </div>

      <p className={styles.deviceConfirmModalText}>{statusCopy.body}</p>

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
              className={styles.ghostButton}
              onClick={() => setShowRemoveConfirm(false)}
              disabled={isResetting}
            >
              <FiX size={13} aria-hidden="true" />
              Cancel
            </button>
            <button
              type="button"
              className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger}`}
              onClick={() => { onReset(); setShowRemoveConfirm(false); }}
              disabled={isResetting}
            >
              <FiRotateCcw size={13} aria-hidden="true" />
              {isResetting ? 'Removing...' : 'Yes, remove module'}
            </button>
          </div>
        </div>
      ) : null}

      <div className={styles.rgbModuleActions}>
        <button type="button" className={styles.ghostButton} onClick={onOpen}>
          <FiZap size={14} aria-hidden="true" />
          <span>{statusCopy.cta}</span>
        </button>
        {rgbStatus === 'pending_verification' ? (
          <button
            type="button"
            className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger}`}
            onClick={onWithdraw}
            disabled={isWithdrawing}
          >
            <FiTrash2 size={14} aria-hidden="true" />
            <span>{isWithdrawing ? 'Withdrawing...' : 'Withdraw verification'}</span>
          </button>
        ) : null}
        {canRemove && !showRemoveConfirm ? (
          <button
            type="button"
            className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger}`}
            onClick={() => setShowRemoveConfirm(true)}
            disabled={isResetting}
          >
            <FiRotateCcw size={14} aria-hidden="true" />
            <span>{isResetting ? 'Removing...' : 'Remove RGB module'}</span>
          </button>
        ) : null}
      </div>
    </section>
  );
}
