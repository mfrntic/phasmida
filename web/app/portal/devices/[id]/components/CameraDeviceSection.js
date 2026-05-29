'use client';

import { useState } from 'react';
import VideoStreamCard from '../../../components/VideoStreamCard';
import CameraQualityPanel from './CameraQualityPanel';
import CameraStreamControlPanel from './CameraStreamControlPanel';
import styles from './CameraQualityPanel.module.css';

export default function CameraDeviceSection({
  deviceId,
  biosystem,
  titleLabel,
  authedFetch,
  coreApiBaseUrl,
  isCameraOnline,
  cameraStreamState,
  cameraOrientation,
}) {
  const [streamRefreshSignal, setStreamRefreshSignal] = useState(0);

  return (
    <div className={styles.cameraDetailGrid}>
      <div className={styles.deviceDetailVideoWrap}>
        <VideoStreamCard
          deviceId={deviceId}
          refreshSignal={streamRefreshSignal}
          terrarium={{
            label: biosystem?.label || biosystem?.name || titleLabel || 'Biosystem',
            species: biosystem?.species || '',
          }}
          authedFetch={authedFetch}
          coreApiBaseUrl={coreApiBaseUrl}
        />
      </div>
      <div className={styles.cameraDetailQualityWrap}>
        <div className={styles.cameraDetailStreamControlWrap}>
          <CameraStreamControlPanel
            deviceId={deviceId}
            streamState={cameraStreamState}
            authedFetch={authedFetch}
            coreApiBaseUrl={coreApiBaseUrl}
            isCameraOnline={isCameraOnline}
            onApplied={() => {
              setStreamRefreshSignal((prev) => prev + 1);
            }}
          />
        </div>

        <CameraQualityPanel
          deviceId={deviceId}
          orientation={cameraOrientation}
          authedFetch={authedFetch}
          coreApiBaseUrl={coreApiBaseUrl}
          isOnline={isCameraOnline}
          onApplied={() => {
            setStreamRefreshSignal((prev) => prev + 1);
          }}
        />
      </div>
    </div>
  );
}
