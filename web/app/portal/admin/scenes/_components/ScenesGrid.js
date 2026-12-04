'use client';

import SceneCard from './SceneCard';
import styles from '../../../portal.module.css';

export default function ScenesGrid({ scenes, isLoading, onDelete }) {
  if (isLoading && scenes.length === 0) {
    return <p className={styles.sceneGridEmpty}>Loading scenes...</p>;
  }

  if (scenes.length === 0) {
    return <p className={styles.sceneGridEmpty}>No scenes found for selected filters.</p>;
  }

  return (
    <div className={`${styles.sceneGrid} ${isLoading ? styles.sceneGridLoading : ''}`}>
      {scenes.map((scene) => (
        <SceneCard key={scene.id} scene={scene} onDelete={onDelete} />
      ))}
    </div>
  );
}
