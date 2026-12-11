'use client';

import { FiLink2, FiSlash } from 'react-icons/fi';
import Collapsible from '../../../components/Collapsible';
import DeviceInfoCard from '../../../components/DeviceInfoCard';
import RgbModuleCard from './RgbModuleCard';
import DeviceTimezonePanel from './DeviceTimezonePanel';
import styles from '../../../portal.module.css';

export default function DeviceDetailsSection({
  showDetails,
  isClaimMutating,
  isClaimed,
  onClaimToggle,
  canUnassign,
  isUnassignMutating,
  onUnassignOpen,
  canUnbind,
  isUnbindMutating,
  onUnbindOpen,
  hideInactiveUnits,
  isHideInactiveMutating,
  onHideInactiveToggle,
  device,
  displayName,
  rgbStatus,
  onOpenRgbModal,
  onWithdrawRgbVerification,
  isRgbWithdrawing,
  onResetRgbCapability,
  isRgbResetting,
  deviceId,
  authedFetch,
  coreApiBaseUrl,
  initialPosixTz,
  isTimezoneInitialized,
  isTimezoneConfirmed,
  onTimezoneConfirmed,
  showTimezonePanel = true,
  showHideInactiveToggle = true,
  showRgbModule = true,
}) {
  const hasDangerActions = isClaimed || canUnassign || canUnbind;

  return (
    <Collapsible open={showDetails}>
      <div className={styles.deviceDetailsControls}>
        <div className={styles.deviceDetailsActionGroup}>
          {!isClaimed ? (
            <button
              type="button"
              className={styles.ghostButton}
              onClick={onClaimToggle}
              disabled={isClaimMutating}
            >
              <FiLink2 size={14} aria-hidden="true" />
              <span>{isClaimMutating ? 'Claiming...' : 'Claim Device'}</span>
            </button>
          ) : null}
        </div>

        {showHideInactiveToggle ? (
          <label className={styles.deviceHideInactiveToggle}>
            <input
              type="checkbox"
              className={styles.deviceHideInactiveInput}
              checked={hideInactiveUnits}
              onChange={(event) => onHideInactiveToggle(event.target.checked)}
              disabled={isHideInactiveMutating}
            />
            <span className={styles.deviceHideInactiveSwitch} aria-hidden="true">
              <span className={styles.deviceHideInactiveThumb} />
            </span>
            <span className={styles.deviceHideInactiveTextWrap}>
              <span className={styles.deviceHideInactiveLabel}>Hide Inactive Units</span>
            </span>
          </label>
        ) : null}
      </div>
      <div className={styles.deviceInfoCardRow}>
        <DeviceInfoCard device={device} displayName={displayName} />
      </div>

      {showRgbModule ? (
        <RgbModuleCard
          rgbStatus={rgbStatus}
          onOpen={onOpenRgbModal}
          onWithdraw={onWithdrawRgbVerification}
          isWithdrawing={isRgbWithdrawing}
          onReset={onResetRgbCapability}
          isResetting={isRgbResetting}
        />
      ) : null}

      {showTimezonePanel ? (
        <div id="device-timezone">
        <DeviceTimezonePanel
          deviceId={deviceId}
          authedFetch={authedFetch}
          coreApiBaseUrl={coreApiBaseUrl}
          initialPosixTz={initialPosixTz}
          isTimezoneInitialized={isTimezoneInitialized}
          isTimezoneConfirmed={isTimezoneConfirmed}
          onTimezoneConfirmed={onTimezoneConfirmed}
        />
        </div>
      ) : null}

      {hasDangerActions ? (
        <section className={styles.deviceDangerZone} aria-labelledby="device-danger-zone-title">
          <div className={styles.deviceDangerZoneHeader}>
            <h3 id="device-danger-zone-title" className={styles.deviceDangerZoneTitle}>Danger Zone</h3>
            <p className={styles.deviceDangerZoneSub}>
              Destructive actions are grouped here and always require confirmation.
            </p>
          </div>

          {isClaimed ? (
            <div className={styles.deviceDangerZoneRow}>
              <div className={styles.deviceDangerZoneRowCopy}>
                <p className={styles.deviceDangerZoneRowTitle}>Release device ownership</p>
                <p className={styles.deviceDangerZoneRowDesc}>
                  Removes this device from your account so it can be claimed by another user.
                </p>
              </div>
              <button
                type="button"
                className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger} ${styles.deviceDangerZoneButton}`}
                onClick={onClaimToggle}
                disabled={isClaimMutating}
              >
                <FiLink2 size={14} aria-hidden="true" />
                <span>{isClaimMutating ? 'Releasing...' : 'Release Ownership'}</span>
              </button>
            </div>
          ) : null}

          {canUnassign ? (
            <div className={styles.deviceDangerZoneRow}>
              <div className={styles.deviceDangerZoneRowCopy}>
                <p className={styles.deviceDangerZoneRowTitle}>Remove from biosystem</p>
                <p className={styles.deviceDangerZoneRowDesc}>
                  Detaches this device from its biosystem while keeping ownership on your account.
                </p>
              </div>
              <button
                type="button"
                className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger} ${styles.deviceDangerZoneButton}`}
                onClick={onUnassignOpen}
                disabled={isUnassignMutating}
              >
                <FiLink2 size={14} aria-hidden="true" />
                <span>{isUnassignMutating ? 'Removing...' : 'Remove from Biosystem'}</span>
              </button>
            </div>
          ) : null}

          {canUnbind ? (
            <div className={styles.deviceDangerZoneRow}>
              <div className={styles.deviceDangerZoneRowCopy}>
                <p className={styles.deviceDangerZoneRowTitle}>Reset hardware binding</p>
                <p className={styles.deviceDangerZoneRowDesc}>
                  Clears the current MAC binding so firmware can re-bind on the next successful connection.
                </p>
              </div>
              <button
                type="button"
                className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger} ${styles.deviceDangerZoneButton}`}
                onClick={onUnbindOpen}
                disabled={isUnbindMutating}
              >
                <FiSlash size={14} aria-hidden="true" />
                <span>{isUnbindMutating ? 'Resetting Binding...' : 'Reset Hardware Binding'}</span>
              </button>
            </div>
          ) : null}
        </section>
      ) : null}
    </Collapsible>
  );
}
