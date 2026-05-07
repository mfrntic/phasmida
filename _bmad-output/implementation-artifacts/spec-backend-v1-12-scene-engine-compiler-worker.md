# Spec Backend v1.12 — Scene Engine, YAML Compiler i 24/7 Worker

Status: Draft for implementation  
Owner: Backend + Frontend Portal  
Date: 2026-05-08

---

## 1. Zašto ovaj dokument

Ovaj dokument definira kako u Phasmida projektu implementirati scene sustav za RGB rasvjetu koji je:

- jednostavan za korisnika (fiksno vrijeme, npr. `07:00`),
- dovoljno moćan za napredne slučajeve (sunrise/sunset, daily recompilation),
- operativno stabilan za 24/7 izvršavanje.

Cilj je izbjegnuti "magiju" i nepredvidivo ponašanje: scene se pišu u YAML-u, kompajliraju u deterministički dnevni plan i izvršavaju kroz dedicated worker proces u `api` domenu.

---

## 2. Kontekst postojećeg projekta

Sustav već ima jaku bazu za ovaj feature:

- MQTT backend klijent i uplink ingest (`telemetry`, `status`, `events`, `cmd/ack`) postoji.
- `command_log` postoji i već služi kao command trace.
- RGB verify flow već šalje downlink komande i zapisuje command state.
- `set-light` command contract je već definiran i implementiran na firmware strani.

Zaključak: ne gradimo od nule, nego dodajemo scene sloj iznad postojećeg command/MQTT temelja.

---

## 3. Scope v1.12

### In-scope

- YAML scene authoring model (fixed + solar + mixed)
- Scene compiler: `YAML -> Compiled Daily Plan`
- Dedicated 24/7 scene worker u API repou
- Recompile triggeri (scene update, daily rollover, lokacija/timezone change)
- Device assignment model (`device -> active scene`)
- Runtime izvršavanje i watchdog-aware refresh

### Out-of-scope (v1.12)

- full custom script jezik (eval korisničkog koda)
- marketplace/share scene između korisnika
- AI scene generation
- kompleksni layering više scena po istom device-u
- astro/weather eksterni feed integracije (ostaviti hook za kasnije)

---

## 4. Arhitektura rješenja

## 4.1 Komponente

1. Scene API (CRUD + validate + publish)
- Učitava i sprema YAML verzije scene.
- Pokreće compile pipeline.

2. Scene Compiler
- Parse + schema + semantička validacija.
- Resolve vremena (`07:00`, `sunrise+20m`).
- Generira deterministički dnevni plan.

3. Scene Runtime Service
- Učitava compiled plan i računa `desired state` po timestampu.

4. Scene Worker (dedicated process)
- 24/7 loop za izvršavanje.
- Slanje `set-light` komandi preko postojećeg MQTT command toka.
- Watchdog refresh i online/offline handling.

## 4.2 Deployment princip

Worker je zaseban proces unutar `api` projekta (npr. `npm run worker:scenes`), a ne dio web aplikacije.

Razlog:
- web nije 24/7 runtime,
- API infra i MQTT kontekst su već na backendu,
- worker je lakše skalirati i nadzirati kao odvojeni proces.

---

## 5. Scene DSL (YAML)

## 5.1 Dizajn principi

- Čitljiv za čovjeka
- Strogo validiran
- Bez runtime eval-a
- Podržava i jednostavne i geografske scenarije

## 5.2 Dual mode

Podržana su 3 moda:

- `fixed`: samo fiksna vremena (`07:00`, `21:30`)
- `solar`: samo sun događaji (`sunrise-30m`, `sunset+20m`)
- `mixed`: kombinacija oba

## 5.3 YAML v1 contract

YAML v1 mora biti strogo deklarativan. Nema korisničkog koda, izraza, petlji ni runtime eval-a.

### 5.3.1 Obavezna top-level polja

- `version`: trenutno uvijek `1`
- `name`: korisnički naziv scene
- `timezone`: IANA timezone, npr. `Europe/Zagreb`
- `mode`: `fixed | solar | mixed`
- `schedule`: lista događaja

### 5.3.2 Opcionalna top-level polja

- `description`: slobodan tekst
- `scope`: `global | user`
- `location`: obavezno samo ako scena koristi solar evente
- `days`: lista dana u tjednu; ako nije zadano, scena vrijedi za svih 7 dana
- `meta`: neizvršni metadata objekt za UI i audit

### 5.3.3 `location` shape

```yaml
location:
  lat: 45.81
  lon: 15.98
```

Pravila:
- `lat`: number, `-90..90`
- `lon`: number, `-180..180`

### 5.3.4 `days` shape

Podržane vrijednosti:

- `mon`
- `tue`
- `wed`
- `thu`
- `fri`
- `sat`
- `sun`

Ako `days` nije zadan, compiler ga normalizira na svih sedam dana.

### 5.3.5 `schedule` event shape

Svaki event mora imati:

- `at`
- `set`

Minimalni primjer:

```yaml
schedule:
  - at: "07:00"
    set:
      color: "#2A1B10"
      brightness: 20
      fadeMs: 900000
```

### 5.3.6 Dozvoljeni oblici `at`

`fixed` forma:

- `"07:00"`
- `"21:30"`

`solar` forma:

- `sunrise`
- `sunrise+20m`
- `sunrise-45m`
- `sunset`
- `sunset+30m`
- `sunset-15m`

Pravila:
- `fixed` scena smije sadržavati samo `HH:mm`
- `solar` scena smije sadržavati samo `sunrise/sunset` forme
- `mixed` scena smije sadržavati obje forme

### 5.3.7 `set` shape

```yaml
set:
  color: "#FFF0C0"
  brightness: 220
  fadeMs: 1800000
```

Polja:
- `color`: obavezno, `#RRGGBB`
- `brightness`: obavezno, integer `0..255`
- `fadeMs`: opcionalno, integer `0..600000`, default `0`

`holdMs` se namjerno ne uvodi u scene DSL v1. Worker iz scene izračunava desired state kontinuirano kroz dan, a firmware watchdog se pokriva refresh mehanizmom. Time se izbjegava konflikt između scene runtimea i firmware-side auto-off logike.

### 5.3.8 Zabranjeno u YAML v1

- korisnički JavaScript / expression language
- reference na vanjske API-je
- uvjetna logika tipa `if/else`
- petlje i makroi
- višestruki paralelni layeri scene unutar jedne scene definicije

## 5.4 Primjer jednostavne scene

```yaml
version: 1
name: Simple Day
timezone: Europe/Zagreb
mode: fixed

schedule:
  - at: "07:00"
    set: { color: "#2A1B10", brightness: 20, fadeMs: 900000 }
  - at: "09:00"
    set: { color: "#FFF0C0", brightness: 220, fadeMs: 1800000 }
  - at: "21:00"
    set: { color: "#000000", brightness: 0, fadeMs: 600000 }
```

## 5.5 Primjer mješovite scene

```yaml
version: 1
name: Natural + Manual
timezone: Europe/Zagreb
mode: mixed
location:
  lat: 45.81
  lon: 15.98

schedule:
  - at: sunrise-45m
    set: { color: "#2A1B10", brightness: 20, fadeMs: 900000 }
  - at: "12:00"
    set: { color: "#FFF2CC", brightness: 220, fadeMs: 1200000 }
  - at: sunset+20m
    set: { color: "#0D1B2A", brightness: 12, fadeMs: 1800000 }
  - at: "23:00"
    set: { color: "#000000", brightness: 0, fadeMs: 600000 }
```

---

## 6. Kompajler: kako radi

Kompajler ne izvršava YAML direktno na uređaju. On ga prevodi u dnevni izvršni plan.

## 6.1 Input

- scene YAML verzija
- target datum (npr. `2026-05-08`)
- timezone
- lokacija (za solar evente)

## 6.2 Faze kompajliranja

1. Parse
- YAML -> JS objekt
- parse error => `compile_status = failed`

2. Schema validacija
- obavezna polja (`version`, `name`, `timezone`, `mode`, `schedule`)
- shape svakog eventa (`at`, `set`)

3. Semantička validacija
- `brightness` 0..255
- `fadeMs` 0..600000
- format boje `#RRGGBB`
- `solar` token zahtijeva `location`
- max broj eventa po danu (npr. 96)

4. Resolve vremena
- fixed: `HH:mm` -> minute-of-day
- solar: `sunrise/sunset +/- offset` -> minute-of-day za target datum

5. Normalizacija
- sortiranje po minute-of-day
- rješavanje sudara vremena (pravilo: zadnji definiran event pobjeđuje)

6. Segmentacija
- eventi se prevode u segmente izvršavanja kroz 24h
- dodaje se wrap-around logika za prijelaz preko ponoći

7. Output
- compiled daily plan s hashom inputa i metadata info

## 6.3 Compiler output invariants

Nakon uspješnog compile-a vrijedi:

- više nema raw solar tokena, samo resolved minute dana
- `days` je normaliziran na eksplicitnu listu dana
- svi eventi imaju stabilni `eventId`
- svi eventi su sortirani po `resolvedMinute`
- sudari u istoj minuti su već razriješeni
- worker više nikada ne čita raw YAML za runtime odluku; worker čita samo compiled plan

---

## 7. Compiled Daily Plan

Compiled daily plan je jedini runtime input za worker. On mora biti determinističan, potpun i ne smije tražiti dodatno tumačenje YAML-a tijekom izvršavanja.

## 7.1 Top-level shape

```json
{
  "sceneId": "...",
  "sceneVersion": 7,
  "effectiveDate": "2026-05-08",
  "timezone": "Europe/Zagreb",
  "days": ["thu"],
  "sourceHash": "sha256:...",
  "mode": "mixed",
  "resolvedEvents": [
    {
      "eventId": "e1",
      "resolvedMinute": 420,
      "origin": { "type": "fixed", "raw": "07:00" },
      "set": { "color": "#2A1B10", "brightness": 20, "fadeMs": 900000 }
    }
  ],
  "segments": [
    {
      "startMinute": 420,
      "endMinute": 540,
      "state": { "color": "#2A1B10", "brightness": 20 },
      "fadeMs": 900000
    }
  ],
  "compiledAt": "2026-05-08T00:00:01.123Z"
}
```

## 7.2 Značenje polja

- `sceneId`: referenca na logical scene
- `sceneVersion`: konkretna verzija YAML sourcea
- `effectiveDate`: datum za koji je plan izračunat
- `timezone`: timezone korišten pri resolveu
- `days`: koji dani su aktivni za ovaj compile rezultat
- `sourceHash`: hash normaliziranog YAML sourcea
- `mode`: `fixed | solar | mixed`
- `resolvedEvents`: canonical lista resolved eventa
- `segments`: canonical izvršni segmenti za worker
- `compiledAt`: audit timestamp

## 7.3 `resolvedEvents` shape

Svaki resolved event mora sadržavati:

- `eventId`: stabilan identifikator eventa unutar scene verzije
- `resolvedMinute`: integer `0..1439`
- `origin.type`: `fixed | solar`
- `origin.raw`: izvorna YAML vrijednost iz `at`
- `origin.resolvedFrom`: opcionalno `sunrise | sunset` za solar evente
- `origin.offsetMinutes`: integer offset za solar evente
- `set`: normalizirani lighting target

Primjer:

```json
{
  "eventId": "evt_0003",
  "resolvedMinute": 1095,
  "origin": {
    "type": "solar",
    "raw": "sunset+20m",
    "resolvedFrom": "sunset",
    "offsetMinutes": 20
  },
  "set": {
    "color": "#0D1B2A",
    "brightness": 12,
    "fadeMs": 1800000
  }
}
```

## 7.4 `segments` shape

`segments` su worker-friendly view nad resolved eventima.

Svaki segment sadrži:

- `startMinute`: inclusive
- `endMinute`: exclusive
- `state.color`
- `state.brightness`
- `fadeMs`
- `sourceEventId`

Pravila:
- `startMinute < endMinute` unutar istog dana
- zadnji segment smije implicitno završavati u `1440`
- wrap-around prema idućem danu rješava compiler preko prvog eventa novog dana, ne worker ad hoc logikom

## 7.5 Worker evaluation contract

Worker za bilo koji `now` mora moći iz compiled plana dobiti:

- aktivni segment
- desired state (`color`, `brightness`)
- fade trajanje koje treba poslati u sljedećoj `set-light` komandi kod promjene segmenta

Worker ne interpolira boju samostalno frame-by-frame. Firmware i `set-light` fade semantics ostaju source of truth za tranziciju; worker samo odlučuje kada se šalje novi target state.

---

## 8. Worker runtime algoritam

## 8.1 Tick model

- worker tick interval: 15-30s
- za svaki aktivni device assignment:
  - učitaj runtime state + compiled plan za današnji datum
  - izračunaj `desiredState(now)`
  - usporedi s `lastSentState`

## 8.2 Kada se šalje komanda

`set-light` se šalje ako:

1. desiredState != lastSentState
2. device je online
3. command throttle nije prekoračen

## 8.3 Watchdog-aware refresh

Firmware watchdog gasi svjetlo ako nema komande kroz 15 min. Zato worker mora slati refresh i kad nema promjene statea.

Prag (primjer):
- `refreshBeforeMs = 10 min`

Pravilo:
- ako je `now - lastCommandAt >= refreshBeforeMs`, ponovi trenutni desired state.

## 8.4 Offline ponašanje

Ako je device offline:
- worker i dalje računa desired state,
- ne publisha odmah,
- na sljedeći online event šalje trenutno važeći state.

## 8.5 Daily rollover

U 00:00 lokalnog timezonea scene:
- recompile za novi datum,
- atomically switch na novi compiled plan,
- runtime nastavlja bez restarta workera.

---

## 9. Triggeri recompilacije

Recompile se pokreće kad se dogodi bilo što od ovog:

1. nova YAML verzija scene
2. promjena timezonea scene
3. promjena lokacije scene
4. promjena assignmenta scene na device
5. daily rollover (`effectiveDate` promjena)

---

## 10. Predloženi Mongo model

Mongo model mora podržati četiri odvojene brige:

1. logical scene identitet
2. versionirani YAML source
3. dnevne compiled artefakte
4. runtime state po device assignmentu

## 10.1 scenes

- `_id`
- `name`
- `scope`: `global | user`
- `ownerId` (null za global)
- `status`: `draft | active | archived`
- `description`
- `activeVersion`
- `createdAt`, `updatedAt`

Preporučeni indexi:
- `{ scope: 1, updatedAt: -1 }`
- `{ ownerId: 1, updatedAt: -1 }`

## 10.2 scene_versions

- `_id`
- `sceneId`
- `version`
- `yamlSource`
- `sourceHash`
- `compileStatus`: `ok | failed`
- `compileErrors[]`
- `normalizedMeta`
- `createdAt`

Preporučeni indexi:
- unique `{ sceneId: 1, version: 1 }`
- `{ sceneId: 1, createdAt: -1 }`

## 10.3 scene_compiled_daily

- `_id`
- `sceneId`
- `sceneVersion`
- `effectiveDate`
- `timezone`
- `days`
- `compiledPlan` (JSON)
- `compileSourceHash`
- `compiledAt`

Unique index:
- `(sceneId, sceneVersion, effectiveDate)`

Dodatni indexi:
- `{ effectiveDate: 1, compiledAt: -1 }`

## 10.4 scene_assignments

- `_id`
- `deviceId`
- `sceneId`
- `sceneVersionPolicy`: `pinned | follow_active`
- `sceneVersion` (ako je `pinned`)
- `biosystemId` (optional, za kasniji canonical location link)
- `enabled`
- `startsAt`
- `endsAt`
- `updatedAt`

Unique index:
- `(deviceId)` uz pravilo jedne aktivne scene po uređaju u v1.12

Dodatni indexi:
- `{ sceneId: 1, enabled: 1 }`

## 10.5 scene_runtime

- `_id`
- `deviceId`
- `sceneAssignmentId`
- `sceneId`
- `sceneVersion`
- `effectiveDate`
- `lastTickAt`
- `lastDesiredState`
- `lastSentState`
- `lastCommandAt`
- `lastCmdId`
- `lastError`

Unique index:
- `{ deviceId: 1 }`

## 10.6 Minimal ownership model

v1.12 ownership pravila:

- `scope=global` -> scena je sistemska i `ownerId=null`
- `scope=user` -> scena pripada korisniku
- assignment uređaja na user scenu zahtijeva da je device owner isti kao scene owner ili da je caller admin

## 10.7 Zašto su `scene_versions` i `scene_compiled_daily` odvojeni

Ne treba compile rezultat spremati direktno na version dokument zato što:

- isti YAML može dati drugi rezultat za drugi datum
- `solar` mode je dnevno ovisan
- želimo audit i replay mogućnost za točno određen datum
- worker mora moći čitati cacheirani daily artefakt bez ponovnog compile-a

---

## 11. Validacijska pravila v1.12

1. `version` mora biti `1`.
2. `mode` mora biti `fixed`, `solar` ili `mixed`.
3. `timezone` mora biti valid IANA timezone.
4. `schedule` mora imati barem 1 event.
5. Svaki event mora imati `at` i `set`.
6. `set.color` mora biti `#RRGGBB`.
7. `set.brightness` mora biti integer 0..255.
8. `set.fadeMs` mora biti integer 0..600000.
9. Ako event koristi `sunrise/sunset`, `location.lat/lon` su obavezni.
10. `lat` mora biti -90..90, `lon` -180..180.
11. Max eventa po sceni (npr. 96) radi stabilnosti.
12. Duplicirani eventi u istoj minuti: zadnji pobjeđuje.
13. Ako nakon normalizacije ne ostane nijedan validan event, compile fail.
14. YAML parse greška uvijek blokira aktivaciju scene.
15. Scene s compile greškom se ne mogu assignati kao active.
16. `fixed` mode ne smije sadržavati solar tokene.
17. `solar` mode ne smije sadržavati `HH:mm` fixed tokene.
18. `mixed` mode smije sadržavati oba, ali svi eventi se moraju moći resolveati za target datum.
19. Ako `days` postoji, mora sadržavati barem jedan valjani dan bez duplikata.
20. `holdMs`, scripting i proizvoljna dodatna runtime polja nisu dozvoljeni u v1.

---

## 12. API ugovor (prijedlog)

1. `POST /scenes`
- kreira novu scenu

2. `POST /scenes/:id/versions`
- upload YAML source
- pokreće compile za "danas" i vraća compile rezultat

3. `POST /scenes/:id/activate-version/:version`
- aktivira verziju ako je compile `ok`

4. `POST /devices/:id/scene-assignment`
- assign scene na device

5. `POST /scenes/:id/compile?date=YYYY-MM-DD`
- manual recompile za određeni datum

6. `GET /scenes/:id/compiled?date=YYYY-MM-DD`
- vraća compiled plan za debugging/UI preview

---

## 13. Worker pseudokod

```text
loop every 20s:
  assignments = loadEnabledAssignments()
  for each assignment:
    plan = ensureCompiledPlan(assignment.sceneId, todayInTz)
    desired = evaluateDesiredState(plan, nowInTz)

    runtime = loadRuntime(assignment.deviceId)
    online = getDeviceOnlineStatus(assignment.deviceId)

    if !online:
      saveRuntimeTick(runtime, desired)
      continue

    shouldSend = desired != runtime.lastSentState
    shouldRefresh = now - runtime.lastCommandAt >= refreshBeforeMs

    if shouldSend or shouldRefresh:
      cmdId = publishSetLight(assignment.deviceId, desired)
      saveRuntimeSent(runtime, desired, cmdId)
    else:
      saveRuntimeTick(runtime, desired)
```

---

## 14. Operativne upute (izvan samog koda)

1. Worker deployment
- Run kao zaseban proces (PM2/systemd/docker compose).

2. Health
- worker periodično updatea heartbeat kolekciju ili health endpoint.

3. Observability
- metrički pratiti:
  - broj aktivnih assignmenta,
  - broj compile failova,
  - broj sent komandi,
  - broj refresh komandi,
  - broj device offline skipova.

4. Alerting
- alert ako worker heartbeat kasni.
- alert ako compile fail rate pređe prag.

5. Recovery
- nakon restarta worker učitava scene_runtime i nastavlja bez ručnog resetiranja scena.

---

## 15. Faze implementacije

## Faza A (MVP)

- fixed mode only
- basic compiler
- worker tick + send on change
- one active scene per device

## Faza B

- solar tokens (`sunrise/sunset +/- offset`)
- daily auto recompile
- watchdog refresh

## Faza C

- mixed mode fully polished
- preview endpoint i UI timeline preview
- kvalitetniji runtime diagnostics

---

## 16. Otvorena pitanja

1. Gdje je canonical lokacija: biosystem ili scena?
2. Treba li per-device location override?
3. Treba li scene activation biti trenutna ili "od ponoći"?
4. Koji je točan refresh prag prije watchdog timeouta (10 min, 12 min)?
5. Treba li hard limit komandi po minuti po uređaju radi zaštite firmware-a?

---

## 17. Konačna preporuka

Za Phasmida v1.12 preporučeni put je:

- YAML scene DSL s dual mode modelom (fixed + solar)
- Compile u deterministic daily plan
- Dedicated API worker za 24/7 runtime
- Watchdog-aware refresh
- Stroga validacija i versioning

Taj pristup daje jednostavnost za korisnika ("u 07:00 svitanje") i dovoljno snage za realistične geografski ovisne scene bez uvođenja nesigurnog runtime kodnog jezika.
