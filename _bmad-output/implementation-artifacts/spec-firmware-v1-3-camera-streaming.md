---
title: "Firmware v1.3 Camera Streaming Technical Spec"
version: "1.0"
date: "2026-05-11"
status: "draft"
author: "Backend Team"
relates-to:
  - "epic-camera-firmware-v1.md"
  - "epic-camera-backend-v1.md"
  - "spec-frontend-v1-3-video-stream.md"
  - "api/docs/FIRMWARE_README.md"
---

# Firmware v1.3 Camera Streaming Technical Spec

## Svrha dokumenta

Ovaj dokument je **normativni tehnički kontrakt** za firmware tim koji implementira Timer Camera F streaming prema postojećem backendu.

Dokument je pisan prema stvarno implementiranom backend kodu i postojećim integration testovima, ne prema željenom budućem ponašanju.

## Izvori istine

Ovaj spec je verificiran prema ovim backend artefaktima:
- `api/src/routes/cameras/ws.js`
- `api/src/routes/cameras/index.js`
- `api/src/plugins/camera-registry.js`
- `api/tests/cameras.streaming.integration.test.js`
- `api/tests/cameras.integration.test.js`

Ako se backend kod promijeni, ovaj dokument treba ažurirati zajedno s testovima.

---

## Scope

Ovaj dokument pokriva:
- kako se kamera autentificira na backend
- kako kamera šalje JPEG frameove
- kako backend tretira online/offline lifecycle
- koje su granice backend kontrakta prema firmwareu
- što firmware mora implementirati da bi integracija bila stabilna

Ovaj dokument ne pokriva:
- portal UI implementaciju
- admin UI za registraciju kamere
- fizički pin mapping i vendor-level board setup detalje koji nisu definirani backend kodom
- OTA, recording, motion detection, clip storage

---

## Ključna arhitektura

Timer Camera F je zaseban uređaj koji uspostavlja **outbound WebSocket** konekciju prema backendu i šalje **jedan kompletan JPEG frame po jednoj binary WS poruci**.

Backend:
- validira `slug + apiKey`
- označava kameru `online` kada je WS konekcija prihvaćena
- čuva samo **zadnji** frame u process-local memoriji
- označava kameru `offline` na close/error

Portal ne razgovara direktno s kamerom. Portal koristi backend rute `/cameras/*`, ali to **nije firmware responsibility**.

---

## Potrebni ulazi za firmware

Firmware mora imati ove runtime podatke:
- **device MAC address** (poznat uređaju lokalno)
- **cameraApiKey** (issued at admin provisioning time)
- **pairingCode** (issued at admin provisioning time; koristi ga krajnji korisnik tijekom claim koraka)
- Wi-Fi SSID i password
- backend base URL / host

**Deriviran podatak (nakon claim koraka):**
- **cameraSlug** = normalizirana MAC adresa (lowercase hex bez separatora)
  - MAC `AA:BB:CC:DD:EE:FF` → slug `aabbccddeeff`
  - firmware i backend koriste isti derivat nakon što je kamera claimana

Minimalni provisioning payload za uređaj je zato:

```json
{
  "deviceMac": "AA:BB:CC:DD:EE:FF",
  "cameraApiKey": "plaintext-issued-once",
  "pairingCode": "AB3DEFGH",
  "wifiSsid": "example-ssid",
  "wifiPassword": "example-password",
  "backendWsBaseUrl": "wss://api.phasmida.eu"
}
```

Napomena:
- `POST /admin/cameras` više ne prima MAC adresu; backend vraća `apiKey` i `pairingCode`, a kamera ostaje u statusu `unclaimed`
- korisnik zatim radi `POST /cameras/claim` s `pairingCode + mac`; tek tada backend upisuje `mac`, derivira `slug` i prelazi u `offline`
- `deviceMac` se koristi za lokalno generiranje `cameraSlug`, ali tek nakon claim koraka kada backend i firmware moraju koristiti isti normalizirani MAC
- `cameraApiKey` backend prikazuje samo pri create operaciji (`POST /admin/cameras`)
- linking na senzor je kasnije (portal-side, ne firmware-side)

---

## Registracija i linking semantika

Važno za firmware tim:
- admin provisiona kameru kroz `POST /admin/cameras` bez MAC adrese
- backend vraća `apiKey` i `pairingCode`, a kamera ostaje `unclaimed`
- korisnik claima kameru kroz `POST /cameras/claim` s `pairingCode` i stvarnom MAC adresom uređaja
- backend tada kalkulira `slug = normalized MAC`, sprema `claimedAt`, postavlja `ownerId` i status `offline`
- firmware **također genira slug lokalno** iz iste MAC adrese nakon claim koraka — obje vrijednosti se moraju poklapati
- neclaimana kamera ne smije gurati frameove; backend odbija WS konekciju close codeom `4403`
- `linkedDeviceId` nije preduvjet za WS ingest
- linking je potreban samo za korisničku autorizaciju streama u portalu

---

## WebSocket kontrakt

### Endpoint

Firmware otvara outbound WebSocket na:

```text
/ws/camera/{slug}?apiKey={key}
```

Primjer produkcijskog URL-a (nakon claim koraka, gdje je `{slug}` normalizirana MAC adresa):

```text
wss://api.phasmida.eu/ws/camera/aabbccddeeff?apiKey=plaintext-issued-once
```

U ovom primjeru:
- MAC adresa kamere: `AA:BB:CC:DD:EE:FF`
- Normalizirana u slug: `aabbccddeeff`
- `apiKey`: plaintext vrijednost dobivena od `POST /admin/cameras`

Normativno iz backend koda vrijedi:
- route path je `/ws/camera/:slug`
- `apiKey` se šalje kao query parametar
- backend ne očekuje auth header ni cookie
- backend ne koristi MQTT za kameru

### Backend auth ponašanje

Backend radi sljedeće:
1. traži kameru po `slug`
2. čita `apiKeyHash` iz `cameras` kolekcije
3. validira `bcrypt.compare(incomingApiKey, storedHash)`
4. ako auth ne prođe: zatvara socket s close code `4401`
5. ako je kamera još `unclaimed`: zatvara socket s close code `4403`
6. ako auth prođe i kamera je claimana: prihvaća konekciju i označava kameru `online`

Firmware mora tretirati:
- `4401` kao **credential/config error**, a ne kao transient network failure
- `4403` kao **claim/provisioning error**: kamera još nije claimana ili backend još nema valjani `slug/mac` bind

### Normativne činjenice iz koda

Backend trenutno:
- ne zahtijeva nikakav handshake payload nakon connecta
- ne zahtijeva JSON welcome poruku
- ne zahtijeva registraciju capabilities
- ne traži sequence number frameova
- ne radi application-level ACK za frameove

Zato firmware nakon `open` eventa može odmah krenuti slati JPEG binary poruke.

---

## Payload kontrakt za frameove

### Što backend prihvaća

Backend tretira WS poruke ovako:
- text message: ignorira
- binary message: pokušava tretirati kao JPEG frame

Minimalna validacija u backendu je:
- payload mora biti binary
- payload mora imati barem 2 byte-a
- prva dva byte-a moraju biti `0xFF 0xD8`

Drugim riječima, backend **trenutno provjerava samo JPEG SOI marker**.

### Što firmware mora slati

Jedna WS binary poruka mora sadržavati **jedan kompletan JPEG frame**.

Preporučeni payload oblik:

```text
[FF D8 ...... FF D9]
```

Iako backend trenutno ne provjerava `FF D9`, firmware treba slati kompletan JPEG, ne parcijalne chunkove.

### Što firmware ne smije raditi

Firmware ne smije:
- slati jedan frame u više WS poruka
- slati custom wrapper format oko JPEG-a
- slati JSON metadata umjesto raw JPEG-a
- slati base64 umjesto binary payloada

---

## Online/offline lifecycle

### Backend runtime ponašanje

Backend označava kameru `online` kada:
- WS konekcija uspješno prođe auth i bude registrirana

Backend osvježava `lastSeenAt` kada primi:
- binary/text message
- `ping`
- `pong`

Backend označava kameru `offline` kada:
- socket ode na `close`
- socket ode na `error`

### Bitna granica

Backend trenutno **ne pokreće vlastiti heartbeat timer** koji bi sam zatvorio socket zbog neaktivnosti.

To znači da heartbeat i reconnect disciplina moraju živjeti u firmwareu.

### Firmware zahtjev

Firmware treba implementirati ovu politiku:
- slati WS `ping` svakih 30 sekundi
- očekivati `pong`
- ako `pong` ne stigne unutar 60 sekundi od zadnjeg uspješnog heartbeat signala, firmware treba sam zatvoriti socket i ući u reconnect

Ovo je firmware-side policy za robusnost. Backend kod trenutno samo reagira na ping/pong događaje koje primi.

---

## Reconnect politika

Firmware mora implementirati reconnect s eksponencijalnim backoffom:
- 1s
- 2s
- 4s
- 8s
- ...
- cap na 60s

Reconnect se pokreće nakon:
- network error
- socket close
- heartbeat timeout

Poseban slučaj `4401`:
- firmware mora jasno logirati auth failure
- firmware ne smije ulaziti u agresivni reconnect loop
- preporuka je usporeni retry ili prelazak u `AUTH_FAILED` stanje dok se kredencijali ne promijene

Backend ne šalje dodatni remediation signal osim close code `4401`.

---

## Portal-related backend rute koje firmware ne koristi

Firmware tim treba znati da ove rute postoje, ali ih firmware **ne koristi**:

### `POST /cameras/:id/stream-token`

Koristi se za portal/browser pristup streamu.

Uvjeti da uspije:
- user mora biti autentificiran JWT-om
- kamera mora biti linkana na senzor koji user posjeduje
- kamera mora biti online

Greške:
- `401` bez JWT-a
- `403 UNAUTHORIZED`
- `404 CAMERA_NOT_FOUND`
- `503 CAMERA_OFFLINE`

### `GET /cameras/stream/:token`

MJPEG relay endpoint za portal.

Vraća:
- `multipart/x-mixed-replace; boundary=phasmidaframe`

Greške:
- `401 INVALID_TOKEN`
- `401 TOKEN_EXPIRED`
- `503 CAMERA_OFFLINE`

### `GET /cameras/snapshot/:token`

Vraća zadnji frame kao `image/jpeg`.

Greške:
- `401 INVALID_TOKEN`
- `401 TOKEN_EXPIRED`
- `503 NO_FRAME`

Zaključak za firmware tim:
- firmware target je isključivo `/ws/camera/:slug?apiKey=...`
- `/cameras/*` je relevantan samo kao dokaz da backend ingest radi i da portal može konzumirati frameove

---

## Preporučeni firmware state machine

Ovo nije backend-enforced, ali je preporučena implementacijska struktura:

```text
BOOT
  -> LOAD_CONFIG
  -> WIFI_CONNECTING
  -> CAMERA_INIT
  -> WS_CONNECTING
  -> STREAMING
  -> BACKOFF

error branches:
  -> WIFI_PROVISIONING
  -> AUTH_FAILED
  -> CAMERA_INIT_FAILED
```

### Preporučena semantika stanja

- `BOOT`: start uređaja
- `LOAD_CONFIG`: učitavanje Wi-Fi i camera credentialsa iz NVS-a ili provisioning sourcea
- `WIFI_PROVISIONING`: captive portal ili drugi provisioning mode ako nema valjane konfiguracije
- `WIFI_CONNECTING`: spajanje na Wi-Fi
- `CAMERA_INIT`: inicijalizacija kamera drivera
- `WS_CONNECTING`: pokušaj spajanja na backend
- `STREAMING`: aktivna WS konekcija i push loop
- `BACKOFF`: čekanje prije reconnecta
- `AUTH_FAILED`: dobiven `4401`, potrebna ljudska intervencija ili credential refresh

---

## Preporučeni main loop tok

```text
1. učitaj konfiguraciju
2. spoji Wi-Fi
3. inicijaliziraj kameru
4. otvori WS prema /ws/camera/{slug}?apiKey={key}
5. na open:
   - resetiraj reconnect backoff
   - kreni sa streaming loopom
6. za svaki ciklus:
   - capture JPEG frame
   - pošalji frame kao binary WS poruku
   - vrati framebuffer odmah nakon slanja
7. paralelno:
   - šalji ping svakih 30s
   - prati pong timeout
8. na close/error/heartbeat timeout:
   - prekini streaming loop
   - uđi u reconnect backoff
```

---

## Performance i operativne preporuke

Ovo nisu backend hard limitovi, nego preporuke da integracija ostane stabilna:
- koristiti stabilan JPEG quality/rate umjesto maksimalne kvalitete
- početi s VGA klasom rezolucije i umjerenim FPS-om
- držati frame cadence stabilnim radije nego agresivnim
- osigurati da send loop ne blokira watchdog
- ne gomilati više frameova u queueu; ako mreža kasni, dropati stare frameove i slati najnoviji

Backend trenutno čuva samo zadnji frame, pa je i firmware model s "latest frame wins" kompatibilan s backendom.

---

## Logging zahtjevi za firmware

Firmware logovi trebaju eksplicitno razlikovati ove situacije:
- nema Wi-Fi konfiguracije
- Wi-Fi connect fail
- camera init fail
- WS DNS/TCP/TLS fail
- WS auth fail (`4401`)
- WS close bez `4401`
- heartbeat timeout
- reconnect attempt + trenutni backoff
- frame send fail

Minimalni log format može biti tekstualan, ali mora omogućiti serijsku dijagnostiku bez nagađanja.

---

## Acceptance kriteriji za firmware tim

Firmware implementation se smatra spremnom za backend integraciju kada su ispunjeni svi sljedeći uvjeti:

1. uređaj može otvoriti WS na `/ws/camera/{slug}?apiKey={key}` s valjanim kredencijalima
2. loš `apiKey` rezultira `4401` i ne ruši uređaj
3. firmware šalje raw JPEG frame kao jednu binary poruku
4. backend nakon toga može izdati stream token i vratiti snapshot
5. uređaj nakon disconnecta automatski reconnecta bez ručnog reseta
6. heartbeat timeout dovodi do controlled reconnecta
7. uređaj ne ulazi u beskonačni brzi reconnect loop na auth failure

---

## Backend-verified scenariji

Ovo je već potvrđeno integration testovima na backend strani:
- stream token traži auth i ownership
- loš `apiKey` daje WS close code `4401`
- valjani WS ingest omogućuje stream token i snapshot
- MJPEG endpoint vraća multipart response s JPEG frameom
- disconnect kamere vraća stanje na `CAMERA_OFFLINE`
- invalid token daje `401 INVALID_TOKEN`

To firmware timu daje minimalni dokaz da backend target postoji i da je testiran.

---

## Što nije definirano ovim dokumentom

Sljedeće odluke nisu backend contract i firmware tim ih mora potvrditi kroz svoj projekt:
- točan PlatformIO project layout
- točna ESP32 / Timer Camera F pin konfiguracija
- konkretna biblioteka za captive portal
- konkretna WebSocket biblioteka na firmware strani
- brownout workaround i low-level camera tuning

Ako firmware tim želi, za ove teme treba napraviti zaseban hardware/bring-up dokument.

---

## Kratki implementacijski sažetak

Ako firmware tim treba najkraću moguću verziju:

1. uzmi `slug` i plaintext `apiKey` iz admin registracije
2. spoji Wi-Fi
3. inicijaliziraj kameru
4. otvori WS na `/ws/camera/{slug}?apiKey={key}`
5. šalji jedan kompletan JPEG po jednoj binary poruci
6. šalji ping svakih 30s i reconnectaj na close/timeout
7. tretiraj `4401` kao credential problem

To je cijeli firmware/backend contract za v1.