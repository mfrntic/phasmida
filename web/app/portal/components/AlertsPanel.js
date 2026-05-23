'use client';

import { FiAlertTriangle, FiInfo, FiX, FiZap, FiTrash2 } from 'react-icons/fi';
import styles from '../portal.module.css';

const SEVERITY = {
  critical: { icon: FiZap, className: 'alertCritical' },
  warning: { icon: FiAlertTriangle, className: 'alertWarning' },
  info: { icon: FiInfo, className: 'alertInfo' }
};

function relativeTime(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

export default function AlertsPanel({ alerts, dismissingAlertId, onDismissAlert, onDismissAllAlerts }) {
  return (
    <section className={styles.alertsCard} aria-label="Recent alerts">
      <header className={styles.alertsHead}>
        <h3 className={styles.panelTitle}>Alerts &amp; Events</h3>
        <div className={styles.alertsHeaderRight}>
          <span className={styles.alertsCount}>{alerts.length}</span>
          {alerts.length > 0 && typeof onDismissAllAlerts === 'function' ? (
            <button
              type="button"
              className={styles.alertsDismissAllButton}
              onClick={onDismissAllAlerts}
              aria-label="Dismiss all alerts"
              title="Dismiss all"
            >
              <FiTrash2 aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </header>
      <p className={styles.alertsHint}>Offline alerti se automatski zatvaraju kad se uređaj ponovno spoji.</p>
      <ul className={styles.alertsList}>
        {alerts.map((alert) => {
          const meta = SEVERITY[alert.severity] || SEVERITY.info;
          const Icon = meta.icon;
          return (
            <li key={alert.id} className={`${styles.alertItem} ${styles[meta.className]}`}>
              <span className={styles.alertIcon}><Icon aria-hidden="true" /></span>
              <div className={styles.alertBody}>
                <p className={styles.alertTitle}>{alert.title}</p>
                <p className={styles.alertDetail}>{alert.detail}</p>
              </div>
              <span className={styles.alertTime}>{relativeTime(alert.at)}</span>
              {typeof onDismissAlert === 'function' ? (
                <button
                  type="button"
                  className={styles.alertDismissButton}
                  onClick={() => onDismissAlert(alert.id)}
                  disabled={dismissingAlertId === alert.id}
                  aria-label="Dismiss alert"
                  title="Dismiss"
                >
                  <FiX aria-hidden="true" />
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
