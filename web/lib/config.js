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
    'NEXT_PUBLIC_SMART_CLOUD_APP_URL',
    'MONGODB_URI',
    'MONGODB_DB_NAME',
  ];

  const missing = requiredVars.filter((key) => !process.env[key]);

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}\n` +
      `Please copy .env.local.example to .env.local and fill in all required values.`
    );
  }

  return {
    // Public (client-side)
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
    coreApiBaseUrl: process.env.NEXT_PUBLIC_CORE_API_BASE_URL,
    smartCloudAppUrl: process.env.NEXT_PUBLIC_SMART_CLOUD_APP_URL,

    // Server-side (secret)
    mongoUri: process.env.MONGODB_URI,
    mongoDbName: process.env.MONGODB_DB_NAME,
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

