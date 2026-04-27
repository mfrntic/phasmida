import { useCallback, useEffect, useState } from 'react';
import { checkCoreApiAvailability } from '@/lib/core-auth-api';

export function useCoreApiAvailability(options = {}) {
  const { pollIntervalMs = 0 } = options;
  const [coreApiAvailable, setCoreApiAvailable] = useState(true);
  const [checkingAvailability, setCheckingAvailability] = useState(true);

  const refreshAvailability = useCallback(async () => {
    setCheckingAvailability(true);
    const available = await checkCoreApiAvailability();
    setCoreApiAvailable(available);
    setCheckingAvailability(false);
    return available;
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function runCheck() {
      setCheckingAvailability(true);
      const available = await checkCoreApiAvailability();
      if (!cancelled) {
        setCoreApiAvailable(available);
        setCheckingAvailability(false);
      }
    }

    runCheck();

    if (!pollIntervalMs) {
      return () => {
        cancelled = true;
      };
    }

    const intervalId = setInterval(runCheck, pollIntervalMs);

    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, [pollIntervalMs]);

  return {
    coreApiAvailable,
    checkingAvailability,
    refreshAvailability,
  };
}
