export function mergeProbeReadings(currentReadings, incomingReadings) {
  const current = Array.isArray(currentReadings) ? currentReadings : [];
  const incoming = Array.isArray(incomingReadings) ? incomingReadings : [];
  if (incoming.length === 0) return current;

  const map = new Map();
  current.forEach((reading) => {
    const key = reading?.probe ?? '__legacy';
    map.set(key, reading);
  });

  incoming.forEach((reading) => {
    if (!reading || typeof reading !== 'object') return;
    const key = reading?.probe ?? '__legacy';
    const prev = map.get(key) || {};
    map.set(key, {
      ...prev,
      ...reading,
      measurements: {
        ...(prev.measurements || {}),
        ...(reading.measurements || {}),
      },
    });
  });

  return Array.from(map.values());
}