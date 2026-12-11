'use client';

import { useEffect, useRef, useState } from 'react';
import { FiAlertCircle, FiCheckCircle, FiRefreshCw, FiRotateCw, FiSlash, FiX, FiZap } from 'react-icons/fi';
import { MdOutlineColorLens, MdOutlineLocalFireDepartment, MdOutlineSettingsInputComponent } from 'react-icons/md';
import useDeviceCommand from './useDeviceCommand';
import styles from '../../../portal.module.css';
import heaterStyles from './heater.module.css';

const USE_OPTIONS = [
  { value: 'none', label: 'Nothing', Icon: FiSlash, hint: 'Port C is unused. Neither RGB nor the heater works.' },
  { value: 'rgb', label: 'RGB strip', Icon: MdOutlineColorLens, hint: 'Drives an addressable RGB strip. Lighting controls and scenes are available once the strip is verified.' },
  { value: 'relay', label: 'Heater relay', Icon: MdOutlineLocalFireDepartment, hint: 'Switches a heater relay. Lighting controls and scenes are disabled.' },
];

const DEVICE_REJECT_TEXT = {
  invalid_use: 'The device rejected this option.',
  not_applicable: 'This device has no shared accessory port.',
};

export default function AccessoryPortPanel({ deviceId, accessoryPort, online, authedFetch, coreApiBaseUrl, onApplied, simulate = null, secondary = false, rgbStatus = 'unknown', onVerifyRgb = null }) {
  const currentUse = accessoryPort?.use || 'none';
  const [selected, setSelected] = useState(currentUse);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isRestarting, setIsRestarting] = useState(false);
  const sawOfflineRef = useRef(false);

  const { send, pending } = useDeviceCommand({ deviceId, authedFetch, coreApiBaseUrl, commandType: 'set-accessory-port', simulate });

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
  const confirming = selected !== currentUse && !pending && !isRestarting;

  // Picking an option asks for an inline confirm, because the device restarts.
  function handleSelect(nextUse) {
    if (!canEdit) return;
    setSelected(nextUse);
    setError('');
    setNotice('');
  }

  function cancelSelect() {
    setSelected(currentUse);
  }

  async function confirmSelect() {
    const nextUse = selected;
    if (!canEdit || nextUse === currentUse) return;
    const nextOption = USE_OPTIONS.find((o) => o.value === nextUse) || USE_OPTIONS[0];
    const outcome = await send({ use: nextUse });

    if (outcome.status === 'ok') {
      if (outcome.result?.rebooting) {
        sawOfflineRef.current = false;
        setIsRestarting(true);
      } else {
        setNotice(`Port C is set to "${nextOption.label}".`);
      }
      if (typeof onApplied === 'function') onApplied(outcome.result);
      return;
    }
    setSelected(currentUse);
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

  let status = null;
  if (pending) {
    status = (
      <span className={styles.deviceTimezoneStatusMuted}>
        <FiRefreshCw size={12} aria-hidden="true" />
        <span>Switching Port C…</span>
      </span>
    );
  } else if (isRestarting) {
    status = (
      <span className={styles.deviceTimezoneStatusMuted}>
        <FiRefreshCw size={12} aria-hidden="true" />
        <span>Restarting with the new setting…</span>
      </span>
    );
  } else if (error) {
    status = (
      <span className={styles.deviceTimezoneStatusError}>
        <FiAlertCircle size={12} aria-hidden="true" />
        <span>{error}</span>
      </span>
    );
  } else if (notice) {
    status = (
      <span className={styles.deviceTimezoneStatusOk}>
        <FiCheckCircle size={12} aria-hidden="true" />
        <span>{notice}</span>
      </span>
    );
  } else if (!online) {
    status = <span className={styles.deviceTimezoneStatusMuted}>Device is offline.</span>;
  }

  // Port C on RGB only lets the firmware drive the strip; the portal still
  // needs the soft-hotplug verification before it offers lighting and scenes.
  const needsRgbVerification = currentUse === 'rgb' && selected === 'rgb' && rgbStatus !== 'enabled';
  if (!status && needsRgbVerification) {
    status = (
      <span className={styles.deviceTimezoneStatusMuted}>
        <FiAlertCircle size={12} aria-hidden="true" />
        <span>
          {rgbStatus === 'pending_verification'
            ? 'RGB verification is running. Confirm on the device when the test pattern shows.'
            : 'RGB strip not verified yet. Lighting controls and scenes unlock after verification.'}
        </span>
      </span>
    );
  }
  const showVerifyButton = needsRgbVerification && !confirming && !pending && !isRestarting && !error
    && typeof onVerifyRgb === 'function';

  return (
    <div className={`${heaterStyles.hwBlock} ${secondary ? heaterStyles.hwSecondary : ''}`}>
      <div className={heaterStyles.hwRow}>
        <span id="device-accessory-port-title" className={heaterStyles.portTitle}>
          <MdOutlineSettingsInputComponent size={secondary ? 13 : 15} aria-hidden="true" />
          {secondary ? 'Port C' : 'Port C accessory'}
          {simulate && !secondary ? <span className={heaterStyles.portTag}>Mock</span> : null}
        </span>
        {confirming ? (
          <div className={heaterStyles.hwMiddle}>
            <div className={heaterStyles.confirmStrip} role="alert">
              <FiRotateCw size={13} className={heaterStyles.confirmIcon} aria-hidden="true" />
              <span className={heaterStyles.confirmText}>
                Switch to <strong>{selectedOption.label}</strong>? The device restarts (~15 s).
              </span>
              <button type="button" className={heaterStyles.confirmCancel} onClick={cancelSelect} aria-label="Cancel">
                <FiX size={14} aria-hidden="true" />
              </button>
              <button type="button" className={heaterStyles.confirmGo} onClick={() => { void confirmSelect(); }}>
                Restart &amp; apply
              </button>
            </div>
          </div>
        ) : (
          <p className={`${styles.deviceTimezoneHelperSmall} ${heaterStyles.hwMiddle}`} aria-live="polite">
            {status || selectedOption.hint}
          </p>
        )}
        {showVerifyButton ? (
          <button
            type="button"
            className={heaterStyles.verifyRgbBtn}
            onClick={onVerifyRgb}
            disabled={!online}
            title={online ? 'Run the RGB verification for this strip' : 'Device is offline'}
          >
            <FiZap size={13} aria-hidden="true" />
            <span>{rgbStatus === 'pending_verification' ? 'Open verification' : 'Verify RGB'}</span>
          </button>
        ) : null}
        <div className={heaterStyles.hwControls}>
          <div className={`${styles.filterChips} ${heaterStyles.portChips}`} role="radiogroup" aria-label="Port C accessory">
            {USE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={selected === option.value}
                title={option.hint}
                className={`${styles.filterChip} ${heaterStyles.portChip} ${heaterStyles[`portChip_${option.value}`] || ''} ${selected === option.value ? styles.filterChipActive : ''}`}
                onClick={() => handleSelect(option.value)}
                disabled={!canEdit}
              >
                <option.Icon size={14} aria-hidden="true" />
                <span>{option.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
