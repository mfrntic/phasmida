# Phasmida Exotics — Platforma

**Phasmida Exotics** je premium EU brend za egzotične beskičmenjake (štapni insekti, isopodi, springtailovi). Platforma spaja IoT pametni oblak, hardverske gadgete, bio shop i edukacijski hub u jedan kohezivni proizvod.

Ovaj direktorij (`web/`) sadrži NextJS aplikaciju — javno lice platforme i portal za korisnike Smart Clouda.

---

## Phasmida Smart Cloud

Srž platforme. Korisnici koji kupe Phasmida IoT gadget mogu pratiti terarij u realnom vremenu putem dashboarda — s bilo kojeg uređaja, bez tehničkog predznanja.

### Što korisnik dobiva

- **Live telemetrija** — temperatura, vlaga, tlak zraka, IAQ (kvaliteta zraka) direktno s uređaja u dashboardu
- **Grafovi i povijest** — trendovi zadnjih 7 / 30 / 90 dana ovisno o pretplatnoj razini
- **Multi-device pregled** — pregled svih pariranih uređaja s trenutnim statusom
- **Alerti** — email obavijest kada temperatura ili vlaga izađu iz postavljenog raspona (npr. temp 20–28 °C, vlaga 60–80 %)
- **Device management** — dodavanje, imenovanje i uklanjanje uređaja; pairing flow putem koda s kutije

### Pretplatne razine

| Razina | Cijena | Uključeno |
|--------|--------|-----------|
| **Free** | 0 €/mj | 1 uređaj, 7 dana povijesti |
| **Keeper** | ~3–5 €/mj | Do 5 uređaja, 30 dana povijesti |
| **Advanced** | ~8–10 €/mj | Neograničeno uređaja, 90 dana, email alerti |

Svaki fizički gadget dolazi s **6 mjeseci Keeper pristupa** — uključeno u cijenu uređaja.

---

## Smart Gadgets — Hardware

M5Stack CoreS3 (ESP32-S3) bazirana platforma s I²C senzorskim probes-ima.

### Senzori

| Senzor | Mjeri | Status |
|--------|-------|--------|
| **ENV III** (SHT30 + QMP6988) | Temperatura, vlaga, tlak | Podrška |
| **ENV PRO** (BME688 / BSEC2) | Temperatura, vlaga, tlak, plin, IAQ + accuracy | Podrška |
| **DLight** (BH1750FVI) | Ambijentalno osvjetljenje (lux) | Planirano |

### Firmware mogućnosti

- **Multi-probe arhitektura** — I²C scan pri bootu i hot-plug detekcija u radu; dodavanje novog senzora zahtijeva samo implementaciju `ISensorProbe` sučelja
- **Hot-plug** — probe se može priključiti/odspojiti za rada; UI ekrani se dodaju/uklanjaju automatski; događaj se šalje na backend (`probe-connected` / `probe-disconnected`)
- **MQTT over TLS** — telemetrija se šalje na `mqtts://phasmida.eu:8883`, QoS 1, JSON format, MAC-slug topici
- **Downlink komande** — `request-telemetry`, `set-config`, `reboot`, `set-led` (WS2812 LED strip), `factory-reset`; svaka komanda ima `cmdId` deduplikaciju, `ttlMs` TTL validaciju i ACK s rezultatom
- **Events uplink** — uređaj objavljuje lifecycle događaje na `phasmida/<slug>/events`
- **WiFi provisioning** — captive portal AP (`Phasmida-Setup-XXXX`) pri prvom bootu ili gubitku kredencijala
- **NTP sinkronizacija** — svaki payload nosi Unix-epoch-ms timestamp
- **Touchscreen UI** — boot log, jedan ekran po aktivnom probu, IAQ extras za ENV PRO, settings s QR kodom

### MQTT protokol (sažetak)

Svaki uređaj se autenticira MAC slugom i device API ključem. Backend se subscribea na sve uplink topice i šalje komande na downlink.

| Topic | Smjer | Sadržaj |
|-------|-------|---------|
| `phasmida/{slug}/telemetry` | → backend | Mjerenja senzora |
| `phasmida/{slug}/status` | → backend | Online/offline, retained |
| `phasmida/{slug}/events` | → backend | Probe connect/disconnect, greške |
| `phasmida/{slug}/cmd/ack` | → backend | ACK za primljenu komandu |
| `phasmida/{slug}/cmd` | backend → | Komande prema uređaju |

Detaljan ugovor: [`../api/docs/MQTT-PROTOCOL-v1.md`](../api/docs/MQTT-PROTOCOL-v1.md)

---

## Arhitektura sustava

```
Korisnik (browser)
    │
    ▼
NextJS (web/)                          Phasmida Core API (api/)
├── Javne stranice (HR/EN)             ├── Auth, JWT, email verifikacija
├── Blog, shop katalog                 ├── Device lifecycle (provision, claim)
├── Forme (kontakt, waitlist)          ├── Telemetrija (HTTP + MQTT ingest)
└── /portal ────── direktni pozivi ──►├── RBAC, alert sustav, care log
                                       └── MQTT broker auth/ACL (Mosquitto)
        │                                          │
        ▼                                          ▼
MongoDB (NextJS kolekcije)             MongoDB (Core kolekcije)
blog, shop, forme, analytics           users, devices, telemetry, alerts


                    M5Stack CoreS3 uređaj (terarij)
                               │
                    MQTT over TLS (port 8883)
                               │
                        Mosquitto broker
                               │  (backend se autenticira, subscribea sve topice)
                        Core API MQTT klijent
                               │
                    Telemetrija → MongoDB → /portal dashboard
```

---

## Ova NextJS aplikacija

### Što pokriva

- **Višejezičan web** — HR/EN path-based routing (`/hr/...`, `/en/...`)
- **Homepage, about, kontakt, waitlist, Smart Cloud landing stranica**
- **Blog** — članci o njezi životinja (vlastiti MongoDB)
- **Shop katalog** — read-only prikaz proizvoda (transakcije van opsega v1)
- **Developers stranica** — API dokumentacija za vanjska integracije
- **Registracija / login / email verifikacija** — direktni pozivi na Core API; NextJS ne izdaje JWT tokene
- **`/portal`** — zaštićeni korisnički dashboard (uređaji, telemetrija, biosustavi, alerti)

### Razvoj

**Preduvjeti:** Node.js 18+, MongoDB, Core API pokrenut (`api/`)

```bash
npm install
cp .env.example .env   # popuni varijable (Mongo, SMTP, Core API URL…)
npm run dev            # http://localhost:3000
```

| Naredba | Opis |
|---------|------|
| `npm run dev` | Dev server s hot reload |
| `npm run build` | Production build |
| `npm start` | Pokreni production build |
| `npm run lint` | ESLint provjera |

### Struktura

```
web/
├── app/
│   ├── api/v1/          # Backend API rute (blog, shop, forme, health)
│   ├── api/internal/    # Interne rute (zaštićene x-internal-api-key)
│   ├── [locale]/        # HR/EN stranice
│   ├── login/ register/ verify-email/   # Auth (poziva Core API)
│   ├── portal/          # Zaštićeni korisnički dashboard
│   └── layout.js
├── components/          # React komponente
├── lib/
│   ├── config.js        # Env konfiguracija
│   └── mongo.js         # MongoDB konekcija
└── docs/
    └── ARCHITECTURE_BOUNDARY.md
```

### Razvojne smjernice

- **Bez TypeScripta** — plain JS, jednostavno i čitljivo
- **Granica vlasništva podataka** — NextJS backend ne smije dirati Core API kolekcije (`users`, `devices`, `telemetry`). Vidi [`docs/ARCHITECTURE_BOUNDARY.md`](./docs/ARCHITECTURE_BOUNDARY.md)
- **Auth ostaje na Core API-ju** — NextJS ne replicira korisnike, ne izdaje JWT tokene
- **Portal poziva Core API direktno** — server/klijent komponente u portalu pozivaju `api/` servis direktno, ne prolaze kroz NextJS backend sloj

---

## Relevantna dokumentacija

| Dokument | Opis |
|----------|------|
| [`docs/ARCHITECTURE_BOUNDARY.md`](./docs/ARCHITECTURE_BOUNDARY.md) | Pravila vlasništva podataka između NextJS i Core API-ja |
| [`../api/README.md`](../api/README.md) | Core API — auth, uređaji, MQTT, telemetrija |
| [`../api/docs/FIRMWARE_README.md`](../api/docs/FIRMWARE_README.md) | M5Stack firmware arhitektura i build upute |
| [`../api/docs/MQTT-PROTOCOL-v1.md`](../api/docs/MQTT-PROTOCOL-v1.md) | MQTT protokol v1 — topici, payloadi, ACL pravila |



SMTP_HOST=smtp.monachus-informatika.hr
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=phasmida@monachus-informatika.hr
SMTP_PASS=fh0wk1ryoe3QhC5$
EMAIL_FROM=phasmida@monachus-informatika.hr
CONTACT_SUPPORT_EMAIL=support@phasmida.eu
 