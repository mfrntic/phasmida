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
```

3. Run service:

```bash
npm run dev
```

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
