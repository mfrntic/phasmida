---
title: "Epic: API Key Issuance, Admin Registry & Subscription Plans v1"
version: "0.1"
date: "2026-05-11"
status: "draft"
author: "Backend + Frontend"
relates-to:
  - "_bmad-output/planning-artifacts/onboarding-model-gap-analysis-api-key-only.md"
  - "_bmad-output/planning-artifacts/prd-phasmida-exotics-v1.md"
  - "_bmad-output/planning-artifacts/prd-phasmida-frontend-v0.md"
  - "_bmad-output/implementation-artifacts/spec-backend-v1-1-user-auth-rbac.md"
team: "Backend + Frontend"
---

# Epic: API Key Issuance, Admin Registry & Subscription Plans v1

## Vision

Omogućiti korisniku (i administratoru) da izda, pregleda, opozove i vrati svoje **device API ključeve** kroz portal — i povezati izdavanje ključeva s pretplatničkim planom korisnika (Free / Hobby / Professional). Ključevi se upisuju u već postojeću `device_api_keys` registry kolekciju koja je preduvjet za auto-registraciju uređaja na MQTT (vidi onboarding gap analysis).

Cilj nije razviti novi billing sustav, nego:
- složiti **podatkovni model planova** i kvota (limit broja aktivnih ključeva po korisniku),
- složiti **API i UI za izdavanje/pregled/opoziv ključeva**,
- složiti **admin pregled** svih ključeva s vlasnikom i statusom,
- pripremiti tlo za kasnije monetiziranje (placanje, upgrade flow).

Plaćanje, payment gateway i automatska naplata su **izvan opsega ovog epika** — plan korisnika u v1 mijenja samo admin (ručno) ili sustav (default Free).

---

## Background — Što već postoji

### Backend

- **`users` kolekcija** s poljima: `email`, `password_hash`, `role` ('admin'|'user'), `email_verified`, `email_verified_at`, `active`. ([api/src/services/auth-service.js](api/src/services/auth-service.js))
- **RBAC** kroz `verifyUserJwt` + `requireRole('admin')` plugin. ([api/src/plugins/user-auth.js](api/src/plugins/user-auth.js))
- **Admin user CRUD** (list/create/update/delete/role/status/verify) na `/admin/users`. ([api/src/routes/admin/index.js](api/src/routes/admin/index.js))
- **`devices` kolekcija** s `api_key`, `mac_address`, `pairing_code`, `owner_id`, `status`, `claimed_at`. Unique index na `api_key` i (od ovog sprinta) sparse unique na `mac_address`.
- **`device_api_keys` registry kolekcija** (novo, MQTT auto-register): polja `api_key`, `status` ('active'|'revoked'), `device_type`, `key_type`, `label`, `notes`, `created_at`, `first_seen_at`, `bound_mac_address`, `bound_device_id`, `last_bound_at`. Unique index na `api_key`. ([api/src/plugins/mongodb.js](api/src/plugins/mongodb.js))
- **Auto-registracija uređaja na MQTT** kad ključ postoji u registryju i MAC nije zauzet. ([api/src/routes/internal/index.js](api/src/routes/internal/index.js))
- **Admin device provisioning** (`POST /admin/devices`) generira 64-hex `api_key` + `pairing_code` i stvara odmah pripadajući `devices` zapis (legacy flow ostaje).

### Frontend (web/Next.js portal)

- Postojeća admin sekcija (`/admin/...`) i admin user management UI.
- Postojeća korisnička dashboard (`/dashboard`, `/devices` tip stranica).
- Nema sučelja za izdavanje API ključeva ni za korisnika ni za admina.

### Dokumentacija (PRD-i)

- **Exotics PRD** definira tier model za Smart Cloud:
  - **Free** — 1 device, 7-day history, no camera.
  - **Keeper** (~3–5 €/mj) — do 5 device-a, 30-day history, camera stream.
  - **Pro/Premium** — neograničeno (vidi [prd-phasmida-exotics-v1.md](_bmad-output/planning-artifacts/prd-phasmida-exotics-v1.md)).
- **Frontend PRD** definira API tier komunikaciju (Explorer/Builder/Partner) ali isključivo za public/dev-marketing kontekst, ne za portal (vidi [prd-phasmida-frontend-v0.md](_bmad-output/planning-artifacts/prd-phasmida-frontend-v0.md)).
- **Naming i kvote SU VEĆ DEFINIRANE u Smart Cloud pricing sekciji** ([web/app/smartcloud/content.js](web/app/smartcloud/content.js)) — to je single source of truth ovog epika. Imena planova: **Free / Hobby Keeper / Pro Keeper**. Plan ID-evi u kodu: `free` / `hobby` / `pro`.

### Što NE postoji

- Polje `plan` na `users` kolekciji.
- API ključevi vezani za korisnika (`device_api_keys.owner_user_id` ne postoji).
- Endpointi za korisnika za izdavanje/listanje/opoziv vlastitih ključeva.
- Admin pregled svih ključeva po korisniku.
- Enforcement kvote po planu (broj aktivnih ključeva).
- Audit log za izdavanje/opoziv.
- UI: korisnik nema "API Keys" stranicu; admin nema "API Keys" listing.
- Veza ključ ↔ plan korisnika u runtime check-u.

---

## Plan model (v1) — preuzeto iz Smart Cloud pricinga

Izvor istine: [web/app/smartcloud/content.js](web/app/smartcloud/content.js). Kvote API ključeva su **već komunicirane korisnicima** i ne smiju se mijenjati u ovom epiku.

| Plan | ID | Cijena | Max devices | Max aktivnih API ključeva | History | Camera | Email alerts |
|---|---|---|---|---|---|---|---|
| Free | `free` | 0 € | 1 | **1** | 7 dana | ne | da |
| Hobby Keeper | `hobby` | 5,90 €/mj | 5 | **3** | 30 dana | da | da |
| Pro Keeper | `pro` | 11,90 €/mj | 20 | **10** (više na zahtjev) | 120 dana | da | da |

**v1 enforcement:** `max_active_api_keys` i `max_devices`. Ostala polja (history retention, camera, email alerts) ostaju **deklarativna** u plan katalogu — bit će enforced postupno u kasnijim epicima (telemetry retention, alert system, camera gating).

**Napomena za Pro Keeper "+ na zahtjev":** v1 se enforce-a tvrdi limit 10. "Više na zahtjev" rješava admin ručnim podizanjem per-user override polja `api_keys_quota_override` (vidi Phase 1).

**Plan se mijenja samo:**
- automatski na default `free` kod registracije korisnika,
- automatski na `hobby` na 12 mjeseci kod claim-a pairing code-a iz kutije (vidi `PricingSection`: "Pairing code in the box activates 12 months of Keeper automatically") — **ali implementacija tog auto-upgradea je izvan opsega ovog epika** (zahtijeva pairing-code-to-plan binding); v1 admin to radi ručno,
- ručno od strane admina kroz `PATCH /admin/users/:id/plan`.

Plaćanje, gateway, naplata i self-service auto-upgrade su izvan opsega.

---

## Architecture decisions

1. **`device_api_keys` postaje user-aware.** Dodaje se `owner_user_id` (ObjectId, ref users) i `created_by` ('user' | 'admin' | 'system'). Postojeći zapisi (admin-seeded ili migration) mogu imati `owner_user_id: null` i tretiraju se kao "unassigned/system" — koristi ih samo admin.

2. **Plan se sprema na `users` kao plain string** (`plan: 'free' | 'hobby' | 'pro'`) plus `plan_updated_at`, `plan_expires_at` (nullable; za 12-mjesečni Keeper grace), `api_keys_quota_override` (nullable number; admin override za Pro "više na zahtjev"). Bez zasebne `subscriptions` kolekcije za v1.

3. **Plan katalog je code-side konstanta** u `api/src/services/plan-catalog.js` — ne MongoDB, da se izbjegne early over-engineering. Migracija na DB kolekciju je trivijalna kasnije.

4. **Generiranje ključa**: 64-hex (kao postojeći admin device flow), prikaz **samo jednom** na frontendu odmah nakon kreiranja. U DB se sprema sam `api_key` (plain) **i** `api_key_hash` (sha256) — search po hashu, prikaz po sufiksu (`api_key_suffix`, zadnjih 6 znakova, denormalizirano za UI). Plain ostaje za usporedbu na MQTT auth (legacy kompatibilnost), ali u sljedećem epicu treba migrirati MQTT auth na hash lookup.

5. **Opoziv** je idempotentan i ne briše zapis: `status: 'revoked'`, `revoked_at`, `revoked_by`. Svi povezani `devices` zapisi ostaju netaknuti, ali daljnji MQTT auth ne prolazi (već implementirano u registry lookupu — `status: 'active'` filter).

6. **Brisanje** se NE nudi u v1 (audit-friendly).

7. **Audit log** kao dodatna kolekcija `api_key_audit_log` (insert-only): `api_key_id`, `actor_user_id`, `action` ('created' | 'revoked' | 'auto_bound'), `at`, `metadata`.

---

## Phases

### Phase 0 — Plan freeze (već gotovo)

Kvote i nazivi su **već usklađeni s public pricingom** ([web/app/smartcloud/content.js](web/app/smartcloud/content.js)). Nema potrebe za ponovnim definiranjem; ovaj epic samo implementira backend/UI prema postojećim public obećanjima.

Jedina aktivnost: ažurirati `prd-phasmida-exotics-v1.md` (Free/Keeper/Pro tier tablica) tako da kvote API ključeva budu eksplicitno navedene (1 / 3 / 10) i usklađene s pricing sekcijom.

---

### Phase 1 — Backend: data model + plan catalog

**Duration:** ~1 dan  
**Risk:** Nizak

#### Tasks

- **1.1 — `users` plan field**  
  Dodati polja na `users` kolekciju: `plan: 'free'|'hobby'|'pro'` (default `'free'`), `plan_updated_at: Date`, `plan_expires_at: Date|null`, `api_keys_quota_override: number|null`.  
  Backfill svih postojećih korisnika na `plan: 'free'` u `mongodb.js` ensureCollections backfillu.  
  Ažurirati `auth-service.js` da kod registracije postavi `plan: 'free'`.

- **1.2 — `device_api_keys` schema proširenje**  
  Dodati polja: `owner_user_id` (ObjectId, nullable), `created_by` ('user'|'admin'|'system'), `api_key_hash` (sha256, indexed), `api_key_suffix` (string, 6 char), `revoked_at`, `revoked_by`.  
  Indexi: ne-unique na `owner_user_id`, ne-unique na `api_key_hash` (može poslužiti i kao buduća zamjena za unique na `api_key`).

- **1.3 — Plan catalog**  
  Novi modul `api/src/services/plan-catalog.js` koji exportira PLAN_CATALOG mapu (vrijednosti iz pricing tablice gore: free=1, hobby=3, pro=10) i helpere `getPlan(planId)`, `getMaxApiKeys(user)` (uzima u obzir `api_keys_quota_override`), `getMaxDevices(planId)`. Frozen object, validiran na boot.

- **1.4 — `audit_log` kolekcija**  
  `api_key_audit_log` s indexima `api_key_id` i `actor_user_id`.

#### Acceptance

- `users.plan` postoji za sve nove i postojeće korisnike (backfill verificiran).
- Plan catalog vraća kvote po planu, throws na invalid plan.

---

### Phase 2 — Backend: korisnički API key endpointi

**Duration:** ~1.5 dana

#### Routes (sve pod `verifyUserJwt`)

- **`GET /me/api-keys`**  
  Vraća listu vlastitih ključeva korisnika: `[{ id, label, status, api_key_suffix, created_at, bound_device_id, bound_mac_address, last_bound_at, revoked_at }]`. NIKAD ne vraća plain `api_key`.

- **`POST /me/api-keys`**  
  Body: `{ label: string, device_type?: string }`.  
  Ako bi prelazak premašio efektivni limit (`api_keys_quota_override` ako postoji, inače `plan.max_active_api_keys`) aktivnih (status `active`) → `403 PLAN_QUOTA_EXCEEDED { current, limit, plan }`.  
  Generira 64-hex ključ, sprema sa `status: 'active'`, `created_by: 'user'`, `owner_user_id`, `api_key_hash`, `api_key_suffix`.  
  Vraća: **jednom** plain `api_key` + ostala polja. Audit log entry `created`.

- **`POST /me/api-keys/:id/revoke`**  
  Owner-only (404 ako nije njegov, ne 403, da se izbjegne enumeracija). Idempotentno.  
  Postavlja `status: 'revoked'`, `revoked_at`, `revoked_by: <userId>`. Audit log entry `revoked`.

#### Acceptance

- Free korisnik može imati maksimalno 1 aktivan ključ — drugi POST vraća `PLAN_QUOTA_EXCEEDED`.
- Hobby do 3, Pro do 10 (uskladiti s pricing tablicom).
- `api_keys_quota_override` na useru (admin postavi) nadjačava plan limit.
- Opoziv ne dira `devices` zapise; sljedeći MQTT auth s tim ključem vraća 403 (postojeća logika).
- Plain `api_key` se vraća samo na response POST-a; nikad u GET-u.
- Tests: integration test po endpointu + kvota edge case + audit log entry verification.

---

### Phase 3 — Backend: admin registry endpointi

**Duration:** ~1 dan

#### Routes (sve pod `verifyUserJwt + requireRole('admin')`)

- **`GET /admin/api-keys`**  
  Query: `q` (suffix/label search), `status`, `owner_user_id`, `created_by`, `limit`, `offset`.  
  Vraća listu sa join podatkom o vlasniku (`owner_email`).

- **`POST /admin/api-keys`**  
  Body: `{ owner_user_id?: string, label: string, device_type?: string, notes?: string }`.  
  Admin može izdati ključ za bilo kojeg korisnika (kvota se i dalje provjerava ako je `owner_user_id` zadan; admin može override-ati flagom `bypass_quota: true`). Bez `owner_user_id` → "system/unassigned" ključ (npr. za factory bulk).  
  Vraća jednom plain `api_key`. Audit log `created` s `actor_user_id`.

- **`POST /admin/api-keys/:id/revoke`**  
  Idempotentno, audit log.

- **`PATCH /admin/users/:id/plan`**  
  Body: `{ plan: 'free'|'hobby'|'pro', plan_expires_at?: ISO8601|null, api_keys_quota_override?: number|null }`.  
  Postavlja plan na korisniku, opcionalno s expires-at (npr. 12-mjesečni Keeper iz pairing-code kutije) i quota override (npr. Pro korisnik traži više od 10 ključeva). Audit log entry (može u poseban `user_audit_log` ili reuse postojeći mehanizam).

- **`GET /admin/users/:id/api-keys`**  
  Lista svih ključeva za određenog korisnika (admin pregled).

#### Acceptance

- Admin vidi sve ključeve, može filtrirati po statusu/vlasniku.
- Admin može izdati ključ na svoje ili tuđe ime; bypass kvote eksplicitan.
- Promjena plana s downgrade-om (npr. Hobby → Free, ili istek `plan_expires_at`) **NE opoziva ključeve automatski**, ali blokira izdavanje novih dok `active count > new max` (vraća `PLAN_QUOTA_EXCEEDED`). Korisnik treba sam opozvati višak.

---

### Phase 4 — Frontend: korisnička "API Keys" stranica

**Duration:** ~1.5 dana  
**Lokacija:** `/account/api-keys` (ili `/dashboard/api-keys` — uskladiti s postojećom navigacijom)

#### UI

- **Header:** trenutni plan, broj korištenih / max aktivnih (npr. "Free • 1/1 ključeva u uporabi"). CTA "Upgrade plan" → vodi na `/pricing` (placeholder za buduće).
- **Lista ključeva:** label, suffix (npr. `••••••a3f2`), status badge, datum kreacije, povezani uređaj (ako ima), "Revoke" gumb.
- **"Generate new key" gumb:** disabled kad je kvota dosegnuta, s tooltipom (link na upgrade).
- **Modal nakon generiranja:** prikazuje plain `api_key` JEDNOM, copy-to-clipboard, jasno upozorenje "neće biti ponovo prikazan".
- **Revoke confirm dialog:** ireverzibilno, opisuje da postojeći uređaj prestaje raditi.

#### Acceptance

- E2E test: Free user može kreirati 1 ključ, drugi gumb je disabled.
- Plain ključ se prikazuje samo jednom; reload ne vraća ga.
- Revoke flow zahtijeva potvrdu i rezultira `revoked` statusom u listi.

---

### Phase 5 — Frontend: admin "API Keys" pregled + plan switcher

**Duration:** ~1 dan

#### UI

- Nova ruta `/admin/api-keys` — tablica svih ključeva s filterima (status, owner email, created_by, label/suffix search). Inline revoke akcija.
- Postojeća `/admin/users/:id` stranica dobiva: dropdown za plan + sub-listu ključeva tog korisnika + "Issue key for user" akciju.

#### Acceptance

- Admin može mijenjati plan korisnika i odmah vidjeti efekt na kvotu.
- Admin može opozvati bilo koji ključ.
- Admin može izdati ključ za korisnika (s ili bez bypass kvote).

---

### Phase 6 — Migration & dokumentacija

**Duration:** ~0.5 dana

- Backfill skripta `api/scripts/backfill-user-plan.js` (jednokratno, ako prod već ima korisnike) — postavlja `plan: 'free'` svima bez plana.
- Update `api/README.md` sekcija s novim endpointima.
- Update `api/docs/MQTT-PROTOCOL-v1.md` da spomene auto-registraciju i izvor API ključeva (registry).
- Update `_bmad-output/planning-artifacts/onboarding-model-gap-analysis-api-key-only.md` statusom "implemented".

---

## Out of scope (v1)

- Plaćanje, payment gateway, naplata, automatski upgrade.
- Self-service plan upgrade UI (CTA samo vodi na info stranicu).
- Per-plan enforcement za history retention, camera, email alerts (ostaje u zasebnim epicima).
- Rotacija ključeva (rotate = revoke + create novi, ručno).
- Bulk import ključeva (factory provisioning).
- Migracija MQTT auth na hash-lookup (sljedeći sprint, ovaj epic samo dodaje hash polje).

---

## Risks

| Rizik | Vjerojatnost | Utjecaj | Mitigacija |
|---|---|---|---|
| Korisnik downgrada plan i izgubi ključeve | Srednja | Visok | Ne brisati, samo blokirati nove; UI jasno označava "over quota" |
| Kvota check race (paralelni POST) | Niska | Srednji | Mongo transakcija ili optimistic check + post-insert recount; v1 prihvatljivo bez transakcije |
| Plain api_key u response logu | Srednja | Visok | Eksplicitno isključiti payload iz request loggera za POST endpoint |
| Postojeći registry zapisi (system-seeded) bez `owner_user_id` | Niska | Nizak | Tretirati kao "unassigned"; admin-only vidljivi |
| Plan ID drift između backenda i pricing UI-a | Srednja | Srednji | Plan katalog konstanta linkana iz testa na `web/app/smartcloud/content.js` vrijednosti; CI snapshot test |

---

## Success metrics

- 100% korisnika imaju definiran `plan` u DB.
- 0 plain `api_key` vrijednosti u response GET endpointima.
- Admin može u < 30 s pronaći ključ po sufiksu i opozvati ga.
- Free → Hobby upgrade flow je u potpunosti UI-driven (od strane admina) bez backend code-changea.

---

## Dependencies

- Postojeći `device_api_keys` collection iz onboarding-api-key-only sprinta (✅ već gotovo).
- Postojeći RBAC plugin (`requireRole`) (✅ postoji).
- Postojeći admin user CRUD (✅ postoji, samo se proširuje za plan field).
