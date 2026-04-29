# Phasmida MQTT Protocol v1

Ugovor između IoT firmware-a i Phasmida backend-a.

Verzija: 1.0
Status: Draft for implementation
Vlasnici: Backend tim + Firmware tim

---

## 1. Pregled

Uređaji se s backendom dogovaraju preko MQTT brokera (Mosquitto na `phasmida.eu:8883`, **MQTT over TLS**).
Backend pretplaćuje sve uplink topice i objavljuje downlink komande.

**Transport:** MQTT 3.1.1 ili 5.0 over TLS 1.2+ (firmware bira što mu odgovara, broker podržava oba).
**Endpoint:** `mqtts://phasmida.eu:8883`
**Format:** UTF-8 JSON.
**Vrijeme:** sva vremena u Unix epoch milisekundama (UTC), polje `timestampMs` ili `ts`.

---

## 2. Identitet uređaja

Svaki uređaj ima MAC adresu kao primarni identitet.

Postoje dvije forme MAC adrese:

| Forma | Primjer | Gdje se koristi |
|-------|---------|------------------|
| **Display** | `AA:BB:CC:DD:EE:FF` | JSON payload (`macaddress` polje) |
| **Slug** (lowercase hex bez separatora) | `aabbccddeeff` | MQTT topic, broker username |

Backend interno normalizira oba oblika. Firmware **mora** koristiti slug u topicima i username-u, a display formu u JSON polju `macaddress`.

---

## 3. Autentikacija na brokeru

Svaki uređaj ima **vlastite** MQTT credentials. Nema shared accounta.

### Uređaj (firmware)

| Polje | Vrijednost |
|-------|------------|
| `username` | MAC slug uređaja, npr. `aabbccddeeff` |
| `password` | `api_key` koji je admin izdao kroz `POST /admin/devices` |
| `clientId` | `phasmida-{slug}`, npr. `phasmida-aabbccddeeff` |

### Backend (Phasmida API)

| Polje | Vrijednost |
|-------|------------|
| `username` | `phasmida-backend` |
| `password` | iz `MQTT_BACKEND_PASSWORD` env varijable |
| `clientId` | `phasmida-backend-{instanceId}` (instanceId = random per process) |

Backend ima poseban ACL koji mu dopušta `subscribe` i `publish` na sve `phasmida/v1/devices/+/...` topice.

### Pravila

- Jedan `clientId` po uređaju. Nova konekcija s istim ID-jem prekida prethodnu (Mosquitto default).
- Ako broker odbije auth (`CONNACK` rc 4 ili 5), firmware **ne smije** ponovno pokušavati u tight loopu — koristi backoff (vidi §10).
- Revoke na backendu (`PATCH /admin/devices/:id/revoke`) mora odmah onemogućiti i MQTT pristup. Operativni postupak ovisi o trenutnoj fazi (vidi §16).

---

## 4. Topic struktura

Sve teme imaju prefiks `phasmida/v1/devices/{slug}/`.

### Uplink (uređaj → backend)

| Topic | Svrha | QoS | Retained |
|-------|-------|-----|----------|
| `phasmida/v1/devices/{slug}/telemetry` | Mjerenja senzora | 1 | ne |
| `phasmida/v1/devices/{slug}/status` | Online/offline lifecycle | 1 | **da** |
| `phasmida/v1/devices/{slug}/events` | Diskretni događaji, alarmi, greške | 1 | ne |
| `phasmida/v1/devices/{slug}/cmd/ack` | Potvrda izvršenja komande | 1 | ne |

### Downlink (backend → uređaj)

| Topic | Svrha | QoS | Retained |
|-------|-------|-----|----------|
| `phasmida/v1/devices/{slug}/cmd` | Komande za uređaj | 1 | **ne** |

Firmware se **mora** pretplatiti na `phasmida/v1/devices/{slug}/cmd` odmah po uspješnoj konekciji.

### ACL pravila

Broker je konfiguriran tako da uređaj s username-om `aabbccddeeff` smije:
- `publish` na `phasmida/v1/devices/aabbccddeeff/telemetry`
- `publish` na `phasmida/v1/devices/aabbccddeeff/status`
- `publish` na `phasmida/v1/devices/aabbccddeeff/events`
- `publish` na `phasmida/v1/devices/aabbccddeeff/cmd/ack`
- `subscribe` na `phasmida/v1/devices/aabbccddeeff/cmd`

Svaki pokušaj `publish` ili `subscribe` izvan vlastite `phasmida/v1/devices/{vlastiti-slug}/` grane mora biti odbijen.

Backend (`phasmida-backend`) ima zasebno ACL pravilo:
- `subscribe` na `phasmida/v1/devices/+/telemetry`
- `subscribe` na `phasmida/v1/devices/+/status`
- `subscribe` na `phasmida/v1/devices/+/events`
- `subscribe` na `phasmida/v1/devices/+/cmd/ack`
- `publish` na `phasmida/v1/devices/+/cmd`

---

## 5. Telemetry payload

Topic: `phasmida/v1/devices/{slug}/telemetry`
QoS: 1, Retained: ne.

```json
{
  "apiVersion": 1,
  "msgId": "01HXYZK4F7Z3M9N2P0R5S8T1V4",
  "macaddress": "AA:BB:CC:DD:EE:FF",
  "sensorType": "dht22",
  "timestampMs": 1735000000000,
  "measurements": [
    { "metric": "temperature", "value": 23.4, "unit": "C" },
    { "metric": "humidity",    "value": 51.2, "unit": "percent" }
  ]
}
```

Polja:
- `apiVersion` (int, obavezno) — uvijek `1` u ovoj verziji.
- `msgId` (string, obavezno) — ULID ili UUIDv4 generiran na uređaju. Koristi se za **dedupliciranje** (vidi §11).
- `macaddress` (string, obavezno) — display forma s dvotočkama.
- `sensorType` (string, obavezno) — identifikator senzora ili profila ploče.
- `timestampMs` (int, obavezno) — vrijeme očitanja na uređaju.
- `measurements` (array, obavezno, min 1) — lista očitanja.
  - `metric` (string) — naziv mjerne veličine.
  - `value` (number) — vrijednost.
  - `unit` (string) — mjerna jedinica.

Pravila:
- Duplicirani `metric` u istom payloadu = backend odbija poruku.
- Backend pohranjuje u `telemetry` time-series kolekciju (isti shape kao trenutni HTTP `POST /telemetry`).

---

## 6. Status payload (LWT)

Topic: `phasmida/v1/devices/{slug}/status`
QoS: 1, **Retained: da**.

Status je izvor istine za "uređaj je online". Frontend i backend ne pingaju uređaj — slušaju status topic.

### Online (publishaj odmah po uspješnom CONNACK)

```json
{
  "state": "online",
  "ts": 1735000000000,
  "fwVersion": "1.0.3",
  "ip": "192.168.1.42"
}
```

### Last Will and Testament (registriraj pri konekciji)

Firmware **mora** registrirati Will pri MQTT CONNECT s ovim payloadom:

```json
{
  "state": "offline",
  "ts": 0,
  "reason": "unexpected"
}
```

Will se postavlja na isti topic, QoS 1, retained=true. Broker ga objavi automatski kad uređaj nepredviđeno padne.

### Graceful disconnect

Prije urednog `DISCONNECT`-a, firmware publisha:

```json
{
  "state": "offline",
  "ts": 1735000000000,
  "reason": "shutdown"
}
```

Polja:
- `state` — `online` ili `offline`.
- `ts` — vrijeme događaja (Will payload smije imati `0` jer ga uređaj ne stigne ažurirati).
- `reason` (samo za offline) — `shutdown`, `unexpected`, ili slobodan tekst.
- `fwVersion`, `ip` — opcionalno, dijagnostika.

### Heartbeat

Ako se status nije mijenjao, firmware republisha online status svakih **5 minuta** (re-osvježava retained poruku i potvrđuje liveness).

---

## 7. Events payload

Topic: `phasmida/v1/devices/{slug}/events`
QoS: 1, Retained: ne.

Za diskretne događaje koji nisu mjerenja (alarmi, greške, ručno triggerirane akcije).

```json
{
  "apiVersion": 1,
  "msgId": "01HXYZK5G8A4N1P2Q5R7S9T0V3",
  "macaddress": "AA:BB:CC:DD:EE:FF",
  "ts": 1735000000000,
  "type": "sensor-error",
  "severity": "warning",
  "message": "DHT22 read timeout",
  "details": { "attempts": 3 }
}
```

Polja:
- `severity` — `info`, `warning`, `error`, `critical`.
- `type` — slobodan string (npr. `sensor-error`, `power-loss`, `manual-reset`).
- `details` — opcionalni objekt s kontekstom.

---

## 8. Komande (downlink)

Topic: `phasmida/v1/devices/{slug}/cmd`
QoS: 1, **Retained: ne** (komande za offline uređaj backend zadržava u svojem queue-u, ne na brokeru).

```json
{
  "cmdId": "01HXYZK6H9B5O2Q3R6S8T0U1V4",
  "type": "reboot",
  "params": { "delayMs": 0 },
  "issuedAt": 1735000000000,
  "ttlMs": 30000
}
```

Polja:
- `cmdId` (string, obavezno) — ULID ili UUIDv4 generiran na backendu. Firmware ga vraća u ack.
- `type` (string, obavezno) — vidi listu ispod.
- `params` (object, obavezno) — parametri specifični za komandu (može biti prazan `{}`).
- `issuedAt` (int, obavezno) — kada je backend izdao komandu.
- `ttlMs` (int, obavezno) — koliko dugo komanda vrijedi. Ako uređaj primi komandu nakon `issuedAt + ttlMs`, **ne izvršava je**, šalje ack sa `status: "expired"`.

### Komande u v1

#### `reboot`
```json
{ "type": "reboot", "params": { "delayMs": 0 } }
```
- `delayMs` — koliko čekati prije reboota (0 = odmah).
- Firmware šalje ack `ok` **prije** reboota.

#### `set-config`
```json
{
  "type": "set-config",
  "params": {
    "telemetryIntervalMs": 60000,
    "sensorType": "dht22"
  }
}
```
- Sva polja unutar `params` su opcionalna. Firmware mijenja samo poslana.
- Ack vraća stvarno primijenjenu konfiguraciju u `result`.

#### `factory-reset`
```json
{ "type": "factory-reset", "params": { "confirm": true } }
```
- `confirm` mora biti `true`, inače firmware šalje `status: "rejected"`.
- Briše sve lokalno spremljene podatke osim API ključa.

#### `request-telemetry`
```json
{ "type": "request-telemetry", "params": {} }
```
- Firmware odmah okida jedno telemetry očitanje izvan reda.
- Ack `ok` šalje **nakon** publishanja telemetrije.

#### `set-led`
```json
{
  "type": "set-led",
  "params": { "mode": "blink", "color": "green", "durationMs": 5000 }
}
```
- Vizualni feedback za fizičku identifikaciju uređaja u prostoru.
- `mode`: `off`, `solid`, `blink`.
- `color`: slobodan string (firmware mapira što podržava).
- `durationMs`: 0 = trajno dok ne stigne nova `set-led` komanda.

#### Reserved (nije implementirano u v1)
- `firmware-update` — rezervirano, doći će s OTA infrastrukturom.

---

## 9. Command ACK

Topic: `phasmida/v1/devices/{slug}/cmd/ack`
QoS: 1, Retained: ne.

Firmware **mora** odgovoriti ack-om za **svaku** primljenu komandu, bez obzira na ishod.

```json
{
  "cmdId": "01HXYZK6H9B5O2Q3R6S8T0U1V4",
  "status": "ok",
  "ts": 1735000000000,
  "result": { "telemetryIntervalMs": 60000 }
}
```

Polja:
- `cmdId` — kopirano iz komande.
- `status` — `ok`, `error`, `rejected`, `expired`.
  - `ok` — komanda izvršena.
  - `error` — pokušano izvršiti, neuspjeh (vidi `error` polje).
  - `rejected` — komanda odbijena (npr. nevalidni parametri, `confirm: false`).
  - `expired` — primljena nakon isteka `ttlMs`.
- `ts` — vrijeme izvršenja.
- `result` (opcionalno) — povratni podaci specifični za komandu.
- `error` (opcionalno) — `{ "code": "...", "message": "..." }` kod statusa `error` ili `rejected`.

### Pravila ack/retry

- Backend **ne re-issue-a** komandu automatski ako ack ne stigne. Operater mora eksplicitno tražiti ponovno slanje.
- Backend **dedup-ira** ack-ove po `cmdId`. Ako stigne 2x (zbog QoS 1 retransmisije), drugi se ignorira.
- Backend čeka ack maksimalno `ttlMs + 5s`. Nakon toga komanda ide u stanje `timeout` u backend logu.

---

## 10. Konekcija i reconnect

### CONNECT parametri

| Parametar | Vrijednost |
|-----------|------------|
| MQTT verzija | 3.1.1 ili 5.0 |
| `clientId` | `phasmida-{slug}` |
| `username` | `{slug}` |
| `password` | `api_key` |
| `cleanSession` / `cleanStart` | `true` (uređaj ne treba queue) |
| `keepAlive` | 60 sekundi |
| `will` | postavljen prema §6 |

### Slijed po uspješnom CONNACK

1. Subscribe na `phasmida/v1/devices/{slug}/cmd` s QoS 1.
2. Publish online status na `phasmida/v1/devices/{slug}/status` (retained, QoS 1).
3. Pokreni normalnu telemetry petlju.

### Reconnect strategija

Eksponencijalni backoff s jitterom:

```
pokušaji: 1s → 2s → 4s → 8s → 16s → 32s → 60s → 60s → ...
jitter: ±20% na svaki interval
max: 60s
```

Pravila:
- Pri auth neuspjehu (CONNACK rc 4 ili 5), backoff počinje od **30s** (ne 1s) da se izbjegne hammeranje brokera kad je ključ revokiran.
- Pri network grešci, kreni od 1s.

---

## 11. Idempotency i deduplikacija

QoS 1 jamči at-least-once, što znači da poruka može stići dvaput. Pravila:

| Smjer | Tko dedup-ira | Po čemu |
|-------|---------------|---------|
| Telemetry | Backend | `(device_id, msgId)` u zadnjih 5 minuta |
| Events | Backend | `(device_id, msgId)` u zadnjih 5 minuta |
| Command | Firmware | `cmdId` — ako je već izvršen, samo re-pošalji ack |
| Ack | Backend | `cmdId` — drugi ack se ignorira |

Firmware **mora** generirati `msgId` i `cmdId` u ULID ili UUIDv4 formatu.

---

## 12. Ograničenja

| Ograničenje | Vrijednost | Posljedica prekoračenja |
|-------------|------------|--------------------------|
| Max payload telemetry | 8 KB | Backend odbija, šalje event nazad |
| Max payload status/events/ack | 2 KB | Isto |
| Min interval između telemetry poruka | 5 s | Broker disconnecta uređaj nakon 3 prekršaja |
| Default telemetry interval | 60 s | Konfigurabilno preko `set-config` |
| Status heartbeat | svakih 5 min | Backend može uređaj proglasiti stale |
| Max komandi u letu (bez ack-a) | 5 po uređaju | Backend ne šalje nove dok ne stignu ack-ovi |

---

## 13. Verzioniranje

- Trenutna verzija: **v1**, fiksirana u topic prefiksu `phasmida/v1/...` i u `apiVersion` polju.
- **Non-breaking** izmjene (dodavanje opcionalnih polja) ostaju u v1. Firmware mora ignorirati nepoznata polja.
- **Breaking** izmjene idu u `phasmida/v2/...` s istovremenim održavanjem v1 minimalno 6 mjeseci.

---

## 14. Sigurnost — trenutni status

- **MQTT over TLS** na portu `8883` od početka. Plain TCP (1883) nije izložen prema vani.
- Server koristi javno priznati TLS certifikat (Let's Encrypt) za `phasmida.eu`. Firmware **mora** validirati server certifikat protiv standardnog CA bundle-a; pinning nije obavezan u v1.
- API ključ se šalje kao MQTT password preko šifriranog kanala.
- Auth na razini uređaja je per-device username/password (vidi §3). mTLS s klijentskim certifikatima je opcija za kasnije.

---

## 15. Primjeri

### Konekcija (pseudo-kod)

```text
client.connect({
  protocol: "mqtts",
  host: "phasmida.eu",
  port: 8883,
  tls: {
    rejectUnauthorized: true   // validiraj server cert protiv sistemskog CA bundle-a
  },
  clientId: "phasmida-aabbccddeeff",
  username: "aabbccddeeff",
  password: "<api_key>",
  keepAlive: 60,
  cleanSession: true,
  will: {
    topic: "phasmida/v1/devices/aabbccddeeff/status",
    qos: 1,
    retain: true,
    payload: '{"state":"offline","ts":0,"reason":"unexpected"}'
  }
})
```

### Publish telemetry

```text
topic:   phasmida/v1/devices/aabbccddeeff/telemetry
qos:     1
retain:  false
payload: { ... vidi §5 ... }
```

### Subscribe na komande

```text
topic:   phasmida/v1/devices/aabbccddeeff/cmd
qos:     1
```

---

## 16. Mosquitto auth — operativni model

### Faza A (trenutna): statički `password_file` + `acl_file`

Mosquitto čita credentials iz lokalnih datoteka. Zero novih komponenti, prikladno za 10-tak uređaja.

**`mosquitto.conf` (relevantni dijelovi):**

```conf
# TLS listener — jedini izložen prema vani
listener 8883
cafile /etc/ssl/certs/ca-certificates.crt
certfile /etc/letsencrypt/live/phasmida.eu/fullchain.pem
keyfile  /etc/letsencrypt/live/phasmida.eu/privkey.pem

allow_anonymous false
password_file /etc/mosquitto/phasmida.passwd
acl_file /etc/mosquitto/phasmida.acl
```

Napomena: port 1883 ne otvarati prema javnoj mreži. Ako je potreban lokalno za debug, vezati ga na `127.0.0.1`.

**`phasmida.passwd`** — generiran s `mosquitto_passwd`:

```bash
# Inicijalno (jednom):
mosquitto_passwd -c /etc/mosquitto/phasmida.passwd phasmida-backend

# Po svakom novom uređaju:
mosquitto_passwd -b /etc/mosquitto/phasmida.passwd aabbccddeeff <api_key>
```

**`phasmida.acl`** — jedna sekcija po uređaju + jedna za backend:

```acl
# Backend
user phasmida-backend
topic read phasmida/v1/devices/+/telemetry
topic read phasmida/v1/devices/+/status
topic read phasmida/v1/devices/+/events
topic read phasmida/v1/devices/+/cmd/ack
topic write phasmida/v1/devices/+/cmd

# Device aabbccddeeff
user aabbccddeeff
topic write phasmida/v1/devices/aabbccddeeff/telemetry
topic write phasmida/v1/devices/aabbccddeeff/status
topic write phasmida/v1/devices/aabbccddeeff/events
topic write phasmida/v1/devices/aabbccddeeff/cmd/ack
topic read phasmida/v1/devices/aabbccddeeff/cmd

# (sljedeći uređaji idu istim patternom)
```

**Provisioning postupak (manual, faza A):**

1. Admin radi `POST /admin/devices` → API vraća `api_key`.
2. Operater na serveru izvrši:
   ```bash
   mosquitto_passwd -b /etc/mosquitto/phasmida.passwd <mac-slug> <api_key>
   echo "" >> /etc/mosquitto/phasmida.acl
   echo "user <mac-slug>" >> /etc/mosquitto/phasmida.acl
   echo "topic write phasmida/v1/devices/<mac-slug>/telemetry" >> /etc/mosquitto/phasmida.acl
   # ... ostali topici po patternu
   systemctl reload mosquitto
   ```
3. Uređaj se može spojiti.

**Revoke postupak (faza A):**

1. Admin radi `PATCH /admin/devices/:id/revoke`.
2. Operater na serveru:
   ```bash
   mosquitto_passwd -D /etc/mosquitto/phasmida.passwd <mac-slug>
   # ručno ukloniti ACL sekciju za taj user-name
   systemctl reload mosquitto
   ```
3. Postojeća MQTT sesija uređaja prekida se na sljedećem reconnect-u (Mosquitto ne kicka aktivne sesije pri reload-u — to je **prihvaćeni rizik faze A**).

Preporuka: napraviti malu pomoćnu skriptu (`scripts/mqtt-add-device.sh`, `scripts/mqtt-revoke-device.sh`) koja automatizira oba koraka da se ne griješi rukom.

### Faza B (planirano): Mosquitto auth plugin protiv MongoDB

Kad broj uređaja preraste praktičan ručni postupak (orijentir: 30+ uređaja ili samoposluživanje kroz portal), prelazi se na plugin koji čita credentials izravno iz `devices` kolekcije.

Kandidati:
- **mosquitto-go-auth** (https://github.com/iegomez/mosquitto-go-auth) — podržava MongoDB backend i HTTP backend, najpopularniji.
- **mosquitto-auth-plug** — stariji, manje održavan, ali radi.
- **HTTP backend kroz mosquitto-go-auth** — Mosquitto pita Phasmida API endpoint `POST /internal/mqtt-auth` za svaki connect; jednostavnije od MongoDB pluginа ali dodaje HTTP latency na svaki connect.

Prelazak na plugin je transparentan za firmware — credentials ostaju isti (MAC slug + `api_key`).

**Trigger za migraciju:**
- > 30 uređaja, ili
- pojavljuje se self-service provisioning kroz portal, ili
- revoke mora biti instant (kicka aktivnu sesiju, ne čeka reconnect).

---

## 17. Otvorena pitanja za fazu B+

- mTLS po uređaju (zamjena password auth-a klijentskim certifikatima izdatim per device).
- OTA `firmware-update` komanda i hosting binarja.
- Per-uređajni rate limiting na brokeru (Mosquitto sam po sebi to ne radi out-of-the-box).
- Bridge između trenutnog `POST /telemetry` i MQTT-a tijekom prijelaznog razdoblja (oba moraju raditi paralelno).
- Instant disconnect aktivne sesije pri revoke-u (riješeno tek u fazi B s plugin-om).
- Procedura obnove TLS certifikata (Let's Encrypt renewal hook koji reload-a Mosquitto).
