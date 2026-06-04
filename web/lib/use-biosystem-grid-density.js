'use client';

import { useState } from 'react';

const BIOSYSTEM_GRID_DENSITY_STORAGE_KEY = 'phasmida.biosystem.gridDensity';

function readStoredGridDensity() {
  if (typeof window === 'undefined') return '2';
  const stored = window.localStorage.getItem(BIOSYSTEM_GRID_DENSITY_STORAGE_KEY);
  return stored === '1' ? '1' : '2';
}

export function useBiosystemGridDensity() {
  const [gridDensity, setGridDensityState] = useState(readStoredGridDensity);

  function setGridDensity(nextDensity) {
    const normalized = nextDensity === '1' ? '1' : '2';
    setGridDensityState(normalized);

    if (typeof window !== 'undefined') {
      window.localStorage.setItem(BIOSYSTEM_GRID_DENSITY_STORAGE_KEY, normalized);
    }
  }

  return {
    gridDensity,
    setGridDensity,
    isSingleColumn: gridDensity === '1',
    isTwoColumn: gridDensity === '2',
  };
}