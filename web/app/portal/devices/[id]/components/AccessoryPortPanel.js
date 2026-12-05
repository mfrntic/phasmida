'use client';

import { useEffect, useRef, useState } from 'react';
import { FiAlertCircle, FiCheckCircle, FiCpu, FiRefreshCw } from 'react-icons/fi';
import SectionHeaderRow from '../../../components/SectionHeaderRow';
import useDeviceCommand from './useDeviceCommand';
import styles from '../../../portal.module.css';

const USE_OPTIONS = [
  { value: 'none', label: 'Nothing', hint: 'Port C is unused. Neither RGB nor the heater works.' },
  { value: 'rgb', label: 'RGB strip', hint: 'Drives an addressable RGB strip. Lighting controls and scenes are available.' },
  { value: 'relay', label: 'Heater relay', hint: 'Switches a heater relay. Lighting controls and scenes are disabled.' },
];

const DEVICE_REJECT_TEXT = {
  invalid_use: 'The device rejected this option.',
  not_applicable: 'This device has no shared accessory port.',
};

export default function AccessoryPortPanel({ deviceId, accessoryPort, online, authedFetch, coreApiBaseUrl, onApplied }) {
  const currentUse = accessoryPort?.use || 'none';
  const [selected, setSelected] = useState(currentUse);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isRestarting, setIsRestarting] = useState(false);
  const sawOfflineRef = useRef(false);

  const { send, pending } = useDeviceCommand({ deviceId, authedFetch, coreApiBaseUrl, commandType: 'set-accessory-port' });

  useEffect(() => {
    queueMicrotask(() => setSelected(currentUse));
  }, [currentUse]);

  // After the ack the device reboots: wait until it has gone offline and come
  // back before clearing the note. The offline blip is expected, not an error.
  useEffect(() => {
    if (!isRestarting) return undefined;
    if (!online) {
      sawOfflineRef.current = true;
      return undefined;
    }
    if (sawOfflineRef.current) {
      queueMicrotask(() => {
        setIsRestarting(false);
        setNotice(`Device restarted. Port C is set to "${USE_OPTIONS.find((o) => o.value === currentUse)?.label}".`);
      });
      return undefined;
    }
    // Fallback in case the offline/online transition was missed.
    const timer = setTimeout(() => setIsRestarting(false), 60000);
    return () => clearTimeout(timer);
  }, [currentUse, isRestarting, online]);

  const canEdit = online && !pending && !isRestarting;
  const selectedOption = USE_OPTIONS.find((o) => o.value === selected) || USE_OPTIONS[0];

  async function handleApply() {
    if (!canEdit || selected === currentUse) return;
    setError('');
    setNotice('');
    const outcome = await send({ use: selected });

    if (outcome.status === 'ok') {
      if (outcome.result?.rebooting) {
        sawOfflineRef.current = false;
        setIsRestarting(true);
      } else {
        setNotice(`Port C is set to "${selectedOption.label}".`);
      }
      if (typeof onApplied === 'function') onApplied(outcome.result);
      return;
    }
    if (outcome.status === 'rejected') {
      setError(DEVICE_REJECT_TEXT[outcome.error?.code] || outcome.error?.message || 'The device rejected the port setting.');
      return;
    }
    if (outcome.status === 'timeout') {
      setError('The device did not confirm in time. Check that it is online and retry.');
      return;
    }
    setError(outcome.error?.message || 'Changing Port C failed.');
  }

  return (
    <section className={styles.deviceTimezonePanel} aria-labelledby="device-accessory-port-title">
      <SectionHeaderRow
        title="Port C Accessory"
        rightContent={(
          <span className={styles.deviceTimezoneHint}>
            <FiCpu size={12} aria-hidden="true" />
            <span>CoreS3</span>
          </span>
        )}
      />

      <div className={styles.deviceTimezoneForm}>
        <div className={styles.filterChips} role="radiogroup" aria-label="Port C accessory">
          {USE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected === option.value}
              className={`${styles.filterChip} ${selected === option.value ? styles.filterChipActive : ''}`}
              onClick={() => {
                setSelected(option.value);
                setError('');
                setNotice('');
              }}
              disabled={!canEdit}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className={styles.deviceTimezoneHelper}>{selectedOption.hint}</p>
        <p className={styles.deviceTimezoneHelperSmall}>
          Changing this restarts the device. It is offline for about 10–20 seconds.
        </p>

        <div className={styles.deviceTimezoneFooter}>
          <div className={styles.deviceTimezoneStatus} aria-live="polite">
            {isRestarting ? (
              <span className={styles.deviceTimezoneStatusMuted}>
                <FiRefreshCw size={13} aria-hidden="true" />
                <span>Device is restarting with the new setting…</span>
              </span>
            ) : error ? (
              <span className={styles.deviceTimezoneStatusError}>
                <FiAlertCircle size={13} aria-hidden="true" />
                <span>{error}</span>
              </span>
            ) : notice ? (
              <span className={styles.deviceTimezoneStatusOk}>
                <FiCheckCircle size={13} aria-hidden="true" />
                <span>{notice}</span>
              </span>
            ) : !online ? (
              <span className={styles.deviceTimezoneStatusMuted}>Device is offline.</span>
            ) : null}
          </div>

          <button
            type="button"
            className={`${styles.primaryButton} ${styles.deviceTimezoneActionButton}`}
            onClick={() => { void handleApply(); }}
            disabled={!canEdit || selected === currentUse}
          >
            {pending ? 'Applying…' : 'Apply and restart'}
          </button>
        </div>
      </div>
    </section>
  );
}
