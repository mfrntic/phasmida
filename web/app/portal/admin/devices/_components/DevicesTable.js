'use client';

import { FiRefreshCw, FiShieldOff, FiSlash, FiUserX } from 'react-icons/fi';
import styles from '../../../portal.module.css';

function formatDate(value) {
  return value ? new Date(value).toLocaleString('hr-HR') : '—';
}

export default function DevicesTable({
  devices,
  isLoading,
  actionDeviceId,
  onReissuePairingCode,
  onRevoke,
  onUnbind,
  onUnclaim,
}) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Label</th>
            <th>Type</th>
            <th>Status</th>
            <th>Credentials</th>
            <th>Owner</th>
            <th>MAC</th>
            <th>Last seen</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {isLoading ? (
            <tr>
              <td colSpan={8}>Loading devices...</td>
            </tr>
          ) : null}

          {!isLoading && devices.length === 0 ? (
            <tr>
              <td colSpan={8}>No devices found for selected filters.</td>
            </tr>
          ) : null}

          {!isLoading && devices.map((device) => {
            const isBusy = actionDeviceId === device.id;
            const isActive = device.status === 'active';
            const hasOwner = Boolean(device.owner_id);
            const ownerLabel = hasOwner
              ? (device.owner_email || 'Owner email unavailable')
              : 'Unclaimed';
            const hasMac = Boolean(device.mac_address);

            return (
              <tr key={device.id}>
                <td>{device.label || '—'}</td>
                <td>{device.device_type}</td>
                <td>
                  <span className={`${styles.badge} ${isActive ? styles.online : styles.offline}`}>
                    {device.status}
                  </span>
                </td>
                <td>
                  <div className={styles.tableCodeStack}>
                    <div>
                      <div className={styles.tableCodeValue} title={device.pairing_code || 'No pairing code'}>
                        {device.pairing_code || '—'}
                      </div>
                      <div className={styles.tableSub}>Pairing code</div>
                    </div>
                    <div>
                      <div className={styles.tableCodeValue} title={device.api_key || 'No API key'}>
                        {device.api_key || '—'}
                      </div>
                      <div className={styles.tableSub}>API key</div>
                    </div>
                  </div>
                </td>
                <td title={ownerLabel}>{ownerLabel}</td>
                <td>{device.mac_address || '—'}</td>
                <td>{formatDate(device.last_seen_at)}</td>
                <td>
                  <div className={styles.rowActionsCompact}>
                    <button
                      type="button"
                      className={styles.iconGhostButton}
                      disabled={isBusy}
                      onClick={() => onReissuePairingCode(device)}
                      title="Reissue pairing code"
                      aria-label="Reissue pairing code"
                    >
                      <FiRefreshCw aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      className={`${styles.iconGhostButton} ${styles.iconGhostButtonDanger}`}
                      disabled={isBusy || !isActive}
                      onClick={() => onRevoke(device)}
                      title="Revoke device"
                      aria-label="Revoke device"
                    >
                      <FiShieldOff aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      className={styles.iconGhostButton}
                      disabled={isBusy || !hasMac}
                      onClick={() => onUnbind(device)}
                      title="Unbind MAC"
                      aria-label="Unbind MAC"
                    >
                      <FiSlash aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      className={`${styles.iconGhostButton} ${styles.iconGhostButtonDanger}`}
                      disabled={isBusy || !hasOwner}
                      onClick={() => onUnclaim(device)}
                      title="Force unclaim"
                      aria-label="Force unclaim"
                    >
                      <FiUserX aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
