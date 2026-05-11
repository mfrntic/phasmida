---
title: 'Frontend v1.3 + Backend v1.12 Video Streaming (MJPEG via Timer Camera F WebSocket Push)'
type: 'story'
created: '2026-05-07'
updated: '2026-05-08'
status: 'proposed'
language: 'en'
context:
  - '{project-root}/web/app/portal/components/VideoStreamCard.js'
  - '{project-root}/web/app/portal/devices/[id]/page.js'
  - '{project-root}/web/app/portal/portal.module.css'
  - '{project-root}/api/src/routes/devices/index.js'
  - '{project-root}/api/src/routes/cameras/index.js'
  - '{project-root}/api/src/routes/cameras/ws.js'
  - '{project-root}/api/src/plugins/mongodb.js'
  - '{project-root}/api/docs/FIRMWARE_README.md'
  - '{project-root}/_bmad-output/planning-artifacts/prd-phasmida-exotics-v1.md'
---

> ✅ **Hardware i arhitektura potvrđeni:** M5Stack Timer Camera Fisheye (OV3660, SKU U082-F), custom firmware, WebSocket push prema backendu, MJPEG relay prema portalu. Vidi Architecture Decision.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `VideoStreamCard.js` renders a static placeholder ("Camera preview") for any online device. There is no actual video stream, no camera registered in the system, and no backend infrastructure for video ingest or relay. The portal UI promises live camera visibility but delivers nothing.

**Approach:** Three-phase implementation:

**Phase A — Camera device model + claim + linked device UX** (low risk, no streaming): Introduce `type: "camera"` as a new device type in the `devices` collection. Admin provisions a Timer Camera F, the user claims it via `pairingCode + MAC`, and then admin links it to a CoreS3 device via `linkedDeviceId`. The portal reads the linked camera from the CoreS3 device response and shows `VideoStreamCard` (with offline state) or hides it — eliminating the current misleading placeholder for devices without cameras. No streaming infrastructure required for Phase A.

**Phase B — WebSocket push ingest + MJPEG relay** (custom firmware + backend infrastructure): The Timer Camera F runs custom firmware that opens a persistent outbound WebSocket connection to the backend, pushing binary JPEG frames. The backend holds the latest frame per camera in a module-level frame buffer and relays them as a `multipart/x-mixed-replace` MJPEG stream.

**Phase C — Portal live stream rendering** (frontend integration): The portal authenticates via a short-lived stream token and renders the stream using a plain `<img>` tag — no third-party video libraries needed.

This story covers all three phases as a unit. Phase A is a safe prerequisite; Phase B delivers backend streaming capability; Phase C delivers user-facing live playback UX.

## Architecture Decision

### Protocol comparison

| Option | Pros | Cons |
|--------|------|------|
| MJPEG direct from camera LAN IP | Zero backend | Browser can't reach LAN camera from internet; leaks IP; no auth |
| Backend pulls MJPEG from camera LAN IP | Simple backend | Camera is behind NAT — backend **cannot reach** camera's private IP |
| HLS via backend + ffmpeg | Standard `<video>` tag | Requires ffmpeg on server; camera still behind NAT; complex |
| WebRTC | True real-time | Complex STUN/TURN; ESP32 WebRTC libraries unstable |
| **Camera pushes frames via WebSocket** | **Camera initiates outbound connection — works behind any NAT; no ffmpeg; no third-party libs; MJPEG relay is trivial** | Custom firmware required; ~150–300ms latency |

**Decision: Camera pushes binary JPEG frames over an authenticated outbound WebSocket connection. Backend buffers the latest frame per camera and relays as MJPEG via short-lived stream token.**

### Stream lifecycle

```
Timer Camera F (custom firmware, USB-powered, on any home WiFi)
    ↓ outbound WebSocket: wss://api.phasmida.eu/ws/camera/{cameraSlug}
    ↓ auth: ?apiKey={cameraApiKey}  (issued by admin, same pattern as CoreS3)
    ↓ binary frames: raw JPEG, ~6–7 fps (one frame per WS message)
Backend — frame buffer registry: Map<cameraId, { frame: Buffer, ts: number }>
    ↓ camera status: 'online' (WS connected) | 'offline' (WS closed/absent)
    ↑ GET /api/devices/:id  →  includes { linkedCamera: { id, status } } in response
    ↑ POST /cameras/:id/stream-token  (requires user JWT + device ownership)
    ↑   →  returns { token, expiresAt }  (UUID, 5 min TTL, stored in memory)
    ↑ GET /cameras/stream/:token   →  multipart/x-mixed-replace MJPEG relay
    ↑ GET /cameras/snapshot/:token →  latest frame as image/jpeg
Portal — VideoStreamCard
    → fetch stream token on mount (via user's JWT)
    → <img src="/cameras/stream/{token}" />  (browser decodes MJPEG natively)
    → refresh token 60s before expiry
    → snapshot button: fetch /cameras/snapshot/{token} → trigger download
```

### Linked device model

Camera is a **first-class device** in the `devices` collection with `type: "camera"`. It is provisioned independently, claimed by the user using `pairingCode + MAC`, and then linked to a CoreS3 device via `linkedDeviceId` (set by admin). Relationship is 1:1 for V1 — one camera per CoreS3.

**The camera and CoreS3 are physically and firmware-wise completely independent.** The camera does not know CoreS3 exists. CoreS3 does not know the camera exists. Both connect directly and separately to the backend. The link between them exists solely as an admin-configured database field — the same pattern used for RGB units: an RGB unit is physically on the CoreS3 Grove port, but the system only "knows" it's there because admin registered and linked it. The camera is identical in concept, just wireless instead of wired.

**Admin setup flow:**
1. Register CoreS3 (`POST /admin/devices`) → gets `s3-001`
2. Register camera (`POST /admin/cameras`) → gets `cam-001` plus `pairingCode`
3. User claims camera (`POST /cameras/claim`) using `pairingCode + MAC`
4. Link them (`PATCH /admin/cameras/cam-001 { linkedDeviceId: "s3-001" }`)

The link can be removed or moved to a different CoreS3 device at any time without any physical or firmware changes.

**Independent failure behaviour:**

| State | Effect |
|-------|--------|
| CoreS3 offline, camera online | Sensor data stops; stream continues working |
| Camera offline, CoreS3 online | Sensor data works; `VideoStreamCard` shows offline state |
| Both offline | Everything offline |

Neither device blocks the other.

```json
{
  "_id": "...",
  "type": "camera",
  "name": "Terrarium kamera",
  "mac": "aabbccddeeff",
  "apiKey": "<hashed>",
  "linkedDeviceId": "<CoreS3 deviceId>",
  "ownerId": "<userId>",
  "status": "online",
  "createdAt": "..."
}
```

The `GET /api/devices/:id` response for a CoreS3 device is enriched server-side with a lookup by `linkedDeviceId`:

```json
{
  "id": "...",
  "type": "sensor",
  "linkedCamera": {
    "id": "<cameraId>",
    "status": "online"
  }
}
```

`linkedCamera` is `null` if no camera is linked. Frontend uses this field to conditionally render `VideoStreamCard`.

### Stream token — `<img>` auth

`<img>` and MJPEG relay cannot send `Authorization` headers. Short-lived stream tokens solve this without exposing the user's JWT in a URL. Token is a UUID stored in a backend in-memory `Map<token, { cameraId, userId, expiresAt }>`. TTL: 5 minutes. Frontend refreshes 60s before expiry via `setTimeout`.

## Scope and Non-Goals

**In scope:**
- `type: "camera"` device provisioning, user claim flow and `linkedDeviceId` field (Phase A)
- `GET /api/devices/:id` enriched with `linkedCamera: { id, status }` (Phase A)
- Admin: `POST /admin/cameras` to provision camera, `GET /admin/cameras`, `GET /admin/cameras/:id`, `PATCH /admin/cameras/:id` to link/unlink to CoreS3, `DELETE /admin/cameras/:id` (Phase A)
- User: `POST /cameras/claim` to bind MAC and owner to a camera (Phase A)
- `VideoStreamCard`: hide if no `linkedCamera`; show offline state if camera is offline (Phase A)
- Camera firmware: WiFi provisioning, WebSocket push loop, reconnect with backoff (Phase B)
- Backend WebSocket ingest: `wss://.../ws/camera/:slug` with apiKey auth, frame buffer (Phase B)
- Stream token endpoint: `POST /cameras/:id/stream-token` (Phase B)
- MJPEG relay: `GET /cameras/stream/:token` (Phase B)
- Snapshot: `GET /cameras/snapshot/:token` → `image/jpeg` (Phase B)
- `VideoStreamCard`: `<img>` MJPEG stream, token refresh, snapshot download (Phase C)

**Out of scope:**
- Recording / DVR / clip storage
- Motion detection or event triggering from camera
- Multiple cameras per CoreS3 device (V2)
- WebRTC or RTSP
- Mobile app video playback
- Public/shared stream links (no anonymous access)
- Camera firmware OTA updates

## I/O & Edge-Case Matrix

| Scenario | State | Expected behaviour |
|----------|-------|--------------------|
| CoreS3 has no linked camera | `linkedCamera: null` | `VideoStreamCard` is not rendered |
| Camera exists but is unclaimed | `status: 'unclaimed'` | Admin can still provision and later claim/link it; WS ingest rejects it before claim |
| Camera linked, WS offline | `linkedCamera.status: 'offline'` | Stream card shown, offline state: "Kamera nije dostupna" |
| Camera linked, WS online | `linkedCamera.status: 'online'` | Token fetched, `<img>` loads MJPEG stream |
| Token request while camera offline | WS not connected | Backend returns `503 CAMERA_OFFLINE`; frontend shows offline state |
| Token expires during viewing | `expiresAt` passed | Frontend refreshes token silently via `setTimeout`; `<img>` src swapped |
| Camera WS disconnects mid-stream | Frame buffer stale | MJPEG relay closes HTTP response; browser resets `<img>`; frontend detects error, polls camera status, shows offline state |
| Two users watching same camera | Both have valid tokens | Both receive frames from same frame buffer — no duplication |
| Camera reconnects after offline | WS re-established | Backend updates status to `online`; frontend polls status and re-fetches token |
| Admin links wrong camera (wrong `linkedDeviceId`) | Mismatch | `GET /api/devices/:id` returns `linkedCamera: null` if no camera matches; admin must correct link |
| Snapshot request | Valid token | Returns last buffered JPEG frame as `image/jpeg` |
| Admin revokes camera apiKey | WS auth fails | Camera disconnects; backend sets status `offline`; existing streams close |

## Critical Implementation Notes

### ⚠️ Timer Camera F — firmware zahtjevi

Kamera zahtijeva **custom firmware** (nije M5Stack default). Firmware mora:

1. **WiFi provisioning** — captive portal AP (`Phasmida-Cam-XXXX`) via `WiFiManager` kada nema kredencijala u NVS — isti obrazac kao CoreS3 firmware.
2. **WebSocket klijent** — spoji na `wss://api.phasmida.eu/ws/camera/{slug}?apiKey={key}`. Preporučena biblioteka: [`arduinoWebSockets`](https://github.com/Links2004/arduinoWebSockets) (stabilan ESP32 Arduino port).
3. **Kamera init** — `esp_camera_init()` s OV3660 pin mappingom (vidi schematic U082-F); FRAMESIZE_VGA (640×480) za balans kvalitete i latencije.
4. **Push loop** — `esp_camera_fb_get()` → pošalji kao binary WebSocket frame → `esp_camera_fb_return()` → `delay(150)` (~6–7 fps).
5. **Brownout disable** — `WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0)` u `setup()` (USB power draw pri WiFi + camera inicijalizaciji).
6. **Reconnect s backoff** — eksponencijalni backoff 1s→60s pri WS disconnect; isti obrazac kao CoreS3 MQTT reconnect.
7. **Heartbeat** — WS ping svakih 30s; backend odgovara pong; bez ponga 60s → disconnect + reconnect.

Kamera **mora biti USB-napajana** — baterija (270 mAh) nije dovoljna za kontinuirani WiFi + kamera rad. Timer/wakeup mod default firmwarea nije kompatibilan s ovom arhitekturom.

Firmware je zasebni PlatformIO projekt; detalji u `api/docs/FIRMWARE_README.md` (nova sekcija: Timer Camera F).

### ⚠️ Frame buffer registry

Modul-level singleton — jedan objekt po backend procesu. Frame buffer **ne smije** koristiti disk ili Redis za V1 — čista memorija je dovoljna (jedan JPEG frame ~20–50 KB per kamera).

```js
// api/src/plugins/cameraRegistry.js
const registry = new Map();
// Map<cameraId, { frame: Buffer | null, ts: number, ws: WebSocket | null }>

export function registerCamera(cameraId, ws) {
  registry.set(cameraId, { frame: null, ts: 0, ws });
}
export function pushFrame(cameraId, frameBuffer) {
  const entry = registry.get(cameraId);
  if (entry) { entry.frame = frameBuffer; entry.ts = Date.now(); }
}
export function getFrame(cameraId) {
  return registry.get(cameraId) ?? null;
}
export function disconnectCamera(cameraId) {
  const entry = registry.get(cameraId);
  if (entry) { entry.ws = null; entry.frame = null; }
}
```

Registrirati kao Fastify plugin (`fastify.decorate('cameraRegistry', ...)`) — dostupan svim route handlerima.

### ⚠️ MJPEG relay — multipart streaming

`GET /cameras/stream/:token` ostaje otvoren dok kamera šalje frames. Svaki novi frame se pipea direktno u HTTP response — nema buffering, nema ffmpeg.

```js
reply.raw.writeHead(200, {
  'Content-Type': 'multipart/x-mixed-replace; boundary=--phasmidaframe',
  'Cache-Control': 'no-cache',
  'Connection': 'close',
});

const interval = setInterval(() => {
  const entry = cameraRegistry.getFrame(cameraId);
  if (!entry?.frame) return;
  reply.raw.write(
    `--phasmidaframe\r\nContent-Type: image/jpeg\r\nContent-Length: ${entry.frame.length}\r\n\r\n`
  );
  reply.raw.write(entry.frame);
  reply.raw.write('\r\n');
}, 150); // poll frame buffer ~6fps

request.raw.on('close', () => clearInterval(interval));
```

Ako kamera ode offline (`entry.frame === null` dulje od 5s), relay zatvara response.

### ⚠️ WebSocket ingest auth

Camera WS konekcija se autentizira pri upgradu. Backend čita `?apiKey=` iz URL query parametra i validira ga prema `devices` kolekciji (isti `bcrypt.compare` kao za MQTT apiKey). Ako auth failuje, WS se zatvara s kodom `4401`.

</frozen-after-approval>

## Code Map

**Backend:**
- `api/src/plugins/cameraRegistry.js` — NEW: module-level frame buffer registry, Fastify plugin. Exports `registerCamera`, `pushFrame`, `getFrame`, `disconnectCamera`, `getCameraStatus`.
- `api/src/routes/cameras/ws.js` — NEW: WebSocket upgrade handler na `/ws/camera/:slug`. Auth via `?apiKey`. Calls `cameraRegistry.registerCamera` on connect, `pushFrame` per message, `disconnectCamera` on close.
- `api/src/routes/cameras/index.js` — NEW: REST endpoints pod `/cameras`. `POST /cameras/:id/stream-token` (zahtijeva user JWT + device ownership), `GET /cameras/stream/:token` (MJPEG relay), `GET /cameras/snapshot/:token`.
- `api/src/routes/admin/cameras.js` — NEW: `POST /admin/cameras`, `GET /admin/cameras`, `GET /admin/cameras/:id`, `PATCH /admin/cameras/:id`, `DELETE /admin/cameras/:id`.
- `api/src/routes/devices/index.js` — `GET /devices/:id`: enrich response sa `linkedCamera: { id, status }` ili `null`. Status čita iz `cameraRegistry`.
- `api/src/app.js` — Register camera routes i WS handler.
- `api/package.json` — Bez novih npm dep-ova. `ws` je već Fastify dependency; `bcryptjs` već postoji za apiKey validaciju.

**Frontend:**
- `web/app/portal/components/VideoStreamCard.js` — Rewrite: ako `device.linkedCamera === null` return `null`; ako `linkedCamera.status === 'offline'` prikaži offline state. Za online: `POST /cameras/:id/stream-token` → `<img src="/cameras/stream/{token}" />`; `setTimeout` za refresh tokena 60s prije isteka; snapshot button → `GET /cameras/snapshot/{token}` → download.
- `web/app/portal/devices/[id]/page.js` — Nema promjena u fetch logici; `linkedCamera` dolazi u postojećem `GET /api/devices/:id` odgovoru.
- `web/package.json` — **Nema novih ovisnosti.** `hls.js` nije potreban.
- `web/app/portal/portal.module.css` — Dodati `.videoMjpegPlayer` (aspect-ratio 4/3, object-fit cover); update `.videoOffline` za novi offline state text.

## Tasks & Acceptance

**Phase A (linked device model):**
- [ ] `api/src/routes/admin/cameras.js` — `POST /admin/cameras`, `GET /admin/cameras`, `GET /admin/cameras/:id`, `PATCH /admin/cameras/:id`, `DELETE /admin/cameras/:id`.
- [ ] `api/src/routes/devices/index.js` — `GET /devices/:id` enriches response with `linkedCamera: { id, status } | null` — Portal zna je li kamera prisutna i kakav je njen status.
- [ ] `web/app/portal/components/VideoStreamCard.js` — Return `null` ako `device.linkedCamera === null`; prikaži offline state ako `linkedCamera.status === 'offline'` — Nema misleading placeholdera.

**Phase B (WebSocket push + MJPEG relay):**
- [ ] `api/src/plugins/cameraRegistry.js` — Implementirati frame buffer registry kao Fastify plugin — Centralni state za sve camera rute.
- [ ] `api/src/routes/cameras/ws.js` — WebSocket ingest s apiKey auth, `pushFrame` per message, `disconnectCamera` on close — Backend prima stream od kamere.
- [ ] `api/src/routes/cameras/index.js` — `POST /cameras/:id/stream-token` (JWT auth), `GET /cameras/stream/:token` (MJPEG relay), `GET /cameras/snapshot/:token` — Autenticirani stream dostupan portalu.

**Phase C (Portal live rendering):**
- [ ] `web/app/portal/components/VideoStreamCard.js` — Token fetch, `<img>` MJPEG stream, token refresh timer, snapshot download, offline/error handling — Live stream prikazan u portalu.

## API/Security Alignment Notes

- Camera admin API je normativno pod `/admin/cameras` i implementira se kroz `api/src/routes/admin/cameras.js`.
- `DELETE /admin/cameras/:id` vraća `409 CAMERA_LINKED` ako je kamera još povezana na senzor.
- WebSocket auth koristi `bcrypt.compare(incomingApiKey, storedHash)`; ne hashirati incoming ključ prije compare-a.
- Stream autorizacija je vezana na ownership linked senzora (source-of-truth), ne na `camera.ownerId`.
- Stream tokeni su process-local in-memory (TTL 5 min); nakon backend restarta svi tokeni su invalidni i frontend mora dohvatiti novi token.

**Acceptance Criteria:**
- Given a CoreS3 device has no linked camera, when a user views the device detail page, then no video section is rendered.
- Given a CoreS3 device has a linked camera with `status: offline`, when the user views the device detail page, then `VideoStreamCard` shows the offline state ("Kamera nije dostupna").
- Given a CoreS3 device has a linked camera with `status: online`, when the user opens the device detail page, then `VideoStreamCard` fetches a stream token, sets `<img src>`, and the MJPEG stream appears within 5 seconds.
- Given the camera WebSocket disconnects, then the MJPEG relay closes its HTTP response and `VideoStreamCard` transitions to offline state.
- Given two simultaneous users watching the same camera, then both receive frames from the same backend frame buffer without duplication.
- Given the stream token is 60 seconds from expiry, then `VideoStreamCard` silently fetches a new token and swaps the `<img>` src without visual interruption.
- Given the user clicks "Snapshot", then a JPEG of the current frame is downloaded to their device.
- Given a camera apiKey is revoked by admin, then the camera's WebSocket is closed and `linkedCamera.status` transitions to `offline` within the next status poll.
