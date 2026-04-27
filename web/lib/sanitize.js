import sanitizeHtml from 'sanitize-html';

export function sanitizeText(value) {
  if (typeof value !== 'string') {
    return value;
  }

  const sanitized = sanitizeHtml(value, {
    allowedTags: [],
    allowedAttributes: {},
  });

  return sanitized.trim();
}

export function sanitizeObject(input) {
  if (!input || typeof input !== 'object') {
    return input;
  }

  const output = Array.isArray(input) ? [] : {};

  for (const [key, value] of Object.entries(input)) {
    if (typeof value === 'string') {
      output[key] = sanitizeText(value);
      continue;
    }

    if (value && typeof value === 'object') {
      output[key] = sanitizeObject(value);
      continue;
    }

    output[key] = value;
  }

  return output;
}

export function getClientIp(request) {
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) {
    return forwardedFor.split(',')[0].trim();
  }

  const realIp = request.headers.get('x-real-ip');
  if (realIp) {
    return realIp.trim();
  }

  return 'unknown';
}
