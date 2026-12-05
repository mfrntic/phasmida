'use client';

import { useState } from 'react';
import {
  FiArrowDown,
  FiArrowLeft,
  FiArrowRight,
  FiArrowUp,
  FiEye,
  FiEyeOff,
  FiMove,
} from 'react-icons/fi';
import { DASHBOARD_COLUMNS } from '@/lib/use-dashboard-layout';
import styles from '../portal.module.css';

/**
 * Two-column dashboard whose panels can be reordered (drag & drop or arrow
 * buttons), moved between columns, hidden and restored while `editing`.
 *
 * panels: { [id]: { title, icon: ReactIcon, node } }
 */
export default function DashboardLayout({
  panels,
  layout,
  editing,
  onMove,
  onNudge,
  onHide,
  onShow,
  extraHidden = [], // [{ id, title, icon, onShow }] hidden items that live outside the columns
}) {
  const [draggingId, setDraggingId] = useState(null);
  const [dropTarget, setDropTarget] = useState(null); // { column, index }

  const resetDrag = () => {
    setDraggingId(null);
    setDropTarget(null);
  };

  const handlePanelDragOver = (column, index) => (event) => {
    if (!draggingId) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';
    const rect = event.currentTarget.getBoundingClientRect();
    const after = event.clientY > rect.top + rect.height / 2;
    const nextIndex = after ? index + 1 : index;
    if (dropTarget?.column !== column || dropTarget?.index !== nextIndex) {
      setDropTarget({ column, index: nextIndex });
    }
  };

  const handleColumnDragOver = (column) => (event) => {
    if (!draggingId) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    const index = layout[column].length;
    if (dropTarget?.column !== column || dropTarget?.index !== index) {
      setDropTarget({ column, index });
    }
  };

  const handleDrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
    const id = draggingId || event.dataTransfer.getData('text/plain');
    if (id && dropTarget) onMove(id, dropTarget.column, dropTarget.index);
    resetDrag();
  };

  const renderPanel = (id, column, index) => {
    const panel = panels[id];
    if (!panel) return null;
    if (!editing) {
      return panel.node ? <div key={id} className={styles.dashPanel}>{panel.node}</div> : null;
    }

    const Icon = panel.icon;
    const columnItems = layout[column];
    const showDropBefore = dropTarget?.column === column && dropTarget.index === index;
    const showDropAfter = index === columnItems.length - 1
      && dropTarget?.column === column && dropTarget.index === columnItems.length;

    return (
      <div
        key={id}
        className={[
          styles.dashPanel,
          styles.dashPanelEditing,
          draggingId === id ? styles.dashPanelDragging : '',
          showDropBefore ? styles.dashPanelDropBefore : '',
          showDropAfter ? styles.dashPanelDropAfter : '',
        ].join(' ')}
        draggable
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', id);
          setDraggingId(id);
        }}
        onDragEnd={resetDrag}
        onDragOver={handlePanelDragOver(column, index)}
        onDrop={handleDrop}
      >
        <div className={styles.dashPanelBar}>
          <span className={styles.dashPanelGrip} aria-hidden="true"><FiMove /></span>
          <span className={styles.dashPanelName}>
            {Icon ? <Icon aria-hidden="true" /> : null}
            {panel.title}
          </span>
          <span className={styles.dashPanelActions}>
            <button type="button" onClick={() => onNudge(id, 'up')} disabled={index === 0} aria-label={`Move ${panel.title} up`} title="Move up">
              <FiArrowUp aria-hidden="true" />
            </button>
            <button type="button" onClick={() => onNudge(id, 'down')} disabled={index === columnItems.length - 1} aria-label={`Move ${panel.title} down`} title="Move down">
              <FiArrowDown aria-hidden="true" />
            </button>
            {column === 'right' ? (
              <button type="button" onClick={() => onNudge(id, 'left')} aria-label={`Move ${panel.title} to left column`} title="Move to left column">
                <FiArrowLeft aria-hidden="true" />
              </button>
            ) : (
              <button type="button" onClick={() => onNudge(id, 'right')} aria-label={`Move ${panel.title} to right column`} title="Move to right column">
                <FiArrowRight aria-hidden="true" />
              </button>
            )}
            <button type="button" onClick={() => onHide(id)} aria-label={`Hide ${panel.title}`} title="Hide panel">
              <FiEyeOff aria-hidden="true" />
            </button>
          </span>
        </div>
        <div className={styles.dashPanelPreview} aria-hidden="true">
          {panel.node || <p className={styles.dashPanelEmpty}>Nothing to show for this biosystem right now.</p>}
        </div>
      </div>
    );
  };

  // Outside customize mode, an empty column would leave half the screen blank
  // (e.g. camera, lighting and care log hidden). Then stack every visible panel
  // in one full-width column so cards can spread across the whole row.
  const visibleIn = (column) => layout[column].filter((id) => panels[id]?.node);
  const collapseToSingle = !editing && DASHBOARD_COLUMNS.some((column) => visibleIn(column).length === 0);

  return (
    <>
      {editing ? (
        <div className={styles.dashHiddenTray}>
          <span className={styles.dashHiddenTrayLabel}>
            <FiEyeOff aria-hidden="true" /> Hidden panels
          </span>
          {layout.hidden.length === 0 && extraHidden.length === 0 ? (
            <span className={styles.dashHiddenTrayEmpty}>None. Use the eye button on a panel to hide it.</span>
          ) : layout.hidden.map((id) => {
            const panel = panels[id];
            if (!panel) return null;
            const Icon = panel.icon;
            return (
              <button key={id} type="button" className={styles.dashHiddenChip} onClick={() => onShow(id)} title="Show panel">
                {Icon ? <Icon aria-hidden="true" /> : null}
                {panel.title}
                <FiEye aria-hidden="true" />
              </button>
            );
          })}
          {extraHidden.map((item) => {
            const Icon = item.icon;
            return (
              <button key={item.id} type="button" className={styles.dashHiddenChip} onClick={item.onShow} title="Show panel">
                {Icon ? <Icon aria-hidden="true" /> : null}
                {item.title}
                <FiEye aria-hidden="true" />
              </button>
            );
          })}
        </div>
      ) : null}

      {collapseToSingle ? (
        <div className={styles.dashColumn}>
          {DASHBOARD_COLUMNS.flatMap((column) => layout[column].map((id, index) => renderPanel(id, column, index)))}
        </div>
      ) : (
      <div className={styles.dashGrid}>
        {DASHBOARD_COLUMNS.map((column) => (
          <div
            key={column}
            className={`${styles.dashColumn} ${editing ? styles.dashColumnEditing : ''}`}
            onDragOver={editing ? handleColumnDragOver(column) : undefined}
            onDrop={editing ? handleDrop : undefined}
          >
            {layout[column].map((id, index) => renderPanel(id, column, index))}
            {editing && layout[column].length === 0 ? (
              <div
                className={`${styles.dashColumnEmpty} ${dropTarget?.column === column ? styles.dashColumnEmptyActive : ''}`}
              >
                Drop a panel here
              </div>
            ) : null}
          </div>
        ))}
      </div>
      )}
    </>
  );
}
