---
title: 'Backend v1.5 MQTT Ingestion'
type: 'feature'
created: '2026-04-30'
status: 'draft — pending revision after v1.4'
context:
  - '{project-root}/api/docs/MQTT-PROTOCOL-v1.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-backend-v1-4-mqtt-broker-auth.md'
---

> ⚠️ **Ova spec je preliminarna.** Potrebna je revizija nakon što v1.4 bude implementiran i deploy-an. Konkretno: struktura MongoDB kolekcija, topic routing logika i reconnect ponašanje trebaju biti potvrđeni na temelju iskustva iz v1.4.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** MQTT broker auth infrastruktura je postavljena (v1.4), ali backend se još ne spaja na broker niti procesira poruke s uređaja. Telemetry, status i events stižu na broker ali ih nitko ne čita.

**Approach:** Dodati Fastify plugin koji pri bootu kreira trajni MQTT klijent (`phasmida`), pretplaćuje se na sve uplink topice (`phasmida/+/telemetry`, `phasmida/+/status`, `phasmida/+/events`, `phasmida/+/cmd/ack`), validira i dedup-ira dolazne poruke, te ih pohranjuje u MongoDB. Telemetry ide u postojeću `telemetry` time-series kolekciju u istom formatu kao HTTP `POST /telemetry`. Status ide u novu `device_status` kolekciju (latest per device, ne time-series). Events idu u novu `device_events` kolekciju. Cmd/ack se logira u `command_log` kolekciju (priprema za v1.6). Ova faza ne pokriva slanje komandi prema uređajima (downlink) — to dolazi u v1.6.

## Boundaries & Constraints

**Always:** Koristiti isti telemetry document format kao HTTP `POST /telemetry` handler (ista MongoDB kolekcija, isti shape) — dual-path (HTTP + MQTT) mora biti transparentan za consumers. Deduplicirati telemetry i events po `(device_id, msgId)` — window 5 minuta. Ignorirati poruke s nevalidnim JSON-om (logirati na `warn`, ne rušiti process). Ignorirati poruke čiji MAC slug u topicu ne odgovara registriranom uređaju (logirati na `warn`). Koristiti fiksni reconnect interval od 5s pri gubitku konekcije s brokerom. Pohraniti posljednji status uređaja kao upsert na `device_id` (ne append) — `device_status` je "latest state", ne log.

**Ask First:** Hoće li `device_events` kolekcija biti time-series ili obična — ovisno o tome koliko se events-a očekuje i je li potrebno range-querying po vremenu.

**Never:** Ne modificirati postojeći HTTP `POST /telemetry` handler niti device-auth plugin. Ne bacati unhandled exceptions iz message handlera — sve greške moraju biti caught i logged. Ne pohraniti poruku ako device lookup faila — ne postoji `device_id` za linkanje. Ne implementirati downlink (publish komandi) u ovoj fazi.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Telemetry — novi msgId | Validan payload, `(device_id, msgId)` nije u dedup windowu | Insert u `telemetry` kolekciju, spremi `msgId` u dedup cache | — |
| Telemetry — duplikat msgId | Validan payload, isti `(device_id, msgId)` u zadnjih 5 min | Ignoriraj, logirati na `debug` | — |
| Telemetry — nevalidan JSON | Payload koji se ne može parsati | Logirati na `warn`, odbaciti poruku | — |
| Telemetry — nepoznat uređaj | MAC slug u topicu ne postoji u `devices` | Logirati na `warn`, odbaciti poruku | — |
| Telemetry — duplikat metric u payload | `measurements` ima dva ista `metric` | Odbaciti poruku, logirati na `warn` | — |
| Telemetry — payload > 8KB | Poruka veća od 8192 bytova | Odbaciti, logirati na `warn` | — |
| Status — online | `{ state: 'online', ts, fwVersion, ip }` | Upsert `device_status` po `device_id`, postavi `online: true`, spremi `fwVersion`, `ip`, `last_seen_at` | — |
| Status — offline (graceful) | `{ state: 'offline', ts, reason: 'shutdown' }` | Upsert `device_status`, postavi `online: false`, spremi `reason`, `last_offline_at` | — |
| Status — offline (LWT / revoked) | `{ state: 'offline', ts, reason: 'unexpected'/'revoked' }` | Isto kao graceful, uz logiranje razloga na `info` | — |
| Events — novi msgId | Validan payload, `(device_id, msgId)` nije u dedup windowu | Insert u `device_events` kolekciju | — |
| Events — duplikat msgId | Isti `(device_id, msgId)` u zadnjih 5 min | Ignoriraj, logirati na `debug` | — |
| Cmd/ack — validan | Validan ack payload s `cmdId` | Upsert u `command_log` po `cmdId`, postavi `acked_at`, `ack_status` | — |
| Cmd/ack — nevalidan JSON | Ne može se parsati | Logirati na `warn`, odbaciti | — |
| Broker disconnect | Konekcija izgubljena | Automatski reconnect nakon 5s, logirati na `warn` | Ne rušiti process |
| Broker nedostupan pri bootu | Mosquitto nije pokrenut | Plugin logira grešku i nastavlja pokušavati reconnect; API boot ne pada | — |

</frozen-after-approval>

## Code Map

- `api/src/plugins/mqtt-client.js` — NOVI: Fastify plugin koji inicijalizira MQTT klijent, dekoriraj `fastify.mqttClient`. Registrira message handlere, upravlja reconnectom. Ovisi o `phasmida-mongodb` i `phasmida-env`.
- `api/src/services/mqtt-ingestion-service.js` — NOVI: business logika za obradu poruka (device lookup, dedup, insert). Odvojen od transport sloja radi testabilnosti.
- `api/src/plugins/mongodb.js` — Dodati `device_status`, `device_events`, `command_log` kolekcije i indexe u `ensureCollections`.
- `api/src/plugins/env.js` — Dodati `MQTT_BROKER_URL` i `MQTT_BACKEND_PASSWORD` (v1.4 je dodao password; ovdje dodajemo broker URL).
- `api/src/app.js` — Registrirati `mqtt-client` plugin nakon `mongodb` plugina.
- `api/package.json` — Dodati `mqtt` npm paket (MQTT.js).
- `api/tests/mqtt-ingestion.integration.test.js` — NOVI: integracijski testovi.

## Tasks & Acceptance

**Execution:**

- [ ] `api/package.json` — Dodati `mqtt` (MQTT.js) dependency — Jedini npm paket potreban za MQTT klijent u Node.js.

- [ ] `api/src/plugins/env.js` — Dodati `MQTT_BROKER_URL` (type: string, default: `'mqtt://localhost:1883'`) i ako već nije dodan iz v1.4 — `MQTT_BACKEND_PASSWORD` (required, minLength: 8) — Backend klijent treba znati gdje se spojiti; lokalni plaintext port 1883 je prihvatljiv jer je loopback.

- [ ] `api/src/plugins/mongodb.js` — U `ensureCollections` dodati: (1) `device_status` — obična kolekcija, unique index na `device_id`; (2) `device_events` — obična kolekcija, compound index na `(device_id, ts)`; (3) `command_log` — obična kolekcija, unique index na `cmdId`, index na `device_id` — Priprema persistence sloj za sve MQTT poruke.

- [ ] `api/src/services/mqtt-ingestion-service.js` — Implementirati service s metodama: `handleTelemetry(deviceDoc, payload, rawBytes)`, `handleStatus(deviceDoc, payload)`, `handleEvents(deviceDoc, payload)`, `handleCmdAck(deviceDoc, payload)`. Svaka metoda: (1) validira shape payload-a, (2) dedup-ira gdje je potrebno (`telemetry`, `events`), (3) insertuje/upseruje u MongoDB. Dedup implementirati kao in-memory `Map<string, number>` (key=`device_id:msgId`, value=timestamp) s čišćenjem starih ulaza svakih 5 min — Service ne ovisi o Fastify instanci, prima MongoDB `db` kao injected dependency.

- [ ] `api/src/plugins/mqtt-client.js` — Implementirati Fastify plugin (fp): (1) kreirati MQTT klijent s `mqtt.connect(fastify.config.MQTT_BROKER_URL, { username: 'phasmida', password: fastify.config.MQTT_BACKEND_PASSWORD, clientId: 'phasmida-backend-' + randomUUID(), reconnectPeriod: 5000 })`; (2) na `connect` event subscribeati na `phasmida/+/telemetry`, `phasmida/+/status`, `phasmida/+/events`, `phasmida/+/cmd/ack` s QoS 1; (3) na `message` event parsati topic, lookup device po MAC slug-u, routati na odgovarajući service handler; (4) dekorirati `fastify.mqttClient`; (5) na `onClose` hook — `mqttClient.end()` — Plugin je transport sloj; sva logika ostaje u service-u.

- [ ] `api/src/app.js` — Registrirati `./plugins/mqtt-client` nakon `mongodb` plugina — MQTT plugin ovisi o MongoDB dekoratoru.

- [ ] `api/tests/mqtt-ingestion.integration.test.js` — Napisati testove koji mockaju MQTT broker (ili koriste `mqtt` paket u loopback modu) i direktno pozivaju service metode s fixture payloadima koji pokrivaju sve I/O matrix scenarije — Dokazuje ispravnost ingestion logike neovisno o stvarnom brokeru.

**Acceptance Criteria:**

- Dato validan telemetry payload primljen via MQTT, kada se procesira, tada se insertuje dokument u `telemetry` kolekciju u istom formatu kao HTTP `POST /telemetry` (isti `meta` shape, iste `measurementValues` na root razini dokumenta).
- Dato isti `(device_id, msgId)` u roku 5 minuta, kada stignu dva identična MQTT telemetry payload-a, tada se samo jedan dokument pohrani.
- Dato `{ state: 'online', ... }` na status topicu, kada se procesira, tada `device_status` kolekcija sadrži upsertani dokument za taj `device_id` s `online: true`.
- Dato `{ state: 'offline', ... }` na status topicu, kada se procesira, tada `device_status` dokument za taj `device_id` ima `online: false`.
- Dato MAC slug u topicu koji ne postoji u `devices` kolekciji, kada poruka stigne, tada se odbacuje i logira na `warn` bez inseriranja.
- Dato nevalidan JSON payload, kada poruka stigne, tada se odbacuje i logira na `warn` bez pada procesa.
- Dato payload veći od 8192 bytova na telemetry topicu, kada poruka stigne, tada se odbacuje i logira na `warn`.
- Dato gubitak konekcije s brokerom, kada se dogodi, tada plugin automatski pokušava reconnect svakih 5s bez pada API procesa.
- Dato `cmd/ack` payload s valjanim `cmdId`, kada se procesira, tada `command_log` dokument za taj `cmdId` dobiva `acked_at` i `ack_status` polja.
- Dato da Mosquitto nije dostupan pri bootu, kada se API pokrene, tada boot uspijeva i MQTT plugin nastavlja pokušavati konekciju u pozadini.
