---
title: "Spec Backend v1.13 — Unified API Keys Model Foundation"
version: "1.0"
date: 2026-05-13
status: done
owner: Backend
relates-to:
  - "_bmad-output/planning-artifacts/epic-api-keys-and-plans-v1.md"
  - "_bmad-output/planning-artifacts/onboarding-model-gap-analysis-api-key-only.md"
team: "Backend"
---

# Spec Backend v1.13 — Unified API Keys Model Foundation

## 1. Why this story exists

The current implementation splits API-key ownership across two parallel data paths:

- `devices` stores a full `api_key` and also acts as the device identity record.
- `device_api_keys` stores a second copy of key metadata for BYOH / admin-issued registry keys.

That split creates duplicated state, sync code, and inconsistent lifecycle handling across bundled devices, BYOH issuance, claim flows, and first-boot MQTT registration.

This story establishes the foundation for a single canonical API-key model. It does not finish the whole migration, but it must create the structural base needed to move the rest of the backend and database cleanly.

---

## 2. Story Goal

Move the backend toward one canonical `api_keys` collection, with `devices` referring to an API key by stable identifier instead of storing the same credential as the primary identity field.

The first implementation slice must:

- introduce the canonical collection name `api_keys`,
- preserve compatibility with existing `device_api_keys` records during migration,
- add a stable key identifier that `devices` can reference,
- keep bundled, BYOH, MQTT first-boot, and claim flows working during the transition,
- leave an explicit audit trail for create/revoke events.

---

## 3. User Story

As a backend operator and future device owner,
I want API keys to live in one canonical registry and be referenced from devices,
so that device onboarding, BYOH issuance, and revocation are handled through one consistent model instead of duplicated collections.

---

## 4. Scope

### In scope

- Add canonical `api_keys` collection and service access layer.
- Keep a compatibility read/write path for legacy `device_api_keys` records during migration.
- Introduce a stable API-key identifier that devices can reference through `api_key_id`.
- Add migration/backfill logic to map existing device-linked keys into the new model.
- Preserve current auth behavior during the transition.
- Keep `api_key_audit_log` as the append-only history for create/revoke events.

### Out of scope

- Frontend UI changes.
- Full deprecation of `device_api_keys` in one step.
- Hashing / credential rotation changes, unless they are needed for safe migration scaffolding.
- A complete redesign of the onboarding UX.

---

## 5. Current State Summary

The important existing behavior is:

- `api/src/services/api-key-service.js` currently reads and writes `device_api_keys`.
- `api/src/routes/users/index.js` and `api/src/routes/admin/index.js` create registry keys through that service.
- `api/src/routes/internal/index.js` uses registry keys for MQTT first-boot auto-registration.
- `api/src/routes/devices/index.js` synchronizes claimed devices back into the registry collection.
- `api/src/plugins/device-auth.js` still authenticates directly against `devices`.

The result is a dual-write model where the same logical credential is represented in both `devices` and `device_api_keys` in different contexts.

### 5.1 Existing runtime flows, in order

Use this as the mental model for the migration:

1. A user or admin can create a registry key through `api-key-service`, but bundled admin device provisioning still bypasses that service and creates a full `devices` record directly.
2. If a registry key is used for MQTT auth before any device exists, `internal/index.js` auto-registers a device document.
3. If a device is later claimed, `routes/devices/index.js` syncs the claimed device ownership back into the registry collection.
4. HTTP device auth still checks `devices` directly in `plugins/device-auth.js`.

That means the same logical key can be touched in three separate places:

- service layer for issuance and revoke,
- internal MQTT path for first boot,
- device claim path for ownership sync.

### 5.2 Where the current code lives

- `api/src/services/api-key-service.js`
  - owns create/list/revoke behavior for registry keys,
  - computes user/admin views,
  - writes `api_key_audit_log`.
- `api/src/routes/users/index.js`
  - exposes `GET /me/api-keys`, `POST /me/api-keys`, and revoke routes,
  - forwards user input to the key service.
- `api/src/routes/admin/index.js`
  - exposes admin key issuance and admin listing/revoke routes,
  - still provisions bundled devices separately through `/devices`.
- `api/src/routes/internal/index.js`
  - handles MQTT auth and first-boot auto-registration,
  - inserts a new device record when a registry key is seen for the first time.
- `api/src/routes/devices/index.js`
  - claim flow for pairing codes,
  - currently mirrors the claimed device back into `device_api_keys`.
- `api/src/plugins/device-auth.js`
  - HTTP device-key auth path,
  - still treats `devices.api_key` as the primary credential.
- `api/src/plugins/mongodb.js`
  - collection bootstrap and indexes,
  - creates both `devices` and `device_api_keys` today.

### 5.3 What each file should become during this refactor

- `api/src/services/api-key-service.js`
  - switch canonical persistence from `device_api_keys` to `api_keys`,
  - keep compatibility reads for legacy documents,
  - leave create/revoke/list semantics unchanged for callers.
- `api/src/routes/users/index.js`
  - continue to orchestrate user-owned issuance,
  - stop assuming the backing collection name is a stable contract.
- `api/src/routes/admin/index.js`
  - keep admin issuance and bundled provisioning separate at route level,
  - use the canonical service for key issuance once available.
- `api/src/routes/internal/index.js`
  - keep MQTT first-boot behavior functional,
  - stop relying on raw `api_key` string joins once `api_key_id` is available,
  - continue to treat first-boot auto-registration as a device-creation path, not as a place that should own duplicated registry metadata.
- `api/src/routes/devices/index.js`
  - remove the claim-time sync duplication step in later stories,
  - use a direct device-to-key reference instead of re-creating registry metadata.
- `api/src/plugins/device-auth.js`
  - remains the compatibility path for HTTP auth until the new binding is fully in place.

### 5.4 Data currently duplicated across collections

These fields are the main source of duplicated state today:

- `api_key`
- `label`
- `device_type`
- `notes`
- `owner_user_id` versus `owner_id`
- `bound_device_id`

In the target design, only one entity should own each of these fields.

### 5.5 Practical migration principle

Do not try to delete `device_api_keys` in the first change.

The safe path is:

1. make `api_keys` canonical,
2. add `api_key_id` to devices,
3. mirror or backfill old data into the canonical collection,
4. only then remove the old code paths that write duplicate registry state.

---

## 6. Target State for This Story

The target of this story is not full removal of the old collection yet. The target is to make the new model real and safe to build on.

After this story:

- `api_keys` is the canonical collection name used by the service layer.
- Each key has a stable identifier that can be referenced from `devices`.
- Legacy `device_api_keys` data can still be read and migrated without breaking current users.
- Existing create/revoke/list flows continue to work.
- `api_key_audit_log` records key lifecycle events.

---

## 7. Implementation Requirements

### Data model

- Create or normalize a canonical `api_keys` collection.
- Each record must have a stable key identifier suitable for reference from `devices`.
- `devices` must gain a reference field for that identifier, e.g. `api_key_id`.
- Avoid continuing to treat the raw API key string as the primary relational link between device and key.

### Service layer

- Move API-key operations behind a single service that targets `api_keys`.
- Support compatibility reads from legacy `device_api_keys` during migration.
- Keep the create/revoke logic centralized.
- Preserve the current audit write behavior.

### Runtime behavior

- Bundled provisioning must still work during migration.
- BYOH issuance must still work during migration.
- MQTT first-boot auto-registration must still work during migration.
- Claim flow must still work during migration.

### Backward compatibility

- Existing records in `device_api_keys` must not be lost.
- Existing devices that already store `api_key` must continue to authenticate until the migration completes.
- The new `api_keys` path must be able to represent both bundled and BYOH keys.

---

## 8. Acceptance Criteria

1. The backend has a canonical `api_keys` collection and the service layer reads/writes through it.
2. Existing legacy key records can still be resolved during the migration window.
3. Devices have a stable reference field to the key, such as `api_key_id`, instead of relying only on duplicated raw key storage.
4. Bundled, BYOH, MQTT first-boot, and claim flows still function while the new model is being introduced.
5. Create and revoke operations still write to `api_key_audit_log`.
6. The codebase no longer needs to treat `device_api_keys` as the future canonical model.

---

## 9. Suggested Implementation Plan

### Step 1: Canonical service layer

- Rename or refactor the API-key service to target `api_keys`.
- Add compatibility lookup logic for existing `device_api_keys` documents.
- Keep the existing response shapes stable for callers.

### Step 2: Schema bridging

- Add `api_key_id` to device schema and persistence logic.
- Backfill `api_key_id` for existing device-linked records.
- Keep raw `api_key` in place only as a transitional compatibility field where strictly required.

### Step 3: Migration support

- Add a migration/backfill path that copies or maps legacy registry entries into `api_keys`.
- Ensure the backfill is idempotent.
- Make the migration safe to re-run.

### Step 4: Runtime wiring

- Update bundled provisioning and claim synchronization to use the canonical key record.
- Update MQTT first-boot auto-registration to bind against the canonical key record.
- Keep legacy behavior available until the data migration is complete.

---

## 10. Key Risks

- Duplicate records may appear during the migration window if the backfill is not idempotent.
- Device auth can break if callers are switched to `api_keys` before the migration path is in place.
- Claim and auto-registration flows can diverge if the code continues to treat raw `api_key` strings as the only join key.

Mitigation:

- make the migration incremental,
- keep legacy reads alive until the canonical collection is populated,
- add validation that compares legacy and canonical counts during rollout.

---

## 11. Code Map

- `api/src/services/api-key-service.js` — canonical key service to refactor. Today it still targets `device_api_keys`, handles quota checks, user/admin views, create/revoke, and audit writes.
- `api/src/routes/admin/index.js` — admin key issuance and bundled device provisioning. The `POST /admin/devices` flow still creates a full device doc with `api_key`, `pairing_code`, `device_type`, `key_type`, `label`, and `notes`.
- `api/src/routes/users/index.js` — user-owned BYOH issuance. This is the user-visible path for `GET /me/api-keys`, `POST /me/api-keys`, and revoke.
- `api/src/routes/internal/index.js` — MQTT first-boot auth and auto-registration. This is the key compatibility boundary for devices that start from registry-only credentials.
- `api/src/routes/devices/index.js` — claim flow and registry sync logic. The claim path is currently the place where a claimed device is mirrored back into the registry collection.
- `api/src/plugins/device-auth.js` — HTTP device auth path that still relies on device records. This is a compatibility path and should not become the new canonical join strategy.
- `api/src/plugins/mongodb.js` — collection bootstrap, indexes, and backfill entry point. Today it creates both `devices` and `device_api_keys`.
- `api/src/schemas/device.js` — device and key response schemas. These schemas still expose both device and key metadata, which will need cleanup in later stories.
- `api_key_audit_log` — append-only key lifecycle audit collection. This is useful for support and forensics, not for runtime auth.

### 11.1 Files the dev agent should open first

When implementing this story, start with these files in this order:

1. `api/src/services/api-key-service.js`
2. `api/src/routes/internal/index.js`
3. `api/src/routes/devices/index.js`
4. `api/src/routes/admin/index.js`
5. `api/src/routes/users/index.js`
6. `api/src/plugins/mongodb.js`
7. `api/src/plugins/device-auth.js`

That order matches the runtime flow: issuance, first boot, claim sync, admin provisioning, user issuance, persistence, and compatibility auth.

### 11.2 What to look for in each file

- `api/src/services/api-key-service.js`
  - the `keys()` collection handle,
  - `createKey`, `revokeKey`, `listForUser`, `listAdmin`, and audit logging,
  - response shaping for user and admin views.
- `api/src/routes/internal/index.js`
  - `findOrAutoRegisterDevice`,
  - the `deviceApiKeys` lookup,
  - the insert into `devices` on first MQTT auth,
  - the back-reference update to `bound_device_id`.
- `api/src/routes/devices/index.js`
  - `syncClaimedDeviceApiKey`,
  - the claim success path,
  - the idempotent claim retry path,
  - how `bound_device_id` is currently synchronized.
- `api/src/routes/admin/index.js`
  - `/devices` provisioning logic,
  - `/api-keys` issuance logic,
  - how bundled provisioning differs from registry issuance.
- `api/src/routes/users/index.js`
  - how quota enforcement is applied,
  - how user-owned keys are returned without exposing more than one plaintext response.
- `api/src/plugins/mongodb.js`
  - collection creation for `devices`, `device_api_keys`, and `api_key_audit_log`,
  - the unique index strategy that must be preserved or migrated safely.
- `api/src/plugins/device-auth.js`
  - the direct lookup by `devices.api_key`,
  - MAC binding on first auth,
  - last-seen updates.

---

## 12. Verification

Minimum checks after implementation:

- Create a new key through the admin and user paths.
- Confirm the canonical service stores the record in `api_keys`.
- Confirm a device can reference the key through `api_key_id`.
- Confirm legacy records can still be resolved during the transition.
- Confirm revoke still blocks auth and writes an audit entry.
- Confirm claim and MQTT first-boot flows still work with existing data.

Recommended validation order:

1. service-level unit or integration checks,
2. migration backfill dry-run,
3. targeted auth flow integration test,
4. device claim / auto-registration sanity check.

---

## 13. Definition of Done

This story is done when the backend has a canonical `api_keys` model ready for the rest of the migration, existing data still works, and the next refactor step can safely remove the old duplication without breaking auth or onboarding.

---

## 14. Implementation Status (2026-05-13)

### Done in this story

- Canonical key service now uses `api_keys` as the runtime source of truth.
- Device provisioning stores both `devices.api_key_id` and compatibility `devices.api_key`.
- MQTT first-boot auto-registration binds devices to canonical keys and stores `api_key_id`.
- Claim flow sync prefers `api_key_id` and backfills missing device references.
- Device auth validates canonical key status first and blocks revoked keys reliably.
- Mongo bootstrap creates `api_keys` indexes and backfills `devices.api_key_id` where possible.
- `api_key_audit_log` remains active for create/revoke lifecycle tracking.

### Explicitly removed / no longer used

- Runtime usage of `device_api_keys` collection.
- Legacy cleanup script wiring from `api/package.json`.
- Cutover runbook tied to manual `device_api_keys` drop.

### Remaining follow-up (next story)

- Remove compatibility `devices.api_key` as the primary join dependency and complete move to `api_key_id`-first semantics across all runtime paths.
- Add focused integration tests for strict `api_key_id`-driven paths (including legacy fallback boundaries).
- Document final post-compatibility data contract for device/key relations.
