'use client';

import { FiCamera, FiMaximize2, FiVideoOff } from 'react-icons/fi';
import styles from '../portal.module.css';

export default function VideoStreamCard({ terrarium }) {
  const isLive = terrarium.status === 'online';
  return (
    <section className={styles.videoCard} aria-label="Live camera stream">
      <div className={styles.videoFrame}>
        {isLive ? (
          <>
            <div className={styles.videoPlaceholder} aria-hidden="true">
              <FiCamera />
              <span>Camera preview</span>
            </div>
            <div className={styles.videoBadge}>
              <span className={styles.liveDot} aria-hidden="true" />
              {terrarium.cameraStreamLabel}
            </div>
          </>
        ) : (
          <div className={styles.videoOffline} role="status">
            <FiVideoOff aria-hidden="true" />
            <p>Stream offline</p>
            <p className={styles.videoOfflineSub}>Reconnect device to resume the live feed.</p>
          </div>
        )}
        <button type="button" className={styles.videoExpand} aria-label="Expand stream">
          <FiMaximize2 aria-hidden="true" />
        </button>
      </div>
      <footer className={styles.videoFoot}>
        <div>
          <p className={styles.videoTitle}>{terrarium.label}</p>
          <p className={styles.videoSub}>{terrarium.species}</p>
        </div>
        <div className={styles.videoActions}>
          <button type="button" className={styles.ghostButton} disabled={!isLive}>Snapshot</button>
          <button type="button" className={styles.ghostButton} disabled={!isLive}>Fullscreen</button>
        </div>
      </footer>
    </section>
  );
}
