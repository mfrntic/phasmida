---
title: 'Backend v1.4 MQTT Broker Auth'
type: 'feature'
created: '2026-04-30'
status: 'ready'
context:
  - '{project-root}/api/docs/MQTT-PROTOCOL-v1.md'
  - '{project-root}/_bmad-output/planning-artifacts/prd-phasmida-backend-v1.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Phasmida trenutno nema MQTT infrastrukturu — uređaji komuniciraju isključivo kroz HTTP `POST /telemetry`. Za podršku real-time komandi, online/offline statusa i event-driven arhitekture potreban je MQTT broker s dinamičkim auth modelom.

**Approach:** Instalirati Mosquitto s `mosquitto-go-auth` pluginom koji za svaki CONNECT i svaki publish/subscribe poziva Phasmida API. Backend izlaže dva interna endpointa (`/internal/mqtt-auth/user` i `/internal/mqtt-auth/acl`) dostupna samo na localhostu. Nema lokalnih `password_file` ni `acl_file` po uređaju — sav provisioning ostaje isključivo u backend API-ju. Ova faza pokriva samo auth infrastrukturu; MQTT ingestion (subscribe na topice i pohrana) dolazi u v1.5.

## Boundaries & Constraints

**Always:** `/internal/mqtt-auth/*` endpointi smiju biti dostupni samo s `127.0.0.1` (bind na localhost ili provjera `X-Forwarded-For` / source IP u Fastify middleware-u). Odgovarati isključivo `200` (dozvoljeno) ili `403` (odbijeno) — nikad 4xx/5xx koji bi Mosquitto mogao pogrešno interpretirati. Validirati MAC slug format (`/^[0-9a-f]{12}$/`) na user auth endpointu. Koristiti `fastify.config.MQTT_BACKEND_PASSWORD` za provjeru backend credentialsa — ne hardcodirati. Logirati svaki auth pokušaj (username, rezultat, razlog) na `debug` razini radi dijagnostike.

**Ask First:** Hoće li se `/internal` endpointi dodatno štititi s tajnim headerom (npr. `X-Internal-Token`) uz IP check, ili je IP-only dovoljan za v1.

**Never:** Ne izlagati `/internal/mqtt-auth/*` kroz Swagger/OpenAPI dokumentaciju. Ne vraćati razlog odbijanja u response bodyju (samo HTTP status) — ne davati brokeru informaciju zašto autentikacija nije uspjela. Ne dodavati MQTT ingestion logiku u ovoj fazi — samo auth endpointi.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Device auth — uspješno | `username=aabbccddeeff`, `password=<valid_api_key>`, device `status: active` | `200 OK` | — |
| Device auth — revokiran | `username=aabbccddeeff`, device `status: revoked` | `403 Forbidden` | — |
| Device auth — neispravan ključ | `username=aabbccddeeff`, password ne odgovara `api_key` | `403 Forbidden` | — |
| Device auth — nepostoji | `username=aabbccddeeff`, nema u `devices` kolekciji | `403 Forbidden` | — |
| Device auth — neispravan slug format | `username=AA:BB:CC:DD:EE:FF` (display forma) | `403 Forbidden` — slug regex provjera pada | — |
| Backend auth — uspješno | `username=phasmida`, `password=<MQTT_BACKEND_PASSWORD>` | `200 OK` | — |
| Backend auth — pogrešan password | `username=phasmida`, password ne odgovara env var | `403 Forbidden` | — |
| ACL — device publish vlastiti topic | `username=aabbccddeeff`, `topic=phasmida/aabbccddeeff/telemetry`, `acc=2` | `200 OK` | — |
| ACL — device publish tuđi topic | `username=aabbccddeeff`, `topic=phasmida/ffffffffffff/telemetry`, `acc=2` | `403 Forbidden` | — |
| ACL — device subscribe na cmd | `username=aabbccddeeff`, `topic=phasmida/aabbccddeeff/cmd`, `acc=1` | `200 OK` | — |
| ACL — backend subscribe na sve | `username=phasmida`, `topic=phasmida/aabbccddeeff/telemetry`, `acc=1` | `200 OK` | — |
| ACL — backend publish na status | `username=phasmida`, `topic=phasmida/aabbccddeeff/status`, `acc=2` | `200 OK` (potrebno za retained cleanup pri revoke) | — |
| ACL — backend publish na cmd | `username=phasmida`, `topic=phasmida/aabbccddeeff/cmd`, `acc=2` | `200 OK` | — |
| ACL — topic izvan `phasmida/` prefiksa | Bilo koji username, `topic=other/topic`, `acc=1` | `403 Forbidden` | — |
| Internal endpoint s vanjske mreže | Request s IP koji nije `127.0.0.1` | `403 Forbidden` | Logirati pokušaj na `warn` razini |

</frozen-after-approval>

## Code Map

- `api/src/plugins/env.js` — Dodati `MQTT_BACKEND_PASSWORD` u env shemu (required u production, string, minLength 8).
- `api/src/routes/internal/index.js` — NOVI: `/internal/mqtt-auth/user` i `/internal/mqtt-auth/acl` endpointi.
- `api/src/app.js` — Registrirati `/internal` routes s prefiksom `/internal`.
- `api/tests/mqtt-auth.integration.test.js` — NOVI: integracijski testovi za sve I/O matrix scenarije.

## Tasks & Acceptance

**Execution:**

- [ ] `api/src/plugins/env.js` — Dodati `MQTT_BACKEND_PASSWORD` u required env varijable (type: string, minLength: 8); dodati u required array — Sprječava boot bez postavljene lozinke za backend MQTT klijent.

- [ ] `api/src/routes/internal/index.js` — Kreirati novi Fastify route file. Dodati `preHandler` hook na sve `/internal/*` rute koji provjerava da `request.socket.remoteAddress` odgovara `127.0.0.1` ili `::1`; vraća `403` ako ne odgovara. Ne logirati body u error slučaju (ne exposati credentials u logove) — Izolira interne endpointe od vanjske mreže.

- [ ] `api/src/routes/internal/index.js` — Implementirati `POST /internal/mqtt-auth/user`. Request body: `{ username, password, clientid }`. Logika: (1) ako `username === 'phasmida'`, provjeriti `password === fastify.config.MQTT_BACKEND_PASSWORD`, vrati `200`/`403`; (2) inače, validirati `username` regex `/^[0-9a-f]{12}$/`, pronaći uređaj u `devices` kolekciji po `mac_address` (normaliziran u slug oblik: lowercase hex bez separatora), provjeriti `status === 'active'` i `api_key === password`, vrati `200`/`403`. Uvijek logirati `{ username, result: 'ok'|'denied', reason }` na `debug` razini — Implementira dinamičku autentikaciju uređaja bez lokalnih password datoteka.

- [ ] `api/src/routes/internal/index.js` — Implementirati `POST /internal/mqtt-auth/acl`. Request body: `{ username, clientid, topic, acc }`. Logika: (1) ako `username === 'phasmida'`, provjeri da `topic` počinje s `phasmida/`, vrati `200`; (2) inače, provjeri da je `topic` unutar grane `phasmida/{username}/`; (3) za uređaje dodatno poštovati smjer pristupa: `acc=1` (subscribe) dozvoli samo `phasmida/{username}/cmd`, a `acc=2` (publish) dozvoli samo `telemetry`, `status`, `events` i `cmd/ack`; sve ostalo vrati `403` — Implementira per-device topic izolaciju bez statičkih ACL datoteka.

- [ ] `api/src/app.js` — Registrirati `./routes/internal` s prefiksom `/internal` nakon ostalih route registracija — Integrira interne endpointe u app bootstrap.

- [ ] `api/tests/mqtt-auth.integration.test.js` — Napisati integracijske testove koji pokrivaju sve scenarije iz I/O matrice; koristiti MongoDB test fixture s jednim aktivnim i jednim revokanim uređajem — Dokazuje ispravnost auth logike i sprječava regresije.

**Acceptance Criteria:**

- Ako je uređaj aktivan i ima ispravan `api_key`, kada `POST /internal/mqtt-auth/user` primi odgovarajuće vjerodajnice (`username` u slug formatu), tada endpoint vraća `200 OK`.
- Ako je uređaj sa `status: revoked`, kada `POST /internal/mqtt-auth/user` primi njegove vjerodajnice, tada endpoint vraća `403 Forbidden`.
- Ako je `username=phasmida` i password odgovara vrijednosti iz `MQTT_BACKEND_PASSWORD`, kada `POST /internal/mqtt-auth/user` primi request, tada endpoint vraća `200 OK`.
- Ako je `username=phasmida` i password je netočan, kada `POST /internal/mqtt-auth/user` primi request, tada endpoint vraća `403 Forbidden`.
- Ako je `username=aabbccddeeff`, `topic=phasmida/aabbccddeeff/telemetry` i `acc=2`, kada `POST /internal/mqtt-auth/acl` primi request, tada endpoint vraća `200 OK`.
- Ako je `username=aabbccddeeff`, `topic=phasmida/ffffffffffff/telemetry` (tuđi topic) i `acc=2`, kada `POST /internal/mqtt-auth/acl` primi request, tada endpoint vraća `403 Forbidden`.
- Ako je `username=phasmida`, `topic=phasmida/aabbccddeeff/status` i `acc=2` (publish), kada `POST /internal/mqtt-auth/acl` primi request, tada endpoint vraća `200 OK` (potrebno za retained cleanup pri revoke).
- Ako request dolazi s IP adrese koja nije `127.0.0.1`/`::1`, kada bilo koji `/internal/*` endpoint primi request, tada endpoint vraća `403 Forbidden` i logira pokušaj na `warn` razini.
- Ako je `MQTT_BACKEND_PASSWORD` kraći od 8 znakova, kada se aplikacija pokrene, tada boot pada s validacijskom greškom.
- Ako se zatraži `/internal/mqtt-auth/user` ili `/internal/mqtt-auth/acl`, endpointi nisu vidljivi u Swagger/OpenAPI dokumentaciji.

## Mosquitto konfiguracija (infrastruktura, van koda)

Ovo nije zadatak za code implementaciju već operativni preduvjet koji mora biti ispunjen na serveru prije deploymenta:

```conf
persistence true
persistence_location /mosquitto/data/
log_dest stdout

listener 1883 0.0.0.0
allow_anonymous false

listener 8883
cafile /etc/ssl/certs/ca-certificates.crt
certfile /etc/letsencrypt/live/phasmida.eu/fullchain.pem
keyfile  /etc/letsencrypt/live/phasmida.eu/privkey.pem

auth_plugin /mosquitto/go-auth.so
auth_opt_backends http
auth_opt_http_host <api-service-hostname>
auth_opt_http_port 3000  # mora odgovarati API_PORT varijabli API procesa
auth_opt_http_getuser_uri /internal/mqtt-auth/user
auth_opt_http_aclcheck_uri /internal/mqtt-auth/acl
auth_opt_http_response_mode status
auth_opt_http_params_mode json
auth_opt_cache false
auth_opt_log_level info
```

Port 1883 ne otvarati prema javnoj mreži. Za lokalni debug: `listener 1883` s `bind_address 127.0.0.1`.
