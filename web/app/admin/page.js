import styles from './admin.module.css';

export default function AdminHomePage() {
  return (
    <>
      <p className={styles.eyebrow}>Admin Home</p>
      <h2 className={styles.heading}>Welcome to Smart Cloud Admin</h2>
      <p className={styles.body}>
        This is the root of the administrative area. Expand features through dedicated routes like /admin/users and /admin/devices.
      </p>
    </>
  );
}
