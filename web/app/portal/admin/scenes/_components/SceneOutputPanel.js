'use client';

import { useEffect, useRef, useState } from 'react';
import { FiTrash2, FiChevronDown, FiChevronUp } from 'react-icons/fi';
import styles from '../../../portal.module.css';

function formatTime(date) {
  if (!date) return '';
  const d = date instanceof Date ? date : new Date(date);
  return d.toLocaleTimeString('hr-HR', { hour12: false });
}

function formatState(state) {
  if (!state) return '—';
  const color = state.color || '?';
  const brightness = state.brightness != null ? state.brightness : '?';
  return `color=${color} brightness=${brightness}`;
}

export default function SceneOutputPanel({
  logs,
  runtime,
  onClear,
  collapsed,
  onToggleCollapsed,
}) {
  const [activeTab, setActiveTab] = useState('output');
  const bodyRef = useRef(null);

  useEffect(() => {
    if (activeTab === 'output' && bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  }, [logs, activeTab]);

  return (
    <section className={styles.sceneOutputPanel} aria-label="Scene editor output">
      <header className={styles.sceneOutputHeader}>
        <div className={styles.sceneOutputTabs} role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'output'}
            className={`${styles.sceneOutputTab} ${activeTab === 'output' ? styles.sceneOutputTabActive : ''}`}
            onClick={() => setActiveTab('output')}
          >
            Output
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'runtime'}
            className={`${styles.sceneOutputTab} ${activeTab === 'runtime' ? styles.sceneOutputTabActive : ''}`}
            onClick={() => setActiveTab('runtime')}
          >
            Runtime
          </button>
        </div>
        <div className={styles.sceneOutputActions}>
          {activeTab === 'output' ? (
            <button
              type="button"
              className={styles.sceneOutputIconBtn}
              onClick={onClear}
              title="Clear output"
              aria-label="Clear output"
            >
              <FiTrash2 size={13} aria-hidden="true" />
            </button>
          ) : null}
          <button
            type="button"
            className={styles.sceneOutputIconBtn}
            onClick={onToggleCollapsed}
            title={collapsed ? 'Expand output panel' : 'Collapse output panel'}
            aria-label={collapsed ? 'Expand' : 'Collapse'}
          >
            {collapsed ? <FiChevronUp size={13} aria-hidden="true" /> : <FiChevronDown size={13} aria-hidden="true" />}
          </button>
        </div>
      </header>

      {!collapsed ? (
        <div className={styles.sceneOutputBody} ref={bodyRef}>
          {activeTab === 'output' ? (
            logs.length === 0 ? (
              <p className={styles.sceneOutputEmpty}>No output yet. Press Build or Play.</p>
            ) : (
              logs.map((entry, idx) => (
                <div
                  key={idx}
                  className={`${styles.sceneOutputLine} ${
                    entry.level === 'error'
                      ? styles.sceneOutputLineError
                      : entry.level === 'ok'
                        ? styles.sceneOutputLineOk
                        : entry.level === 'warn'
                          ? styles.sceneOutputLineWarn
                          : ''
                  }`}
                >
                  <span className={styles.sceneOutputLineTs}>{formatTime(entry.ts)}</span>
                  <span className={styles.sceneOutputLineText}>{entry.text}</span>
                </div>
              ))
            )
          ) : (
            <div className={styles.sceneOutputRuntime}>
              {!runtime ? (
                <p className={styles.sceneOutputEmpty}>No runtime data. Press Play to deploy and observe.</p>
              ) : (
                <table className={styles.sceneOutputRuntimeTable}>
                  <tbody>
                    <tr>
                      <th>Last tick</th>
                      <td>{formatTime(runtime.lastTickAt) || '—'}</td>
                    </tr>
                    <tr>
                      <th>Last command</th>
                      <td>{formatTime(runtime.lastCommandAt) || '—'}</td>
                    </tr>
                    <tr>
                      <th>Desired state</th>
                      <td>{formatState(runtime.lastDesiredState)}</td>
                    </tr>
                    <tr>
                      <th>Sent state</th>
                      <td>{formatState(runtime.lastSentState)}</td>
                    </tr>
                    <tr>
                      <th>Last error</th>
                      <td className={runtime.lastError ? styles.sceneOutputLineError : ''}>
                        {runtime.lastError || '—'}
                      </td>
                    </tr>
                    <tr>
                      <th>Scene version</th>
                      <td>{runtime.sceneVersion ?? '—'}</td>
                    </tr>
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
