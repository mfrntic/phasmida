---
title: 'Frontend v1.3 + Backend v1.12 Video Streaming (HLS via ESP32-CAM)'
type: 'story'
created: '2026-05-07'
status: 'proposed'
language: 'en'
context:
  - '{project-root}/web/app/portal/components/VideoStreamCard.js'
  - '{project-root}/web/app/portal/devices/[id]/page.js'
  - '{project-root}/web/app/portal/portal.module.css'
  - '{project-root}/api/src/routes/devices/index.js'
  - '{project-root}/api/src/plugins/mongodb.js'
  - '{project-root}/api/docs/FIRMWARE_README.md'
  - '{project-root}/_bmad-output/planning-artifacts/prd-phasmida-exotics-v1.md'
---

> ⚠️ **Ova spec je preliminarna.** Zahtijeva odluku o streaming protokolu i infrastrukturne preduvjete (RTMP/HLS ingest ili direktni ESP32-CAM stream). Konkretna arhitektura mora biti potvrđena prije dev-a.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `VideoStreamCard.js` renders a static placeholder ("Camera preview") for any online device. There is no actual video stream, no camera configuration on the device model, and no backend infrastructure for video ingest or proxying. The portal UI promises live camera visibility but delivers nothing.

**Approach:** Implement a pragmatic two-phase solution:

**Phase A — Camera capability flag + stub UX** (low risk, no infrastructure): Add a `capabilities.camera` boolean to the `devices` collection schema. Admin sets it during device provisioning. The portal reads this flag and shows either the stream card or hides it entirely — eliminating the current misleading placeholder for devices without cameras. No streaming backend required for Phase A.

**Phase B — HLS stream via ESP32-CAM + reverse proxy** (infrastructure needed): The Phasmida hardware optionally includes an ESP32-CAM module. The camera publishes an MJPEG or HLS stream on its local IP. The backend acts as an authenticated HLS proxy — forwarding requests to the camera's local stream URL while applying the existing device JWT auth. The portal's `VideoStreamCard` loads the proxied HLS stream via `hls.js`. Snapshot capture calls the proxy's snapshot endpoint.

This story covers both phases as a unit. Phase A is a safe prerequisite; Phase B is the full feature.

## Architecture Decision

### Streaming protocol: HLS over MJPEG direct

| Option | Pros | Cons |
|--------|------|------|
| MJPEG direct from ESP32-CAM | Simplest firmware, no encoding | Browser CORS blocked, leaks camera IP, no auth |
| Backend MJPEG proxy | Auth, hides IP | High CPU on server (frame-by-frame forwarding) |
| **HLS via backend proxy** | Auth, standard `<video>` tag, low server load | Requires ffmpeg on server to segment, small latency |
| WebRTC | True real-time, low latency | Complex signalling, overkill for terrarium monitoring |

**Decision: HLS via backend proxy with `hls.js` on frontend.** The backend streams MJPEG from the ESP32-CAM and converts it to HLS segments using `ffmpeg` spawned per-device. A segment TTL of 2s with a 3-segment playlist gives ~6s latency — acceptable for terrarium monitoring.

### Stream lifecycle

```
ESP32-CAM (local IP, MJPEG HTTP)
    ↓ streamed via HTTP to backend
Backend (ffmpeg process per camera, HLS output to /tmp/streams/{deviceId}/)
    ↓ authenticated HLS endpoint
GET /api/devices/:id/stream/playlist.m3u8   (requires JWT)
GET /api/devices/:id/stream/:segment.ts     (requires JWT)
    ↓
VideoStreamCard (hls.js player)
```

Stream is started lazily on first `GET /playlist.m3u8` and torn down after 30s of inactivity (no segment requests). At most one ffmpeg process per device.

### Camera URL storage

`devices.capabilities.cameraStreamUrl` — the LAN IP + path of the MJPEG feed (e.g. `http://192.168.1.42/stream`). Set by admin. Not exposed to the frontend directly (backend proxies it). This field is write-only from user perspective — never returned in user-facing `GET /devices`.

## Scope and Non-Goals

**In scope:**
- `capabilities.camera` boolean field on device document (Phase A)
- Admin endpoint to set `capabilities.cameraStreamUrl` (Phase A — admin-only write)
- `VideoStreamCard` updated: hide card if `capabilities.camera` is false (Phase A)
- Backend HLS proxy: spawn ffmpeg, serve playlist and segments under JWT auth (Phase B)
- `hls.js` integration in `VideoStreamCard` for authenticated segment fetching (Phase B)
- Snapshot endpoint: `GET /api/devices/:id/stream/snapshot` → returns JPEG (Phase B)
- Inactive stream teardown after 30s (Phase B)
- Admin UI to toggle `capabilities.camera` and set `cameraStreamUrl` (in existing admin device edit)

**Out of scope:**
- Recording / DVR / clip storage
- Motion detection or event triggering from camera
- Multiple simultaneous cameras per device
- WebRTC or RTSP
- Mobile app video playback
- Public/shared stream links (no anonymous access)

## I/O & Edge-Case Matrix

| Scenario | State | Expected behaviour |
|----------|-------|--------------------|
| Device has no camera | `capabilities.camera: false` | `VideoStreamCard` is not rendered — device detail shows no video section |
| Device has camera, is online | `capabilities.camera: true`, `status: online` | Stream card shown, hls.js loads playlist, stream plays |
| Device has camera, is offline | `capabilities.camera: true`, `status: offline` | Stream card shown, offline state with "Reconnect device to resume" message |
| Stream request — camera unreachable | ffmpeg fails to open `cameraStreamUrl` | Backend returns `503 STREAM_UNAVAILABLE`; frontend shows "Stream temporarily unavailable" |
| No activity for 30s | No segment requests | Backend kills ffmpeg process, removes segment files from /tmp |
| Second user requests same stream | ffmpeg already running | Reuse existing ffmpeg process (keyed by deviceId) |
| Admin sets wrong `cameraStreamUrl` | ffmpeg can't connect | Same as "camera unreachable" — 503 to client |
| Snapshot request | `GET /api/devices/:id/stream/snapshot` | Grab single JPEG frame from MJPEG feed, return as `image/jpeg` |
| JWT expired during stream | hls.js 401 on segment fetch | Frontend intercepts, triggers auth refresh, retries segment |

## Critical Implementation Notes

### ⚠️ ffmpeg process management

One ffmpeg process per device, stored in a module-level `Map<deviceId, ffmpegProcess>`. Use `child_process.spawn`, not `exec`. Kill on SIGINT/SIGTERM and on Fastify `onClose` hook.

```js
// Pseudocode — process registry
const streamRegistry = new Map(); // deviceId → { proc, lastActivity }

function getOrStartStream(deviceId, cameraUrl) {
  const entry = streamRegistry.get(deviceId);
  if (entry) { entry.lastActivity = Date.now(); return entry; }
  const proc = spawnFfmpegHls(cameraUrl, deviceId); // writes to /tmp/streams/{deviceId}/
  const newEntry = { proc, lastActivity: Date.now() };
  streamRegistry.set(deviceId, newEntry);
  return newEntry;
}

// Cleanup interval — every 10s
setInterval(() => {
  for (const [deviceId, entry] of streamRegistry) {
    if (Date.now() - entry.lastActivity > 30000) {
      entry.proc.kill();
      streamRegistry.delete(deviceId);
      fs.rmSync(`/tmp/streams/${deviceId}`, { recursive: true, force: true });
    }
  }
}, 10000);
```

### ⚠️ HLS segment auth — custom loader in hls.js

Default `hls.js` does not send Authorization headers on segment requests. Must configure a custom `xhrLoader` or `fetchLoader` that injects the JWT:

```js
import Hls from 'hls.js';

const hls = new Hls({
  xhrSetup: (xhr, url) => {
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
  }
});
hls.loadSource(`/api/devices/${deviceId}/stream/playlist.m3u8`);
hls.attachMedia(videoRef.current);
```

### ⚠️ `cameraStreamUrl` — never in user-facing responses

The camera's LAN IP must not leak to users. The admin `GET /admin/devices/:id` can include it; `GET /devices` (user-facing) must strip the entire `capabilities.cameraStreamUrl` field.

</frozen-after-approval>

## Code Map

**Backend:**
- `api/src/plugins/mongodb.js` — `ensureCollections`: no schema change needed; `capabilities` is a flexible embedded object already. Add note to README.
- `api/src/routes/admin/index.js` — `PATCH /admin/devices/:id` (or new endpoint): accept `capabilities.camera` (bool) and `capabilities.cameraStreamUrl` (string). Strip `cameraStreamUrl` from all user-facing routes.
- `api/src/routes/devices/index.js` — `GET /devices` and `GET /devices/:id`: ensure `capabilities.cameraStreamUrl` is stripped from response projection.
- `api/src/routes/devices/stream.js` — NEW: register under `/api/devices/:id/stream`. Endpoints: `GET /playlist.m3u8`, `GET /:segment.ts`, `GET /snapshot`. All require `verifyUserJwt` and device ownership check. Manages ffmpeg registry.
- `api/src/app.js` — Register stream routes.
- `api/package.json` — No new npm dep needed; `fluent-ffmpeg` optional wrapper for process management. `ffmpeg` must be installed on the server.

**Frontend:**
- `web/app/portal/components/VideoStreamCard.js` — Rewrite: if `!terrarium.capabilities?.camera` return `null`. Add `hls.js` integration with auth loader. Add snapshot button that calls `/api/devices/:id/stream/snapshot` and triggers download. Handle offline / stream-unavailable states.
- `web/app/portal/devices/[id]/page.js` — Conditionally render `<VideoStreamCard>` based on `device.capabilities?.camera`.
- `web/package.json` — Add `hls.js` dependency.
- `web/app/portal/portal.module.css` — Add `.videoHlsPlayer` styles; update `.videoPlaceholder` / `.videoOffline` for new states.

## Tasks & Acceptance

**Phase A (capability flag):**
- [ ] `api/src/routes/admin/index.js` — Add ability to set `capabilities.camera` (bool) and `capabilities.cameraStreamUrl` (string) when issuing or patching a device -- Admin can flag a device as having a camera.
- [ ] `api/src/routes/devices/index.js` — Strip `capabilities.cameraStreamUrl` from all user-facing device responses -- Camera LAN URL never reaches the browser.
- [ ] `web/app/portal/components/VideoStreamCard.js` — Return `null` if `terrarium.capabilities?.camera !== true`; update offline state copy -- No misleading placeholder for devices without cameras.

**Phase B (HLS stream):**
- [ ] `api/src/routes/devices/stream.js` — Implement `GET /playlist.m3u8` with ffmpeg HLS generation, `GET /:segment.ts` for segment delivery, `GET /snapshot` for JPEG frame -- Authenticated HLS stream available for camera-equipped devices.
- [ ] `api/src/routes/devices/stream.js` — Implement ffmpeg process registry with 30s inactivity teardown and Fastify `onClose` cleanup -- No leaked processes on server.
- [ ] `web/app/portal/components/VideoStreamCard.js` — Integrate `hls.js` with auth `xhrSetup`, attach to `<video>` element, handle stream errors (503 → "Stream temporarily unavailable"), implement snapshot download -- Live stream plays in portal for camera-equipped online devices.

**Acceptance Criteria:**
- Given a device with `capabilities.camera: false`, when a user views the device detail page, then no video section is rendered.
- Given a device with `capabilities.camera: true` and `status: offline`, when the user views the device detail page, then the video card shows the offline state.
- Given a device with `capabilities.camera: true` and `status: online`, when the user opens the device detail page, then `VideoStreamCard` initialises `hls.js`, the backend spawns ffmpeg, and the stream begins playing within 10 seconds.
- Given the stream has had no segment requests for 30 seconds, then the backend kills the ffmpeg process and cleans up segment files.
- Given two simultaneous users watching the same device stream, then only one ffmpeg process exists for that device.
- Given the user clicks "Snapshot", then a JPEG of the current frame is downloaded to their device.
- Given `GET /devices/:id` returns a device response, then `capabilities.cameraStreamUrl` is absent from the response body regardless of admin role.
