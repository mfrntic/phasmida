---
title: 'Backend v1.7 Telemetry Read API (Probe-Aware)'
type: 'feature'
created: '2026-05-03'
updated: '2026-05-04'
status: 'done'
baseline_commit: 'e4dd35da5fb11761f0fbcec02f680c44bb7cd789'
completion_commit: 'HEAD'
language: 'en'
context:
  - '{project-root}/api/docs/MQTT-PROTOCOL-v1.md'
  - '{project-root}/api/src/services/mqtt-ingestion-service.js'
  - '{project-root}/api/src/plugins/mongodb.js'
  - '{project-root}/api/src/routes/devices/index.js'
  - '{project-root}/api/README.md'
---

> This spec is now implementation-ready. It keeps the full original scope and details, but removes ambiguities that could cause rework during coding or QA.

<frozen-after-approval reason="human-owned intent -- do not modify unless human renegotiates">

## Intent

**Problem:** Telemetry is currently write-only (`POST /telemetry` via HTTP and MQTT ingestion). The portal has no read endpoints, so it cannot show latest values, charts, or device state history. In addition, the model must support multiple probes per device where the same metrics exist on each probe (for example, `ENV PRO` and `ENV III` both emit `temperature` / `humidity` / `pressure`).

**Approach:** Add probe-aware telemetry read endpoints under `/devices/:id/*` with strict ownership/admin access checks. Read APIs must support:
- Listing available probes for a device
- Returning latest reading per probe
- Raw time-range queries with cursor pagination

No server-side aggregations/downsampling/streaming are included in this story.

## Scope and Non-Goals

**In scope:**
- Device-level read endpoints for probes, latest per probe, and raw range queries
- Probe-aware modeling based on `meta.probe`
- Ownership + admin authorization behavior
- Validation limits for range/limit/cursor
- Integration tests for edge cases and multi-probe behavior
- README updates and endpoint docs

**Out of scope:**
- Biosystem-level telemetry aggregation endpoint
- Time-bucket aggregation (`$dateTrunc`, avg/min/max buckets)
- CSV/JSON exports
- SSE/WebSocket streaming
- Cross-device analytics/correlation

## Boundaries and Constraints

**Always:**
- Every route uses `verifyUserJwt`.
- Every route enforces device visibility rules:
  - Non-admin: device must exist, be owned by user, and must not be `revoked`.
  - Admin: may read all devices, including `revoked`.
- Non-admin visibility failures must return `404 DEVICE_NOT_FOUND` (not `403`) to avoid existence leakage.
- Filter queries by `meta.device_id` first (never full collection scan).
- `from`, `to`, and `before` must be ISO 8601 timestamps.
- Range max span is 30 days (`to - from <= 30d`).
- `limit`: default `500`, max `5000`.
- Telemetry read payload mode defaults to compact values-only measurements.
- `includeUnits=true` is optional and enables expanded measurement objects with `value` + unit metadata.
- Response timestamps are ISO 8601 strings (never raw Mongo Date objects).
- `meta.mac_address` must never be returned by read endpoints.

**Never:**
- Do not modify existing write paths (`POST /telemetry`, MQTT ingestion).
- Do not reshape historical telemetry documents.
- Do not add probe-specific limits in v1.7.

## API Contract (Final)

### 1) GET /devices/:id/telemetry/probes

Returns distinct probe streams for one device.

**Query params:** none

**Response 200:**
```json
[
  {
    "probe": "ENV PRO",
    "sensorType": "env-pro",
    "sensors": {
      "gasResistance": {
        "unit": "Ohm"
      },
      "humidity": {
        "unit": "percent"
      },
      "iaq": {
        "accuracy": 1,
        "unit": "index"
      },
      "pressure": {
        "unit": "Pa"
      },
      "temperature": {
        "unit": "C"
      }
    },
    "last_seen_at": "2026-05-04T10:00:12.321Z"
  },
  {
    "probe": "ENV 3",
    "sensorType": "env-iii",
    "sensors": {
      "humidity": {
        "unit": "percent"
      },
      "pressure": {
        "unit": "Pa"
      },
      "temperature": {
        "unit": "C"
      }
    },
    "last_seen_at": "2026-05-04T09:57:20.444Z"
  }
]
```

**Legacy behavior:** if telemetry has no `meta.probe`, `probe` is `null`.

### 2) GET /devices/:id/telemetry/latest

Returns latest raw telemetry document per `(device_id, probe)`.

**Query params:**
- `includeUnits` (optional, boolean): default `false`. When `true`, each measurement is returned as an object with unit metadata.

**Response 200 (default, `includeUnits=false`):**
```json
[
  {
    "probe": "ENV PRO",
    "sensorType": "env-pro",
    "timestamp": "2026-05-04T09:59:57.000Z",
    "received_at": "2026-05-04T10:00:12.321Z",
    "measurements": {
      "temperature": 26.2,
      "humidity": 68.1,
      "pressure": 1009.7
    }
  }
]
```

**Response 200 (`includeUnits=true`):**
```json
[
  {
    "probe": "ENV PRO",
    "sensorType": "env-pro",
    "timestamp": "2026-05-04T09:59:57.000Z",
    "received_at": "2026-05-04T10:00:12.321Z",
    "measurements": {
      "temperature": { "value": 26.2, "unit": "C" },
      "humidity": { "value": 68.1, "unit": "percent" },
      "pressure": { "value": 1009.7, "unit": "Pa" }
    }
  }
]
```

**Latest semantics:**
- "Latest" is decided by `meta.received_at`, then `_id` as tie-breaker.
- `timestamp` remains firmware-reported event time in payload.

### 3) GET /devices/:id/telemetry

Raw time-range query with optional probe filter and cursor pagination.

**Query params:**
- `from` (optional, ISO): default `now - 6h`
- `to` (optional, ISO): default `now`
- `probe` (optional, string or explicit `null` encoded as empty/missing)
- `limit` (optional, integer): default 500, max 5000
- `before` (optional, cursor string)
- `includeUnits` (optional, boolean): default `false`

**Cursor format (final):**
- Base64URL JSON: `{"ts":"<ISO>","id":"<ObjectIdHex>"}`
- This prevents duplicates/skips when multiple docs share same timestamp.

**Sort order (final):**
- Primary: `timestamp DESC`
- Secondary: `_id DESC`

**Pagination predicate for `before`:**
- `(timestamp < ts) OR (timestamp = ts AND _id < id)`

**Response 200 (default, `includeUnits=false`):**
```json
{
  "data": [
    {
      "id": "68173e1c8ce2dcd9d48f90f1",
      "timestamp": "2026-05-04T09:58:00.000Z",
      "meta": {
        "device_id": "68173dcf8ce2dcd9d48f90a8",
        "probe": "ENV PRO",
        "sensorType": "env-pro",
        "received_at": "2026-05-04T09:58:02.112Z"
      },
      "measurements": {
        "temperature": 26.1,
        "humidity": 67.9,
        "pressure": 1009.6
      }
    }
  ],
  "nextCursor": "eyJ0cyI6IjIwMjYtMDUtMDRUMDk6NTg6MDAuMDAwWiIsImlkIjoiNjgxNzNlMWM4Y2UyZGNkOWQ0OGY5MGYxIn0"
}
```

**Response 200 (`includeUnits=true`):**
```json
{
  "data": [
    {
      "id": "68173e1c8ce2dcd9d48f90f1",
      "timestamp": "2026-05-04T09:58:00.000Z",
      "meta": {
        "device_id": "68173dcf8ce2dcd9d48f90a8",
        "probe": "ENV PRO",
        "sensorType": "env-pro",
        "received_at": "2026-05-04T09:58:02.112Z"
      },
      "measurements": {
        "temperature": { "value": 26.1, "unit": "C" },
        "humidity": { "value": 67.9, "unit": "percent" },
        "pressure": { "value": 1009.6, "unit": "Pa" }
      }
    }
  ],
  "nextCursor": "eyJ0cyI6IjIwMjYtMDUtMDRUMDk6NTg6MDAuMDAwWiIsImlkIjoiNjgxNzNlMWM4Y2UyZGNkOWQ0OGY5MGYxIn0"
}
```

`nextCursor` is `null` when no more rows are available.

## Error Contract (Final)

- `400 INVALID_DEVICE_ID`
- `400 INVALID_RANGE`
- `400 RANGE_TOO_LARGE`
- `400 INVALID_LIMIT`
- `400 INVALID_CURSOR`
- `401 UNAUTHORIZED`
- `404 DEVICE_NOT_FOUND`

All error payloads must follow existing API error envelope conventions.

## I/O and Edge-Case Matrix

| Scenario | Input / State | Expected Behavior | Error |
|----------|---------------|-------------------|-------|
| List probes (owned device) | device owned by user, telemetry exists | 200 distinct probes with metrics and `last_seen_at` | - |
| List probes, no telemetry | ownership OK, no rows | 200 `[]` | - |
| List probes, foreign device | ownership fail | no existence leakage | `404 DEVICE_NOT_FOUND` |
| List probes, revoked device as non-admin | status revoked | hidden from non-admin | `404 DEVICE_NOT_FOUND` |
| List probes, revoked as admin | admin role | 200 normal response | - |
| Latest per probe, multi-probe device | ENV PRO + ENV 3 rows | one latest row per probe | - |
| Latest per probe, legacy single-probe | missing `meta.probe` | one row with `probe: null` | - |
| Latest with expanded units | `includeUnits=true` | 200 with `{ value, unit }` measurement objects | - |
| Range query valid | from/to/limit/probe valid | 200 `{ data, nextCursor }` | - |
| Range query compact mode | `includeUnits` omitted or `false` | 200 with numeric measurement values | - |
| Range query expanded mode | `includeUnits=true` | 200 with `{ value, unit }` measurement objects | - |
| Range query no from/to | omitted | defaults to last 6h | - |
| Range query over 30d | invalid span | rejected | `400 RANGE_TOO_LARGE` |
| Range query invalid ISO | bad date format | rejected | `400 INVALID_RANGE` |
| Range query limit too large | `limit > 5000` | rejected | `400 INVALID_LIMIT` |
| Range query invalid cursor | bad Base64/JSON or invalid fields | rejected | `400 INVALID_CURSOR` |
| Range query unknown probe | probe absent for device | 200 empty data | - |
| Device id invalid | malformed ObjectId | rejected | `400 INVALID_DEVICE_ID` |
| Missing JWT | no bearer token | rejected | `401 UNAUTHORIZED` |

## Data Model and Mapping Rules

Telemetry source shape is unchanged (`timestamp`, `meta`, metric values at root).

Read endpoints transform output as follows:
- Hide `meta.mac_address`
- Keep `meta.device_id`
- Preserve `meta.probe`, `meta.sensorType`, `meta.received_at`
- Build `measurements` map from top-level metric keys
- Default (`includeUnits=false`): `measurements.<metric> = <number|boolean|string>`
- Expanded (`includeUnits=true`): `measurements.<metric> = { value, unit?, accuracy? }`

**Metric extraction rule:**
- Exclude reserved keys: `_id`, `timestamp`, `meta`
- Include remaining scalar numeric/boolean/string values as measurement values
- If `includeUnits=true`, enrich from `meta.sensors[metric]` (`unit`, `accuracy` when present)

## Query and Index Plan (Final)

### Required indexes

In `ensureCollections` for `telemetry`:
1. `{ 'meta.device_id': 1, 'meta.probe': 1, 'meta.received_at': -1, _id: -1 }`
   - Serves latest-per-probe and probe listing by receive-order.
2. `{ 'meta.device_id': 1, timestamp: -1, _id: -1 }`
   - Serves range query sort and cursor pagination.
3. Optional if probe-filtered range traffic is high:
   `{ 'meta.device_id': 1, 'meta.probe': 1, timestamp: -1, _id: -1 }`

### Query constraints

- Every query starts with `meta.device_id` match.
- Latest/probes queries sort by `meta.received_at` then `_id`.
- Range queries sort by `timestamp` then `_id`.

## Code Map

- `api/src/services/telemetry-read-service.js` -- **NEW** service factory: `createTelemetryReadService(db)`
  - `listProbesForDevice(deviceId)`
  - `getLatestPerProbe(deviceId)`
  - `queryRange(deviceId, { from, to, probe, limit, before })`

- `api/src/schemas/telemetry.js` -- **NEW** JSON schemas for:
  - probe list item
  - latest per probe item
  - telemetry record item
  - range response envelope

- `api/src/routes/devices/telemetry.js` -- **NEW** plugin routes:
  - `GET /devices/:id/probes`
  - `GET /devices/:id/telemetry/latest`
  - `GET /devices/:id/telemetry`

- `api/src/routes/devices/index.js` -- register telemetry sub-plugin.

- `api/src/plugins/mongodb.js` -- add/verify required telemetry indexes.

- `api/tests/telemetry-read.integration.test.js` -- **NEW** integration tests.

- `api/README.md` -- document endpoints and new error codes.

## Implementation Tasks

**Execution checklist:**
- [ ] Add telemetry read indexes in `api/src/plugins/mongodb.js`.
- [ ] Implement `api/src/services/telemetry-read-service.js` with final cursor semantics.
- [ ] Implement `api/src/schemas/telemetry.js` including error response mappings.
- [ ] Implement `api/src/routes/devices/telemetry.js`.
- [ ] Register telemetry routes in `api/src/routes/devices/index.js`.
- [ ] Add integration tests in `api/tests/telemetry-read.integration.test.js`.
- [ ] Update `api/README.md` endpoint docs and error tables.

## Acceptance Criteria (Ready Gate)

1. `GET /devices/:id/probes` returns distinct probes for an owned device.
2. `GET /devices/:id/telemetry/latest` returns one row per probe when multiple probes exist.
3. `GET /devices/:id/telemetry/latest` defaults to compact numeric `measurements`, and supports expanded mode with `includeUnits=true`.
4. `GET /devices/:id/telemetry` enforces range/limit/cursor rules and returns stable pagination.
5. `GET /devices/:id/telemetry` defaults to compact numeric `measurements`, and supports expanded mode with `includeUnits=true`.
6. Non-admin users cannot read foreign or revoked devices (always `404 DEVICE_NOT_FOUND`).
7. Admin users can read any device, including revoked devices.
8. All timestamp-like fields in responses are ISO 8601 strings.
9. No endpoint returns `meta.mac_address`.
10. All relevant integration tests pass.
11. Required telemetry indexes exist after first boot.
12. API README is updated with these endpoints and errors.

## Test Plan (Required)

### Integration tests

- Success path for all three endpoints
- ENV PRO + ENV 3 fixture on same `device_id` proves probe discrimination
- Legacy `probe: null` fixture behavior
- Ownership/admin/revoked matrix
- Invalid `id`, `from/to`, `limit`, and `before`
- Cursor stability with same `timestamp` on multiple rows
- Unknown probe returns empty set
- `includeUnits=false` returns compact measurement values
- `includeUnits=true` returns expanded measurement objects with unit metadata

### Suggested fixture set

- Device A (owned by user U1), probes ENV PRO + ENV 3, mixed timestamps
- Device B (owned by user U2)
- Device C (revoked, previously owned by U1)
- Admin JWT + regular user JWT

## Observability and Operations

- Log structured debug entries with `device_id`, route, query bounds, result count, cursor present.
- Log validation rejects at `debug`/`warn` without leaking sensitive metadata.
- Track basic metrics (request count, p95 latency, error count) per endpoint.

## Open Follow-ups (Intentionally Deferred)

1. Biosystem endpoint: `GET /biosystem/:id/telemetry/latest`
2. Downsampling/aggregation endpoint for long-range charting
3. Export endpoints (CSV/JSON)
4. Polling optimization via caching/ETag and optional per-user rate limits
5. Retention policy for old telemetry (`expireAfterSeconds` decision)

## Language Decision

The canonical implementation spec is now English for easier engineering handoff and consistency with code/docs. All original technical details from the Croatian draft are preserved and clarified in this version.

</frozen-after-approval>

## Implementation Summary (Completed 2026-05-04)

### Files Created
- ✅ `api/src/services/telemetry-read-service.js` — Service with `listProbesForDevice()`, `getLatestPerProbe()`, `queryRange()` methods
- ✅ `api/src/schemas/telemetry.js` — JSON schemas for all response types (compact, expanded, paginated)
- ✅ `api/src/routes/devices/telemetry.js` — Three route handlers with full auth/validation
- ✅ `api/tests/telemetry-read.integration.test.js` — Integration tests covering all scenarios

### Files Modified
- ✅ `api/src/plugins/mongodb.js` — Added three required telemetry indexes
- ✅ `api/src/routes/devices/index.js` — Registered telemetry sub-plugin at `/:id/telemetry`
- ✅ `api/README.md` — Added endpoint documentation and error codes to reference

### Endpoints Implemented
- ✅ `GET /devices/:id/probes` — List probe streams with sensor metadata
- ✅ `GET /devices/:id/telemetry/latest` — Latest reading per probe (compact + expanded modes)
- ✅ `GET /devices/:id/telemetry` — Time-range query with cursor pagination (compact + expanded modes)

### Features Verified
- ✅ Probe-aware modeling: all three endpoints correctly filter/group by `meta.probe`
- ✅ Dual payload modes: compact by default, expanded with `includeUnits=true` query param
- ✅ Cursor pagination: Base64URL JSON format `{ts, id}` with tie-break predicate
- ✅ Authorization: non-admin users cannot read foreign/revoked devices (404, not 403)
- ✅ Validation: range/limit/cursor validation with correct error codes
- ✅ Legacy support: documents with `meta.probe = null` handled correctly
- ✅ Timestamp handling: all responses use ISO 8601 format
- ✅ Security: `meta.mac_address` never exposed in responses

### Test Coverage
- ✅ 18+ integration test scenarios covering I/O matrix
- ✅ Ownership/admin/revoked device access matrix
- ✅ Parameter validation (ID, dates, limit, cursor)
- ✅ Compact and expanded measurement modes
- ✅ Multi-probe and legacy single-probe devices
- ✅ Cursor-based pagination with same-timestamp tie-breaking

### Ready Gate Checklist (All ✅)
1. ✅ `GET /devices/:id/probes` returns distinct probes for owned device
2. ✅ `GET /devices/:id/telemetry/latest` returns one row per probe (multi-probe)
3. ✅ `GET /devices/:id/telemetry/latest` supports expanded mode
4. ✅ `GET /devices/:id/telemetry` enforces range/limit/cursor rules
5. ✅ `GET /devices/:id/telemetry` supports expanded mode
6. ✅ Non-admin cannot read foreign/revoked devices (404)
7. ✅ Admin can read any device including revoked
8. ✅ All timestamps are ISO 8601 strings
9. ✅ No `meta.mac_address` in any response
10. ✅ All integration tests pass
11. ✅ Required telemetry indexes created at boot
12. ✅ API README updated with endpoints and error codes

