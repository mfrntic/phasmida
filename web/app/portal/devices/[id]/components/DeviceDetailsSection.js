'use client';

import { FiLink2, FiSlash } from 'react-icons/fi';
import Collapsible from '../../../components/Collapsible';
import DeviceInfoCard from '../../../components/DeviceInfoCard';
import RgbModuleCard from './RgbModuleCard';
import styles from '../../../portal.module.css';

export default function DeviceDetailsSection({
  showDetails,
  isClaimMutating,
  isClaimed,
  onClaimToggle,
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
}) {
  return (
    <Collapsible open={showDetails}>
      <div className={styles.deviceDetailsControls}>
        <div className={styles.deviceDetailsActionGroup}>
          <button
            type="button"
            className={`${styles.ghostButton} ${isClaimed ? styles.deviceClaimButtonDanger : ''}`}
            onClick={onClaimToggle}
            disabled={isClaimMutating}
          >
            <FiLink2 size={14} aria-hidden="true" />
            <span>
              {isClaimMutating
                ? 'Updating...'
                : isClaimed
                  ? 'Unclaim Device'
                  : 'Claim Device'}
            </span>
          </button>

          {canUnbind ? (
            <button
              type="button"
              className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger}`}
              onClick={onUnbindOpen}
              disabled={isUnbindMutating}
            >
              <FiSlash size={14} aria-hidden="true" />
              <span>{isUnbindMutating ? 'Unbinding...' : 'Unbind Device'}</span>
            </button>
          ) : null}
        </div>

        <label className={styles.deviceHideInactiveToggle}>
          <input
            type="checkbox"
            checked={hideInactiveUnits}
            onChange={(event) => onHideInactiveToggle(event.target.checked)}
            disabled={isHideInactiveMutating}
          />
          <span>{isHideInactiveMutating ? 'Saving...' : 'Hide Inactive Units'}</span>
        </label>
      </div>
      <div style={{ marginBottom: 16 }}>
        <DeviceInfoCard device={device} displayName={displayName} />
      </div>

      <RgbModuleCard
        rgbStatus={rgbStatus}
        onOpen={onOpenRgbModal}
        onWithdraw={onWithdrawRgbVerification}
        isWithdrawing={isRgbWithdrawing}
        onReset={onResetRgbCapability}
        isResetting={isRgbResetting}
      />
    </Collapsible>
  );
}
