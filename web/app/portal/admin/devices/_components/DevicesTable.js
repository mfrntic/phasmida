'use client';

import styles from '../../../portal.module.css';

function formatDate(value) {
  return value ? new Date(value).toLocaleString('hr-HR') : '—';
}

export default function DevicesTable({
  devices,
  isLoading,
  actionDeviceId,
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
            <th>Owner</th>
            <th>MAC</th>
            <th>Last seen</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {isLoading ? (
            <tr>
              <td colSpan={7}>Loading devices...</td>
            </tr>
          ) : null}

          {!isLoading && devices.length === 0 ? (
            <tr>
              <td colSpan={7}>No devices found for selected filters.</td>
            </tr>
          ) : null}

          {!isLoading && devices.map((device) => {
            const isBusy = actionDeviceId === device.id;
            const isActive = device.status === 'active';
            const hasOwner = Boolean(device.owner_id);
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
                <td>{hasOwner ? device.owner_id : 'Unclaimed'}</td>
                <td>{device.mac_address || '—'}</td>
                <td>{formatDate(device.last_seen_at)}</td>
                <td>
                  <div className={styles.rowActions}>
                    <button
                      type="button"
                      className={styles.ghostButton}
                      disabled={isBusy || !isActive}
                      onClick={() => onRevoke(device)}
                    >
                      Revoke
                    </button>

                    <button
                      type="button"
                      className={styles.ghostButton}
                      disabled={isBusy || !hasMac}
                      onClick={() => onUnbind(device)}
                    >
                      Unbind MAC
                    </button>

                    <button
                      type="button"
                      className={styles.ghostButton}
                      disabled={isBusy || !hasOwner}
                      onClick={() => onUnclaim(device)}
                    >
                      Force unclaim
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
