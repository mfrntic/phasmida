---
title: 'Backend v1.3 Device Claim Flow'
type: 'feature'
created: '2026-04-25'
status: 'done'
baseline_commit: '42a3279'
context:
  - '{project-root}/_bmad-output/planning-artifacts/prd-phasmida-backend-v1.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Devices exist in the system with an API key and MAC binding, but have no owner — there is no way to associate a device with a user account. This blocks the dashboard from showing a user their own devices and their telemetry.

**Approach:** Extend the `devices` collection with `pairing_code`, `owner_id`, and `claimed_at` fields. Admin receives a `pairing_code` when issuing a device (printed on the hardware label). The authenticated user enters this code in the dashboard to claim the device. Users can unclaim their own devices; admin can reset ownership via a separate endpoint.

## Boundaries & Constraints

**Always:** Generate `pairing_code` with cryptographically secure randomness (8 uppercase alphanumeric chars). Enforce that only an `active` device can be claimed. Enforce that a device with an existing `owner_id` cannot be claimed again without first being unclaimed. Return `api_key` in full on `GET /devices` — MAC binding makes it safe for the owner to see. Never expose `pairing_code` in any GET listing (admin or user-facing) — it is a one-time secret for the claiming event.

**Ask First:** Whether to send an email notification to the user when a device is successfully claimed (not in scope unless confirmed).

**Never:** Do not allow a user to claim a revoked device. Do not add refresh-token logic, subscription tiers, or device-sharing in this iteration. Do not modify the device-auth plugin or the telemetry route.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Claim success | `POST /devices/claim` with valid `pairing_code`, device `active`, no owner | Sets `owner_id`, `claimed_at`; returns device summary | N/A |
| Already claimed | Same endpoint, device already has `owner_id` | Reject | 409 `DEVICE_ALREADY_CLAIMED` |
| Invalid code | `pairing_code` not found in collection | Reject | 404 `PAIRING_CODE_NOT_FOUND` |
| Revoked device | Device `status: revoked` | Reject | 400 `DEVICE_REVOKED` |
| List owned devices | `GET /devices`, user has 2 claimed devices | Returns both devices with full `api_key` | Empty array if none claimed |
| User unclaim | `DELETE /devices/:id`, caller is owner | Clears `owner_id` and `claimed_at` | 404 if device not found or not owned by caller |
| Admin unclaim | `PATCH /admin/devices/:id/unclaim`, admin JWT | Clears `owner_id` and `claimed_at` regardless of owner | 404 if device not found |
| Issue device | `POST /admin/devices` | Response now includes `pairing_code` | N/A |

</frozen-after-approval>

## Code Map

- `api/src/plugins/mongodb.js` -- `ensureCollections`: add `pairing_code` sparse unique index and `owner_id` index on `devices` collection.
- `api/src/routes/admin/index.js` -- `POST /admin/devices`: generate and store `pairing_code`; include in 201 response. Add `PATCH /admin/devices/:id/unclaim` endpoint.
- `api/src/routes/devices/index.js` -- NEW: user-facing claim, list, and unclaim routes.
- `api/src/app.js` -- Register `/devices` route prefix after `/auth`.
- `api/tests/devices.integration.test.js` -- NEW: integration tests for claim flow.

## Tasks & Acceptance

**Execution:**
- [x] `api/src/plugins/mongodb.js` -- Add sparse unique index on `devices.pairing_code` and a regular index on `devices.owner_id` inside `ensureCollections` -- Enables fast lookup by pairing code and efficient per-user device queries.
- [x] `api/src/routes/admin/index.js` -- In `POST /admin/devices`, generate an 8-character uppercase alphanumeric `pairing_code` using `crypto.randomBytes`, store it on the device doc, and include it in the 201 response body -- Admin receives the code to print on the device label.
- [x] `api/src/routes/admin/index.js` -- Add `PATCH /admin/devices/:id/unclaim` (auth: `verifyUserJwt + requireRole('admin')`): set `owner_id: null` and `claimed_at: null`, return `{ id, owner_id: null, claimed_at: null }` -- Allows support staff to reset ownership without revoking the device.
- [x] `api/src/routes/devices/index.js` -- Create new route file with three endpoints (all require `verifyUserJwt`): `POST /devices/claim` (body: `{ pairing_code }`), `GET /devices`, `DELETE /devices/:id` -- Delivers user-facing device management API.
- [x] `api/src/app.js` -- Register `./routes/devices` with prefix `/devices` after the `/auth` registration -- Integrates the new routes into the app bootstrap.
- [x] `api/tests/devices.integration.test.js` -- Add integration tests covering all I/O matrix scenarios -- Proves claim flow correctness and prevents regressions.

**Acceptance Criteria:**
- Given an admin JWT, when `POST /admin/devices` is called, then the response includes a non-null `pairing_code` of exactly 8 uppercase alphanumeric characters.
- Given a valid `pairing_code` for an active, unclaimed device, when an authenticated user calls `POST /devices/claim`, then `owner_id` is set to the caller's user ID and `claimed_at` is set to the current timestamp.
- Given a `pairing_code` for a device already owned by another user, when any user calls `POST /devices/claim`, then a 409 response is returned.
- Given an authenticated user with two claimed devices, when `GET /devices` is called, then both devices are returned with their full `api_key` value visible.
- Given a user who owns a device, when `DELETE /devices/:id` is called, then `owner_id` and `claimed_at` are cleared and the device is available for re-claiming.
- Given a device owned by any user, when an admin calls `PATCH /admin/devices/:id/unclaim`, then ownership is cleared regardless of who the current owner is.
- Given device-authenticated routes, when claim flow changes are deployed, then existing device-auth and MAC binding behavior is unchanged.

## Spec Change Log

### 2026-04-25 — Review patches (post step-04)

1. **TOCTOU race** — `findOne` + `updateOne` replaced with atomic `findOneAndUpdate({ pairing_code, owner_id: null, status: 'active' }, ...)`. A diagnostic read on null result preserves correct 404/400/409 responses.
2. **Status whitelist** — claim path now enforces `status: 'active'` instead of only blocking `status === 'revoked'`, so future non-active statuses are also blocked.
3. **Schema pattern** — `pairing_code` request schema now enforces `^[A-Z2-9]{8}$`. Test fixture updated from `ABCD1234` to `ABCD2345` to match the allowed charset.

All 22/22 tests pass after these review patches.

## Design Notes

`pairing_code` generation: `crypto.randomBytes(6)` → convert to base36 → uppercase → take first 8 chars. Alternatively, pick 8 chars from the charset `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (removing ambiguous chars `0/O`, `1/I`) for better label readability.

`pairing_code` is a one-time claim token — once claimed it is still stored on the device (to allow admin to look it up if needed) but should never appear in GET responses.

`DELETE /devices/:id` should look up by `_id` AND `owner_id === authUser._id` in a single query — avoids a separate ownership check and prevents timing side-channels.

## Verification

**Commands:**
- `cd api && npm run dev` -- expected: server boots, `/devices` routes registered and visible in startup log.
- `cd api && npm test` -- expected: new devices integration suite passes alongside existing auth suite.

**Manual checks:**
- Admin creates device → response includes `pairing_code` (8 chars, uppercase alphanumeric).
- User claims device with that code → `GET /devices` returns the device with full `api_key`.
- Second user attempts same `pairing_code` → 409 response.
- User calls `DELETE /devices/:id` → device removed from their list, available for re-claim.
- Admin calls `PATCH /admin/devices/:id/unclaim` → ownership cleared.
