---
title: 'Backend v1.7 Telemetry Read API'
type: 'feature'
created: '2026-05-03'
status: 'draft'
context:
  - '{project-root}/api/docs/MQTT-PROTOCOL-v1.md'
  - '{project-root}/api/src/services/mqtt-ingestion-service.js'
  - '{project-root}/api/src/plugins/mongodb.js'
  - '{project-root}/api/README.md'
---

> ⚠️ **Početni story — utire temelje, ne pokriva sve.** Cilj je definirati osnovne read endpointe i, što je važnije, **probe-aware data model** za čitanje telemetrije. Buduće priče (aggregations, downsampling, exports, cross-biosystem analytics) grade na tim temeljima.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Telemetrija se trenutno samo upisuje (`POST /telemetry` HTTP + MQTT ingestion). Frontend portal nema nijedan read endpoint pa ne može prikazati ni zadnje mjerenje, ni graf, ni status biosustava. Dodatno, model "1 metric → 1 vrijednost po dokumentu" nije dovoljan jer **jedan uređaj može imati više sondi koje šalju iste metrike** (npr. ENV PRO i ENV III oboje šalju `temperature`/`humidity`/`pressure` ali iz različitih senzora). Bez `probe` discriminator-a u read API-ju, podaci se ne mogu razlikovati niti pravilno prikazati.

**Approach:** Dodati read endpointe na telemetry kolekciju koji vraćaju **probe-aware** rezultate. Za svaki uređaj može postojati N "probe streamova" identificiranih s `(device_id, probe)` parom (gdje je `probe` u meta-podacima, npr. `"ENV PRO"`, `"ENV 3"`). API mora znati listati dostupne sonde za uređaj, vraćati zadnje mjerenje per sonda, i serviranje range query-a po vremenu — sve uz autorizaciju da korisnik vidi samo svoje uređaje. Ova faza **ne** uključuje server-side aggregations (avg/min/max po bucketima), downsampling, niti GraphQL/streaming endpointe — samo "raw read" temelje.

## Boundaries & Constraints

**Always:** Svaki read endpoint mora biti zaštićen `verifyUserJwt` i provjeriti da uređaj pripada korisniku (`devices.owner_id === authUser._id`) **ili** da korisnik ima `admin` rolu (`requireRole('admin')`) — nikad ne vraćati telemetriju bez ownership ili admin checka. Revoked uređaj (`device.status === 'revoked'`) vraća 404 `DEVICE_NOT_FOUND` za običnog korisnika, ali admin može čitati povijest i za revoked uređaje. Discriminator za istu metriku unutar uređaja je **`meta.probe`** (string, nullable za legacy/single-probe uređaje). Vremenski range mora imati gornji limit (npr. `limit` parametar, default 500, max 5000) da spriječi memory blow-up. Parametri `from`, `to` i `before` moraju biti ISO 8601 stringovi — nevažeći format vraća 400 `INVALID_RANGE`. Maksimalna duljina raspona je **30 dana** (`to - from <= 30d`) — zahtjev koji to prekorači vraća 400 `RANGE_TOO_LARGE`. Filtrirati uvijek po `meta.device_id` (indexed field), nikad ne raditi full collection scan. Vraćati ISO timestamp string, ne Mongo `Date` instancu.

**Ask First:** Treba li `GET /biosystem/:id/telemetry/latest` u ovoj fazi (tj. agregacija "zadnje mjerenje za sve uređaje u biosustavu"), ili je to follow-up story? Trenutno je u Code Map označeno kao **out of scope** — pričinja se kao prirodna ekstenzija ali zahtijeva dodatnu indeksaciju.

**Never:** Ne implementirati server-side time-bucket agregacije (`$dateTrunc`, `$avg` po satu/danu) — to dolazi u kasnijem story. Ne implementirati streaming (SSE/WebSocket) — portal će za sada raditi polling. Ne brisati ni mijenjati postojeći `POST /telemetry` ni MQTT ingestion put. Ne dirati shape time-series dokumenta — read sloj se prilagođava postojećoj strukturi (ne obrnuto). Ne dodavati per-probe limit (npr. "samo zadnjih 100 ENV PRO mjerenja") u v1 — koristiti single `limit` na cijeli result set.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| List probes for device | `GET /devices/:id/probes`, device pripada useru, ima telemetrije | 200, array `[{ probe, sensorType, metrics: [...], last_seen_at }]` (distinct po `meta.probe`) | — |
| List probes — uređaj nema telemetrije | Auth OK, ownership OK, kolekcija prazna za taj device | 200, `[]` | — |
| List probes — uređaj nije od korisnika | Auth OK, ownership FAIL | 404 `DEVICE_NOT_FOUND` (ne 403, da ne otkriva postojanje) | — |
| List probes — revoked uređaj, obični korisnik | Auth OK, `device.status === 'revoked'` | 404 `DEVICE_NOT_FOUND` | — |
| List probes — revoked uređaj, admin | Admin JWT, `device.status === 'revoked'` | 200, normalan response | — |
| Latest reading per probe | `GET /devices/:id/telemetry/latest`, ownership OK | 200, array `[{ probe, sensorType, timestamp, measurements: { metric: { value, unit } } }]` (jedan zapis per sonda) | — |
| Latest reading — single-probe uređaj (legacy, no `meta.probe`) | Telemetry zapisi nemaju `meta.probe` | 200, jedan element u arrayu s `probe: null` | — |
| Range query | `GET /devices/:id/telemetry?from=...&to=...&probe=ENV+PRO&limit=200` | 200, `{ data: [...], nextCursor: "<ISO>" \| null }` — paginirana lista filtrirana po vremenu i opcionalno sondi | — |
| Range query — cursor paginacija | `GET /devices/:id/telemetry?from=...&to=...&before=<cursor>&limit=200` | 200, sljedeca stranica zapisa starijih od `before` timestamp-a | — |
| Range query — bez `from`/`to` | Default = zadnjih 6 sati (`from = now - 6h`, `to = now`) | 200, lista | — |
| Range query — `limit` > 5000 | Klijent traži 10000 | 400 `INVALID_LIMIT` | — |
| Range query — `from > to` | Nevažeći range | 400 `INVALID_RANGE` | — |
| Range query — raspon > 30d | `to - from > 30 dana` | 400 `RANGE_TOO_LARGE` | — |
| Range query — nepoznata sonda | `probe=xyz` koja ne postoji za ovaj device | 200, `[]` (ne greška — sonda može biti deinstalirana) | — |
| Invalid device id | `GET /devices/abc/...` | 400 `INVALID_DEVICE_ID` | — |
| Bez JWT-a | Nema Authorization headera | 401 `UNAUTHORIZED` | — |

</frozen-after-approval>

## Code Map

- `api/src/services/telemetry-read-service.js` — **NOVI:** business logika za sve read operacije nad `telemetry` kolekcijom. Metode: `listProbesForDevice(deviceId)`, `getLatestPerProbe(deviceId)`, `queryRange(deviceId, { from, to, probe, limit })`. Sve metode primaju `device_id` (ObjectId) i rade samo MongoDB query-e — **bez** ownership checka (to je odgovornost route layera). Ova separacija omogućuje budući reuse za biosystem-level agregacije.
- `api/src/schemas/telemetry.js` — **NOVI:** JSON schema definicije za read responses (`probeListItem`, `latestReadingItem`, `telemetryRecord`).
- `api/src/routes/devices/telemetry.js` — **NOVI:** Fastify plugin koji registrira tri rute pod `/devices/:id/...`:
  - `GET /devices/:id/probes`
  - `GET /devices/:id/telemetry/latest`
  - `GET /devices/:id/telemetry`
  
  Svaka ruta: (1) `verifyUserJwt`, (2) ownership check (`devices.findOne({ _id, owner_id })` → 404 ako fail), (3) delegira na service.
- `api/src/routes/devices/index.js` — Registrirati novi sub-plugin (`fastify.register(require('./telemetry'))`).
- `api/src/plugins/mongodb.js` — Provjeriti da `telemetry` kolekcija ima index na `meta.device_id` (time-series već automatski indeksira `timestamp` + meta — potvrditi i dodati explicitni `(meta.device_id, meta.probe, timestamp desc)` ako ga nema).
- `api/tests/telemetry-read.integration.test.js` — **NOVI:** integracijski testovi koji insertuju fixture telemetry zapise (uključujući oba primjera iz user requesta — ENV PRO i ENV III na istom uređaju) i validiraju sve scenarije iz I/O matrice.
- `api/README.md` — Dodati sekciju za nove rute pod `/devices` (probe + telemetry read endpointi) i error codes (`INVALID_LIMIT`, `INVALID_RANGE`, `RANGE_TOO_LARGE`).

**Out of scope za ovu priču (zabilježeno za follow-up):**
- `GET /biosystem/:id/telemetry/latest` (agregacija po biosustavu)
- Server-side time-bucket aggregations (`$dateTrunc`)
- CSV/JSON export endpoint
- SSE/WebSocket streaming
- Cross-device correlation queries

## Tasks & Acceptance

**Execution:**

- [ ] `api/src/plugins/mongodb.js` — Dodati compound index `{ 'meta.device_id': 1, 'meta.probe': 1, timestamp: -1 }` na `telemetry` kolekciju u `ensureCollections`. Razlog: pokriva sva tri read use-case-a (latest per probe, range query po sondi, distinct probes per device) bez full scan-a.

- [ ] `api/src/services/telemetry-read-service.js` — Implementirati service factory `createTelemetryReadService(db)` koji vraća objekt s metodama:
  - `listProbesForDevice(deviceId)` → aggregation pipeline: `$match { 'meta.device_id': deviceId }`, `$sort { 'meta.received_at': -1 }`, `$group { _id: '$meta.probe', sensorType: { $first: '$meta.sensorType' }, last_seen_at: { $first: '$meta.received_at' }, sample: { $first: '$$ROOT' } }`, plus mapping da izvuče listu metrika iz top-level ključeva `sample` dokumenta — svi ključevi osim `_id`, `timestamp` i `meta`. Ovo je jedini pouzdan izvor liste metrika jer `meta.sensors` je opcionalno (postoji samo kad mjerenje uključuje `unit`/`source`/`accuracy`). Sort i grouping po `meta.received_at` (ne `timestamp`) jer firmware može poslati backlog s prošlim ili budućim `timestamp`-om.
  - `getLatestPerProbe(deviceId)` → aggregation kao `listProbesForDevice` ali vraća cijeli zadnji dokument per probe + maped measurements (`{ metric: { value, unit } }`). Sort po `meta.received_at` (ne `timestamp`) — `timestamp` u response-u ostaje firmware-reported vrijednost ali se ne koristi za određivanje što je "zadnje". `meta.mac_address` se mora izostaviti iz response-a.
  - `queryRange(deviceId, { from, to, probe, limit, before })` → `find` query s timestamp range (`from <= timestamp <= to`), opcionalnim probe filterom, opcionalnim `before` kursorom (`timestamp < before` za paginaciju), sort `timestamp: -1`, limit+1 (fetch jedan više da detektira postoji li sledeća stranica). Response: `{ data: docs.slice(0, limit), nextCursor: docs.length > limit ? docs[limit-1].timestamp.toISOString() : null }`. `meta.mac_address` se mora izostaviti iz svakog vraćenog dokumenta.
  
  Razlog: čista separacija query logike od HTTP sloja, lako testabilno.

- [ ] `api/src/schemas/telemetry.js` — Definirati response schemas za sva tri endpointa. Razlog: konzistentnost s ostalim modulima i Swagger UI dokumentacija.

- [ ] `api/src/routes/devices/telemetry.js` — Implementirati tri rute. Helper funkcija `loadOwnedDevice(fastify, deviceId, authUser)` vraća device dokument ili thowa Fastify 404 grešku. Logika: dohvati device po `_id`; ako ne postoji → 404. Ako je `authUser.role !== 'admin'` i (`device.owner_id` != `authUser._id` ili `device.status === 'revoked'`) → 404 `DEVICE_NOT_FOUND`. Admin može čitati svaki uređaj bez obzira na vlasništvo i status. Sve rute koriste isti helper. Razlog: DRY ownership + admin bypass + revoked check na jednom mjestu.

- [ ] `api/src/routes/devices/index.js` — Registrirati `await fastify.register(require('./telemetry'))` unutar `deviceRoutes` (sub-plugin pattern). Razlog: rute pripadaju pod `/devices` namespace, a izdvojene su u zaseban file zbog veličine.

- [ ] `api/tests/telemetry-read.integration.test.js` — Pokriti sve scenarije iz I/O matrice. **Ključni test:** insert dva zapisa na isti `device_id` ali s različitim `meta.probe` (ENV PRO i ENV III iz user fixture-a) → `getLatestPerProbe` mora vratiti **dva** zasebna zapisa, ne jedan. Razlog: dokazuje da je probe-aware model ispravno implementiran.

**Acceptance Criteria:**

- Svi testovi prolaze.
- `GET /devices/:id/probes` vraća distinct sonde za uređaj s vlasništvom.
- `GET /devices/:id/telemetry/latest` vraća **po jedan zapis za svaku sondu** kad uređaj ima više sondi.
- `GET /devices/:id/telemetry?from=...&to=...&probe=...&limit=...` filtrira po sva tri parametra i vraća `{ data, nextCursor }` — `nextCursor` je `null` kad nema više zapisa.
- Cursor paginacija radi: društva stranica s `?before=<nextCursor>` vraća zapise starije od cursora.
- Ownership check vraća 404 (ne 403) za tuđe uređaje i za revoked uređaje za običnog korisnika.
- Admin korisnik može čitati telemetriju svakog uređaja uključujući revoked.
- Svi `timestamp` i `last_seen_at` u response-ima su ISO 8601 stringovi (format `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$`). Integracijski test eksplicitno assertira format na barem jednom polju po endpointu.
- Compound index `{ 'meta.device_id': 1, 'meta.probe': 1, timestamp: -1 }` postoji nakon prvog boota.
- README.md u `api/` ažuriran novim sekcijama: rute pod `/devices` (probe + telemetry read endpointi), error codes (`INVALID_LIMIT`, `INVALID_RANGE`, `RANGE_TOO_LARGE`).

## Open Questions / Follow-ups

1. **Biosystem-level agregacije** — treba li `GET /biosystem/:id/telemetry/latest` (vraća zadnja mjerenja svih uređaja u biosustavu, group by `(device_id, probe)`)? Ako da → posebna priča, jer zahtijeva join `bioactive_systems` ↔ `devices` ↔ `telemetry`.
2. **Probe metadata kolekcija** — trenutno se `probe` ime izvlači iz `meta.probe` u svakom telemetry zapisu. Treba li posebna `device_probes` kolekcija s probe katalogom (label, opis, kalibracija, instalacija)? Vrijedi razmotriti kad portal počne tražiti per-probe konfiguraciju.
3. **Time-bucket aggregations** — kad portal krene crtati grafove preko duljih perioda (24h+, 7d+, 30d+), trebat će server-side downsampling. Posebna priča — `GET /devices/:id/telemetry/aggregate?bucket=1h&fn=avg`.
4. **Default vremenski range** — postavljen na **6 sati** (`from = now - 6h` ako nije poslan). Frontend se prilagođava.
5. **Brisanje stare telemetrije** — Mongo time-series podržava `expireAfterSeconds` na cijeloj kolekciji. Treba li definirati retention politiku? Posebna priča.
6. **Rate limiting i cache** — portal će raditi polling read endpointa. Treba li uvesti per-JWT rate limit (npr. max 60 req/min po korisniku) i/ili `Cache-Control`/`ETag` headere da se reducira redundantni load? Posebna priča ili konfiguracija na reverse proxy razini.
