---
title: "Phasmida Backend — Technical PRD v1"
version: "1.0"
date: "2026-04-24"
status: "draft"
author: "Marko"
relates-to: "prd-phasmida-exotics-v1.md §4 (Phasmida Smart Cloud)"
---

# Phasmida Backend — Technical PRD v1

## 1. Purpose & Scope

This document defines the technical requirements for the Phasmida Cloud backend API — specifically the **Device Identity & Security model** for v1.

The backend enables Phasmida IoT devices (M5Stack-based gadgets) to securely communicate with the cloud. It is the foundation that all future Smart Cloud features — dashboards, telemetry, user accounts, alerts — are built on top of.

**This PRD covers:**
- Device API key issuance and management
- MAC address binding (anti-cloning protection)
- Admin API for device lifecycle management
- Device authentication protocol

**This PRD does not cover** (out of scope, future iterations):
- User registration, login, JWT sessions, roles
- Telemetry data ingestion and storage
- MQTT broker integration
- Device-to-user pairing (claim flow)
- OTA firmware updates

**Relates to:** [prd-phasmida-exotics-v1.md §4](prd-phasmida-exotics-v1.md) — Smart Cloud product vision and device pairing requirements.

---

## 2. Current State

The backend is a Fastify (Node.js) application connected to MongoDB Atlas. It has two functional test routes (`GET /test`, `POST /test`) that accept and store arbitrary JSON payloads into a time-series collection. The device firmware already transmits `macaddress`, `firmware_version`, and `ssid` alongside sensor readings.

**Stack:**
- Runtime: Node.js (Fastify framework)
- Database: MongoDB (time-series for telemetry; regular collections for device registry)
- Hosting: self-hosted, EU infrastructure
- Firmware platform: M5Stack CoreS3 SE (ESP32-S3), flashed manually via PlatformIO

---

## 3. Device Identity & Security Model

### 3.1 Concept

Every device that communicates with Phasmida Cloud is identified by a **unique API key** issued by the Cloud. The API key is the sole credential — there is no separate device ID in the auth layer. The key is flashed into the device firmware manually at setup time and sent with every request as a Bearer token.

This model achieves:
- **Cloud control**: only keys we issue can send data
- **Simple firmware**: a single secret string, standard HTTP header
- **Open platform path**: third parties can purchase a key to connect their own compatible hardware to Phasmida Cloud (future monetisation)

### 3.2 Key Types

| `key_type` | Description |
|---|---|
| `bundled` | Issued for a Phasmida-manufactured device (included in hardware price) |
| `purchased` | Issued to a third-party who wants to connect their own ESP32-based hardware to Phasmida Cloud |

### 3.3 Device Lifecycle

```
[issued] ──► active ──► revoked
                │
                └──► (admin unbinds MAC) ──► active (re-bindable)
```

| Status | Meaning |
|---|---|
| `active` | Key is valid; device can send data |
| `revoked` | Key is permanently disabled; all requests rejected with 403 |

Admin can revoke a key (permanent) or unbind the MAC address (allows re-binding, e.g. after hardware replacement).

### 3.4 MAC Address Binding

A single API key must represent exactly one physical device. To prevent the same key being flashed to two devices, **MAC address binding** is enforced on first use:

1. When a request arrives with a key whose `mac_address` is `null` → the MAC from the request body is stored and bound (`bound_at` timestamp set). Request is accepted.
2. Subsequent requests: MAC in request body must match the stored `mac_address`. If they match → accepted. If they differ → rejected with `403 Device conflict`.
3. Admin can call `PATCH /admin/devices/:id/unbind` to clear the binding (e.g. after a hardware replacement where the MAC changes).

**Why MAC binding and not just the key alone?**
A firmware binary can be copied. If someone extracts the flash of a legitimate device and re-flashes another unit, both would have the same API key. MAC binding detects this on the second device's first request, making key sharing non-functional without admin intervention.

### 3.5 `devices` Collection Schema

Collection name: `devices`
Collection type: regular (not time-series)

| Field | Type | Constraint | Description |
|---|---|---|---|
| `_id` | ObjectId | auto | MongoDB document ID |
| `api_key` | string (64-char hex) | unique index, required | Primary auth credential — 256 bits of entropy |
| `status` | string enum | required | `active` or `revoked` |
| `device_type` | string | required | SKU or free-form descriptor, e.g. `GAD-CLIMATE-01` |
| `key_type` | string enum | required | `bundled` or `purchased` |
| `mac_address` | string | nullable | Set on first authenticated request; `null` if not yet bound |
| `bound_at` | Date | nullable | Timestamp when MAC was first bound |
| `label` | string | nullable | Human-readable name, e.g. `"Terrarium 1"` — set by admin or future user claim |
| `created_at` | Date | required | When the key was issued |
| `last_seen_at` | Date | nullable | Updated on each authenticated request |

**Index requirements:**
- Unique index on `api_key` (lookup on every authenticated request — must be fast)

---

## 4. API Specification

### 4.1 Device Authentication Protocol

All device-facing routes (current and future) require:

```
Authorization: Bearer <api_key>
Content-Type: application/json
```

Request body must include `macaddress` — the device MAC address as reported by the firmware. This is already sent by current firmware.

**Auth response codes:**

| Code | Meaning |
|---|---|
| `401 Unauthorized` | Missing or malformed Authorization header; key not found |
| `403 Forbidden` | Key is revoked (`status: revoked`), or MAC mismatch (key bound to a different device) |

### 4.2 Admin Endpoints — Device Key Management

Base path: `/admin/devices`

**Access control:** These endpoints modify the device registry and must be protected. In v1, they are accessible without authentication (private network / local use only). When the user & roles system is implemented (future iteration), access will require the `admin` role.

---

#### `POST /admin/devices` — Issue new API key

Issues a new API key for a device. The plaintext key is only returned once in this response — it is not recoverable after this call.

**Request body:**
```json
{
  "device_type": "GAD-CLIMATE-01",
  "key_type": "bundled"
}
```

| Field | Required | Description |
|---|---|---|
| `device_type` | yes | SKU or descriptor string |
| `key_type` | yes | `bundled` or `purchased` |

**Response `201`:**
```json
{
  "id": "<ObjectId>",
  "api_key": "<64-char hex>",
  "device_type": "GAD-CLIMATE-01",
  "key_type": "bundled",
  "status": "active",
  "created_at": "2026-04-24T12:00:00.000Z"
}
```

> **Note:** `api_key` is shown in plaintext only in this response. Store it immediately — it cannot be retrieved again.

---

#### `GET /admin/devices` — List all devices

Returns all registered devices. The `api_key` field is **masked** in list responses (only first 8 chars shown) to avoid accidental exposure.

**Response `200`:**
```json
[
  {
    "id": "<ObjectId>",
    "api_key": "a3f2b1c8...",
    "device_type": "GAD-CLIMATE-01",
    "key_type": "bundled",
    "status": "active",
    "mac_address": "AA:BB:CC:DD:EE:FF",
    "bound_at": "2026-04-24T14:30:00.000Z",
    "label": "Terrarium 1",
    "created_at": "2026-04-24T12:00:00.000Z",
    "last_seen_at": "2026-04-24T18:00:00.000Z"
  }
]
```

---

#### `PATCH /admin/devices/:id/revoke` — Revoke a key

Permanently disables a key. Device using this key will receive `403` on all future requests. Revocation is irreversible — to replace a device, issue a new key.

**Response `200`:**
```json
{
  "id": "<ObjectId>",
  "status": "revoked"
}
```

---

#### `PATCH /admin/devices/:id/unbind` — Unbind MAC address

Clears the `mac_address` binding on a device. Use this when a physical device is replaced with a new unit (different MAC) but you want to reuse the same API key. After unbinding, the next request with this key will bind to the new hardware's MAC.

**Response `200`:**
```json
{
  "id": "<ObjectId>",
  "mac_address": null,
  "bound_at": null
}
```

---

### 4.3 Planned: Telemetry Endpoint *(deferred — not in v1 scope)*

`POST /telemetry` will accept sensor readings from authenticated devices. Device identity comes from `request.device` (populated by the auth plugin) — never from the request body. Implementation is deferred until the device-auth plugin is validated in staging.

---

## 5. Security Notes

| Topic | v1 Stance | Future |
|---|---|---|
| `api_key` storage | Plaintext in MongoDB — acceptable for alpha/beta (< 20 devices) | Hash with bcrypt or use Atlas encryption-at-rest for production batch |
| Admin endpoint protection | No auth in v1 (localhost / private network only) | `admin` role via JWT when user auth system is built |
| Key transmission | HTTPS only — key never transmitted in plaintext over wire | No change needed |
| ESP32 flash encryption | Not enforced in v1 (manual flash, trusted operator) | Recommended for production batch to prevent firmware dumping |
| MAC spoofing | MAC is software-reported — a sophisticated attacker could spoof it | Acceptable for v1 threat model; mitigated by key revocation |

---

## 6. Out of Scope (v1)

- **User registration / login / JWT** — planned for next backend iteration
- **Role-based access control** — admin endpoints will be secured once user auth is built
- **Device claim / user pairing** — QR or token-based flow to link a device to a user account; depends on user auth
- **Telemetry ingestion** — `POST /telemetry` endpoint with time-series storage (device-auth plugin must be ready first)
- **MQTT broker** — planned for v1.1 firmware migration; HTTP telemetry is the v1 transport
- **OTA firmware updates via Cloud** — future roadmap
- **Multi-user / device sharing** — future roadmap

---

## 7. Future Iterations

| Iteration | What it adds |
|---|---|
| Backend v1.1 — User Auth | Registration, login, email verification, JWT, `admin` and `user` roles; admin endpoints secured |
| Backend v1.2 — Telemetry | `POST /telemetry` with device-auth; time-series storage; `last_seen_at` updates |
| Backend v1.3 — Device Claim | `POST /devices/claim` — user claims a device via QR token; device linked to account |
| Backend v2 — MQTT | MQTT broker integration; device switches from HTTP to MQTT telemetry transport |
