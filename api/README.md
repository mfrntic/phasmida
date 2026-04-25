# Phasmida API

Backend service for device authentication and telemetry ingestion.

## Current Scope

This API currently supports:
- Device registry and key management via admin endpoints
- Device authentication via Bearer API key
- Telemetry ingestion to MongoDB time-series collection

Out of scope for now:
- User auth and roles
- Device claim flow
- MQTT transport

## Tech Stack

- Node.js + Fastify
- MongoDB Atlas

## Start

1. Install dependencies:

```bash
npm install
```

2. Configure environment variables in `.env`:

```env
PORT=3000
NODE_ENV=development
MONGO_URI=<your-mongo-uri>
MONGO_DB=phasmida
SERVICE_NAME=phasmida-api
VERSION=0.1.0
JWT_SECRET=<at-least-16-chars>
JWT_EXPIRES_IN=1h

EMAIL_VERIFICATION_TOKEN_TTL_MINUTES=60
AUTH_EXPOSE_VERIFICATION_TOKEN=false

AUTH_LOGIN_RATE_LIMIT_MAX=10
AUTH_LOGIN_RATE_LIMIT_WINDOW_MS=60000
AUTH_VERIFY_EMAIL_RATE_LIMIT_MAX=30
AUTH_VERIFY_EMAIL_RATE_LIMIT_WINDOW_MS=60000

SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
EMAIL_FROM=

APP_BASE_URL=http://localhost:3000
```

3. Run service:

```bash
npm run dev
```

4. Open Swagger UI:

```text
http://localhost:3000/swagger
```

OpenAPI JSON is also exposed at `/swagger/json`.

Root path `/` redirects to `/swagger`.

## User Auth And Email Verification Config

The API supports user registration, login, JWT authorization, and email verification.

Required for auth:
- `JWT_SECRET`: secret used to sign access tokens.

Auth behavior settings:
- `JWT_EXPIRES_IN`: JWT lifetime (for example `1h`).
- `EMAIL_VERIFICATION_TOKEN_TTL_MINUTES`: verification token lifetime in minutes.
- `AUTH_EXPOSE_VERIFICATION_TOKEN`: when `true` and not in production, register response includes verification token for local/testing flows.

Rate limiting for auth endpoints:
- `AUTH_LOGIN_RATE_LIMIT_MAX`
- `AUTH_LOGIN_RATE_LIMIT_WINDOW_MS`
- `AUTH_VERIFY_EMAIL_RATE_LIMIT_MAX`
- `AUTH_VERIFY_EMAIL_RATE_LIMIT_WINDOW_MS`

Email delivery settings (all required to actually send mail):
- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_SECURE`
- `SMTP_USER`
- `SMTP_PASS`
- `EMAIL_FROM`

Verification link base URL:
- `APP_BASE_URL` (for example `http://localhost:3000`)

## Collections

### devices (regular collection)
Stores device keys and device lifecycle fields.

Important fields:
- api_key (unique)
- status (`active` or `revoked`)
- device_type
- key_type (`bundled` or `purchased`)
- mac_address, bound_at
- created_at, last_seen_at

### telemetry (time-series collection)
Created with:
- timeField: `timestamp`
- metaField: `meta`
- granularity: `seconds`

## Admin Endpoints

Base path: `/admin`

### POST /admin/devices
Issue new API key.

Request body:

```json
{
  "device_type": "GAD-CLIMATE-01",
  "key_type": "bundled"
}
```

Rules:
- `device_type`: required string
- `key_type`: required, one of `bundled` or `purchased`

### GET /admin/devices
List all devices.

### PATCH /admin/devices/:id/revoke
Revoke key.

### PATCH /admin/devices/:id/unbind
Clear MAC binding.

## Device Auth Model

Protected device routes use:

```http
Authorization: Bearer <api_key>
Content-Type: application/json
```

Auth behavior:
- 401: missing/invalid header or unknown key
- 403: revoked key or MAC mismatch

On first valid request, if device has no stored MAC, incoming `macaddress` is bound to key.

## Telemetry Endpoint

### POST /telemetry
Protected by device auth plugin.

### Universal Payload Standard (v1)

Request body schema:

```json
{
  "apiVersion": 1,
  "macaddress": "AA:BB:CC:DD:EE:FF",
  "sensorType": "dht22",
  "timestampMs": 1234567,
  "measurements": [
    { "metric": "temperature", "value": 23.4, "unit": "C" },
    { "metric": "humidity", "value": 51.2, "unit": "percent" }
  ]
}
```

Field meaning:
- `apiVersion`: payload schema version
- `macaddress`: device MAC reported by firmware
- `sensorType`: sensor or board profile identifier
- `timestampMs`: device-side timestamp in milliseconds
- `measurements`: list of readings; each item has `metric`, `value`, `unit`

Validation rules:
- `measurements` must contain at least one item
- duplicate `metric` values in one request are rejected

### Storage Shape in `telemetry`

Inserted document example:

```json
{
  "timestamp": "<server-time>",
  "meta": {
    "device_id": "<ObjectId>",
    "device_type": "GAD-CLIMATE-01",
    "api_version": 1,
    "sensor_type": "dht22",
    "macaddress": "AA:BB:CC:DD:EE:FF",
    "device_timestamp_ms": 1234567,
    "measurement_units": {
      "temperature": "C",
      "humidity": "percent"
    }
  },
  "temperature": 23.4,
  "humidity": 51.2
}
```

Notes:
- Device identity is from authenticated request context, not user-provided IDs.
- Metrics are flattened to top-level numeric fields for easier querying.
- Units are preserved in `meta.measurement_units`.

## Example Requests

Create device key:

```powershell
Invoke-RestMethod -Uri "http://localhost:3000/admin/devices" -Method POST -ContentType "application/json" -Body '{"device_type":"GAD-CLIMATE-01","key_type":"bundled"}'
```

Send telemetry:

```powershell
Invoke-RestMethod -Uri "http://localhost:3000/telemetry" -Method POST -Headers @{ Authorization = "Bearer <api_key>" } -ContentType "application/json" -Body '{"apiVersion":1,"macaddress":"AA:BB:CC:DD:EE:FF","sensorType":"dht22","timestampMs":1234567,"measurements":[{"metric":"temperature","value":23.4,"unit":"C"},{"metric":"humidity","value":51.2,"unit":"percent"}]}'
```

## Notes for Migration

If `telemetry` collection was previously created as a regular collection, MongoDB cannot convert it in place. Drop and recreate it as time-series.
