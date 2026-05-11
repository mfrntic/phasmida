'use strict'

/**
 * Plan catalog — single source of truth for subscription plan capabilities.
 *
 * Quotas mirror the public pricing in `web/app/smartcloud/content.js`:
 *   - Free        → 1 device, 1 API key,  7-day history
 *   - Hobby       → 5 devices, 3 API keys, 30-day history
 *   - Pro         → 20 devices, 10 API keys, 120-day history
 *
 * Legacy `subscriptionTier` values are preserved on the user document
 * (`free | hobby | pro`). The historical `'advanced'` value is mapped to
 * `pro` at read time (see `normalizePlanId`).
 */

const PLAN_IDS = Object.freeze(['free', 'hobby', 'pro'])

const PLAN_CATALOG = Object.freeze({
  free: Object.freeze({
    id: 'free',
    name: 'Free',
    maxActiveApiKeys: 1,
    maxDevices: 1,
    historyDays: 7,
    cameraEnabled: false,
    emailAlertsEnabled: true
  }),
  hobby: Object.freeze({
    id: 'hobby',
    name: 'Hobby Keeper',
    maxActiveApiKeys: 3,
    maxDevices: 5,
    historyDays: 30,
    cameraEnabled: true,
    emailAlertsEnabled: true
  }),
  pro: Object.freeze({
    id: 'pro',
    name: 'Pro Keeper',
    maxActiveApiKeys: 10,
    maxDevices: 20,
    historyDays: 120,
    cameraEnabled: true,
    emailAlertsEnabled: true
  })
})

const DEFAULT_PLAN_ID = 'free'

function normalizePlanId (raw) {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  if (value === 'advanced') return 'pro' // historical alias used by alert-service
  if (PLAN_IDS.includes(value)) return value
  return DEFAULT_PLAN_ID
}

function getPlan (planId) {
  return PLAN_CATALOG[normalizePlanId(planId)]
}

function getMaxApiKeys (user) {
  if (user && Number.isInteger(user.api_keys_quota_override) && user.api_keys_quota_override >= 0) {
    return user.api_keys_quota_override
  }
  const planId = user && (user.subscriptionTier || user.plan)
  return getPlan(planId).maxActiveApiKeys
}

function getMaxDevices (user) {
  const planId = user && (user.subscriptionTier || user.plan)
  return getPlan(planId).maxDevices
}

module.exports = {
  PLAN_IDS,
  PLAN_CATALOG,
  DEFAULT_PLAN_ID,
  normalizePlanId,
  getPlan,
  getMaxApiKeys,
  getMaxDevices
}
