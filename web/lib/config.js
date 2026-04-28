/**
 * Environment Configuration
 * 
 * Central configuration module that:
 * - Validates required environment variables on startup
 * - Fails fast if configuration is missing
 * - Returns environment-specific settings
 */

/**
 * Get all configuration
 * @returns {Object} Configuration object with all env settings
 * @throws {Error} If required env vars are missing
 */
function getRawConfig() {
  const requiredVars = [
    'NEXT_PUBLIC_SITE_URL',
    'NEXT_PUBLIC_CORE_API_BASE_URL',
    'MONGODB_URI',
    'MONGO_DB',
  ];

  const missing = requiredVars.filter((key) => !process.env[key]);

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}\n` +
      `Please copy .env.example to .env and fill in all required values.`
    );
  }

  return {
    // Public (client-side)
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
    coreApiBaseUrl: process.env.NEXT_PUBLIC_CORE_API_BASE_URL,

    // Server-side (secret)
    mongoUri: process.env.MONGODB_URI,
    mongoDb: process.env.MONGO_DB,
    smtpHost: process.env.SMTP_HOST || '',
    smtpPort: Number(process.env.SMTP_PORT || 587),
    smtpSecure: process.env.SMTP_SECURE === 'true',
    smtpUser: process.env.SMTP_USER || '',
    smtpPass: process.env.SMTP_PASS || '',
    emailFrom: process.env.EMAIL_FROM || process.env.SMTP_FROM_EMAIL || '',
    contactSupportEmail: process.env.CONTACT_SUPPORT_EMAIL || 'support@phasmida.eu',
    nodeEnv: process.env.NODE_ENV || 'development',

    // Derived flags
    isDevelopment: process.env.NODE_ENV === 'development',
    isProduction: process.env.NODE_ENV === 'production',
    isStaging: process.env.NODE_ENV === 'staging',
  };
}

/**
 * Get configuration (validated)
 * Caches result to avoid repeated validation
 */
let cachedConfig = null;

function getValidatedConfig() {
  if (!cachedConfig) {
    cachedConfig = getRawConfig();
  }
  return cachedConfig;
}

export function getConfig() {
  return getValidatedConfig();
}

export const config = getValidatedConfig();

