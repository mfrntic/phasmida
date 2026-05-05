import styles from '../portal.module.css';

export default function Spinner() {
  return (
    <div className={styles.spinnerWrap} aria-label="Loading" role="status">
      <span className={styles.spinner} />
    </div>
  );
}
