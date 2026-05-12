'use client';

import { useEffect, useRef, useState } from 'react';

export function useIncrementalChartData({
  enabled,
  fetchKey,
  fullFetch,
  incrementalData,
  hasIncrementalData,
  mergeData,
  initialData,
  showLoaderOnFirstLoad = true,
}) {
  const [data, setData] = useState(initialData);
  const [isLoading, setIsLoading] = useState(false);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const fetchKeyRef = useRef('');

  useEffect(() => {
    if (!enabled) return;
    if (fetchKeyRef.current === fetchKey) return;

    fetchKeyRef.current = fetchKey;
    let cancelled = false;
    const shouldShowLoader = showLoaderOnFirstLoad ? !hasLoadedOnce : true;

    (async () => {
      if (shouldShowLoader) {
        setIsLoading(true);
      }

      try {
        const nextData = await fullFetch();
        if (!cancelled) {
          setData(nextData);
          setHasLoadedOnce(true);
        }
      } finally {
        if (!cancelled && shouldShowLoader) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled, fetchKey, fullFetch, hasLoadedOnce, showLoaderOnFirstLoad]);

  useEffect(() => {
    if (!enabled) return;
    if (!hasIncrementalData(incrementalData)) return;

    queueMicrotask(() => {
      setData((previous) => mergeData(previous, incrementalData));
    });
  }, [enabled, hasIncrementalData, incrementalData, mergeData]);

  return {
    data,
    isLoading,
    hasLoadedOnce,
    setData,
  };
}
