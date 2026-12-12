'use strict'

const { getType, defaultParams } = require('./catalog')

/**
 * Effective alert configuration for one (user, type, device).
 *
 * Precedence, most specific first:
 *   device rule → biosystem rule → "all devices" rule → admin type setting → catalog default.
 * An admin type setting with enabled:false always wins, and when the admin
 * marks a type as not user-overridable, user rules are ignored.
 */

const SETTINGS_CACHE_MS = 15000
const GLOBAL_SETTINGS_ID = '_global'
const DEFAULT_GLOBAL_SETTINGS = Object.freeze({
  emailEnabled: false,
  retentionDays: 90,
  infoRetentionDays: 30
})

function scopeRank (rule, deviceId, biosystemId) {
  const kind = rule?.scope?.kind
  const id = rule?.scope?.id ? String(rule.scope.id) : null
  if (kind === 'device' && deviceId && id === String(deviceId)) return 3
  if (kind === 'biosystem' && biosystemId && id === String(biosystemId)) return 2
  if (kind === 'all') return 1
  return 0
}

class AlertRuleResolver {
  constructor (db, { cacheMs = SETTINGS_CACHE_MS } = {}) {
    this.db = db
    this.cacheMs = cacheMs
    this._cache = null
    this._cacheAt = 0
  }

  _settingsCol () { return this.db.collection('alert_type_settings') }
  _rulesCol () { return this.db.collection('alert_rules') }

  invalidate () {
    this._cache = null
    this._cacheAt = 0
  }

  async _loadSettings () {
    if (this._cache && Date.now() - this._cacheAt < this.cacheMs) return this._cache
    const docs = await this._settingsCol().find({}).toArray()
    const byType = new Map()
    let global = { ...DEFAULT_GLOBAL_SETTINGS }
    for (const doc of docs) {
      if (doc._id === GLOBAL_SETTINGS_ID) global = { ...global, ...doc }
      else byType.set(String(doc._id), doc)
    }
    this._cache = { byType, global }
    this._cacheAt = Date.now()
    return this._cache
  }

  async globalSettings () {
    return (await this._loadSettings()).global
  }

  /** Catalog defaults overlaid with the admin's settings for a type. */
  async typeDefaults (typeKey) {
    const type = getType(typeKey)
    if (!type) return null
    const { byType, global } = await this._loadSettings()
    const admin = byType.get(typeKey) || {}
    return {
      type: typeKey,
      category: type.category,
      kind: type.kind,
      adminEnabled: admin.enabled !== false,
      userOverridable: admin.userOverridable !== false,
      enabled: admin.enabled !== false && (typeof admin.defaultEnabled === 'boolean' ? admin.defaultEnabled : type.defaultEnabled),
      severity: admin.severity || type.defaultSeverity,
      channels: {
        bell: admin.channels?.bell !== undefined ? Boolean(admin.channels.bell) : type.kind !== 'event',
        email: Boolean(global.emailEnabled) && Boolean(admin.channels?.email)
      },
      params: { ...defaultParams(type), ...(admin.params || {}) },
      cooldownMs: null,
      ruleId: null,
      source: admin._id ? 'admin' : 'catalog'
    }
  }

  /**
   * Resolve the effective config. `rules` can be passed to avoid a query
   * (e.g. when evaluating many devices of one user).
   */
  async resolve ({ userId, type, deviceId = null, biosystemId = null, rules = null }) {
    const base = await this.typeDefaults(type)
    if (!base) return null
    if (!base.adminEnabled) return { ...base, enabled: false, source: 'admin-disabled' }
    if (!base.userOverridable || !userId) return base

    const candidates = rules || await this._rulesCol()
      .find({ userId, type, origin: 'user', 'scope.kind': { $in: ['all', 'biosystem', 'device'] } })
      .toArray()

    let best = null
    let bestRank = 0
    for (const rule of candidates) {
      if (rule.type !== type) continue
      const rank = scopeRank(rule, deviceId, biosystemId)
      if (rank > bestRank) {
        best = rule
        bestRank = rank
      }
    }
    if (!best) return base

    const { global } = await this._loadSettings()
    return {
      ...base,
      enabled: best.enabled !== false,
      severity: best.severity || base.severity,
      channels: {
        bell: best.channels?.bell !== undefined ? Boolean(best.channels.bell) : base.channels.bell,
        email: Boolean(global.emailEnabled) && (best.channels?.email !== undefined ? Boolean(best.channels.email) : base.channels.email)
      },
      params: { ...base.params, ...(best.params || {}) },
      cooldownMs: typeof best.cooldownMs === 'number' ? best.cooldownMs : null,
      ruleId: best._id,
      source: `rule:${best.scope?.kind}`
    }
  }
}

module.exports = {
  AlertRuleResolver,
  GLOBAL_SETTINGS_ID,
  DEFAULT_GLOBAL_SETTINGS,
  scopeRank
}
