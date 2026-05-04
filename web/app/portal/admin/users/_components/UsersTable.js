'use client';

import styles from '../../../portal.module.css';

export default function UsersTable({
  users,
  isLoading,
  actionUserId,
  currentUserId,
  onRoleToggle,
  onStatusToggle,
  onResendVerification,
}) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Email</th>
            <th>Role</th>
            <th>Status</th>
            <th>Verified</th>
            <th>Created</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {isLoading ? (
            <tr>
              <td colSpan={6}>Loading users...</td>
            </tr>
          ) : null}

          {!isLoading && users.length === 0 ? (
            <tr>
              <td colSpan={6}>No users found for selected filters.</td>
            </tr>
          ) : null}

          {!isLoading && users.map((user) => {
            const isSelf = user.id === currentUserId;
            const isBusy = actionUserId === user.id;

            return (
              <tr key={user.id}>
                <td>{user.email}</td>
                <td>{user.role}</td>
                <td>
                  <span className={`${styles.badge} ${user.status === 'active' ? styles.online : styles.offline}`}>
                    {user.status}
                  </span>
                </td>
                <td>{user.email_verified ? 'Yes' : 'No'}</td>
                <td>{new Date(user.created_at).toLocaleString('hr-HR')}</td>
                <td>
                  <div className={styles.rowActions}>
                    <button
                      type="button"
                      className={styles.ghostButton}
                      disabled={isBusy || isSelf}
                      onClick={() => onRoleToggle(user)}
                    >
                      {user.role === 'admin' ? 'Set user' : 'Set admin'}
                    </button>

                    <button
                      type="button"
                      className={styles.ghostButton}
                      disabled={isBusy || isSelf}
                      onClick={() => onStatusToggle(user)}
                    >
                      {user.status === 'active' ? 'Deactivate' : 'Activate'}
                    </button>

                    <button
                      type="button"
                      className={styles.ghostButton}
                      disabled={isBusy || user.email_verified}
                      onClick={() => onResendVerification(user)}
                    >
                      Resend verify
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
