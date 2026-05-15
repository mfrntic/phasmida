'use client';

import { useEffect, useMemo, useState } from 'react';
import { MdOutlineLightbulb } from 'react-icons/md';
import RgbLightPanel from '../devices/[id]/components/RgbLightPanel';
import styles from '../portal.module.css';

function isRgbEnabledDevice(device) {
  return device?.capabilities?.lighting?.rgbStatus === 'enabled';
}

export default function RgbControlsPanel({ devices, authedFetch, coreApiBaseUrl }) {
  const rgbDevices = useMemo(
    () => (Array.isArray(devices) ? devices.filter(isRgbEnabledDevice) : []),
    [devices]
  );

  const [selectedDeviceId, setSelectedDeviceId] = useState('');

  useEffect(() => {
    if (rgbDevices.length === 0) {
      setSelectedDeviceId('');
      return;
    }
    if (rgbDevices.some((d) => d.id === selectedDeviceId)) return;
    setSelectedDeviceId(rgbDevices[0].id);
  }, [rgbDevices, selectedDeviceId]);

  const selectedDevice = useMemo(
    () => rgbDevices.find((d) => d.id === selectedDeviceId) || rgbDevices[0] || null,
    [rgbDevices, selectedDeviceId]
  );

  return (
    <section className={styles.activityCard} aria-label="RGB lighting controls">
      <header className={styles.alertsHead}>
        <p className={styles.panelTitle}><MdOutlineLightbulb aria-hidden="true" /> RGB light</p>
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
                    {device.label || device.device_type || 'Device'}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {selectedDevice ? (
            <div className={styles.scheduleSection}>
              <RgbLightPanel
                deviceId={selectedDevice.id}
                authedFetch={authedFetch}
                coreApiBaseUrl={coreApiBaseUrl}
              />
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
