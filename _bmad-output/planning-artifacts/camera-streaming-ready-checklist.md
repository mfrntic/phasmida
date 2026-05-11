---
title: "Camera Streaming v1 - Ready-to-Implement Checklist"
version: "1.0"
date: "2026-05-11"
status: "draft"
relates-to:
  - "epic-camera-backend-v1.md"
  - "epic-camera-firmware-v1.md"
  - "spec-frontend-v1-3-video-stream.md"
---

# Camera Streaming v1 - Ready-to-Implement Checklist

Ovaj dokument objedinjeno definira:
- minimalne preduvjete prije kodiranja
- redoslijed implementacije po fazama
- "go/no-go" gateove po fazi
- integration gate prije rollouta

## 1) Pre-start Gate (obavezno prije prvog commita)

- [ ] Potvrden ABC model (A: device model, B: backend ingest/relay, C: frontend rendering).
- [ ] Potvrden canonical admin API path: `/admin/cameras`.
- [ ] Potvrden endpoint scope za Phase A:
  - [ ] `POST /admin/cameras`
  - [ ] `POST /cameras/claim`
  - [ ] `GET /admin/cameras`
  - [ ] `GET /admin/cameras/:id`
  - [ ] `PATCH /admin/cameras/:id`
  - [ ] `DELETE /admin/cameras/:id`
- [ ] Potvrdena auth semantika WS ingest-a:
  - [ ] backend koristi `bcrypt.compare(incomingApiKey, storedHash)`
  - [ ] invalid auth zatvara WS s `4401`
- [ ] Potvrden source-of-truth za stream autorizaciju:
  - [ ] camera owner nakon claimanja
  - [ ] linked sensor ownership za stream token autorizaciju
- [ ] Potvrden token lifecycle:
  - [ ] TTL 5 min
  - [ ] cleanup interval 60s
  - [ ] process restart invalidira sve tokene

## 2) Preporuceni redoslijed implementacije

## Korak 1 - Backend Phase A (device model + admin)

Implementirati prvo:
1. `api/src/routes/admin/cameras.js`
2. `api/src/routes/cameras/index.js` claim endpoint
3. `api/src/routes/devices/index.js` enrich s `linkedCamera`
4. mount ruta u `api/src/app.js`

Acceptance (must-pass):
- [ ] Admin moze napraviti register/list/detail/link/unlink/delete flow.
- [ ] User moze claimati kameru putem pairing code + MAC.
- [ ] `DELETE` na linked kameru vraca `409 CAMERA_LINKED`.
- [ ] `GET /api/devices/:id` vraca `linkedCamera` ili `null`.

## Korak 2 - Firmware Phase A/B baseline (connectivity + frame push)

Implementirati odmah nakon backend Phase A (paralelno s backend B moze, ali testirati zajedno):
1. WiFi provisioning
2. WS connect na `/ws/camera/{slug}?apiKey={key}`
3. ping/pong liveness 30s/60s
4. JPEG push loop (~6-7 fps)
5. reconnect backoff 1s->60s

Acceptance (must-pass):
- [ ] valid apiKey: stabilna konekcija i push frameova
- [ ] invalid apiKey: uredan failure (4401) bez crasha uredaja
- [ ] reconnect nakon WiFi/WS prekida radi bez manual reseta

## Korak 3 - Backend Phase B (WS ingest + token + relay)

Implementirati:
1. `api/src/plugins/cameraRegistry.js`
2. `api/src/routes/cameras/ws.js`
3. `api/src/routes/cameras/index.js`:
   - `POST /cameras/:id/stream-token`
   - `GET /cameras/stream/:token`
   - `GET /cameras/snapshot/:token`
4. mount u `api/src/app.js`

Acceptance (must-pass):
- [ ] WS ingest prihvaca JPEG binary frameove.
- [ ] status online/offline se mijenja event-driven na connect/disconnect.
- [ ] token endpoint vraca valid token samo autoriziranom useru.
- [ ] stream endpoint salje MJPEG i zatvara se kad kamera ode offline.
- [ ] snapshot endpoint vraca `image/jpeg` ili `503 NO_FRAME`.

## Korak 4 - Frontend Phase C (portal live rendering)

Implementirati:
1. `web/app/portal/components/VideoStreamCard.js`
2. `web/app/portal/portal.module.css`

Acceptance (must-pass):
- [ ] Bez linked kamere: komponenta se ne renderira.
- [ ] Offline kamera: jasan offline state.
- [ ] Online kamera: token fetch + `<img>` MJPEG prikaz.
- [ ] Silent token refresh 60s prije isteka.
- [ ] Snapshot download radi.

## 3) Integration Gate (prije release-a)

- [ ] End-to-end scenarij: admin provisiona kameru -> user claima kameru -> admin linka senzor -> firmware pusha frame -> portal prikazuje stream.
- [ ] Dva korisnika istovremeno gledaju isti stream bez duplikacije obrade frameova.
- [ ] Mid-stream disconnect kamere dovodi UI u offline/retry bez ruznog fail statea.
- [ ] Security check:
  - [ ] stream ne radi s invalid tokenom
  - [ ] stream ne radi s isteklim tokenom
  - [ ] user bez ownership-a ne moze dobiti stream token

## 4) Rollout redoslijed (preporuka)

1. Deploy backend Phase A
2. Deploy backend Phase B (feature flag za stream endpoint opcionalno)
3. Firmware rollout na pilot uredaje
4. Frontend Phase C rollout za pilot korisnike
5. Postepeni rollout svima

## 5) Operativni minimum nakon rollouta

- [ ] Pratiti WS connect/disconnect rate po kameri
- [ ] Pratiti token issuance i token-expired error rate
- [ ] Pratiti stream start success < 5s
- [ ] Pratiti snapshot success rate
- [ ] Pratiti broj kamera po backend instanci (process-local frame buffer)

## 6) Go/No-Go odluka

Go:
- Svi "must-pass" checkboxi iz Koraka 1-4 i Integration Gate su potvrdeni.

No-Go:
- Bilo koji security acceptance faila.
- Stream recovery nakon disconnecta nije stabilan.
- Frontend ne moze odrzati token refresh bez prekida prikaza.
