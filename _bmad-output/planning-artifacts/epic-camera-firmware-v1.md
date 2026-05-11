---
title: "Epic: Camera Firmware — Timer Camera F v1.0"
version: "1.0"
date: "2026-05-09"
status: "draft"
author: "Firmware Team"
relates-to: 
  - "spec-frontend-v1-3-video-stream.md"
  - "epic-camera-backend-v1.md"
  - "spec-firmware-v1-3-camera-streaming.md"
  - "api/docs/FIRMWARE_README.md"
team: "Firmware"
---

# Epic: Camera Firmware — Timer Camera F v1.0

## Vision

Deliver custom firmware for M5Stack Timer Camera F that can connect outbound to the backend, authenticate with the camera apiKey, and push JPEG frames continuously over WebSocket. This epic is intentionally separate from the backend/frontend epic so the firmware team can work largely independently once the contract is fixed.

**Design principle:** Camera firmware owns capture, WiFi provisioning, WebSocket reconnect logic, and frame push cadence. It does not own stream relay, device UI, or device linking.

**Normative implementation note:** Detailed, code-verified backend contract for firmware lives in `spec-firmware-v1-3-camera-streaming.md`. If this epic and that implementation spec differ, the implementation spec wins.

---

## Architecture Decision

**Device behavior:** Timer Camera F runs custom PlatformIO firmware, not the stock M5Stack firmware.

**Transport:** Outbound authenticated WebSocket connection to backend, with binary JPEG frames as WS messages.

**Power model:** Camera is USB-powered only. Battery operation is out of scope for this epic.

---

## Implementation Phases

### Phase A — Device Bring-Up and Connectivity

**Duration:** ~3–5 days  
**Risk:** Medium — hardware initialization + WiFi provisioning  
**Dependencies:** Backend WS endpoint contract, camera claim flow, and apiKey format are fixed

#### Tasks

**A1: Custom PlatformIO project**
- Create firmware project structure for Timer Camera F
- Ensure it is separate from the CoreS3 firmware project
- Document build and flash steps in `api/docs/FIRMWARE_README.md`

**A2: WiFi provisioning**
- Implement captive portal AP `Phasmida-Cam-XXXX` when no credentials are present
- Persist credentials in NVS
- Reuse the same provisioning pattern as CoreS3 where practical

**A2.1: Claim-aware provisioning data**
- Accept `apiKey` and `pairingCode` from admin provisioning output
- Document that MAC-based slug becomes valid only after user claim (`POST /cameras/claim`)
- Surface a clear local diagnostic if backend rejects WS with `4403`

**A3: Camera initialization**
- Initialize OV3660 via `esp_camera_init()` using the correct Timer Camera F pin mapping
- Use a resolution suitable for MJPEG relay and stable upload cadence
- Disable brownout if needed for stable USB power startup

**A4: WebSocket client bring-up**
- Connect to backend `wss://api.phasmida.eu/ws/camera/{slug}?apiKey={key}` after claim step has bound MAC -> slug
- Authenticate using the issued camera apiKey
- Handle connect, disconnect, and retry states cleanly
 - Handle unauthorized close code `4401` explicitly (log auth failure, continue retry policy only after credentials are updated)
- Handle unclaimed close code `4403` explicitly (do not treat as transient network failure)

**Acceptance Criteria:**
- Device boots into WiFi provisioning when no credentials exist
- Device remains out of streaming mode until claim step is completed
- Device can initialize the camera sensor successfully
- Device can connect to backend WebSocket with a valid apiKey
- Invalid auth is rejected cleanly without crashing the device
- Unclaimed camera is rejected cleanly without crashing the device

---

### Phase B — JPEG Push Loop and Resilience

**Duration:** ~4–7 days  
**Risk:** Medium — persistent streaming and reconnect behavior  
**Dependencies:** Phase A complete; backend WS ingest accepts frames

#### Tasks

**B1: Frame capture loop**
- Capture frames with `esp_camera_fb_get()`
- Send each captured frame as binary WebSocket payload
- Return the frame buffer immediately after send
- Target cadence: ~6–7 fps, or whatever is stable on the hardware

**B2: Reconnect with backoff**
- Use exponential backoff starting at 1s and capping at 60s
- Recover from WiFi loss and WebSocket disconnects automatically
- Keep the main loop non-blocking

**B3: Heartbeat and liveness**
- Send WS ping every 30s
- Treat missing pong as disconnected and reconnect

**B4: Logging and diagnostics**
- Log camera init failures, WiFi reconnects, and WebSocket auth failures
- Keep logs compact enough for serial debugging

**Acceptance Criteria:**
- Firmware continuously pushes JPEG frames to the backend
- Disconnects recover automatically without manual intervention
- Heartbeat detects stale connections and reconnects
- Frame cadence is stable enough for MJPEG relay consumption

---

## Backend Contract (Normative)

Normativni backend contract za firmware definiran je u `spec-firmware-v1-3-camera-streaming.md`.

Sažetak aktualnog v1 kontrakta:
- WS path: `/ws/camera/{slug}?apiKey={key}`
- slug nastaje tek nakon `POST /cameras/claim` s `pairingCode + mac`
- backend auth: `bcrypt.compare(incomingApiKey, storedHash)`
- invalid auth: WS close code `4401`
- unclaimed camera: WS close code `4403`
- payload: jedan kompletan JPEG po jednoj binary WS poruci
- minimalna backend validacija framea: prva dva byte-a `0xFF 0xD8`
- online/offline: `online` na accepted connect, `offline` na close/error
- reconnect i heartbeat disciplina su firmware responsibility

---

## Code Map

| File | Type | Status | Purpose |
|------|------|--------|---------|
| `api/docs/FIRMWARE_README.md` | MODIFY | Phase A | Flashing, provisioning, and runtime notes |
| `firmware/` or equivalent PlatformIO project | NEW | Phases A, B | Timer Camera F firmware project |

---

## Dependencies & Blockers

**Phase A blockers:**
- Backend must publish the camera WS URL and apiKey auth contract

**Phase B blockers:**
- Backend WebSocket ingest must accept binary JPEG frames
- Backend team must confirm camera offline/online semantics for reconnect handling

---

## Notes for Team

- No frontend dependencies for this epic
- No camera linking UI or device model work in firmware
- No recording, snapshots, or stream relay in firmware
- This epic is deliberately independent so the firmware team can execute with minimal coordination after the contract is fixed

---

## Success Criteria

**Phase A done when:**
- [ ] Camera boots, provisions WiFi, and reaches backend WS endpoint
- [ ] Camera authenticates using valid apiKey
- [ ] Camera init succeeds on the target hardware

**Phase B done when:**
- [ ] Camera pushes stable JPEG frames continuously
- [ ] Reconnect works after WiFi loss or backend disconnect
- [ ] Heartbeat detects stale WS sessions
- [ ] Device runs unattended for a sustained test window without manual resets