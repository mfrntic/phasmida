---
title: 'Backend v1.6 MQTT Commands and Shared Command Lifecycle'
type: 'feature'
created: '2026-04-30'
status: 'reframed'
context:
  - '{project-root}/api/docs/MQTT-PROTOCOL-v1.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-backend-v1-5-mqtt-ingestion.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-backend-v1-11-rgb-soft-hotplug.md'
---

> Note: Ova specifikacija vise se ne cita kao greenfield preduvjet koji mora prethoditi svim command-based featureima. RGB soft-hotplug je vec valjano implementiran kao feature-specific vertical slice, a ova spec od sada sluzi kao preformulirani infrastrukturni story za normalizaciju shared command lifecycle sloja. Drugim rijecima: stari oblik specifikacije smatra se superseded-as-written, dok ovaj dokument ostaje koristan samo kao refactor / infrastructure source of truth.

> ⚠️ **Ova spec je preliminarna.** Potrebna je revizija nakon što v1.4 i v1.5 budu implementirani i deploy-ani. Detalji implementacije (struktura `command_log`, reconnect ponašanje, offline queue mehanizam) mogu se promijeniti na temelju iskustva iz prethodnih faza.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Backend može primati poruke s uređaja (v1.5), ali nema jedinstveni, reusable lifecycle za slanje komandi prema uređajima. Dio command ponašanja već postoji kroz implementirani RGB soft-hotplug flow, ali je trenutačno vezan uz specifičan feature umjesto da bude opći command subsystem koji mogu koristiti svi sadašnji i budući use caseovi (`start-rgb-verification`, `set-light`, `request-telemetry`, `set-led`, `reboot`, `factory-reset`).

**Approach:** Uvesti shared command lifecycle sloj (`command-service`) koji postaje jedini preporučeni put za izdavanje MQTT downlink komandi. Backend i dalje publishuje komandu na `phasmida/{slug}/cmd` (QoS 1, retained=false), ali izdavanje, queueing, flush, timeout i ACK state tracking prelaze u centralni service. Postojeci RGB verify flow iz v1.11 tretira se kao prvi konkretni consumer tog sloja i migrira se na novi service bez promjene korisnickog UX-a ili firmware contracta. Ako uređaj nije online, komanda se sprema u offline queue u MongoDB i šalje se pri prvom online status eventu. ACK handling je već prisutan u v1.5 (`command_log`) — ovdje se standardizira i proširuje.

## Boundaries & Constraints

**Always:** Generirati `cmdId` na backendu (ULID ili UUIDv4). Poštovati `ttlMs` — ne publishati komandu offline uređaju ako je već istekla. Poštovati limit od max 5 in-flight komandi po uređaju (komande bez ack-a) — odbiti novu komandu s 429 ako je limit dostignut. Koristiti `device_status.online` iz v1.5 za određivanje je li uređaj online. Flush offline queue triggerirati na status `online` eventu (v1.5 handler poziva queue service). Postojeći RGB verify flow smije ostati funkcionalno isti, ali implementacijski treba biti prebačen na shared command lifecycle čim v1.6 bude uveden.

**Ask First:** Treba li korisnik (ne samo admin) moći slati komande sa svog portala, i koje? (`request-telemetry`, `set-led` su kandidati za user scope; `reboot`, `factory-reset` isključivo admin). Treba li slanje komande biti async (fire-and-forget s polling endpointom za status) ili sync s čekanjem na ACK (s timeoutom)?

**Never:** Ne publishati `firmware-update` komandu — rezervirana, nije implementirana u v1. Ne dopustiti `factory-reset` bez `confirm: true` u params (validacija na backend strani, ne samo firmware). Ne pohraniti `cmdId` kao sensitive data u logovima na `info` razini — samo `debug`. Ne zahtijevati rewrite postojećeg RGB featurea; cilj je migracija na shared infrastructure, ne promjena feature ponašanja.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Izdaj komandu — online uređaj | `POST /admin/devices/:id/commands`, device `online: true`, < 5 in-flight | Publishaj na broker, insert u `command_log` s `status: sent`, vrati `201` s `cmdId` | — |
| Izdaj komandu — offline uređaj | Isti endpoint, device `online: false`, komanda unutar TTL-a | Insert u `command_log` s `status: queued`, ne publishaj | — |
| Izdaj komandu — offline, TTL istekao | Isti endpoint, `ttlMs` je manji od očekivanog offline perioda | Insert s `status: expired` odmah, vrati `201` s napomenom | — |
| Izdaj komandu — 5 in-flight limit | 5 komandi s `status: sent` bez ack-a | Odbij s `429 TOO_MANY_IN_FLIGHT` | — |
| Uređaj dolazi online | Status event `{ state: 'online' }` stigao u v1.5 | Flush queue: publishaj sve `queued` komande koje još nisu istekle, ažuriraj status na `sent` | Istekle komande ažuriraj na `expired` bez publishanja |
| ACK stigao (ok/error/rejected) | Ack handler iz v1.5 poziva command service | Ažuriraj `command_log` s `acked_at`, `ack_status`, `ack_result` | — |
| ACK — expired (firmware javio) | `status: expired` u ack payloadu | Ažuriraj `command_log` na `expired`, logirati na `info` | — |
| Timeout bez ACK-a | `ttlMs + 5s` prošlo bez ack-a | Backend job ažurira `command_log` na `timeout` | — |
| Dohvati status komande | `GET /admin/devices/:id/commands/:cmdId` | Vrati `command_log` dokument | 404 ako ne postoji |
| Listaj komande uređaja | `GET /admin/devices/:id/commands?status=sent` | Vrati paginated listu komandi za uređaj | — |
| RGB verify kroz shared flow | `POST /devices/:id/capabilities/rgb/verify`, device `online: true` | Ruta delegira na `command-service`, command_log lifecycle ostaje konzistentan sa svim ostalim komandama | Bez promjene UX-a ili firmware contracta |

</frozen-after-approval>

## Existing Feature Alignment

RGB soft-hotplug iz v1.11 smatra se valjanom postojećom implementacijom featurea, ali nije konačni infrastrukturni oblik command layera.

Ova spec namjerno redefinira v1.6 kao **normalizaciju i centralizaciju postojećeg i budućeg downlink ponašanja**, a ne kao greenfield izradu iz nule.

To znači:

- RGB verify ostaje business feature koji je već uveden.
- Ne mijenja se portal UX, sessionId model ni firmware command contract.
- Mijenja se samo način na koji backend izdaje i prati komandu: umjesto feature-specifičnog publish flowa koristi se shared `command-service`.

Prvi cilj v1.6 je zato migracija postojećeg `start-rgb-verification` toka na reusable command lifecycle, a zatim dodavanje generičkih admin/user command endpointa za ostale tipove komandi.

## Code Map

- `api/src/services/command-service.js` — NOVI: issue komande, queue management, flush logika, timeout job.
- `api/src/routes/admin/index.js` — Dodati `POST /admin/devices/:id/commands`, `GET /admin/devices/:id/commands`, `GET /admin/devices/:id/commands/:cmdId`.
- `api/src/routes/devices/index.js` — Refaktorirati RGB verify dispatch da koristi `command-service` umjesto feature-specifičnog direct publish flowa.
- `api/src/services/mqtt-ingestion-service.js` — Proširiti `handleCmdAck` da poziva `command-service` za ack update (koordinacija između v1.5 i v1.6).
- `api/src/plugins/mqtt-client.js` — Exposati `publish` metodu za downlink (ili koristiti `fastify.mqttClient.publish()`).
- `api/src/plugins/mongodb.js` — Dodati TTL index na `command_log.expires_at` za automatsko čišćenje starih zapisa.
- `api/tests/mqtt-commands.integration.test.js` — NOVI: integracijski testovi.

## Tasks & Acceptance

*Detaljni task breakdown bit će definiran u reviziji ove spec-e nakon završetka v1.5.*

**Acceptance Criteria (revised):**

- Dato online uređaj s < 5 in-flight komandi, kada admin pozove `POST /admin/devices/:id/commands`, tada se komanda publisha na broker i `command_log` pokazuje `status: sent`.
- Dato offline uređaj, kada admin izda komandu unutar TTL-a, tada se komanda sprema u queue i šalje pri prvom online eventu.
- Dato offline uređaj s isteklim TTL-om, kada backend obrađuje queue pri dolasku online, tada istekle komande se markaju `expired` i ne publishaju se.
- Dato 5 in-flight komandi bez ACK-a, kada admin pokuša izdati 6., tada API vraća 429.
- Dato `factory-reset` komanda bez `confirm: true` u params, kada backend prima request, tada odbija s 400 bez publishanja na broker.
- Dato validan ACK od firmware-a, kada `handleCmdAck` procesira poruku, tada `command_log` za taj `cmdId` dobiva `acked_at` i `ack_status`.
- Dato postojeći RGB soft-hotplug verify endpoint, kada se v1.6 uvede, tada ruta koristi shared `command-service` bez promjene response contracta, sessionId modela ili portal UX-a.
