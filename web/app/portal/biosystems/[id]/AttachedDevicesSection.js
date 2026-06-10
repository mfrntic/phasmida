'use client';

import { FiLink2 } from 'react-icons/fi';
import styles from '../../portal.module.css';
import DeviceTile from '../../devices/DeviceTile';
import SectionHeaderRow from '../../components/SectionHeaderRow';

export default function AttachedDevicesSection({
  attachedDevices,
  biosystem,
  onOpenAssignModal,
  isDeviceOnline,
  relativeTime,
}) {
  return (
    <section className={styles.attachedDevicesSection}>
      <SectionHeaderRow
        title="Attached Devices"
        rightContent={(
          <div className={styles.attachedDevicesActions}>
            <button
              type="button"
              className={`${styles.bsPrimaryBtn} ${styles.bsPrimaryBtnSmall}`}
              onClick={onOpenAssignModal}
            >
              <FiLink2 size={14} aria-hidden="true" />
              <span>Add Device</span>
            </button>
          </div>
        )}
      />
      {attachedDevices.length === 0 ? (
        <div className={styles.noDataState}>
          <p className={styles.noDataStateTitle}>No devices assigned</p>
          <p className={styles.noDataStateSub}>Pair a device and assign it to this biosystem.</p>
        </div>
      ) : (
        <div className={styles.deviceTiles}>
          {attachedDevices.map((device, index) => {
            const resolvedDeviceId = device?.id ?? device?._id ?? device?.mac_address ?? `device-${index}`;
            const resolvedBiosystemId = biosystem?.id ?? biosystem?._id ?? 'unknown-biosystem';
            return (
            <div key={resolvedDeviceId} className={styles.attachedDeviceCard}>
              <DeviceTile
                device={device}
                biosystemMap={{ [resolvedBiosystemId]: biosystem }}
                isDeviceOnline={isDeviceOnline}
                relativeTime={relativeTime}
              />
            </div>
            );
          })}
        </div>
      )}
    </section>
  );
}