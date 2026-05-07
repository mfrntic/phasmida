---
title: 'Backend v1.11 Soft Hotplug RGB Discovery'
type: 'feature'
created: '2026-05-07'
status: 'proposed'
baseline_commit: 'main'
language: 'hr'
context:
  - '{project-root}/docs/set-light-command.md'
  - '{project-root}/api/docs/MQTT-PROTOCOL-v1.md'
  - '{project-root}/api/src/services/mqtt-ingestion-service.js'
  - '{project-root}/api/src/routes/devices/index.js'
  - '{project-root}/api/src/schemas/device.js'
  - '{project-root}/api/tests/mqtt-ingestion.integration.test.js'
  - '{project-root}/web/app/portal/devices/[id]/page.js'
  - '{project-root}/web/tests'
---

<frozen-after-approval reason="human-owned intent - do not modify unless human renegotiates">

## Story

Kao vlasnik uredaja,
zelim naknadno spojiti RGB Unit i aktivirati ga kroz Cloud portal bez reflasha firmware-a,
kako bi portal nakon verifikacije odmah otkljucao RGB kontrolu za taj uredaj.

## Problem

Trenutni model ne daje pouzdan runtime auto-detect RGB dodatka kao kod I2C sondi:

1. Probe hot-plug postoji za I2C sonde i evente probe-connected/probe-disconnected.
2. RGB traka nema readback kanal za hard auto-detekciju prisutnosti.
3. Korisnik moze naknadno kupiti RGB Unit i ocekuje da Cloud to prepozna bez servisne intervencije.

Potrebno je uvesti Soft hotplug onboarding tok koji daje ekvivalentan UX "naknadnog prikljucivanja" bez HW dorade.

## Scope

In scope:
- Soft hotplug verifikacijski tok za RGB dostupnost po uredaju.
- Capability state model na uredaju (rgb status + metadata verifikacije).
- API endpointi za pokretanje i zavrsetak verifikacije.
- MQTT command/event integracija za verifikacijski ciklus.
- Portal UI wizard "Dodaj RGB modul" i uvjetno prikazivanje RGB kontrola.
- Audit i rate-limit pravila za verifikaciju.
- Integracijski testovi za backend i osnovni UI testovi za portal.

Out of scope:
- Hardverski auto-detect (ID pin, I2C ident chip).
- Potpuna automatika bez korisnicke potvrde na uredaju.
- Redizajn postojeceg set-light payload modela.

## Boundaries and Constraints

Always:
- RGB capability mora biti potpuno odvojena od DLight i ostalih sensor probe tokova.
- Backend ostaje source of truth za capability status.
- Firmware mora potvrditi rezultat verifikacije kroz sessionId i ttl ogranicenja.
- Jedna aktivna verifikacijska sesija po uredaju.
- Svi pokusaji i rezultati moraju biti auditabilni.

Never:
- Ne inferirati RGB dostupnost iz DLight ili drugih telemetry mjerenja.
- Ne prikazivati aktivne RGB kontrole kad capability nije enabled.
- Ne tretirati pojedinacni timeout kao trajno disabled bez mogucnosti ponovne verifikacije.

## Data Model Additions

### devices collection

Dodati capability objekt:
- capabilities.lighting.rgbStatus: enum [unknown, pending_verification, enabled, disabled, error]
- capabilities.lighting.verifiedAt: Date|null
- capabilities.lighting.verifiedBy: ObjectId|null
- capabilities.lighting.verificationMethod: string|null (ocekivano: soft-hotplug)
- capabilities.lighting.lastAttemptAt: Date|null
- capabilities.lighting.lastSessionId: string|null

### device_events collection

Postojeca kolekcija se koristi za:
- type: rgb-verification-result
- details/session payload: sessionId, result, reason(optional)

### Optional: command_log collection

Prosiriti zapis verifikacijske komande:
- command_type: start-rgb-verification
- verification_session_id

## API and Service Changes

1. Devices API: start verification
- POST /devices/:id/capabilities/rgb/verify
- Auth: verifyUserJwt, owner or admin
- Behavior:
  - Validira online status uredaja.
  - Ako postoji aktivna sesija, vraca 409 ACTIVE_VERIFICATION.
  - Kreira sessionId + expiresAt.
  - Postavlja rgbStatus = pending_verification.
  - Salje MQTT command start-rgb-verification.
  - Upisuje command_log + attempt metadata.

2. Devices API: cancel verification (required)
- POST /devices/:id/capabilities/rgb/cancel
- Auth: verifyUserJwt, owner or admin
- Behavior:
  - Ako nema aktivne sesije, vraca 204 bez promjene.
  - Ako sesija postoji, postavlja rgbStatus=unknown i cisti lastSessionId.
  - Backend NE salje MQTT komandu prema uredjaju — firmware ce sesiju zatvoriti lokalnim timeoutom.
  - Odgovor: 204 No Content.

3. MQTT ingestion: events handler
- U handleEvents obraditi event type rgb-verification-result:
  - Validirati sessionId i otvorenu sesiju (ako sessionId ne odgovara, ignorirati event).
  - result=confirmed -> rgbStatus=enabled, verifiedAt=now, verificationMethod=soft-hotplug.
  - result=rejected -> rgbStatus=disabled (eksplicitna odluka korisnika, ponavlja se retry).
  - result=timeout -> rgbStatus=unknown (nije potvrdjeno ni odbijeno, retry je moguc).
  - result=error -> rgbStatus=error (tehnicka greska, npr. led_driver_error).
  - Zatvoriti sesiju i ocistiti lastSessionId.

4. Session TTL cleanup (obavezno)
- Sesija moze ostati u pending_verification zauvijek ako uredjaj nikad ne posalje event (offline, reboot bez NVS).
- Backend mora enforcati expiry: pri svakom covjeku na GET /devices/:id ili PATCH /devices/:id/capabilities/rgb/verify,
  ako je lastSessionId postavljeno i (now > lastAttemptAt + session_ttl_grace), resetirati na rgbStatus=unknown.
- session_ttl_grace = ttlMs komande + 60s sigurnosni buffer.
- Alternativno: background job koji jednom u 5 minuta cisti istekle sesije (preporuka za produkciju).

5. Device payload/schema i novi endpoint
- GET /devices (lista) vraca capabilities.lighting.rgbStatus (samo status, bez metadata).
- Dodati novi endpoint GET /devices/:id koji vraca puni device detalj ukljucujuci capabilities.lighting.*.
  - Ovaj endpoint trenutno ne postoji u kodu — potrebno ga kreirati.
  - Auth: verifyUserJwt, owner or admin.
- Schema update u api/src/schemas/device.js (dodati capabilitiesLighting schema fragment).

6. Portal polling mehanizam za wizard
- Portal wizard mora znati kad je verifikacija dovrsena bez page refresha.
- Implementirati interval polling na GET /devices/:id svakih 3 s dok je rgbStatus=pending_verification.
- Na status promjenu (enabled/disabled/error/unknown) zaustaviti polling i prikazati rezultat.
- Max polling trajanje = confirmWindowMs + 10 s, potom prikazati timeout UI.

5. Guardrail for set-light dispatch
- Prije slanja set-light komande iz API-a (ako endpoint postoji),
  - ako rgbStatus != enabled, vratiti 409 RGB_NOT_ENABLED.
- Ako se set-light salje drugim internim putem, barem log warning + metric.

## Firmware Contract (required for this story)

Nova komanda:
- type: start-rgb-verification
- params:
  - sessionId: string (required)
  - pattern: discovery_rgb (required)
  - durationMs: integer (optional, default 5000) — koliko dugo traje test pattern
  - confirmWindowMs: integer (optional, default 15000) — koliko dugo firmware ceka korisnicku potvrdu DA/NE nakon sto pattern zapocne

Vazno: `ttlMs` je standardni komandni TTL (valjanost komande u transportu). `confirmWindowMs` je zasebni prozor za korisnicku interakciju, koji pocinje teci tek od trenutka kad firmware prikaze prompt.

Firmware behavior:
- Pokrenuti test pattern na vanjskom RGB outputu (GPIO17 / PORT.C, SK6812 strip).
- Prikazati lokalni prompt na ekranu uredaja (DA/NE) s countdown timerom od confirmWindowMs.
- Poslati event rgb-verification-result s istim sessionId.

Novi event:
- type: rgb-verification-result
- payload:
  - sessionId
  - result: confirmed | rejected | timeout
  - ts
  - reason (optional)
  - meta.pattern, meta.durationMs, meta.confirmWindowMs (optional, za audit)

## Portal UX (web)

Device details page:
- Ako rgbStatus = enabled:
  - prikazi RGB control panel (postojeci set-light UI ili novi panel).
- Ako rgbStatus != enabled:
  - prikazi karticu "RGB nije aktiviran" + CTA "Dodaj RGB modul".

Wizard koraci:
1. Spoji RGB modul na predvideni port.
2. Klikni Pokreni test.
3. Potvrdi na uredaju da je pattern vidljiv.
4. Pricekaj rezultat i prikazi success/fail stanje.

Error states:
- device offline
- active verification exists
- verification timeout
- rejected by device

## Tasks and Subtasks

- [ ] Backend data model i schema
  - [ ] Dodati capabilities.lighting.* polja na devices dokument.
  - [ ] Prosiriti response schema za GET /devices i device details endpoint.

- [ ] Backend API endpointi
  - [ ] Implementirati POST /devices/:id/capabilities/rgb/verify.
  - [ ] Implementirati POST /devices/:id/capabilities/rgb/cancel.
  - [ ] Implementirati GET /devices/:id (novi endpoint, puni device detalj).
  - [ ] Dodati owner/admin autorizaciju i granularne error kodove.
  - [ ] Dodati lazy session TTL cleanup u verify i device detail endpointima.
  - [ ] Dodati rate limiting: max 5 verify pokusaja po uredjaju u 10 minuta.

- [ ] MQTT ingestion promjene
  - [ ] Obraditi rgb-verification-result event.
  - [ ] Uvezati session state i tranzicije statusa.
  - [ ] Dodati audit log i metrice za outcome.

- [ ] Firmware ugovor i kompatibilnost
  - [ ] Dokumentirati start-rgb-verification command u MQTT protokolu.
  - [ ] Implementirati event payload validaciju.

- [ ] Web portal
  - [ ] Dodati RGB activation card i wizard na devices/[id] page.
  - [ ] Uvjetno prikazivati RGB kontrole po rgbStatus.
  - [ ] Prikazati jasne poruke za timeout/rejected/offline.
  - [ ] Implementirati polling mehanizam (interval 3 s, max confirmWindowMs+10 s) za praćenje rezultata verifikacije u wizardu.

- [ ] Testovi
  - [ ] API integration: verify start success i conflict flow.
  - [ ] MQTT ingestion integration: confirmed/rejected/timeout tranzicije.
  - [ ] Web test: conditional rendering enabled vs non-enabled.

## Acceptance Criteria

1. Given uredaj bez aktivirane RGB capability,
when korisnik pokrene verify endpoint i uredaj potvrdi confirmed,
then devices.capabilities.lighting.rgbStatus postaje enabled i portal prikazuje RGB kontrole.

2. Given uredaj online i aktivna verifikacijska sesija,
when korisnik ponovno pokrene verify endpoint,
then API vraca 409 ACTIVE_VERIFICATION bez kreiranja nove sesije.

3. Given uredaj posalje rgb-verification-result rejected,
when backend obradi event,
then rgbStatus postaje disabled i portal ne prikazuje aktivne RGB kontrole.

4. Given verifikacija ne bude potvrdena unutar TTL,
when sesija istekne,
then rgbStatus postaje error ili unknown prema pravilu i UI prikazuje retry CTA.

5. Given DLight telemetry i probe events,
when RGB capability state transitions,
then nijedna DLight logika niti telemetry read endpoint ne mijenjaju RGB status.

6. Given korisnik s owner pravima,
when otvori devices detalje,
then vidi tocan rgbStatus i zadnji metadata zapis verifikacije.

## Verification

Commands:
- cd api ; node --test tests/mqtt-ingestion.integration.test.js
- cd api ; node --test tests/devices.integration.test.js
- cd web ; npm test
- cd web ; npm run lint -- --file app/portal/devices/[id]/page.js

</frozen-after-approval>
