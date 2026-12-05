'use strict'

/**
 * Phasmida Smart Cloud is free. There are no paid plans; every account gets
 * the same fair-use limits, which only exist to stop abuse (scripts creating
 * thousands of keys or devices). An admin can raise the API key limit for a
 * single user with `api_keys_quota_override`.
 *
 * `subscriptionTier` is still stored on users as 'free' for older clients;
 * any other value is treated as 'free'.
 */

const PLAN_IDS = Object.freeze(['free'])

const FAIR_USE_LIMITS = Object.freeze({
  id: 'free',
  name: 'Free',
  maxActiveApiKeys: 20,
  maxDevices: 20,
  cameraEnabled: true,
  emailAlertsEnabled: false
})

const PLAN_CATALOG = Object.freeze({ free: FAIR_USE_LIMITS })

const DEFAULT_PLAN_ID = 'free'

function normalizePlanId () {
  return DEFAULT_PLAN_ID
}

function getPlan () {
  return FAIR_USE_LIMITS
}

function getMaxApiKeys (user) {
  if (user && Number.isInteger(user.api_keys_quota_override) && user.api_keys_quota_override >= 0) {
    return user.api_keys_quota_override
  }
  return FAIR_USE_LIMITS.maxActiveApiKeys
}

function getMaxDevices () {
  return FAIR_USE_LIMITS.maxDevices
}

module.exports = {
  PLAN_IDS,
  PLAN_CATALOG,
  FAIR_USE_LIMITS,
  DEFAULT_PLAN_ID,
  normalizePlanId,
  getPlan,
  getMaxApiKeys,
  getMaxDevices
}
