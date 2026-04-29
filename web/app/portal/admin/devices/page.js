'use client';

import { useAuth } from '@/lib/use-auth';
import styles from '../../portal.module.css';
import { mockAdminDevices } from '../../mock-data';

export default function PortalAdminDevicesPage() {
  const auth = useAuth();

  if (auth.user?.role !== 'admin') {
    return <p className={styles.message}>This section is available only for admin users.</p>;
  }

  return (
    <>
      <h2 className={styles.heading}>All Devices</h2>
      <p className={styles.subheading}>Mock registry pregled svih uređaja.</p>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Label</th>
              <th>Owner</th>
              <th>Status</th>
              <th>Pairing</th>
              <th>Last Seen</th>
            </tr>
          </thead>
          <tbody>
            {mockAdminDevices.map((device) => (
              <tr key={device.id}>
                <td>{device.label}</td>
                <td>{device.owner_email || 'Unclaimed'}</td>
                <td>
                  <span className={`${styles.badge} ${device.last_seen_at ? styles.online : styles.offline}`}>
                    {device.status}
                  </span>
                </td>
                <td>{device.pairing_code}</td>
                <td>{device.last_seen_at ? new Date(device.last_seen_at).toLocaleString('hr-HR') : 'Never'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
