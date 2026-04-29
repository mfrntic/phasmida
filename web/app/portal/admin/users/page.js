'use client';

import { useAuth } from '@/lib/use-auth';
import styles from '../../portal.module.css';
import { mockAdminUsers } from '../../mock-data';

export default function PortalAdminUsersPage() {
  const auth = useAuth();

  if (auth.user?.role !== 'admin') {
    return <p className={styles.message}>This section is available only for admin users.</p>;
  }

  return (
    <>
      <h2 className={styles.heading}>All Users</h2>
      <p className={styles.subheading}>Mock users table for portal UX validation.</p>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Email</th>
              <th>Role</th>
              <th>Verified</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            {mockAdminUsers.map((user) => (
              <tr key={user.id}>
                <td>{user.email}</td>
                <td>{user.role}</td>
                <td>{user.email_verified ? 'Yes' : 'No'}</td>
                <td>{new Date(user.created_at).toLocaleString('hr-HR')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
