'use client';

import { useMemo, useState } from 'react';
import { MdOutlineLightbulb } from 'react-icons/md';
import RgbLightPanel from '../devices/[id]/components/RgbLightPanel';
import styles from '../portal.module.css';
import { isDeviceOnline } from '../biosystems/utils';
import { isRgbUsable } from '../devices/capabilities';

function isRgbEnabledDevice(device) {
  return isRgbUsable(device);
}

export default function RgbControlsPanel({ devices, authedFetch, coreApiBaseUrl }) {
  const rgbDevices = useMemo(
    () => (Array.isArray(devices) ? devices.filter(isRgbEnabledDevice) : []),
    [devices]
  );

  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [isRgbOn, setIsRgbOn] = useState(false);

  const selectedDevice = useMemo(
    () => rgbDevices.find((d) => d.id === selectedDeviceId) || rgbDevices[0] || null,
    [rgbDevices, selectedDeviceId]
  );

  return (
    <section className={styles.activityCard} aria-label="RGB lighting controls">
      <header className={styles.alertsHead}>
        <p className={styles.panelTitle}><MdOutlineLightbulb aria-hidden="true" /> RGB light</p>
        {selectedDevice ? (
          <div className={styles.alertsHeaderRight}>
            <span className={`${styles.statusPill} ${isRgbOn ? styles.statusPillOnline : styles.statusPillOffline}`}>
              {isRgbOn ? 'ON' : 'OFF'}
            </span>
          </div>
        ) : null}
      </header>

      {rgbDevices.length === 0 ? (
        <p style={{ fontSize: '13px', color: 'var(--portal-text-muted)', margin: 0 }}>
          No RGB-enabled devices in this biosystem.
        </p>
      ) : (
        <>
          {rgbDevices.length > 1 ? (
            <label className={styles.rgbPanelDeviceSelectLabel}>
              Device
              <select
                className={styles.rgbPanelDeviceSelect}
                value={selectedDevice?.id || ''}
                onChange={(e) => setSelectedDeviceId(e.target.value)}
              >
                {rgbDevices.map((device) => (
                  <option key={device.id} value={device.id}>
                    {(device.label || device.device_type || 'Device') + (isDeviceOnline(device) ? '' : ' (offline)')}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {selectedDevice && !isDeviceOnline(selectedDevice) ? (
            <p style={{ fontSize: '13px', color: 'var(--portal-text-muted)', margin: '0 0 8px' }}>
              {selectedDevice.label || 'This device'} is offline — scenes will resume once it reconnects.
            </p>
          ) : null}

          {selectedDevice ? (
            <RgbLightPanel
              deviceId={selectedDevice.id}
              authedFetch={authedFetch}
              coreApiBaseUrl={coreApiBaseUrl}
              onHeaderStatusChange={setIsRgbOn}
            />
          ) : null}
        </>
      )}
    </section>
  );
}
