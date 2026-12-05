'use client';

import { useCallback, useState } from 'react';

const STORAGE_KEY = 'phasmida.dashboard.layout.v1';
const BANNER_STORAGE_KEY = 'phasmida.dashboard.banner';

export const DASHBOARD_COLUMNS = ['left', 'right'];

export const DEFAULT_DASHBOARD_LAYOUT = {
  left: ['probes', 'camera'],
  right: ['summary', 'lighting', 'careLog'],
  hidden: [],
};

/**
 * Ensures every known panel id appears exactly once, drops unknown ids and
 * places panels missing from a stored layout into their default column.
 */
function normalizeLayout(raw, panelIds) {
  const known = new Set(panelIds);
  const seen = new Set();
  const pick = (list) => (Array.isArray(list) ? list : [])
    .filter((id) => known.has(id) && !seen.has(id) && seen.add(id));

  const layout = {
    left: pick(raw?.left),
    right: pick(raw?.right),
    hidden: pick(raw?.hidden),
  };

  panelIds.forEach((id) => {
    if (seen.has(id)) return;
    const column = DEFAULT_DASHBOARD_LAYOUT.right.includes(id) ? 'right' : 'left';
    layout[column].push(id);
    seen.add(id);
  });

  return layout;
}

function readStoredLayout(panelIds) {
  if (typeof window === 'undefined') return normalizeLayout(DEFAULT_DASHBOARD_LAYOUT, panelIds);
  try {
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null');
    return normalizeLayout(stored || DEFAULT_DASHBOARD_LAYOUT, panelIds);
  } catch {
    return normalizeLayout(DEFAULT_DASHBOARD_LAYOUT, panelIds);
  }
}

function findPanel(layout, id) {
  for (const column of [...DASHBOARD_COLUMNS, 'hidden']) {
    const index = layout[column].indexOf(id);
    if (index !== -1) return { column, index };
  }
  return null;
}

export function useDashboardLayout(panelIds) {
  const [layout, setLayoutState] = useState(() => readStoredLayout(panelIds));
  const [showBanner, setShowBannerState] = useState(() => (
    typeof window === 'undefined' || window.localStorage.getItem(BANNER_STORAGE_KEY) !== '0'
  ));

  const setShowBanner = useCallback((value) => {
    setShowBannerState(!!value);
    try { window.localStorage.setItem(BANNER_STORAGE_KEY, value ? '1' : '0'); } catch { /* ignore */ }
  }, []);

  const commit = useCallback((updater) => {
    setLayoutState((prev) => {
      const next = normalizeLayout(updater(prev), panelIds);
      if (typeof window !== 'undefined') {
        try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* quota / private mode */ }
      }
      return next;
    });
  }, [panelIds]);

  /** Move a panel into `column` at `index` (end of column when index is null). */
  const movePanel = useCallback((id, column, index = null) => {
    commit((prev) => {
      const from = findPanel(prev, id);
      if (!from) return prev;
      const next = {
        left: [...prev.left],
        right: [...prev.right],
        hidden: [...prev.hidden],
      };
      next[from.column].splice(from.index, 1);
      let target = index == null ? next[column].length : index;
      if (from.column === column && from.index < target) target -= 1;
      target = Math.max(0, Math.min(target, next[column].length));
      next[column].splice(target, 0, id);
      return next;
    });
  }, [commit]);

  /** Shift a visible panel by one slot (up/down) or to the other column. */
  const nudgePanel = useCallback((id, direction) => {
    const from = findPanel(layout, id);
    if (!from || from.column === 'hidden') return;
    if (direction === 'up') movePanel(id, from.column, Math.max(0, from.index - 1));
    else if (direction === 'down') movePanel(id, from.column, from.index + 2);
    else if (direction === 'left' && from.column === 'right') movePanel(id, 'left', Math.min(from.index, layout.left.length));
    else if (direction === 'right' && from.column === 'left') movePanel(id, 'right', Math.min(from.index, layout.right.length));
  }, [layout, movePanel]);

  const hidePanel = useCallback((id) => movePanel(id, 'hidden'), [movePanel]);

  /** Restore a hidden panel at the end of its default column. */
  const showPanel = useCallback((id) => {
    movePanel(id, DEFAULT_DASHBOARD_LAYOUT.right.includes(id) ? 'right' : 'left');
  }, [movePanel]);

  const resetLayout = useCallback(() => commit(() => DEFAULT_DASHBOARD_LAYOUT), [commit]);

  return { layout, movePanel, nudgePanel, hidePanel, showPanel, resetLayout, showBanner, setShowBanner };
}
