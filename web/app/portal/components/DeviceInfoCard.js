'use client';

import { useEffect, useState } from 'react';
import { FiCopy, FiEye, FiEyeOff } from 'react-icons/fi';
import { settingsStyles as s } from './SettingsList';

// Where the hardware stands with this record: not paired yet (no MAC bound),
// paired through the setup portal (enrolled_at) or by its first connect.
function pairingText(device) {
  if (!device.mac_address) return 'Waiting for the device: enter the pairing code in its Wi-Fi setup portal';
  if (device.enrolled_at) return `Paired ${formatDateTime(device.enrolled_at)}`;
  if (device.bound_at) return `Paired ${formatDateTime(device.bound_at)} (first connect)`;
  return 'Paired';
}

function CopyButton({ value, label }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  async function handleCopy() {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      type="button"
      className={s.iconButton}
      onClick={handleCopy}
      disabled={!value}
      aria-label={copied ? `${label} copied` : `Copy ${label}`}
      title={copied ? 'Copied' : `Copy ${label}`}
    >
      {copied ? <span className={s.copied}>Copied</span> : <FiCopy size={13} aria-hidden="true" />}
    </button>
  );
}

function formatDateTime(value) {
  return value ? new Date(value).toLocaleString('hr-HR') : '—';
}

/** Compact device facts for the settings screen. */
export default function DeviceInfoCard({ device, displayName, ownershipAction = null }) {
  const [showKey, setShowKey] = useState(false);
  if (!device) return null;

  const apiKey = device.api_key || '';
  const maskedKey = apiKey ? `${apiKey.slice(0, 6)}${'•'.repeat(10)}${apiKey.slice(-4)}` : '—';
  const isActive = String(device.status || '').toLowerCase() === 'active';

  return (
    <dl className={s.info}>
      <div>
        <dt>Model</dt>
        <dd>{displayName || '—'}</dd>
      </div>
      <div>
        <dt>Status</dt>
        <dd><span className={`${s.pill} ${isActive ? s.pillOn : ''}`}>{device.status || '—'}</span></dd>
      </div>
      <div>
        <dt>Claimed</dt>
        <dd>{ownershipAction || formatDateTime(device.claimed_at)}</dd>
      </div>
      <div>
        <dt>MAC address</dt>
        <dd>
          <span className={s.mono}>{device.mac_address || '—'}</span>
          <CopyButton value={device.mac_address || ''} label="MAC address" />
        </dd>
      </div>
      <div>
        <dt>Pairing code</dt>
        <dd>
          <span className={s.mono}>{device.pairing_code || '—'}</span>
          <CopyButton value={device.pairing_code || ''} label="pairing code" />
        </dd>
      </div>
      <div>
        <dt>Pairing</dt>
        <dd>{pairingText(device)}</dd>
      </div>
      <div>
        <dt>Last seen</dt>
        <dd>{formatDateTime(device.last_seen_at)}</dd>
      </div>
      <div className={s.infoWide}>
        <dt>API key{device.key_type ? ` · ${device.key_type}` : ''}</dt>
        <dd>
          <span className={s.mono}>{showKey ? apiKey || '—' : maskedKey}</span>
          <button
            type="button"
            className={s.iconButton}
            onClick={() => setShowKey((v) => !v)}
            disabled={!apiKey}
            aria-label={showKey ? 'Hide API key' : 'Show API key'}
            title={showKey ? 'Hide' : 'Show'}
          >
            {showKey ? <FiEyeOff size={13} aria-hidden="true" /> : <FiEye size={13} aria-hidden="true" />}
          </button>
          <CopyButton value={apiKey} label="API key" />
        </dd>
      </div>
    </dl>
  );
}
