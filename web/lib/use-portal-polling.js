import { useEffect } from 'react';

/**
 * Shared portal polling hook with visibility awareness.
 *
 * @param {object} params
 * @param {boolean} params.enabled - Only poll when true
 * @param {number}  [params.intervalMs=30000] - Polling interval in ms
 * @param {() => Promise<void>} params.run - Async function called on each tick
 * @param {boolean} [params.refreshOnVisible=true] - Trigger refresh when tab becomes visible
 * @param {string}  [params.label='portal'] - Debug label in browser console
 */
export function usePortalPolling({ enabled, intervalMs = 30000, run, refreshOnVisible = true, label = 'portal' }) {
  useEffect(() => {
    if (!enabled) {
      console.log('[PortalPolling] Disabled', { label });
      return;
    }

    console.log('[PortalPolling] Enabled', { label, intervalMs, refreshOnVisible });

    const runWithLog = (source) => {
      console.log('[PortalPolling] Tick', { label, source, hidden: document.hidden });
      queueMicrotask(() => { void run(); });
    };

    // Run immediately on mount
    runWithLog('mount');

    let intervalId = null;

    function startInterval() {
      if (document.hidden) return;
      console.log('[PortalPolling] Start interval', { label, intervalMs });
      intervalId = setInterval(() => {
        if (!document.hidden) {
          runWithLog('interval');
        }
      }, intervalMs);
    }

    function stopInterval() {
      if (intervalId !== null) {
        console.log('[PortalPolling] Stop interval', { label });
        clearInterval(intervalId);
        intervalId = null;
      }
    }

    function handleVisibilityChange() {
      if (document.hidden) {
        stopInterval();
      } else {
        if (refreshOnVisible) {
          runWithLog('visible');
        }
        startInterval();
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    startInterval();

    return () => {
      console.log('[PortalPolling] Cleanup', { label });
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      stopInterval();
    };
  }, [enabled, intervalMs, label, run, refreshOnVisible]);
}
