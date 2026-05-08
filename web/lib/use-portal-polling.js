import { useEffect } from 'react';

/**
 * Shared portal polling hook with visibility awareness.
 *
 * @param {object} params
 * @param {boolean} params.enabled - Only poll when true
 * @param {number}  [params.intervalMs=30000] - Polling interval in ms
 * @param {() => Promise<void>} params.run - Async function called on each tick
 * @param {boolean} [params.refreshOnVisible=true] - Trigger refresh when tab becomes visible
 */
export function usePortalPolling({ enabled, intervalMs = 30000, run, refreshOnVisible = true }) {
  useEffect(() => {
    if (!enabled) return;

    // Run immediately on mount
    queueMicrotask(() => { void run(); });

    let intervalId = null;

    function startInterval() {
      if (document.hidden) return;
      intervalId = setInterval(() => {
        if (!document.hidden) {
          queueMicrotask(() => { void run(); });
        }
      }, intervalMs);
    }

    function stopInterval() {
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
    }

    function handleVisibilityChange() {
      if (document.hidden) {
        stopInterval();
      } else {
        if (refreshOnVisible) {
          queueMicrotask(() => { void run(); });
        }
        startInterval();
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    startInterval();

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      stopInterval();
    };
  }, [enabled, intervalMs, run, refreshOnVisible]);
}
