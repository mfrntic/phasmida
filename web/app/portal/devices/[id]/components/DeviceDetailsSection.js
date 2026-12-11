'use client';

import Link from 'next/link';
import DeviceInfoCard from '../../../components/DeviceInfoCard';
import { SettingsGroup, SettingsRow, SettingsScreen, settingsStyles as st } from '../../../components/SettingsList';
import RgbModuleCard from './RgbModuleCard';
import AccessoryPortPanel from './AccessoryPortPanel';
import DeviceTimezonePanel from './DeviceTimezonePanel';
import DeviceDangerZone from './DeviceDangerZone';
import FirmwarePanel from './FirmwarePanel';

/** Device settings: compact facts on the left, settings rows on the right, danger actions below. */
export default function DeviceDetailsSection({
  isClaimMutating,
  isClaimed,
  onClaimToggle,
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
  lightingProvider = null,
  accessoryPort = null,
  accessoryOnline = false,
  onAccessoryApplied,
  simulateAccessoryPort = null,
  dangerZone = null,
  biosystemLink = null,
  showFirmware = true,
}) {
  const ownershipAction = isClaimed ? null : (
    <button type="button" className={`${st.button} ${st.buttonPrimary}`} onClick={onClaimToggle} disabled={isClaimMutating}>
      {isClaimMutating ? 'Claiming…' : 'Claim device'}
    </button>
  );

  return (
    <SettingsScreen>
      <div className={st.panelGrid}>
        <SettingsGroup title="Device">
          <DeviceInfoCard device={device} displayName={displayName} ownershipAction={ownershipAction} />
        </SettingsGroup>

        <SettingsGroup title="Settings" bare>
          {biosystemLink ? (
            <SettingsRow label={biosystemLink.name} description="Target ranges, light scenes and brightness are set on the biosystem.">
              {biosystemLink.showLighting ? (
                <Link href={`/portal/biosystems/${biosystemLink.id}#lighting`} className={st.button}>Lighting</Link>
              ) : null}
              <Link href={`/portal/biosystems/${biosystemLink.id}#settings`} className={st.button}>Target ranges</Link>
            </SettingsRow>
          ) : null}
          {showTimezonePanel ? (
            <DeviceTimezonePanel
              deviceId={deviceId}
              authedFetch={authedFetch}
              coreApiBaseUrl={coreApiBaseUrl}
              initialPosixTz={initialPosixTz}
              isTimezoneInitialized={isTimezoneInitialized}
              isTimezoneConfirmed={isTimezoneConfirmed}
              onTimezoneConfirmed={onTimezoneConfirmed}
            />
          ) : null}
          {accessoryPort ? (
            <AccessoryPortPanel
              deviceId={deviceId}
              accessoryPort={accessoryPort}
              online={accessoryOnline}
              authedFetch={authedFetch}
              coreApiBaseUrl={coreApiBaseUrl}
              onApplied={onAccessoryApplied}
              simulate={simulateAccessoryPort}
              rgbStatus={rgbStatus}
            />
          ) : null}
          {showRgbModule ? (
            <RgbModuleCard
              rgbStatus={rgbStatus}
              onOpen={onOpenRgbModal}
              onWithdraw={onWithdrawRgbVerification}
              isWithdrawing={isRgbWithdrawing}
              onReset={onResetRgbCapability}
              isResetting={isRgbResetting}
              lightingProvider={lightingProvider}
            />
          ) : null}
          {showFirmware ? (
            <FirmwarePanel deviceId={deviceId} authedFetch={authedFetch} coreApiBaseUrl={coreApiBaseUrl} />
          ) : null}
          {showHideInactiveToggle ? (
            <SettingsRow label="Hide inactive units">
              <button
                type="button"
                role="switch"
                aria-checked={hideInactiveUnits}
                aria-label="Hide inactive units"
                className={`${st.switch} ${hideInactiveUnits ? st.switchOn : ''}`}
                onClick={() => onHideInactiveToggle(!hideInactiveUnits)}
                disabled={isHideInactiveMutating}
              >
                <span className={st.switchThumb} />
              </button>
            </SettingsRow>
          ) : null}
        </SettingsGroup>
      </div>

      {dangerZone ? <DeviceDangerZone {...dangerZone} /> : null}
    </SettingsScreen>
  );
}
