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
  const requestIdRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;
    if (fetchKeyRef.current === fetchKey) return;

    fetchKeyRef.current = fetchKey;
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    const shouldShowLoader = showLoaderOnFirstLoad ? !hasLoadedOnce : true;

    (async () => {
      if (shouldShowLoader) {
        setIsLoading(true);
      }

      try {
        const nextData = await fullFetch();
        if (isMountedRef.current && requestIdRef.current === requestId) {
          setData(nextData);
          setHasLoadedOnce(true);
        }
      } finally {
        if (isMountedRef.current && requestIdRef.current === requestId && shouldShowLoader) {
          setIsLoading(false);
        }
      }
    })();
  }, [enabled, fetchKey, fullFetch, hasLoadedOnce, showLoaderOnFirstLoad]);

  useEffect(() => {
    if (!enabled) {
      requestIdRef.current += 1;
      setIsLoading(false);
    }
  }, [enabled]);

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
