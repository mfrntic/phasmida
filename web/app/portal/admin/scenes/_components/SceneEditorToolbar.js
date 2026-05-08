'use client';

import { useEffect, useRef, useState } from 'react';
import { FiTool, FiPlay, FiSquare, FiGitBranch, FiPlus, FiCircle } from 'react-icons/fi';
import styles from '../../../portal.module.css';

export default function SceneEditorToolbar({
  isDirty,
  isBuilding,
  isPlaying,
  isStopping,
  onBuild,
  onPlay,
  onStop,
  devices,
  targetDeviceId,
  onTargetDeviceChange,
  versions,
  activeVersion,
  currentVersion,
  onVersionChange,
  onCreateVersion,
}) {
  const [versionMenuOpen, setVersionMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!versionMenuOpen) return undefined;
    function onDocClick(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setVersionMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [versionMenuOpen]);

  const buildDisabled = isBuilding || isPlaying || isStopping;
  const playDisabled = isBuilding || isPlaying || isStopping || !targetDeviceId;
  const stopDisabled = isBuilding || isPlaying || isStopping || !targetDeviceId;

  return (
    <div className={styles.sceneEditorToolbar}>
      <div className={styles.sceneEditorToolbarGroup}>
        <button
          type="button"
          className={`${styles.sceneEditorIconBtn} ${styles.sceneEditorIconBtnBuild}`}
          onClick={onBuild}
          disabled={buildDisabled}
          title="Build (compile current YAML)"
          aria-label="Build"
        >
          <FiTool size={15} aria-hidden="true" />
          <span>{isBuilding ? 'Building…' : 'Build'}</span>
          {isDirty ? <FiCircle size={6} className={styles.sceneEditorDirtyDot} aria-hidden="true" /> : null}
        </button>
        <button
          type="button"
          className={`${styles.sceneEditorIconBtn} ${styles.sceneEditorIconBtnPlay}`}
          onClick={onPlay}
          disabled={playDisabled}
          title={targetDeviceId ? 'Play (build, activate, deploy & live test)' : 'Select a target device first'}
          aria-label="Play"
        >
          <FiPlay size={15} aria-hidden="true" />
          <span>{isPlaying ? 'Running…' : 'Play'}</span>
        </button>
        <button
          type="button"
          className={`${styles.sceneEditorIconBtn} ${styles.sceneEditorIconBtnStop}`}
          onClick={onStop}
          disabled={stopDisabled}
          title={targetDeviceId ? 'Stop scene assignment and turn unit off' : 'Select a target device first'}
          aria-label="Stop"
        >
          <FiSquare size={14} aria-hidden="true" />
          <span>{isStopping ? 'Stopping…' : 'Stop'}</span>
        </button>
      </div>

      <div className={styles.sceneEditorToolbarSpacer} />

      <div className={styles.sceneEditorToolbarGroup}>
        <label className={styles.sceneEditorDeviceLabel} htmlFor="scene-target-device">Device</label>
        <select
          id="scene-target-device"
          className={styles.sceneEditorDeviceSelect}
          value={targetDeviceId || ''}
          onChange={(event) => onTargetDeviceChange(event.target.value)}
        >
          <option value="">— Select RGB device —</option>
          {devices.map((device) => (
            <option key={device.id} value={device.id}>
              {device.label || device.device_type || device.id}
            </option>
          ))}
        </select>
      </div>

      <div className={styles.sceneEditorToolbarGroup} ref={menuRef}>
        <button
          type="button"
          className={styles.sceneEditorVersionBadge}
          onClick={() => setVersionMenuOpen((prev) => !prev)}
          title="Change scene version"
        >
          <FiGitBranch size={13} aria-hidden="true" />
          <span>v{currentVersion ?? '—'}</span>
          {currentVersion === activeVersion ? <span className={styles.sceneEditorVersionActiveDot} aria-label="active" /> : null}
        </button>
        {versionMenuOpen ? (
          <div className={styles.sceneEditorVersionMenu} role="menu">
            <p className={styles.sceneEditorVersionMenuTitle}>Versions</p>
            {versions.length === 0 ? (
              <p className={styles.sceneEditorVersionMenuEmpty}>No versions yet</p>
            ) : (
              <ul className={styles.sceneEditorVersionMenuList}>
                {versions.map((v) => (
                  <li key={v.version}>
                    <button
                      type="button"
                      className={`${styles.sceneEditorVersionMenuItem} ${v.version === currentVersion ? styles.sceneEditorVersionMenuItemActive : ''}`}
                      onClick={() => {
                        setVersionMenuOpen(false);
                        onVersionChange(v.version);
                      }}
                    >
                      <span className={styles.sceneEditorVersionMenuItemLeft}>
                        <strong>v{v.version}</strong>
                        {v.version === activeVersion ? <span className={styles.sceneEditorVersionMenuItemActiveTag}>active</span> : null}
                      </span>
                      <span className={`${styles.sceneEditorVersionMenuItemStatus} ${v.compileStatus === 'ok' ? styles.sceneEditorVersionMenuItemOk : styles.sceneEditorVersionMenuItemFail}`}>
                        {v.compileStatus}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              className={styles.sceneEditorVersionMenuNew}
              onClick={() => {
                setVersionMenuOpen(false);
                onCreateVersion();
              }}
            >
              <FiPlus size={12} aria-hidden="true" />
              <span>New version (snapshot)</span>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
