---
title: "Epic: Camera Video Streaming — Backend + Frontend v1.12/v1.3"
version: "1.0"
date: "2026-05-09"
status: "draft"
author: "Backend Team + Frontend Team"
relates-to: 
  - "spec-frontend-v1-3-video-stream.md"
  - "prd-phasmida-exotics-v1.md"
team: "Backend + Frontend"
---

# Epic: Camera Video Streaming — Backend + Frontend v1.12/v1.3

## Vision

Enable camera device registration, linking to CoreS3 sensors, and live MJPEG stream relay via WebSocket push ingest. Implement in three phases: camera device model (Phase A, low-risk), backend ingest + relay (Phase B), and portal live rendering (Phase C).

**Design principle:** Camera and CoreS3 are completely independent devices. Camera ownership is established through a user claim flow (`pairingCode + MAC`), while portal stream authorization still uses the logical camera-to-sensor link via `linkedDeviceId`. Each device connects directly and separately to the backend.

---

## Architecture Decision

**Stream protocol:** Camera initiates outbound WebSocket connection to backend, pushing binary JPEG frames. Backend buffers the latest frame per camera and relays as MJPEG via short-lived stream tokens. 

**Why this approach:**
- Works behind any NAT (camera initiates, not backend pulling)
- No ffmpeg or third-party transcoding
- Trivial MJPEG relay — frame polling on interval
- Latency: ~150–300ms
- Scales linearly per camera (no shared resources)

---

## Implementation Phases

### Phase A — Camera Device Model + Claim + Linked Device UX

**Duration:** ~1 week  
**Risk:** Low — no streaming infrastructure required  
**Deliverable:** Admin can provision camera, user can claim it, admin can link it to CoreS3, portal shows camera status or hides the card when no camera is linked

#### Tasks

**A1: Device registration endpoints**
- `POST /admin/cameras` — provision new camera as `type: "camera"` document in `devices` collection
  - Required fields: `name`
  - Auto-generated: `apiKey` (hashed), `pairingCode`, `status: "unclaimed"`
  - Initial persisted fields: `mac: null`, `slug: null`, `ownerId: null`, `linkedDeviceId: null`
  - Example payload:
    ```json
    {
      "name": "Terrarium kamera"
    }
    ```
  - Response: returns full camera document with `id`, `apiKey` and `pairingCode` (plaintext, shown once)

**A2: Claim endpoint**
- `POST /cameras/claim` — claim a camera using `pairingCode + MAC`
  - Request: `{ pairingCode: string, mac: string }`
  - Validation: MAC is normalized to lowercase hex without separators
  - Claim result: sets `mac`, `slug`, `ownerId`, `status: "offline"`, `claimedAt`
  - Claim is atomic for the unclaimed camera and idempotent for the same user

**A3: Link/unlink endpoints**
- `PATCH /admin/cameras/:id` — set or clear `linkedDeviceId`
  - Request: `{ linkedDeviceId: "<CoreS3 deviceId>" }` or `{ linkedDeviceId: null }`
  - Response: updated camera document
  - Validation: verify `linkedDeviceId` belongs to existing `type: "sensor"` device
  - Validation: enforce V1 one-to-one relation (a sensor can be linked to max one camera)

**A4: Enrich device response**
- Modify `GET /api/devices/:id` to include `linkedCamera` field if CoreS3 is linked
  - Schema:
    ```json
    {
      "id": "s3-001",
      "type": "sensor",
      "linkedCamera": {
        "id": "cam-001",
        "name": "Terrarium kamera",
        "status": "online|offline"
      }
    }
    ```
  - If no linked camera: `linkedCamera: null`

**A5: Update portal video card**
- `web/app/portal/components/VideoStreamCard.js` returns `null` when `device.linkedCamera === null`
- When `linkedCamera.status === 'offline'`, show offline state instead of the placeholder
- Keep the Phase A UI minimal; no live stream yet

**A6: Update portal styling**
- `web/app/portal/portal.module.css` adds card and offline-state styles for the camera slot
- Preserve responsive layout and current device detail page structure

**A7: Admin list/detail endpoints**
- `GET /admin/cameras` — list all cameras with pagination
- `GET /admin/cameras/:id` — detail view (no apiKey exposed)
- `DELETE /admin/cameras/:id` — remove camera (unlink first if linked)
  - `DELETE` validation: return `409 CAMERA_LINKED` if `linkedDeviceId` is set

**Acceptance Criteria:**
- Admin can provision camera via POST `/admin/cameras`
- User can claim camera via POST `/cameras/claim`
- Admin can link camera to CoreS3 via PATCH `/admin/cameras/:id`
- `GET /api/devices/:id` returns `linkedCamera` field with status
- Portal no longer shows a misleading camera placeholder for unlinked devices
- Camera registration requires admin role
- All endpoints return appropriate error codes (401, 403, 404, 409, 422)

---

### Phase B — WebSocket Ingest + MJPEG Relay

**Duration:** ~1–2 weeks  
**Risk:** Medium — requires persistent WebSocket management + frame buffer state  
**Dependencies:** Phase A complete; Firmware team has pushed first frames  
**Deliverable:** Live MJPEG stream accessible via authenticated HTTP endpoint

#### Tasks

**B1: Frame buffer registry plugin**
- Create `api/src/plugins/cameraRegistry.js` — Fastify plugin
  - Module-level singleton: `Map<cameraId, { frame: Buffer | null, ts: number, ws: WebSocket | null, status: 'online'|'offline' }>`
  - Exports:
    ```js
    registerCamera(cameraId, ws)    // on WS connect
    pushFrame(cameraId, buffer)     // per JPEG frame
    getFrame(cameraId)              // read latest frame
    getCameraStatus(cameraId)       // query status
    disconnectCamera(cameraId)      // on WS close
    ```
  - Register as Fastify decorator: `fastify.decorate('cameraRegistry', { ... })`
  - Memory only — no persistence (per process instance)

**B2: WebSocket ingest handler**
- Create `api/src/routes/cameras/ws.js`
  - Endpoint: `wss://api.phasmida.eu/ws/camera/:slug`
  - Auth: validate `?apiKey` query param against `devices` collection
    - Use `bcrypt.compare(incomingApiKey, storedHash)`
    - If invalid: close WS with code `4401` (Unauthorized)
  - Per connection:
    - `registerCamera(cameraId, ws)` on open
    - Call `getCameraStatus(cameraId)` and update `devices.status: 'online'`
  - Per binary frame message:
    - Validate frame is valid JPEG (minimal check: starts with `0xFFD8`)
    - Call `pushFrame(cameraId, buffer)`
  - On close:
    - `disconnectCamera(cameraId)`
    - Update `devices.status: 'offline'`
  - Heartbeat:
    - Send WS ping every 30s
    - Expect pong within 30s; if no pong by 60s → close connection
  - Error handling:
    - If camera WS crashes, log but don't crash backend
    - Reconnect backoff handled by camera firmware, not backend

**B3: Stream token generation**
- Create `POST /cameras/:id/stream-token` endpoint
  - Authentication: require user JWT
  - Authorization: user must own CoreS3 device linked to camera (via `linkedDeviceId`)
  - Token strategy:
    - Generate UUID
    - Store in module-level `Map<token, { cameraId, userId, createdAt, expiresAt }>`
    - TTL: 5 minutes
    - Return: `{ token, expiresAt }`
  - Response:
    ```json
    {
      "token": "550e8400-e29b-41d4-a716-446655440000",
      "expiresAt": "2026-05-09T14:35:00Z"
    }
    ```
  - Errors:
    - `404 CAMERA_NOT_FOUND` — camera doesn't exist
    - `503 CAMERA_OFFLINE` — camera WS not connected
    - `403 UNAUTHORIZED` — user doesn't own linked CoreS3

**B4: MJPEG relay endpoint**
- Create `GET /cameras/stream/:token` endpoint
  - No auth headers — token-based access
  - Validate token:
    - Check token exists in registry and not expired
    - If expired: return `401 TOKEN_EXPIRED`
    - If invalid: return `401 INVALID_TOKEN`
  - Get latest frame from registry
  - Stream as MJPEG `multipart/x-mixed-replace`:
    ```
    Content-Type: multipart/x-mixed-replace; boundary=--phasmidaframe
    Cache-Control: no-cache
    Connection: close
    ```
  - Frame poll loop (6–7 fps):
    ```js
    setInterval(() => {
      const entry = cameraRegistry.getFrame(cameraId);
      if (!entry?.frame) return;
      reply.raw.write(
        `--phasmidaframe\r\nContent-Type: image/jpeg\r\nContent-Length: ${entry.frame.length}\r\n\r\n`
      );
      reply.raw.write(entry.frame);
      reply.raw.write('\r\n');
    }, 150);
    ```
  - Close on:
    - Client closes connection
    - Frame stale > 5s (camera offline)
    - Token expired

**B5: Snapshot endpoint**
- Create `GET /cameras/snapshot/:token` endpoint
  - Same token validation as B4
  - Return latest buffered frame as `image/jpeg`
  - Single response, no streaming
  - If no frame available: `503 NO_FRAME`

**B6: Update app.js**
- Register camera routes and WebSocket handler
- Order: WebSocket upgrade before HTTP routes (or use separate prefix)
- Error handling: catch and log WebSocket errors, don't cascade

**Acceptance Criteria:**
- Camera firmware can connect to `wss://.../ws/camera/:slug?apiKey=...`
- Valid apiKey → connection accepted, status set to `online`
- Invalid apiKey → connection rejected with code `4401`
- Each JPEG frame pushes to buffer, visible in frame buffer registry
- `POST /cameras/:id/stream-token` returns valid token for authorized users
- `GET /cameras/stream/:token` streams MJPEG continuously while camera online
- Token refresh works — new token can be requested before expiry
- If camera goes offline: MJPEG stream closes, new token requests return `503`
- Two simultaneous users watching same camera both receive frames without duplication

### Phase C — Portal Live Stream Rendering

**Duration:** ~5–7 days
**Risk:** Medium — token lifecycle + stream error handling
**Dependencies:** Backend Phase B complete
**Deliverable:** Live MJPEG stream visible in portal with automatic token refresh

#### Tasks

**C1: Token-driven stream rendering**
- Update `web/app/portal/components/VideoStreamCard.js` to fetch a stream token on mount
- Use `POST /cameras/:id/stream-token` and render `<img src="/cameras/stream/{token}">`
- Refresh token 60s before expiry and swap the image source without interrupting playback

**C2: Offline and error states**
- If token fetch fails with `503`, show the offline state and retry with backoff
- If camera goes offline mid-stream, close the stream UI and retry periodically
- Distinguish no linked camera, offline camera, and transient token errors

**C3: Snapshot action**
- Add snapshot download action using `GET /cameras/snapshot/:token`
- Keep the control optional if the backend snapshot route is delayed

**C4: Responsive card styling**
- Finalize `web/app/portal/portal.module.css` styles for MJPEG display, loading state, offline state, and controls

**Acceptance Criteria:**
- Token is fetched on mount and the MJPEG stream loads in `<img>`
- Token refresh happens silently before expiry
- Snapshot downloads the current frame as JPEG
- Offline camera shows an explicit unavailable state and recovers when the backend becomes online
- Two users can stream the same camera independently

---

## API Contract (Normative)

All new camera admin endpoints are implemented under `api/src/routes/admin/cameras.js` and mounted under `/admin/cameras`.

### Admin camera endpoints

- `POST /admin/cameras`
  - Auth: admin JWT required
  - Request: `{ name, mac }`
  - Response: camera document + plaintext `apiKey` (shown once)
  - Errors: `401`, `403`, `409 CAMERA_EXISTS`, `422`

- `GET /admin/cameras`
  - Auth: admin JWT required
  - Query: `page`, `limit`
  - Response: paginated camera list (no plaintext apiKey)
  - Errors: `401`, `403`, `422`

- `GET /admin/cameras/:id`
  - Auth: admin JWT required
  - Response: camera detail (no plaintext apiKey)
  - Errors: `401`, `403`, `404 CAMERA_NOT_FOUND`

- `PATCH /admin/cameras/:id`
  - Auth: admin JWT required
  - Request: `{ linkedDeviceId }` where value is sensor id or `null`
  - Rules: one camera per sensor in V1
  - Errors: `401`, `403`, `404 CAMERA_NOT_FOUND`, `404 SENSOR_NOT_FOUND`, `409 SENSOR_ALREADY_LINKED`, `422`

- `DELETE /admin/cameras/:id`
  - Auth: admin JWT required
  - Rule: linked camera cannot be deleted
  - Errors: `401`, `403`, `404 CAMERA_NOT_FOUND`, `409 CAMERA_LINKED`

### User stream endpoints

- `POST /cameras/:id/stream-token`
  - Auth: user JWT required
  - Authorization: user must own linked sensor device
  - Errors: `401`, `403 UNAUTHORIZED`, `404 CAMERA_NOT_FOUND`, `503 CAMERA_OFFLINE`

- `GET /cameras/stream/:token`
  - Auth: token in URL path
  - Response: MJPEG multipart stream
  - Errors: `401 INVALID_TOKEN`, `401 TOKEN_EXPIRED`, `503 CAMERA_OFFLINE`

- `GET /cameras/snapshot/:token`
  - Auth: token in URL path
  - Response: `image/jpeg` from latest frame
  - Errors: `401 INVALID_TOKEN`, `401 TOKEN_EXPIRED`, `503 NO_FRAME`

---

## Security & Ops Contract

- Ownership source-of-truth for streaming authorization is the linked sensor owner, not camera document owner.
- `camera.ownerId` may exist for admin lifecycle metadata but does not grant stream access by itself.
- Stream token registry is in-memory, process-local, TTL 5 minutes.
- Expired tokens are removed by periodic cleanup every 60 seconds.
- Recommended limits for V1:
  - max 5 active tokens per user per camera
  - max 20 active tokens per camera total
- On backend process restart, all tokens are invalidated and clients must request new tokens.
- Multi-instance note: camera frame buffer and token map are local to each process; sticky routing is required in V1.

---

## Code Map

| File | Type | Status | Purpose |
|------|------|--------|---------|
| `api/src/plugins/cameraRegistry.js` | NEW | Phase B | Frame buffer singleton, camera state |
| `api/src/routes/cameras/index.js` | NEW | Phase B | REST: tokens, MJPEG relay, snapshot |
| `api/src/routes/cameras/ws.js` | NEW | Phase B | WebSocket ingest handler |
| `api/src/routes/admin/cameras.js` | NEW | Phase A | Admin: register/list/detail/link/unlink/delete |
| `api/src/routes/devices/index.js` | MODIFY | Phase A | Enrich response with `linkedCamera` |
| `api/src/app.js` | MODIFY | Phases A, B | Register new routes |
| `api/package.json` | VERIFY | Phases A, B | `ws`, `bcryptjs` already present |

---

## Dependencies & Blockers

**Phase A has no external dependencies** — can start immediately.

**Phase B blockers:**
- ❓ Firmware team must have first WebSocket frames pushing by task B2 review
- ❓ Frontend team must understand stream token model before building token refresh logic

**Phase C blockers:**
- ❓ Backend Phase B token + stream endpoints must be merged and deployed
- ❓ Frontend team must align retry/backoff behavior with offline semantics (`CAMERA_OFFLINE`, stream close)

---

## Notes for Team

- **No third-party video libraries required** — MJPEG relay is plain HTTP
- **Frame buffer is process-local** — multiple backend instances will NOT share frames (future: Redis layer if scaling needed)
- **apiKey for cameras follows same pattern as CoreS3 MQTT apiKey** — hashed in DB, issued once at registration
- **Camera status is event-driven** — updated on WS connect/disconnect, not polled
- **No recording or storage** — only live relay of latest frame

---

## Success Criteria

**Phase A done when:**
- [ ] Admin can register 3 cameras
- [ ] Each camera has unique `apiKey`
- [ ] Admin can link/unlink camera to CoreS3
- [ ] `GET /api/devices/:id` returns `linkedCamera` with correct status

**Phase B done when:**
- [ ] Firmware device can push JPEG frames via WebSocket
- [ ] Frame appears in relay stream within 1 second of push
- [ ] Two simultaneous stream consumers both receive frames
- [ ] Token refresh before expiry works seamlessly
- [ ] Snapshot endpoint returns latest frame as JPEG
- [ ] Offline camera closes relay stream gracefully

**Phase C done when:**
- [ ] Token fetched on mount, MJPEG stream visible
- [ ] Token refresh happens silently 60s before expiry
- [ ] Offline camera shows appropriate state and retries
- [ ] Snapshot downloads successfully
- [ ] Stream handles network errors gracefully
- [ ] Two simultaneous users can both stream independently
- [ ] Mobile rendering looks good
