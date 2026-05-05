---
title: 'Backend v1.10 Alert Targets Sync and Metric Normalization'
type: 'feature'
created: '2026-05-05'
status: 'ready-for-dev'
baseline_commit: 'fefd49fde823f9e15d3263fd00f7042f829c963b'
language: 'en'
context:
  - '{project-root}/api/src/routes/biosystem/index.js'
  - '{project-root}/api/src/routes/devices/index.js'
  - '{project-root}/api/src/routes/telemetry/index.js'
  - '{project-root}/api/src/services/alert-service.js'
  - '{project-root}/api/src/services/mqtt-ingestion-service.js'
  - '{project-root}/api/src/routes/alerts/index.js'
  - '{project-root}/web/app/portal/page.js'
  - '{project-root}/web/app/portal/components/MetricCard.js'
  - '{project-root}/api/tests/alerts.integration.test.js'
  - '{project-root}/api/tests/mqtt-ingestion.integration.test.js'
---

<frozen-after-approval reason="human-owned intent - do not modify unless human renegotiates">

## Story

As a keeper,
I want biosystem target min/max to reliably produce backend alerts,
so that the Out of range UI state and alert stream always represent the same real condition.

## Problem

Current behavior has two parallel systems:

1. Portal metric cards show Out of range from biosystem targets.
2. Backend alert creation depends on explicit alert_rules.

This mismatch causes false expectations: users see Out of range in portal but no alert is created unless a matching alert rule exists.

## Scope

In scope:
- Auto-sync biosystem targets to alert_rules for mapped metrics.
- Metric key normalization in alert evaluation and rule persistence.
- Alert evaluation trigger in HTTP POST /telemetry path (same ownership constraints as MQTT path).
- Integration tests covering target->rule sync and HTTP telemetry alert creation.

Out of scope:
- Full portal UI for alert rule management.
- Notification channels beyond current email behavior.
- Historical migration for every legacy data edge case outside deterministic sync rules.

## Boundaries and Constraints

Always:
- Keep owner isolation and admin behavior consistent with existing routes.
- Treat biosystem targets as source of truth for default threshold rules for temperature and humidity.
- Preserve manual non-target rules; only upsert/delete managed rules marked as systemManaged: true.
- Use deterministic metric normalization (trim + lowercase) in create/update/evaluate flows.
- Avoid breaking existing alert lifecycle endpoints (acknowledge, snooze, dismiss).

Never:
- Do not silently rewrite user-managed custom rules.
- Do not block ingestion path with unhandled exceptions.
- Do not change public API contracts unless explicitly listed in this story.

## Data Model Additions

### alert_rules

Add field:
- systemManaged: boolean (default false)

Managed rule identity:
- (userId, deviceId, metric, condition, systemManaged=true)

Recommended managed rule mapping:
- temperature target {min,max} -> one outside_range rule on metric temperature
- humidity target {min,max} -> one outside_range rule on metric humidity

## API and Service Changes

1. Biosystem updates:
- On create/update of biosystem targets, upsert system-managed alert rules for all devices bound to biosystem.
- If a target is removed, remove corresponding system-managed rules.

2. Device binding updates:
- On device bind to biosystem, ensure system-managed rules exist from biosystem targets.
- On device unbind from biosystem, remove system-managed rules for that device.

3. Metric normalization:
- Normalize metric in alert rule create/update route.
- Normalize measurement keys before evaluateTelemetry comparisons.

4. HTTP telemetry parity:
- After telemetry insert in POST /telemetry, trigger alert evaluation for claimed devices with owner_id.
- Keep error handling fire-and-forget style with warn logs.

## Tasks and Subtasks

- [ ] Add system-managed rule utilities in alert service layer.
  - [ ] Implement upsertManagedTargetRulesForDevice(deviceId, userId, targets)
  - [ ] Implement removeManagedTargetRulesForDevice(deviceId, userId, metrics?)

- [ ] Wire biosystem target sync.
  - [ ] Invoke managed-rule sync in biosystem create/update route.
  - [ ] Resolve bound devices from devices collection by biosystem_id.

- [ ] Wire device bind/unbind sync.
  - [ ] On bind, apply managed rules from biosystem targets.
  - [ ] On unbind/unclaim, remove managed rules for target metrics.

- [ ] Implement metric normalization.
  - [ ] Normalize rule metric on POST/PATCH /alerts/rules.
  - [ ] Normalize telemetry measurement map before rule matching.

- [ ] Add HTTP telemetry alert hook.
  - [ ] In POST /telemetry route, call alertService.evaluateTelemetry when owner_id exists.

- [ ] Extend tests.
  - [ ] Integration test: biosystem targets create managed rules.
  - [ ] Integration test: biosystem target update updates managed rules.
  - [ ] Integration test: HTTP telemetry above/below target creates and resolves alert.
  - [ ] Integration test: normalization matches Temperature vs temperature.

## Acceptance Criteria

1. Given a claimed device bound to a biosystem with temperature and humidity targets,
when targets are saved,
then system-managed outside_range alert rules exist for temperature and humidity for that device.

2. Given biosystem targets are changed,
when update completes,
then matching system-managed rules are updated without modifying user-managed rules.

3. Given a target metric is removed from biosystem targets,
when update completes,
then only corresponding system-managed rules are removed.

4. Given telemetry is ingested through HTTP POST /telemetry,
when value violates a synced managed rule,
then an alert is created with type threshold-violation.

5. Given telemetry key casing differs from rule metric casing,
when logical metric names are equal after normalization,
then rule evaluation still occurs.

6. Given a value returns within the configured range,
when a matching unresolved threshold alert exists,
then resolvedAt is set.

7. Given existing alert endpoints,
when running current dismiss/ack/snooze tests,
then behavior remains unchanged.

## Verification

Commands:
- cd api ; node --test tests/alerts.integration.test.js
- cd api ; node --test tests/mqtt-ingestion.integration.test.js
- cd web ; npm run lint -- --file lib/create-authenticated-fetch.js --file app/portal/page.js --file app/portal/components/AlertsPanel.js

</frozen-after-approval>
