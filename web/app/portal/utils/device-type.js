const LEGACY_MODEL_MAP = {
  'gad climate 01': 'atom s3',
};

export function normalizeDeviceType(deviceType = '') {
  const normalized = String(deviceType)
    .toLowerCase()
    .trim()
    .replace(/[_\s-]+/g, ' ');

  if (!normalized) {
    return '';
  }

  return LEGACY_MODEL_MAP[normalized] || normalized;
}

export function formatDeviceType(deviceType = '') {
  const normalizedType = normalizeDeviceType(deviceType);

  if (!normalizedType) {
    return 'Unknown device';
  }

  return normalizedType
    .split(' ')
    .filter(Boolean)
    .map((segment) => {
      if (segment.toLowerCase() === 's3') {
        return 'S3';
      }

      return segment.charAt(0).toUpperCase() + segment.slice(1);
    })
    .join(' ');
}
