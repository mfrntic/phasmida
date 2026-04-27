export function mapAuthError(flow, status) {
  if (flow === 'login') {
    if (status === 401) {
      return {
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      };
    }

    if (status === 403) {
      return {
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Email not verified. Please verify your email before logging in.',
      };
    }

    if (status === 429) {
      return {
        code: 'RATE_LIMITED',
        message: 'Too many login attempts. Please wait and try again.',
      };
    }

    if (status >= 500) {
      return {
        code: 'SERVICE_UNAVAILABLE',
        message: 'Authentication service is currently unavailable. Please try again later.',
      };
    }
  }

  if (flow === 'register') {
    if (status === 409) {
      return {
        code: 'EMAIL_ALREADY_REGISTERED',
        message: 'Email already registered.',
      };
    }

    if (status === 429) {
      return {
        code: 'RATE_LIMITED',
        message: 'Too many registration attempts. Please wait and try again.',
      };
    }

    if (status >= 500) {
      return {
        code: 'SERVICE_UNAVAILABLE',
        message: 'Registration service is currently unavailable. Please try again later.',
      };
    }
  }

  if (flow === 'verify-email') {
    if (status === 429) {
      return {
        code: 'RATE_LIMITED',
        message: 'Too many verification attempts. Please wait and try again.',
      };
    }

    if (status >= 400) {
      return {
        code: 'VERIFY_FAILED',
        message: 'Email verification failed. The token may be invalid or expired.',
      };
    }
  }

  return {
    code: 'UNKNOWN_ERROR',
    message: 'Unexpected error occurred. Please try again.',
  };
}
