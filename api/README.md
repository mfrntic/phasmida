# Phasmida API

Backend servis za Phasmida Exotics IoT platformu. Pokriva korisniÄku autentikaciju, lifecycle ureÄ‘aja, ingest telemetrije preko HTTP-a i MQTT-a, te interne autorizacijske endpointove za MQTT broker.

> Izvor istine za ovaj README je kod u `src/` (rute, pluginovi, servisi). Testovi su sekundarni i koriste se samo kao validacija.

---

## SadrÅ¾aj

1. [Pregled funkcionalnosti](#pregled-funkcionalnosti)
2. [Tech stack](#tech-stack)
3. [Postavljanje i pokretanje](#postavljanje-i-pokretanje)
4. [Konfiguracija (.env)](#konfiguracija-env)
5. [Arhitektura](#arhitektura)
6. [Autentikacija i RBAC](#autentikacija-i-rbac)
7. [Error envelope](#error-envelope)
8. [Rute](#rute)
9. [MQTT integracija](#mqtt-integracija)
10. [Mongo kolekcije i indeksi](#mongo-kolekcije-i-indeksi)
11. [Skripte i CLI](#skripte-i-cli)
12. [Migracije i napomene](#migracije-i-napomene)

---

## Pregled funkcionalnosti

API trenutno implementira:

- **User auth flow** â€” registracija, verifikacija emaila preko jednokratnog tokena (sa SMTP slanjem ili fallback bez slanja), login s JWT pristupnim tokenom, rate-limit na login i verify-email, role-based guard.
- **Admin device lifecycle** â€” provisioning ureÄ‘aja s generiranjem `api_key` i `pairing_code`, lista i detalj, revoke kljuÄa, unbind MAC-a, force-unclaim.
- **User device flow** â€” claim ureÄ‘aja preko `pairing_code`, lista vlastitih ureÄ‘aja s `api_key`, release vlastitog ureÄ‘aja.
- **Biosystem flow** â€” CRUD bioaktivnih sustava (terariji), dodjela/uklanjanje ureÄ‘aja s biosustava (1 biosustav : N ureÄ‘aja, 1 ureÄ‘aj : max 1 biosustav), kaskadno odspajanje ureÄ‘aja na brisanje biosustava.
- **HTTP telemetry ingest** (`POST /telemetry`) zaÅ¡tiÄ‡en device Bearer kljuÄem.
- **MQTT broker integraciju**:
  - interni endpointovi koje broker zove za autentikaciju i ACL (`/internal/mqtt-auth/user`, `/internal/mqtt-auth/acl`),
  - backend MQTT klijent koji se subscribe-a na uplink topic-e,
  - ingest pipeline za `telemetry`, `status`, `events`, `cmd/ack`.
- **Health** endpoint (`/health`) i **Swagger UI** (`/swagger`).

---

## Tech stack

- Node.js `>= 20`
- Fastify 5
- MongoDB 6 driver (lokalni Mongo ili Atlas)
- MQTT.js 5 klijent
- `@fastify/jwt`, `@fastify/rate-limit`, `@fastify/cors`, `@fastify/swagger` + UI
- `bcryptjs`, `nodemailer`

---

## Postavljanje i pokretanje

```bash
npm install
```

Pokretanje u development modu (nodemon):

```bash
npm run dev
```

Production:

```bash
npm start
```

Server sluÅ¡a na portu iz `PORT` (default `3000`) i bind-a se na `::` (IPv4 + IPv6).

Swagger UI:

```text
http://localhost:3000/swagger
```

OpenAPI spec u JSON-u: `http://localhost:3000/swagger/json`.

> `/internal/mqtt-auth/*` rute su namjerno oznaÄene kao `hide: true` u OpenAPI specifikaciji.

---

## Konfiguracija (.env)

Sve varijable validira `@fastify/env`. Required varijable bez defaulta moraju biti postavljene, inaÄe aplikacija ne kreÄ‡e.

| Varijabla | Tip | Default | Required |
|---|---|---|---|
| `PORT` | int | `3000` | da |
| `NODE_ENV` | string | `development` | da |
| `MONGO_URI` | string | â€” | **da** |
| `MONGO_DB` | string | `phasmida` | da |
| `SERVICE_NAME` | string | `phasmida-api` | da |
| `VERSION` | string | `0.1.0` | da |
| `JWT_SECRET` | string (min 16) | â€” | **da** |
| `JWT_EXPIRES_IN` | string | `1h` | ne |
| `MQTT_BACKEND_PASSWORD` | string (min 8) | â€” | **da** |
| `MQTT_BROKER_URL` | string | `mqtt://localhost:1883` | ne |
| `EMAIL_VERIFICATION_TOKEN_TTL_MINUTES` | int | `60` | ne |
| `AUTH_EXPOSE_VERIFICATION_TOKEN` | bool | `false` | ne |
| `AUTH_LOGIN_RATE_LIMIT_MAX` | int | `10` | ne |
| `AUTH_LOGIN_RATE_LIMIT_WINDOW_MS` | int | `60000` | ne |
| `AUTH_VERIFY_EMAIL_RATE_LIMIT_MAX` | int | `30` | ne |
| `AUTH_VERIFY_EMAIL_RATE_LIMIT_WINDOW_MS` | int | `60000` | ne |
| `SMTP_HOST` | string | `""` | opcionalno |
| `SMTP_PORT` | int | `587` | ne |
| `SMTP_SECURE` | bool | `false` | ne |
| `SMTP_USER` | string | `""` | opcionalno |
| `SMTP_PASS` | string | `""` | opcionalno |
| `EMAIL_FROM` | string | `""` | opcionalno |
| `APP_BASE_URL` | string | `http://localhost:3000` | ne |

Primjer `.env`:

```env
PORT=3000
NODE_ENV=development
MONGO_URI=mongodb://localhost:27017
MONGO_DB=phasmida
SERVICE_NAME=phasmida-api
VERSION=0.1.0

JWT_SECRET=change-me-at-least-16-chars
JWT_EXPIRES_IN=1h

MQTT_BACKEND_PASSWORD=change-me-min-8
MQTT_BROKER_URL=mqtt://localhost:1883

EMAIL_VERIFICATION_TOKEN_TTL_MINUTES=60
AUTH_EXPOSE_VERIFICATION_TOKEN=true

AUTH_LOGIN_RATE_LIMIT_MAX=10
AUTH_LOGIN_RATE_LIMIT_WINDOW_MS=60000
AUTH_VERIFY_EMAIL_RATE_LIMIT_MAX=30
AUTH_VERIFY_EMAIL_RATE_LIMIT_WINDOW_MS=60000

SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
EMAIL_FROM=
APP_BASE_URL=http://localhost:3000
```

### SMTP fallback ponaÅ¡anje

- Ako `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` ili `EMAIL_FROM` **nisu** postavljeni, transporter se ne kreira i sve verifikacijske mailove backend tretira kao `delivery: "email_not_configured"` (token je i dalje generiran u bazi).
- Ako su postavljeni ali slanje padne, response sadrÅ¾i `delivery: "email_failed"` (registracija svejedno uspijeva).
- Kad je `AUTH_EXPOSE_VERIFICATION_TOKEN=true` i `NODE_ENV !== 'production'`, register response ukljuÄuje i `verification_token` u tijelu (samo za lokalni dev/test).

---

## Arhitektura

Bootstrap aplikacije ([api/src/app.js](api/src/app.js)) registrira pluginove ovim redoslijedom:

1. `env` â€” validira i dekorira `fastify.config`.
2. `cors` â€” `origin: true`, `credentials: true`.
3. `swagger` + Swagger UI na `/swagger`.
4. `rate-limit` â€” registriran s `global: false`; rute biraju kad ga primijeniti.
5. `mongodb` â€” spaja klijent, kreira potrebne kolekcije i indekse, dekorira `fastify.mongo`.
6. `mqtt-client` â€” spaja se na broker, subscribe-a uplink topic-e, instancira `MqttIngestionService`.
7. `user-auth` â€” registrira `@fastify/jwt`, dekorira `verifyUserJwt` i `requireRole(role)`.
8. `device-auth` â€” dekorira `verifyDeviceKey` (Bearer `api_key`).

Zatim se registriraju route grupe: `/health`, `/auth`, `/devices`, `/admin`, `/telemetry`, `/internal`.

---

## Autentikacija i RBAC

Postoje **dvije neovisne** sheme:

### 1) `bearerUserAuth` (JWT)

- Token se izdaje na `POST /auth/login` (sign-an `JWT_SECRET`-om, `expiresIn` = `JWT_EXPIRES_IN`).
- Payload: `{ sub: <userId>, email, role }`.
- Guard `verifyUserJwt`:
  - 401 `UNAUTHORIZED` ako token nedostaje, je nevaÅ¾eÄ‡i, `sub` nije validan ObjectId ili user viÅ¡e ne postoji.
  - Na uspjeh dekorira `request.authUser = { _id, email, role, email_verified }`.
- RBAC guard `requireRole('admin')`:
  - 401 `UNAUTHORIZED` ako `authUser` nije postavljen.
  - 403 `INSUFFICIENT_ROLE` ako `authUser.role !== 'admin'`.

Sve admin rute koriste `[verifyUserJwt, requireRole('admin')]`.

### 2) `bearerDeviceKey` (statiÄki device kljuÄ)

Koristi se na `POST /telemetry`. Plugin `verifyDeviceKey`:

1. Provjerava `Authorization: Bearer <api_key>` (inaÄe 401).
2. UÄitava `devices` dokument po `api_key`. Ako ne postoji â†’ 401 `Unknown device`.
3. Ako `status !== 'active'` â†’ 403 `Device not active`.
4. Ako je u body-ju prisutan `macaddress`, validira format `^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$` (inaÄe 400 `Invalid MAC address format`).
5. Ako device nema `mac_address`, prvi valjani request s `macaddress` ga **bind-a** (postavlja `mac_address` i `bound_at`).
6. Ako device ima `mac_address`, MAC iz requesta mora odgovarati pohranjenom (timing-safe usporedba na slug formi). U suprotnom 403 `Device conflict`.
7. Update-a `last_seen_at` i dekorira `request.device = { _id, device_type, key_type, status }`.

> Napomena: error format na device auth ruti je legacy `{ error: "..." }`, ne `{ error: { code, message } }` envelope kao kod user/admin ruta.

---

## Error envelope

User i admin rute koriste konzistentan format ([api/src/utils/http-errors.js](api/src/utils/http-errors.js)):

```json
{
  "error": {
    "code": "MACHINE_READABLE_CODE",
    "message": "Human-readable description"
  }
}
```

`code` vrijednosti koje API moÅ¾e vratiti:

| Code | Status | Gdje |
|---|---|---|
| `UNAUTHORIZED` | 401 | `verifyUserJwt`, `requireRole` |
| `INSUFFICIENT_ROLE` | 403 | `requireRole` |
| `INVALID_CREDENTIALS` | 401 | `POST /auth/login` |
| `EMAIL_NOT_VERIFIED` | 403 | `POST /auth/login` |
| `EMAIL_ALREADY_EXISTS` | 409 | `POST /auth/register` (Mongo dup-key) |
| `TOKEN_INVALID` | 400 | `GET /auth/verify-email` |
| `TOKEN_EXPIRED` | 400 | `GET /auth/verify-email` |
| `TOKEN_ALREADY_USED` | 400 | `GET /auth/verify-email` |
| `INVALID_DEVICE_ID` | 400 | admin/device id parse, telemetry read |
| `DEVICE_NOT_FOUND` | 404 | admin device lookup, user delete, telemetry read |
| `PAIRING_CODE_NOT_FOUND` | 404 | `POST /devices/claim` |
| `DEVICE_REVOKED` | 400 | `POST /devices/claim`, `POST /biosystem/:id/devices` |
| `DEVICE_ALREADY_CLAIMED` | 409 | `POST /devices/claim` |
| `INVALID_BIOSYSTEM_ID` | 400 | biosystem id parse |
| `BIOSYSTEM_NOT_FOUND` | 404 | biosystem lookup |
| `DEVICE_ASSIGNMENT_FAILED` | 409 | `POST /biosystem/:id/devices` |
| `DEVICE_NOT_ASSIGNED_TO_BIOSYSTEM` | 404 | `DELETE /biosystem/:id/devices/:deviceId` |
| `INVALID_RANGE` | 400 | `GET /devices/:id/telemetry` (bad date format or from > to) |
| `RANGE_TOO_LARGE` | 400 | `GET /devices/:id/telemetry` (span > 30 days) |
| `INVALID_LIMIT` | 400 | `GET /devices/:id/telemetry` (limit > 5000 or < 1) |
| `INVALID_CURSOR` | 400 | `GET /devices/:id/telemetry` (malformed cursor) |

Pored ovoga, Fastify standardno vraÄ‡a svoje vlastite greÅ¡ke (400 za AJV body validation, 429 za rate-limit) bez `code` polja.

---

## Rute

### Health (`/health`)

| Metoda | Path | Auth | Opis |
|---|---|---|---|
| GET | `/health` | â€” | Service metadata + uptime. |

Response 200:

```json
{
  "service": "phasmida-api",
  "version": "0.1.0",
  "environment": "development",
  "uptime_seconds": 42,
  "timestamp": "2026-04-30T10:00:00.000Z"
}
```

---

### Auth (`/auth`)

| Metoda | Path | Auth | Rate-limited |
|---|---|---|---|
| POST | `/auth/register` | â€” | ne |
| GET | `/auth/verify-email` | â€” | da (verify-email limit) |
| POST | `/auth/login` | â€” | da (login limit) |

#### `POST /auth/register`

Body:

```json
{ "email": "user@example.com", "password": "Secur3Pass!" }
```

Pravila:
- `email` mora biti `format: email`, `password` `minLength: 8`.
- Email se normalizira (`trim().toLowerCase()`).
- Lozinka se hash-a `bcrypt`-om sa `SALT_ROUNDS = 12`.
- Korisnik se sprema kao `{ email, password_hash, role: 'user', email_verified: false, ... }`.
- Generira se verifikacijski token (`32 B` random hex), sprema se SHA-256 hash u `email_verification_tokens` s `expires_at = now + EMAIL_VERIFICATION_TOKEN_TTL_MINUTES`.
- Ako je SMTP konfiguriran, Å¡alje se email s linkom `${APP_BASE_URL}/auth/verify-email?token=<raw>`.

Response 201:

```json
{
  "success": true,
  "message": "Registration successful. Please verify your email address.",
  "delivery": "email_failed",
  "verification_token": "abc...123"
}
```

- `delivery` je prisutno samo ako slanje nije uspjelo (`email_failed`) ili SMTP nije konfiguriran (`email_not_configured`).
- `verification_token` je prisutno samo u dev kad je `AUTH_EXPOSE_VERIFICATION_TOKEN=true`.

GreÅ¡ke:
- 409 `EMAIL_ALREADY_EXISTS`
- 400 (AJV) za nevaÅ¾eÄ‡i email/password.

#### `GET /auth/verify-email?token=<token>`

Konzumira jednokratni token. Atomic update postavlja `consumed_at` samo ako je token i dalje vaÅ¾eÄ‡i i nepotroÅ¡en.

Response 200:

```json
{ "success": true, "message": "Email verification successful" }
```

GreÅ¡ke:
- 400 `TOKEN_INVALID`
- 400 `TOKEN_EXPIRED`
- 400 `TOKEN_ALREADY_USED`
- 429 (rate-limit)

> TTL na `email_verification_tokens.expires_at` je TTL index â€” Mongo automatski briÅ¡e istekle dokumente, ali aplikacijska logika i dalje eksplicitno vraÄ‡a `TOKEN_EXPIRED` kad token postoji a `expires_at <= now`.

#### `POST /auth/login`

Body:

```json
{ "email": "user@example.com", "password": "Secur3Pass!" }
```

Tijek:
- Pronalazi user-a po normaliziranom emailu, `bcrypt.compare` lozinke.
- Ako ne valja â†’ 401 `INVALID_CREDENTIALS`.
- Ako `email_verified !== true` â†’ 403 `EMAIL_NOT_VERIFIED`.
- InaÄe signira JWT i vraÄ‡a:

```json
{
  "access_token": "<jwt>",
  "token_type": "Bearer",
  "expires_in": "1h",
  "user": { "id": "<oid>", "email": "user@example.com", "role": "user" }
}
```

429 vraÄ‡a se kad se prijeÄ‘e `AUTH_LOGIN_RATE_LIMIT_MAX` u `AUTH_LOGIN_RATE_LIMIT_WINDOW_MS`.

---

### Devices (`/devices`)

Sve rute zahtijevaju `bearerUserAuth` (JWT).

| Metoda | Path | Opis |
|---|---|---|
| POST | `/devices/claim` | Atomic claim ureÄ‘aja po `pairing_code`. |
| GET | `/devices` | Lista vlastitih ureÄ‘aja (ukljuÄuje `api_key`). |
| DELETE | `/devices/:id` | Release vlastitog ureÄ‘aja. |
| GET | `/devices/:id/telemetry/probes` | Lista probe-eva s sensor metapodacima za ureÄ‘aj. |
| GET | `/devices/:id/telemetry/latest` | Zadnje telemetrijske Äitanja po probe-u. |
| GET | `/devices/:id/telemetry` | Vremenska serija telemetrije s kurzor paginacijom. |

---

### Biosystem (`/biosystem`)

Sve rute zahtijevaju `bearerUserAuth` (JWT). Biosustav je logiÄka cjelina (terarij) koja grupira ureÄ‘aje jednog korisnika.

| Metoda | Path | Opis |
|---|---|---|
| POST | `/biosystem` | Kreira novi biosustav. |
| GET | `/biosystem` | Lista vlastitih biosustava s brojem ureÄ‘aja. |
| GET | `/biosystem/:id` | Detalj biosustava. |
| GET | `/biosystem/:id/alerts` | Lista alerta za ureÄ‘aje tog biosustava. |
| PATCH | `/biosystem/:id` | AÅ¾urira polja biosustava. |
| DELETE | `/biosystem/:id` | BriÅ¡e biosustav i kaskadno odspaja sve ureÄ‘aje. |
| POST | `/biosystem/:id/devices` | Dodjeljuje ureÄ‘aj biosustavu. |
| DELETE | `/biosystem/:id/devices/:deviceId` | Odspaja ureÄ‘aj s biosustava. |

#### `GET /biosystem/:id/alerts`

VraÄ‡a samo alerte za ureÄ‘aje koji su trenutno pridruÅ¾eni tom biosustavu. Ako biosustav nema attached ureÄ‘aja, response je prazna lista.

Query parametri:
- `resolved` (boolean, optional)
- `limit` (integer, optional, default 50, max 200)
- `before` (string, optional)
- `severity` (string, optional)
- `from` (ISO date, optional)
- `to` (ISO date, optional)

GreÅ¡ke:
- 400 `INVALID_BIOSYSTEM_ID`
- 400 `INVALID_CURSOR`
- 404 `BIOSYSTEM_NOT_FOUND`

#### `POST /biosystem`

Body:

```json
{
  "label": "Staklenik A",
  "species": "Phyllium philippinicum",
  "biosystem_type": "bioactive",
  "description": "Bioaktivni terarij za lisne insekte",
  "targets": [
    { "metric": "temperature", "min": 22, "max": 28, "unit": "Â°C" },
    { "metric": "humidity", "min": 65, "max": 80, "unit": "%" },
    { "metric": "pressure", "min": 98000, "max": 103000, "unit": "hPa", "unitFactor": 0.01, "precision": 1 }
  ]
}
```

- `label` je required (max 120 znakova).
- `biosystem_type`: opcionalno, preporuÄene vrijednosti: `bioactive` | `standard` | `arboreal` | `aquatic` | `desert`.
- `targets`: opcionalan array metriÄkih targeta. Svaki element mora imati `metric`, `min`, `max`; `unit`, `unitFactor` i `precision` su opcionalni.
- `unitFactor`: mnoÅ¾itelj za konverziju iz source jedinice u prikaznu jedinicu (npr. ako su source vrijednosti u Pa, a `unit` je `hPa`, koristi se `unitFactor: 0.01`).
- `precision`: broj decimalnih mjesta prikazanih u portalu (default: 1).

Response 201:

```json
{
  "id": "<oid>",
  "label": "Staklenik A",
  "species": "Phyllium philippinicum",
  "biosystem_type": "bioactive",
  "description": "Bioaktivni terarij za lisne insekte",
  "targets": [
    { "metric": "temperature", "min": 22, "max": 28, "unit": "Â°C" },
    { "metric": "humidity", "min": 65, "max": 80, "unit": "%" },
    { "metric": "pressure", "min": 98000, "max": 103000, "unit": "hPa", "unitFactor": 0.01, "precision": 1 }
  ],
  "created_at": "2026-05-03T10:00:00.000Z",
  "updated_at": "2026-05-03T10:00:00.000Z"
}
```

#### `GET /biosystem`

Response 200 (array), sortirano po `updated_at` desc. Svaki item ukljuÄuje `device_count` (live count iz `devices` kolekcije).

#### `PATCH /biosystem/:id`

Sva polja su opcionalna. Å aljeÅ¡ samo ono Å¡to mijenjÐ°Å¡. Ako je body prazan â†’ 400 `EMPTY_UPDATE`.

#### `DELETE /biosystem/:id`

Kaskadno postavlja `biosystem_id: null` na svim pridruÅ¾enim ureÄ‘ajima. Response 204.

#### `POST /biosystem/:id/devices`

Body:

```json
{ "device_id": "<oid>" }
```

UreÄ‘aj mora biti u vlasniÅ¡tvu istog korisnika i imati `status: active`.

Response 200:

```json
{ "id": "<deviceOid>", "biosystem_id": "<biosystemOid>" }
```

#### `DELETE /biosystem/:id/devices/:deviceId`

Odspaja ureÄ‘aj (postavlja `biosystem_id: null`). UreÄ‘aj mora biti pridruÅ¾en tom biosustavu. Response 204.

---

### Alerts (`/alerts`)

Sve rute zahtijevaju `bearerUserAuth` (JWT).

| Metoda | Path | Opis |
|---|---|---|
| GET | `/alerts` | Lista alerta (podrÅ¾ava filtere). |
| DELETE | `/alerts/:id` | Dismiss/brisanje alerta. |
| PATCH | `/alerts/:id/acknowledge` | OznaÄi alert kao acknowledged. |
| PATCH | `/alerts/:id/snooze` | Snooze alerta na definirano trajanje. |

#### `GET /alerts`

Query parametri:
- `resolved` (boolean, optional):
  - `false` vraÄ‡a samo otvorene alerte (`resolvedAt: null`),
  - `true` vraÄ‡a samo resolve-ane alerte.
- `limit` (integer, optional, default 50, max 200): broj zapisa po stranici.
- `before` (string, optional): cursor za paginaciju (Mongo `_id`).
- `severity` (string, optional): filter po severity.
- `from` (ISO date, optional): donja granica vremena alerta (`at >= from`).
- `to` (ISO date, optional): gornja granica vremena alerta (`at <= to`).
- `deviceId` (string, optional): filter po jednom ureÄ‘aju.
- `biosystemId` (string, optional):
  - vraÄ‡a alerte samo za ureÄ‘aje koji su trenutno pridruÅ¾eni tom biosystemu,
  - za non-admin korisnike dodatno se ograniÄava na njihove ureÄ‘aje.

Kombiniranje `deviceId` + `biosystemId`:
- radi se presjek filtera,
- ako `deviceId` ne pripada zadanom biosystemu, response je `200` s praznom listom (`alerts: []`).

Response 200:

```json
{
  "alerts": [
    {
      "_id": "<oid>",
      "deviceId": "<deviceOid>",
      "type": "threshold-violation",
      "severity": "warning",
      "title": "temperature threshold violated",
      "detail": "temperature value 31 violates rule condition outside_range",
      "at": "2026-06-05T08:00:00.000Z",
      "resolvedAt": null
    }
  ],
  "nextCursor": "<oid-or-null>"
}
```

GreÅ¡ke:
- 400 `INVALID_DEVICE_ID`
- 400 `INVALID_BIOSYSTEM_ID`
- 400 `INVALID_CURSOR`

#### `POST /devices/claim`

Body:

```json
{ "pairing_code": "AB3DEFGH" }
```

`pairing_code` mora odgovarati uzorku `^[A-Z2-9]{8}$` (8 znakova, izbjegnuti su zbunjujuÄ‡i `O/0/I/1`).

Tijek (atomic `findOneAndUpdate`):
- Filter: `{ pairing_code, owner_id: null, status: 'active' }`.
- Set: `{ owner_id: <currentUser>, claimed_at: now }`.

Response 200:

```json
{
  "id": "<oid>",
  "device_type": "atom s3",
  "key_type": "bundled",
  "label": null,
  "claimed_at": "2026-04-30T10:00:00.000Z"
}
```

GreÅ¡ke:
- 404 `PAIRING_CODE_NOT_FOUND`
- 400 `DEVICE_REVOKED`
- 409 `DEVICE_ALREADY_CLAIMED`

#### `GET /devices`

Response 200 (array):

```json
[
  {
    "id": "<oid>",
    "api_key": "<64 hex>",
    "device_type": "atom s3",
    "key_type": "bundled",
    "status": "active",
    "mac_address": "AA:BB:CC:DD:EE:FF",
    "bound_at": "2026-04-30T10:00:00.000Z",
    "label": null,
    "notes": null,
    "claimed_at": "2026-04-30T10:00:00.000Z",
    "last_seen_at": "2026-04-30T10:05:00.000Z",
    "created_at": "2026-04-30T09:00:00.000Z"
  }
]
```

Sortirano po `claimed_at` desc. `pairing_code` namjerno nije izloÅ¾en.

#### `DELETE /devices/:id`

BriÅ¡e ownership: `{ owner_id: null, claimed_at: null }`. Samo trenutni vlasnik smije.

Response 204 (bez tijela).

GreÅ¡ke:
- 400 `INVALID_DEVICE_ID`
- 404 `DEVICE_NOT_FOUND` (ako ureÄ‘aj ne postoji **ili** nije u vlasniÅ¡tvu ovog korisnika)

#### `GET /devices/:id/telemetry/probes`

VraÄ‡a listu dostupnih probe-eva (senzorskih toka) za ureÄ‘aj s metapodacima o senzorima.

Query parametri: nema.

Response 200 (array):

```json
[
  {
    "probe": "ENV PRO",
    "sensorType": "env-pro",
    "sensors": {
      "temperature": { "unit": "C", "accuracy": 0.5 },
      "humidity": { "unit": "percent" },
      "pressure": { "unit": "Pa" },
      "gasResistance": { "unit": "Ohm" },
      "iaq": { "unit": "index", "accuracy": 1 }
    },
    "last_seen_at": "2026-05-04T10:00:12.321Z"
  },
  {
    "probe": "ENV 3",
    "sensorType": "env-iii",
    "sensors": {
      "temperature": { "unit": "C" },
      "humidity": { "unit": "percent" },
      "pressure": { "unit": "Pa" }
    },
    "last_seen_at": "2026-05-04T09:57:20.444Z"
  }
]
```

GreÅ¡ke:
- 400 `INVALID_DEVICE_ID`
- 401 `UNAUTHORIZED`
- 404 `DEVICE_NOT_FOUND` (foreign device, revoked device za non-admin)

#### `GET /devices/:id/telemetry/latest`

VraÄ‡a najnoviju telemetriju po probe-u (jedan red per probe).

Query parametri:
- `includeUnits` (boolean, optional, default `false`): ako je `true`, mjerenja sadrÅ¾e `{ value, unit, accuracy }` umjesto samo vrijednosti.

Response 200 (array, compact mode):

```json
[
  {
    "probe": "ENV PRO",
    "sensorType": "env-pro",
    "timestamp": "2026-05-04T09:59:57.000Z",
    "received_at": "2026-05-04T10:00:12.321Z",
    "measurements": {
      "temperature": 26.2,
      "humidity": 68.1,
      "pressure": 1009.7
    }
  }
]
```

Response 200 (array, expanded mode s `includeUnits=true`):

```json
[
  {
    "probe": "ENV PRO",
    "sensorType": "env-pro",
    "timestamp": "2026-05-04T09:59:57.000Z",
    "received_at": "2026-05-04T10:00:12.321Z",
    "measurements": {
      "temperature": { "value": 26.2, "unit": "C", "accuracy": 0.5 },
      "humidity": { "value": 68.1, "unit": "percent" },
      "pressure": { "value": 1009.7, "unit": "Pa" }
    }
  }
]
```

GreÅ¡ke:
- 400 `INVALID_DEVICE_ID`
- 401 `UNAUTHORIZED`
- 404 `DEVICE_NOT_FOUND` (foreign device, revoked device za non-admin)

#### `GET /devices/:id/telemetry`

Vremenska serija telemetrije s kurzor-baziranom paginacijom.

Query parametri:
- `from` (ISO 8601 timestamp, optional): poÄetak vremenskog raspona. Default: 6 sati unazad.
- `to` (ISO 8601 timestamp, optional): kraj vremenskog raspona. Default: sada.
- `probe` (string, optional): filter po probe-u. Ako nije navedeno, vraÄ‡a sve probe-eve.
- `limit` (integer, optional, default 500, max 5000): broj redaka po stranici.
- `before` (string, optional): kurzor za paginaciju. Koristi se `nextCursor` iz prethodnog odgovora.
- `includeUnits` (boolean, optional, default `false`): ako je `true`, mjerenja sadrÅ¾e unit metapodatke.

**OgraniÄenja:**
- Vremenski raspon ne moÅ¾e biti duÅ¾i od 30 dana.
- `limit` je izmeÄ‘u 1 i 5000.

Response 200 (object, compact mode):

```json
{
  "data": [
    {
      "id": "68173e1c8ce2dcd9d48f90f1",
      "timestamp": "2026-05-04T09:58:00.000Z",
      "meta": {
        "device_id": "68173dcf8ce2dcd9d48f90a8",
        "probe": "ENV PRO",
        "sensorType": "env-pro",
        "received_at": "2026-05-04T09:58:02.112Z"
      },
      "measurements": {
        "temperature": 26.1,
        "humidity": 67.9,
        "pressure": 1009.6
      }
    }
  ],
  "nextCursor": "eyJ0cyI6IjIwMjYtMDUtMDRUMDk6NTg6MDAuMDAwWiIsImlkIjoiNjgxNzNlMWM4Y2UyZGNkOWQ0OGY5MGYxIn0"
}
```

`nextCursor` je `null` ako nema viÅ¡e redaka.

Response 200 (object, expanded mode s `includeUnits=true`):

```json
{
  "data": [
    {
      "id": "68173e1c8ce2dcd9d48f90f1",
      "timestamp": "2026-05-04T09:58:00.000Z",
      "meta": {
        "device_id": "68173dcf8ce2dcd9d48f90a8",
        "probe": "ENV PRO",
        "sensorType": "env-pro",
        "received_at": "2026-05-04T09:58:02.112Z"
      },
      "measurements": {
        "temperature": { "value": 26.1, "unit": "C" },
        "humidity": { "value": 67.9, "unit": "percent" },
        "pressure": { "value": 1009.6, "unit": "Pa" }
      }
    }
  ],
  "nextCursor": "eyJ0cyI6IjIwMjYtMDUtMDRUMDk6NTg6MDAuMDAwWiIsImlkIjoiNjgxNzNlMWM4Y2UyZGNkOWQ0OGY5MGYxIn0"
}
```

GreÅ¡ke:
- 400 `INVALID_DEVICE_ID`
- 400 `INVALID_RANGE` (bad date format or from > to)
- 400 `RANGE_TOO_LARGE` (span > 30 days)
- 400 `INVALID_LIMIT` (limit > 5000 ili < 1)
- 400 `INVALID_CURSOR` (malformed cursor)
- 401 `UNAUTHORIZED`
- 404 `DEVICE_NOT_FOUND` (foreign device, revoked device za non-admin)

---

### Admin (`/admin/devices`)

Sve rute zahtijevaju `bearerUserAuth` + `requireRole('admin')`.

| Metoda | Path | Opis |
|---|---|---|
| POST | `/admin/devices` | Provision novog ureÄ‘aja. |
| GET | `/admin/devices` | Lista svih ureÄ‘aja. |
| GET | `/admin/devices/:id` | Detalj ureÄ‘aja. |
| PATCH | `/admin/devices/:id/revoke` | Postavlja `status: revoked`. |
| PATCH | `/admin/devices/:id/unbind` | BriÅ¡e `mac_address` i `bound_at`. |
| PATCH | `/admin/devices/:id/unclaim` | BriÅ¡e `owner_id` i `claimed_at`. |

#### `POST /admin/devices`

Body:

```json
{
  "device_type": "atom s3",
  "key_type": "bundled",
  "label": "Staklenik #1",
  "notes": "Pilot serija"
}
```

- `device_type`: required string.
- `key_type`: required, enum `bundled` | `purchased`.
- `label`, `notes`: optional, nullable.

Generira se:
- `api_key`: `crypto.randomBytes(32).toString('hex')` (64 hex znakova).
- `pairing_code`: 8 znakova iz alfabeta `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (bez `I/O/0/1`).

Response 201:

```json
{
  "id": "<oid>",
  "api_key": "<64 hex>",
  "pairing_code": "AB3DEFGH",
  "device_type": "atom s3",
  "key_type": "bundled",
  "status": "active",
  "created_at": "2026-04-30T09:00:00.000Z"
}
```

> `api_key` i `pairing_code` se vraÄ‡aju u **plaintextu samo na kreiranju**. `pairing_code` nije izloÅ¾en ni na `GET /admin/devices` ni na `GET /admin/devices/:id`.

#### `GET /admin/devices`

Lista svih ureÄ‘aja, sort `created_at` desc. Polja: `id, api_key, device_type, key_type, status, mac_address, bound_at, owner_id, claimed_at, label, notes, created_at, last_seen_at`.

#### `GET /admin/devices/:id`

VraÄ‡a isti shape kao gornji item. GreÅ¡ke:
- 400 `INVALID_DEVICE_ID`
- 404 `DEVICE_NOT_FOUND`

#### `PATCH /admin/devices/:id/revoke`

Response 200:

```json
{ "id": "<oid>", "status": "revoked" }
```

Posljedice:
- HTTP `verifyDeviceKey` na sljedeÄ‡i request vraÄ‡a 403 `Device not active`.
- MQTT auth na sljedeÄ‡i connect/reauth vraÄ‡a 403 (vidi [Internal MQTT auth](#internal-internalmqtt-auth)).
- Korisnik viÅ¡e ne moÅ¾e claim-ati ureÄ‘aj (`DEVICE_REVOKED`).

#### `PATCH /admin/devices/:id/unbind`

BriÅ¡e `mac_address` i `bound_at`. SljedeÄ‡i valjani device request s nekim `macaddress` Ä‡e re-bindati key.

Response 200:

```json
{ "id": "<oid>", "mac_address": null, "bound_at": null }
```

#### `PATCH /admin/devices/:id/unclaim`

Resetira ownership bez pristanka korisnika.

Response 200:

```json
{ "id": "<oid>", "owner_id": null, "claimed_at": null }
```

---

### Telemetry (`/telemetry`)

| Metoda | Path | Auth |
|---|---|---|
| POST | `/telemetry` | `bearerDeviceKey` |

Body schema (Universal Payload Standard v1):

```json
{
  "apiVersion": 1,
  "macaddress": "AA:BB:CC:DD:EE:FF",
  "sensorType": "dht22",
  "timestampMs": 1735000000000,
  "measurements": [
    { "metric": "temperature", "value": 23.4, "unit": "C" },
    { "metric": "humidity", "value": 51.2, "unit": "percent" }
  ]
}
```

Pravila (AJV + ruÄna validacija):
- Sva polja su required, `additionalProperties: false`.
- `measurements` ima `minItems: 1`.
- Duplicate `metric` u istom payloadu â†’ 400 `{ error: "Duplicate metric: <name>" }`.
- `macaddress` se joÅ¡ jednom validira u `verifyDeviceKey` (format + bind/match logika).

Pohrana u `telemetry` (time-series):

```json
{
  "timestamp": "<server time>",
  "meta": {
    "device_id": "<ObjectId>",
    "device_type": "atom s3",
    "api_version": 1,
    "sensor_type": "dht22",
    "macaddress": "AA:BB:CC:DD:EE:FF",
    "device_timestamp_ms": 1735000000000,
    "measurement_units": { "temperature": "C", "humidity": "percent" }
  },
  "temperature": 23.4,
  "humidity": 51.2
}
```

Response 201:

```json
{ "success": true, "insertedId": "<oid>" }
```

> Identitet ureÄ‘aja dolazi iz `request.device` (auth context), ne iz body-ja.

---

### Internal (`/internal/mqtt-auth`)

Endpointovi koje **broker** zove preko HTTP back-channela (npr. `mosquitto-go-auth`). Skriveni iz OpenAPI specifikacije.

#### Pristupna kontrola

`preHandler` na cijelom `/internal` namespace-u dopuÅ¡ta samo interne adrese:
- loopback: `127.0.0.1`, `::1`,
- IPv4 private: `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`,
- IPv6 ULA (`fc00::/7`, prefix `fc` ili `fd`).

Sve ostalo â†’ 403 (bez body-ja).

#### `POST /internal/mqtt-auth/user`

Body:

```json
{ "username": "aabbccddeeff", "password": "<api_key or backend pwd>", "clientid": "phasmida-aabbccddeeff" }
```

Logika:
- Ako je `username === "phasmida"` (backend) â†’ timing-safe usporedba s `MQTT_BACKEND_PASSWORD`.
- InaÄe `username` mora odgovarati `^[0-9a-f]{12}$` (MAC slug, lowercase, bez separatora).
- Lookup `devices` po `api_key === password`.
- Reject ako device ne postoji ili `status !== 'active'` â†’ 403.
- Ako device nema `mac_address`, atomic prvi-bind: `mac_address = "AA:BB:CC:DD:EE:FF"` izveden iz username slug-a, `bound_at = now`.
- Ako je veÄ‡ bound, MAC slug iz `username` mora odgovarati `mac_address` na ureÄ‘aju â†’ inaÄe 403.

Odgovor: 200 (OK) ili 403 (deny). Bez body-ja.

#### `POST /internal/mqtt-auth/acl`

Body:

```json
{ "username": "aabbccddeeff", "clientid": "...", "topic": "phasmida/aabbccddeeff/telemetry", "acc": 2 }
```

`acc` semantika (mosquitto-go-auth v2): `1 = read`, `2 = write`, `4 = subscribe`.

Topic mora biti oblika `phasmida/{slug}/{tail}` (3+ segmenta).

**Backend (`username = "phasmida"`):**
- `acc 1|4` (read/subscribe): dopuÅ¡teno za `tail âˆˆ {telemetry, status, events, cmd/ack}`.
- `acc 2` (write/publish): dopuÅ¡teno za `tail âˆˆ {status, cmd}`.
- Sve ostalo â†’ 403.

**Device (`username = <slug>`):**
- Topic mora pripadati vlastitom slug-u (`parts.slug === username`).
- `acc 1|4`: dopuÅ¡teno samo za `tail === 'cmd'`.
- `acc 2`: dopuÅ¡teno za `tail âˆˆ {telemetry, status, events, cmd/ack}`.
- Sve ostalo â†’ 403.

---

## MQTT integracija

Backend pokreÄ‡e interni MQTT klijent ([api/src/plugins/mqtt-client.js](api/src/plugins/mqtt-client.js)).

### Konekcija

- URL: `MQTT_BROKER_URL`.
- `username: "phasmida"`, `password: MQTT_BACKEND_PASSWORD`.
- `clientId: "phasmida-backend-<uuid>"`.
- `reconnectPeriod: 5000`, `connectTimeout: 10000`.

### Subscription (QoS 1)

```text
phasmida/+/telemetry
phasmida/+/status
phasmida/+/events
phasmida/+/cmd/ack
```

Topic format na uplinku mora biti `phasmida/{slug}/{subtopic}` gdje je `{slug}` 12-hex MAC slug. Sve ostalo se loga i odbacuje.

Lookup ureÄ‘aja: po `mac_address` u `devices` kolekciji, prihvaÄ‡a viÅ¡e normaliziranih varijanti (slug lower/upper, display lower/upper).

### Ingestion service

[api/src/services/mqtt-ingestion-service.js](api/src/services/mqtt-ingestion-service.js).

#### `telemetry`

- **Discard** ako: payload > 8192 B, nije validan JSON, nije objekt, nema `measurements` array s â‰¥ 1 elementom, ima duplicate `metric`.
- **Dedup**: ako `msgId` postoji, koristi se kao kljuÄ (`<deviceId>:<msgId>`) s prozorom 5 minuta. Cleanup interval: 5 min (timer je `unref()`-an).
- `mac_address` iz payloada se **ignorira** â€” autoritativna vrijednost je `deviceDoc.mac_address`.
- `timestamp` u Mongo dokumentu = `new Date(ts ?? timestampMs)` ako su prisutni, inaÄe `new Date()` (server time).
- Polje `meta` ukljuÄuje: `device_id`, `mac_address`, `received_at`, opcionalno `msgId`, `apiVersion`, `sensorType`, `probe`, `probes`, `device_timestamp_ms`, `sensors` (per-metric `unit/source/accuracy/...`), te bilo koja future top-level polja koja firmware poÅ¡alje.
- Mjerenja se flataju na root (`temperature: 23.4`, ...).
- Sprema u `telemetry` time-series.

#### `status`

- Upsert u `device_status` po `device_id` (jedan dokument po ureÄ‘aju):
  - `online: state === 'online'`,
  - `last_seen_at`,
  - ako online: `fw_version`, `ip` (ako su prisutni),
  - ako offline: `last_offline_at`, `offline_reason` (ako je `unexpected` ili `revoked`, log na `info` razini).

#### `events`

- PrihvaÄ‡a **dva** oblika payloada (firmware v1 Å¡alje single-event):
  - **Single-event** (per [MQTT Protocol v1 Â§7](api/docs/MQTT-PROTOCOL-v1.md)): `{ apiVersion, msgId, ts, type, severity, message?, details?, ... }` â€” backend interno normalizira u `events: [{ type, severity, ... }]`.
  - **Batch**: `{ msgId, ts, events: [ { type, ... }, ... ] }`.
- Discard ako payload nema ni `events[]` ni top-level `type` string.
- Dedup po `<deviceId>:evt:<msgId>` (5 min).
- Insert u `device_events` (`device_id`, `mac_address`, `ts`, `msgId`, `events`, `received_at`).

#### `cmd/ack`

- Mora imati `cmdId`, inaÄe discard.
- Upsert u `command_log` po `cmdId`: `device_id`, `acked_at`, `ack_status` (`'ok'` ako nije poslano), te opcionalno `result` i `error` ako su prisutni u payloadu (per [protocol v1 Â§9](api/docs/MQTT-PROTOCOL-v1.md)).

### Lifecycle

`onClose` hook zaustavlja dedup cleanup timer i Äisto zatvara MQTT konekciju.

> Detaljan ugovor izmeÄ‘u firmware-a i broker-a/backend-a je u [api/docs/MQTT-PROTOCOL-v1.md](api/docs/MQTT-PROTOCOL-v1.md). Setup brokera (Mosquitto + go-auth)

---

## Mongo kolekcije i indeksi

Plugin [api/src/plugins/mongodb.js](api/src/plugins/mongodb.js) garantira da kolekcije i indeksi postoje na startu.

### Time-series

| Collection | timeField | metaField | granularity |
|---|---|---|---|
| `telemetry` | `timestamp` | `meta` | `seconds` |
| `timestamp` | `meta` | `seconds` |

### Regular

| Collection | Indeksi |
|---|---|
| `devices` | `api_key` (unique), `pairing_code` (unique sparse), `owner_id`, `(owner_id, biosystem_id)` |
| `users` | `email` (unique) |
| `email_verification_tokens` | `token_hash` (unique), `expires_at` (TTL `expireAfterSeconds: 0`) |
| `device_status` | `device_id` (unique) |
| `device_events` | `(device_id, ts desc)` |
| `command_log` | `cmdId` (unique), `device_id` |
| `bioactive_systems` | `(owner_id, updated_at desc)` |

### Shape device dokumenta

```json
{
  "_id": "<oid>",
  "api_key": "<64 hex>",
  "pairing_code": "AB3DEFGH",
  "status": "active | revoked",
  "device_type": "atom s3",
  "key_type": "bundled | purchased",
  "mac_address": "AA:BB:CC:DD:EE:FF | null",
  "bound_at": "<date | null>",
  "owner_id": "<userId | null>",
  "claimed_at": "<date | null>",
  "label": "string | null",
  "notes": "string | null",
  "created_at": "<date>",
  "last_seen_at": "<date | null>"
}
```

### Shape bioactive_systems dokumenta

```json
{
  "_id": "<oid>",
  "owner_id": "<userId>",
  "label": "Staklenik A",
  "species": "Phyllium philippinicum | null",
  "biosystem_type": "bioactive | standard | arboreal | aquatic | desert | null",
  "description": "string | null",
  "targets": [
    { "metric": "temperature", "min": 22, "max": 28, "unit": "Â°C" },
    { "metric": "pressure", "min": 98000, "max": 103000, "unit": "hPa", "unitFactor": 0.01, "precision": 1 }
  ],
  "created_at": "<date>",
  "updated_at": "<date>"
}
```

### Shape user dokumenta

```json
{
  "_id": "<oid>",
  "email": "user@example.com",
  "password_hash": "<bcrypt>",
  "role": "user | admin",
  "email_verified": true,
  "email_verified_at": "<date | null>",
  "created_at": "<date>",
  "updated_at": "<date>"
}
```

---

## Skripte i CLI

`package.json` skripte:

```bash
npm run dev              # nodemon src/server.js
npm start                # node src/server.js
npm test                 # node --test
npm run bootstrap:admin -- <email> <password>   # idempotentno kreira/aÅ¾urira admin korisnika
```

`bootstrap:admin` ([api/scripts/bootstrap-admin.js](api/scripts/bootstrap-admin.js)) upsert-a korisnika s `role: 'admin'` i `email_verified: true`. Koristi `MONGO_URI` i `MONGO_DB` iz `.env`.

Simulator ureÄ‘aja za lokalni MQTT test: [api/scripts/simulate-device.js](api/scripts/simulate-device.js).

```bash
node scripts/simulate-device.js <mac_slug> <api_key> [broker_url]
```

---

## Migracije i napomene

- **`telemetry` time-series**: ako je `telemetry` veÄ‡ kreirana kao regularna kolekcija, MongoDB je ne moÅ¾e konvertirati in-place. Drop + recreate kao time-series (pluginska logika Ä‡e je sama kreirati pri sljedeÄ‡em startu).
- **CORS**: trenutno je `origin: true` (echo bilo kojeg Origina) s `credentials: true`. Za produkciju razmotriti striktan whitelist.
- **Device auth error format**: legacy `{ error: "..." }` na `verifyDeviceKey` i `POST /telemetry` (duplicate metric). User/admin rute koriste novi `{ error: { code, message } }` envelope.
- **Internal endpointovi**: nisu zaÅ¡tiÄ‡eni JWT-om, veÄ‡ IP-allowlistom. Deploy mora osigurati da broker dolazi s interne mreÅ¾e (loopback / private / ULA).
- **Hidden iz Swaggera**: `/internal/mqtt-auth/*` je `hide: true`, ne pojavljuje se u `/swagger/json`.

