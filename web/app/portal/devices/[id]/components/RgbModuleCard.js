'use client';

import { useState } from 'react';
import Link from 'next/link';
import { SettingsRow, settingsStyles as st } from '../../../components/SettingsList';

function buildStatusCopy(rgbStatus) {
  if (rgbStatus === 'enabled') {
    return {
      title: 'RGB control is ready',
      body: 'Module is verified and scene commands are available for this device.',
      hint: 'Open verification any time if you change hardware or want to re-check capability.',
      badge: 'Enabled',
      cta: 'Verify again',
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
      cta: 'Retry',
      tone: 'error',
    };
  }

  if (rgbStatus === 'disabled') {
    return {
      title: 'RGB capability not confirmed',
      body: 'Module was rejected or timed out before confirmation completed.',
      hint: 'Run verification again to enable lighting controls for this device.',
      badge: 'Not confirmed',
      cta: 'Verify',
      tone: 'disabled',
    };
  }

  return {
    title: 'RGB module not configured',
    body: 'Connect the module and run verification to enable lighting controls.',
    hint: 'Verification checks hardware presence and confirms command handshake.',
    badge: 'Inactive',
    cta: 'Verify',
    tone: 'unknown',
  };
}

export default function RgbModuleCard({ rgbStatus, onOpen, onWithdraw, isWithdrawing, onReset, isResetting, lightingProvider = null }) {
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(false);

  const statusCopy = buildStatusCopy(rgbStatus);
  const pillClass =
    statusCopy.tone === 'enabled'
      ? st.pillOn
      : statusCopy.tone === 'pending'
        ? st.pillWarn
        : statusCopy.tone === 'error'
          ? st.pillError
          : '';

  const canRemove = rgbStatus === 'enabled' || rgbStatus === 'disabled' || rgbStatus === 'error';

  if (showRemoveConfirm) {
    return (
      <SettingsRow
        label="Remove RGB module?"
        description="Lighting controls are hidden until the module is verified again."
      >
        <button type="button" className={st.button} onClick={() => setShowRemoveConfirm(false)} disabled={isResetting}>
          Cancel
        </button>
        <button
          type="button"
          className={`${st.button} ${st.buttonDanger}`}
          onClick={() => { onReset(); setShowRemoveConfirm(false); }}
          disabled={isResetting}
        >
          {isResetting ? 'Removing…' : 'Remove'}
        </button>
      </SettingsRow>
    );
  }

  // The biosystem's light runs on another device: nothing to fix here.
  if (lightingProvider) {
    return (
      <SettingsRow
        label="Lighting"
        description={(
          <>
            Handled by <Link href={`/portal/devices/${lightingProvider.id}`}>{lightingProvider.name}</Link>.
            {' '}Verify here only if a strip is wired to this device.
          </>
        )}
      >
        <span className={`${st.pill} ${st.pillOn}`}>Via {lightingProvider.name}</span>
        <button type="button" className={st.button} onClick={onOpen}>
          Verify strip here
        </button>
      </SettingsRow>
    );
  }

  return (
    <SettingsRow label="RGB light module" description={statusCopy.tone === 'enabled' ? null : `${statusCopy.title}.`}>
      <span className={`${st.pill} ${pillClass}`}>{statusCopy.badge}</span>
      <button type="button" className={st.button} onClick={onOpen}>
        {statusCopy.cta}
      </button>
      {rgbStatus === 'pending_verification' ? (
        <button
          type="button"
          className={`${st.button} ${st.buttonDanger}`}
          onClick={onWithdraw}
          disabled={isWithdrawing}
        >
          {isWithdrawing ? 'Withdrawing…' : 'Withdraw'}
        </button>
      ) : null}
      {canRemove ? (
        <button
          type="button"
          className={`${st.button} ${st.buttonDanger}`}
          onClick={() => setShowRemoveConfirm(true)}
          disabled={isResetting}
        >
          {isResetting ? 'Removing…' : 'Remove'}
        </button>
      ) : null}
    </SettingsRow>
  );
}
