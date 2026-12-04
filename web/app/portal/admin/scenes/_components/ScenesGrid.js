'use client';

import { useMemo } from 'react';
import { FiMoon, FiRepeat, FiSun, FiHelpCircle } from 'react-icons/fi';
import SceneCard from './SceneCard';
import { classifyScene } from './scenePreview';
import styles from '../../../portal.module.css';

const GROUPS = [
  { key: 'day', title: 'Day scenes', hint: 'Runs 06–20; at most 10% at night', icon: FiSun },
  { key: 'night', title: 'Night scenes', hint: 'Runs 20–06; at most 10% by day', icon: FiMoon },
  { key: 'full', title: 'Full scenes', hint: 'Runs both by day and at night', icon: FiRepeat },
  { key: 'other', title: 'Unclassified', hint: 'No compiled version or never lit', icon: FiHelpCircle },
];

export default function ScenesGrid({ scenes, isLoading, onDelete }) {
  const grouped = useMemo(() => {
    const buckets = Object.fromEntries(GROUPS.map((g) => [g.key, []]));
    for (const scene of scenes) {
      const kind = classifyScene(scene.preview) || 'other';
      buckets[kind].push(scene);
    }
    return buckets;
  }, [scenes]);

  if (isLoading && scenes.length === 0) {
    return <p className={styles.sceneGridEmpty}>Loading scenes...</p>;
  }

  if (scenes.length === 0) {
    return <p className={styles.sceneGridEmpty}>No scenes found for selected filters.</p>;
  }

  return (
    <div className={`${styles.sceneGroups} ${isLoading ? styles.sceneGridLoading : ''}`}>
      {GROUPS.filter((group) => grouped[group.key].length > 0).map((group) => {
        const Icon = group.icon;
        return (
          <section key={group.key} className={styles.sceneGroup} aria-labelledby={`scene-group-${group.key}`}>
            <header className={styles.sceneGroupHead}>
              <span className={`${styles.sceneGroupIcon} ${styles[`sceneGroupIcon_${group.key}`] || ''}`}>
                <Icon aria-hidden="true" />
              </span>
              <h3 id={`scene-group-${group.key}`} className={styles.sceneGroupTitle}>{group.title}</h3>
              <span className={styles.sceneGroupCount}>{grouped[group.key].length}</span>
              <span className={styles.sceneGroupHint}>{group.hint}</span>
            </header>
            <div className={styles.sceneGrid}>
              {grouped[group.key].map((scene) => (
                <SceneCard key={scene.id} scene={scene} onDelete={onDelete} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
