---
title: 'Backend v1.8 Alert System'
type: 'feature'
created: '2026-05-05'
status: 'in-review'
baseline_commit: '7fc7bab90d8922402631498567892676ed4edb5c'
language: 'en'
context:
  - '{project-root}/_bmad-output/planning-artifacts/prd-phasmida-exotics-v1.md'
  - '{project-root}/api/docs/MQTT-PROTOCOL-v1.md'
  - '{project-root}/api/src/services/mqtt-ingestion-service.js'
  - '{project-root}/api/src/plugins/mongodb.js'
  - '{project-root}/api/src/routes/devices/index.js'
  - '{project-root}/web/app/portal/components/AlertsPanel.js'
  - '{project-root}/web/docs/PORTAL_DASHBOARD.md'
  - '{project-root}/api/README.md'
  - '{project-root}/api/src/services/email-verification-service.js'
  - '{project-root}/api/src/plugins/user-auth.js'
  - '{project-root}/api/src/utils/http-errors.js'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The platform can receive telemetry and device events but has no mechanism for evaluating thresholds, persisting alerts, or notifying users. The portal `AlertsPanel` component already exists and displays a typed `Alert[]` from mock data — there is no real backend behind it. The `phasmida/{slug}/events` MQTT topic already carries device-originated events (sensor errors, power loss etc.) but these are ingested and discarded.

**Approach:**
Add an alert subsystem consisting of two parts:

1. **Alert Rules** — user-configured per-device threshold rules stored in a new `alert_rules` collection. A rule targets a single metric (`temperature`, `humidity`, `iaq`, …), specifies a `condition` (`above`, `below`, `outside_range`), a threshold value or range, a severity, a cooldown window (default 15 min), and an optional email-notification flag.

2. **Alert Instances** — concrete fired alerts stored in a new `alerts` collection. Sources:
   - **Backend-evaluated:** threshold violation detected during telemetry ingestion (in `mqtt-ingestion-service.js`).
   - **Device-originated:** events arriving on `phasmida/{slug}/events` (currently ingested into `device_events` but not surfaced to users as alerts).
   - **Automatic:** device going offline unexpectedly (LWT `reason: "unexpected"`) triggers a `device-offline` alert with no rule required.

Email delivery uses the SMTP transport already configured in the web layer. In v1.8, emails are sent inline (no queue). Email notifications are restricted to users on the **Advanced** subscription tier per `prd-phasmida-exotics-v1.md §4`.

## Scope and Non-Goals

**In scope:**
- `alert_rules` collection + CRUD API (`/api/alerts/rules`)
- `alerts` collection + read/acknowledge/snooze/dismiss API (`/api/alerts`)
- Threshold evaluation hook in `mqtt-ingestion-service` after telemetry insert
- `device-offline` auto-alert when LWT `reason: "unexpected"` arrives
- Device-event → alert bridge (insert into `alerts` from `device_events` handler)
- Auto-resolve: when a violating metric returns to a valid range, mark the active alert as resolved
- Email delivery for `notifyEmail: true` rules on Advanced tier (inline, per-alert)
- Integration tests

**Out of scope:**
- Push/PWA notifications (PRD defers to future)
- SMS or webhook channels
- Batch/digest email mode
- Alert rule templates or global presets
- Multi-user alert sharing
- Frontend alert rule configuration UI (portal settings screen is a separate story)
- Alert analytics / history export

## Boundaries & Constraints

**Always:**
- All alert rule and alert read routes require `verifyUserJwt`.
- A user may only read/modify rules and alerts for devices they own; admin may access all.
- Non-owner device lookups return `404 DEVICE_NOT_FOUND` (not `403`) to avoid existence leakage.
- Cooldown enforcement: before creating a new threshold alert, check `alerts` for a non-resolved alert with the same `(userId, deviceId, ruleId)` created within `rule.cooldownMs`. If one exists, skip creation.
- Auto-resolve runs only for backend-evaluated threshold alerts (`source: "backend"`); device-originated events are never auto-resolved.
- Email is sent at most once per alert (tracked via `emailSent: boolean` on the alert document). Retry logic is out of scope.
- Do not send email if user's subscription tier is not `advanced` (check `users.subscriptionTier`).
- Evaluation logic must not block or throw inside the ingestion handler — all errors are caught and logged as `warn`.

**Ask First:**
- Should `device-offline` alerts also trigger email regardless of tier, or only for Advanced? (Current assumption: same tier gate applies.)
- What is the desired offline detection threshold? Current assumption: LWT arrival with `reason: "unexpected"` is immediate trigger; no timeout-based staleness check in v1.8.
- Should `subscriptionTier` be stored on the `users` document (new field) or in a separate `subscriptions` collection? Current assumption: `subscriptionTier` field on `users` document, defaulting to `"free"`.

**Never:**
- Do not modify the HTTP `POST /telemetry` handler or device API-key auth.
- Do not throw unhandled exceptions from alert evaluation — always catch and log.
- Do not expose other users' alert rules or alerts through any endpoint.
- Do not add blocking I/O in the MQTT message handler hot path — alert evaluation must be fire-and-forget (async, not awaited in the handler).

## Data Model

### `alert_rules` collection (regular, not time-series)

```js
{
  _id: ObjectId,
  userId: ObjectId,           // owner
  deviceId: ObjectId,         // target device
  metric: string,             // 'temperature' | 'humidity' | 'pressure' | 'iaq' | 'co2eq' | 'voc' | ...
  condition: string,          // 'above' | 'below' | 'outside_range'
  threshold: number | { min: number, max: number },
                              // number for above/below; { min, max } for outside_range
  severity: string,           // 'warning' | 'critical'
  cooldownMs: number,         // default 900000 (15 min)
  notifyEmail: boolean,       // default false
  enabled: boolean,           // default true
  createdAt: Date,
  updatedAt: Date
}
```

Indexes:
- `{ userId: 1 }` — list by owner
- `{ deviceId: 1, metric: 1, enabled: 1 }` — ingestion evaluation lookup

### `alerts` collection (regular, not time-series)

```js
{
  _id: ObjectId,
  userId: ObjectId,
  deviceId: ObjectId,
  ruleId: ObjectId | null,    // null for device-originated events and device-offline
  source: string,             // 'backend' | 'device'
  severity: string,           // 'info' | 'warning' | 'error' | 'critical'
  type: string,               // 'threshold-violation' | 'sensor-error' | 'device-offline' | 'manual-reset' | ...
  title: string,
  detail: string,
  metric: string | null,      // null for non-metric alerts
  value: number | null,       // measured value at trigger time; null for non-metric alerts
  at: Date,                   // trigger timestamp
  resolvedAt: Date | null,    // set by auto-resolve or explicit resolution
  acknowledgedAt: Date | null,
  snoozedUntil: Date | null,
  emailSent: boolean
}
```

Indexes:
- `{ userId: 1, at: -1 }` — list by user, newest first
- `{ deviceId: 1, ruleId: 1, resolvedAt: 1 }` — cooldown & auto-resolve lookups
- `{ at: 1 }` — TTL index candidate (future: expire old resolved alerts after 90 days)

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| Telemetry arrives, metric above threshold | Ingested telemetry, matching enabled rule, cooldown not active | Insert alert (`source: "backend"`, `type: "threshold-violation"`), send email if eligible | Evaluation error → log warn, do not insert partial alert |
| Telemetry arrives, metric back in range | Active unresolved threshold alert exists for rule | Set `resolvedAt = now` on active alert | Error → log warn |
| Telemetry arrives, cooldown active | Same `(userId, deviceId, ruleId)` alert created within `cooldownMs` | Skip alert creation | — |
| Telemetry arrives, no matching rule | No enabled rule for metric/device | No alert created | — |
| Device event arrives on events topic | Ingested `device_events` entry with valid device | Insert alert (`source: "device"`, `type` = event `type`, `severity` = event `severity`) | Event parse error → already handled by ingestion service |
| Device goes offline unexpectedly (LWT) | Status handler receives `{ state: "offline", reason: "unexpected" }` | Insert alert (`source: "backend"`, `type: "device-offline"`, `severity: "critical"`) | Error → log warn |
| Device comes back online | Status handler receives `{ state: "online" }` | Auto-resolve active `device-offline` alert for that device | Error → log warn |
| List alerts — owner | `GET /api/alerts` with valid JWT, own devices only | Returns alerts for requesting user, sorted `at desc` | — |
| List alerts — admin | `GET /api/alerts` with admin JWT | Returns all alerts (no userId filter) | — |
| List alerts — filtered | `?deviceId=&severity=&resolved=false&from=&to=&limit=&before=` | Filtered + paginated result | Invalid params → 400 |
| Acknowledge alert — owner | `PATCH /api/alerts/:id/acknowledge` | Sets `acknowledgedAt = now` | Not found or not owner → 404 |
| Snooze alert | `PATCH /api/alerts/:id/snooze` with `{ durationMs: number }` | Sets `snoozedUntil = now + durationMs` | Invalid durationMs → 400 |
| Dismiss alert | `DELETE /api/alerts/:id` | Hard-deletes alert document | Not found or not owner → 404 |
| Create rule — valid | `POST /api/alerts/rules` | Inserts rule, returns 201 | Validation error → 400 |
| Create rule — outside_range with single number threshold | `{ condition: "outside_range", threshold: 25 }` | 400 `INVALID_THRESHOLD` | — |
| Update rule — disabled | `PATCH /api/alerts/rules/:id` with `{ enabled: false }` | Updates rule, does not affect already-created alerts | Not found or not owner → 404 |
| Email send — Advanced tier | Alert created, `rule.notifyEmail: true`, `user.subscriptionTier: "advanced"`, `emailSent: false` | Send email, set `emailSent: true` | SMTP error → log error, `emailSent` stays false |
| Email send — Free/Keeper tier | Alert created, `rule.notifyEmail: true`, `user.subscriptionTier != "advanced"` | Skip email silently | — |

## API Reference

### Alert Rules

```
GET    /api/alerts/rules
  Query: deviceId? (filter by device)
  Response 200: AlertRule[]

POST   /api/alerts/rules
  Body: { deviceId, metric, condition, threshold, severity, cooldownMs?, notifyEmail?, enabled? }
  Response 201: AlertRule

PATCH  /api/alerts/rules/:id
  Body: partial AlertRule fields (metric, condition, threshold, severity, cooldownMs, notifyEmail, enabled)
  Response 200: AlertRule

DELETE /api/alerts/rules/:id
  Response 204
```

### Alerts

```
GET    /api/alerts
  Query: deviceId?, severity?, resolved? (bool), from? (ISO), to? (ISO), limit? (default 50, max 200), before? (cursor: alert _id)
  Response 200: { alerts: Alert[], nextCursor: string | null }

PATCH  /api/alerts/:id/acknowledge
  Response 200: Alert

PATCH  /api/alerts/:id/snooze
  Body: { durationMs: number }   // max 72h
  Response 200: Alert

DELETE /api/alerts/:id
  Response 204
```

All routes require `Authorization: Bearer <jwt>`.

</frozen-after-approval>

## Code Map

- `api/src/plugins/mongodb.js` — Add `alert_rules` and `alerts` collections and indexes in `ensureCollections`.
- `api/src/services/alert-service.js` — **NEW.** Core logic: evaluate rules against a telemetry point, create/auto-resolve threshold alerts, create device-event alerts, create device-offline/online alerts, cooldown enforcement, email delivery.
- `api/src/services/mqtt-ingestion-service.js` — After `telemetry` insert, call `alertService.evaluateTelemetry(deviceId, userId, measurements)` fire-and-forget. After `device_events` insert, call `alertService.createDeviceEventAlert(deviceId, userId, event)`. After status `offline` (unexpected), call `alertService.createDeviceOfflineAlert`. After status `online`, call `alertService.resolveDeviceOfflineAlert`.
- `api/src/routes/alerts/index.js` — **NEW.** Fastify route plugin registering all `/api/alerts` and `/api/alerts/rules` endpoints with `verifyUserJwt`.
- `api/src/app.js` — Register `alerts` route plugin.
- `api/src/plugins/env.js` — Verify SMTP env vars are present (may already exist from `web/`; confirm or add to api env schema).
- `api/tests/alerts.integration.test.js` — **NEW.** Integration tests covering rule CRUD, alert lifecycle, cooldown, auto-resolve, email gating.

## Tasks & Acceptance

**Execution:**
- [x] `api/src/plugins/mongodb.js` — Add `alert_rules` collection (regular) with indexes on `userId`, `deviceId+metric+enabled`; add `alerts` collection (regular) with indexes on `userId+at`, `deviceId+ruleId+resolvedAt` — Establishes persistence layer for alert system.
- [x] `api/src/services/alert-service.js` — Implement `evaluateTelemetry`, `createDeviceEventAlert`, `createDeviceOfflineAlert`, `resolveDeviceOfflineAlert`, cooldown check, auto-resolve, and `sendAlertEmail` (SMTP) — Core alert domain logic.
- [x] `api/src/services/mqtt-ingestion-service.js` — Wire fire-and-forget calls to `alertService` after each ingestion path (telemetry, events, status online/offline) — Activates threshold evaluation and event bridging.
- [x] `api/src/routes/alerts/index.js` — Implement `GET /api/alerts`, `PATCH /api/alerts/:id/acknowledge`, `PATCH /api/alerts/:id/snooze`, `DELETE /api/alerts/:id`, and all `/api/alerts/rules` CRUD with ownership/admin enforcement — Delivers user-facing alert API.
- [x] `api/src/app.js` — Register `alerts` route plugin after `user-auth` plugin — Integrates alert routes.
- [x] `api/src/plugins/env.js` — Add/confirm SMTP env vars required for email delivery — SMTP vars already present, no changes needed.
- [x] `api/tests/alerts.integration.test.js` — Integration tests: rule CRUD, threshold trigger, cooldown skip, auto-resolve, device-offline alert, device-event alert, acknowledge/snooze/dismiss, email tier gate — Proves end-to-end behavior.

**Acceptance Criteria:**
- Given an enabled alert rule for `temperature above 28`, when a telemetry message with `temperature: 29` arrives via MQTT, then an alert is created with `severity` and `type: "threshold-violation"`.
- Given an active threshold alert, when a subsequent telemetry message shows the metric back in range, then `resolvedAt` is set on the alert.
- Given an active threshold alert with `cooldownMs: 900000`, when another violation arrives within 15 minutes, then no duplicate alert is created.
- Given an MQTT event message with `severity: "warning"` on `phasmida/{slug}/events`, then an alert with `source: "device"` is created.
- Given a device LWT with `reason: "unexpected"`, then an alert with `type: "device-offline"` and `severity: "critical"` is created.
- Given a device coming back online, then any active `device-offline` alert for that device is auto-resolved.
- Given an authenticated user, when `GET /api/alerts` is called, then only alerts belonging to that user's devices are returned.
- Given an `acknowledge` request for an alert owned by a different user, then `404` is returned.
- Given an alert with `notifyEmail: true` for a user with `subscriptionTier: "advanced"`, then an email is sent and `emailSent` is set to `true`.
- Given the same scenario but with `subscriptionTier: "free"`, then no email is sent.

## Spec Change Log

## Design Notes

**Alert service constructor pattern:** `AlertService` follows the same constructor pattern as `MqttIngestionService` — takes `(db, log, config)` where `config` supplies `SMTP_*` and `EMAIL_FROM`. This avoids coupling it to the Fastify instance and keeps it unit-testable.

**Fire-and-forget wiring:** All calls from the ingestion service use `void evaluateTelemetry(...)` (no `await`) so evaluation errors never propagate back into the MQTT handler. All evaluation functions wrap their bodies in try/catch and log with `warn`.

**Admin vs. user ownership:** Routes follow the same pattern as `devices/index.js` — admin (`role === 'admin'`) skips the `userId` ownership filter. Non-owner lookups return `404` (not `403`) to prevent existence leakage.

**subscriptionTier field:** Stored directly on `users` document, defaulting to `"free"` when absent. The `verifyUserJwt` decorator already loads the full user document, but for email tier checks the alert service re-fetches `subscriptionTier` from `users` by `userId` to avoid stale cached values.

## Verification

**Commands:**
- `cd api ; node --test tests/alerts.integration.test.js` — expected: all tests pass, zero failures
