---
title: 'Frontend v1.4 Admin Scenes UI (Create + Manage Predefined Scenes)'
type: 'story'
created: '2026-05-08'
status: 'in-progress'
baseline_commit: 'b47e0449224e2abc6ef95a2f8d7272ac788ef6af'
language: 'hr'
context:
  - '{project-root}/web/app/portal/admin'
  - '{project-root}/web/app/portal/devices/[id]/page.js'
  - '{project-root}/api/src/routes/scenes/index.js'
  - '{project-root}/api/src/routes/devices/index.js'
  - '{project-root}/api/src/services/scenes/worker.js'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-backend-v1-12-scene-engine-compiler-worker.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

Cilj ove story je omogućiti **admin-only** ekran za scene kako bi tim mogao testirati end-to-end RGB scene funkcionalnost bez dodatnih RBAC izmjena i bez izlaganja scene authoringa krajnjim korisnicima.

Korisnici (non-admin) u ovoj fazi **ne uređuju scene** i ne vide scene management ekran. Oni samo biraju predefinirane scene kroz device assignment tok.

## Product odluka za ovu fazu

1. Scene authoring je samo za admin korisnike.
2. YAML editing postoji samo na admin ekranu.
3. User portal ne dobiva scene editor.
4. Cilj je validirati compile + activate + assign + worker execution workflow.

## Scope

### In scope

- Novi admin ekran:
  - `/portal/admin/scenes` (lista + create)
  - `/portal/admin/scenes/[id]` (manage pojedine scene)
- Create scene forma (name, description, timezone, scope)
- YAML version upload za scenu
- Compile status prikaz (`ok` / `failed` + compileErrors)
- Manual compile za odabrani datum
- Activate version
- Preview compiled plana (`resolvedEvents`, `segments`)
- Quick assign scene na odabrani device (poziv postojećeg endpointa)
- UI role-guard: samo `auth.user.role === 'admin'`

### Out of scope

- API permission promjene
- User-facing scene editor
- Solar/mixed mode editor UX
- Bulk assignment scena na više uređaja
- Scene analytics dashboard

## Backend API mapping (bez promjena dozvola)

Admin ekran koristi postojeće endpoint-e:

1. `POST /scenes`
   - create scene
2. `POST /scenes/:id/versions`
   - upload YAML + compile za današnji datum
3. `POST /scenes/:id/activate-version/:version`
   - aktivacija verzije
4. `POST /scenes/:id/compile?date=YYYY-MM-DD&version=N`
   - ručni compile/preview
5. `GET /scenes/:id/compiled?date=YYYY-MM-DD&version=N`
   - prikaz compiled plana
6. `POST /devices/:id/scene-assignment`
   - assignment predefinirane scene uređaju

Napomena:
- Trenutno ne postoji dedicated `GET /scenes` list endpoint. Zato je za ovu story predviđen pragmatičan admin flow:
  - nakon create, scena se dodaje u lokalni state liste,
  - scena se može otvoriti i preko ručnog Scene ID inputa,
  - reload-safe global listing nije uvjet za ovu fazu validacije.

## UX i ekran struktura

## 1) `/portal/admin/scenes` — Scene Control Center

Sekcije:

1. Header
- naslov: "Scene Control"
- badge: "Admin only"
- kratki opis da scene utječu na uređaje kroz worker loop

2. Create scene card
- polja: `name`, `description`, `timezone`, `scope`
- CTA: `Create Scene`
- rezultat: prikaz novokreirane scene i sceneId

3. Scene quick access
- input `sceneId`
- CTA `Open Scene`
- koristi se za otvaranje postojećih scena bez list endpointa

4. Session list (lokalna)
- prikazuje scene kreirane u tekućoj admin sesiji
- akcija `Manage`

## 2) `/portal/admin/scenes/[id]` — Scene Manage

Sekcije:

1. Scene identity bar
- `sceneId`, timezone, activeVersion (ako poznato), status poruke

2. YAML Version Editor
- `textarea` za YAML source
- CTA `Save as New Version`
- nakon save: prikaz `version`, `compileStatus`, `compileErrors`

3. Compile & Preview
- input datuma (`YYYY-MM-DD`)
- optional version input
- CTA `Compile for Date`
- CTA `Load Compiled Plan`
- JSON viewer za `compiledPlan`

4. Activate
- input `version`
- CTA `Activate Version`
- success feedback s aktivnom verzijom

5. Device assignment test panel
- input `deviceId`
- policy select: `follow_active` / `pinned`
- optional `sceneVersion` (za pinned)
- CTA `Assign to Device`

## Guardrails i validacija na UI razini

- Admin-only route guard:
  - ako user nije admin -> poruka "This section is available only for admin users."
- YAML empty blockira submit
- Date format basic check prije compile poziva
- `sceneVersion` obavezan ako je policy `pinned`
- Standardized error prikaz kroz postojeći `extractErrorMessage` pattern

## Tehnički plan implementacije (frontend)

## Datoteke

- New: `web/app/portal/admin/scenes/page.js`
- New: `web/app/portal/admin/scenes/[id]/page.js`
- New: `web/app/portal/admin/scenes/_components/SceneCreateForm.js`
- New: `web/app/portal/admin/scenes/_components/SceneYamlEditor.js`
- New: `web/app/portal/admin/scenes/_components/SceneCompilePanel.js`
- New: `web/app/portal/admin/scenes/_components/SceneAssignPanel.js`
- Update: `web/app/portal/SidebarNavigation` (ili odgovarajuća nav komponenta) — dodati "Admin Scenes"
- Update: `web/app/portal/portal.module.css` — stilovi za scene admin layout

## Integracijski detalji

- koristiti postojeći `useAuth`, `useAuthenticatedFetch`, `getCoreApiBaseUrl`
- svi pozivi idu na Core API
- response payloade čuvati u lokalnom stateu; nema potrebe za global store
- za compiled plan koristiti expandable JSON prikaz

## Acceptance criteria

1. Given admin user na `/portal/admin/scenes`, when kreira scenu, then scena se uspješno kreira kroz `POST /scenes` i vidi `sceneId`.
2. Given admin user na `/portal/admin/scenes/[id]`, when uploada valid YAML, then `POST /scenes/:id/versions` vraća `compileStatus: ok`.
3. Given admin user na manage ekranu, when ručno kompajlira datum, then `POST /scenes/:id/compile` vrati compiled plan ili jasnu compile grešku.
4. Given admin user, when aktivira verziju, then `POST /scenes/:id/activate-version/:version` postavlja aktivnu verziju.
5. Given admin user, when assigna scenu na uređaj, then `POST /devices/:id/scene-assignment` vraća uspjeh.
6. Given non-admin user pokuša otvoriti admin scenes rute, then vidi deny poruku i nema scene management funkcionalnosti.

## Test plan (manual)

1. Login kao admin.
2. Otvori `/portal/admin/scenes`.
3. Kreiraj scenu `Simple Day Zagreb`.
4. Otvori manage ekran preko sceneId.
5. Zalijepi fixed-mode YAML i pošalji novu verziju.
6. Potvrdi `compileStatus=ok`.
7. Aktiviraj verziju 1.
8. Assignaj scenu na test device (`follow_active`).
9. Provjeri `/health` da je worker aktivan.
10. Potvrdi da non-admin account ne vidi admin scenes ekran.

## Risks i mitigacije

1. Nema `GET /scenes` listing endpoint
- Mitigacija: session lista + manual Scene ID input za MVP testiranje.

2. YAML je osjetljiv na format
- Mitigacija: sample template gumb (prefill valid fixed YAML).

3. Pogrešan `deviceId` kod assignment testa
- Mitigacija: validacija ObjectId formata i jasna API error poruka.

## Definition of done

1. Admin može odraditi create -> upload version -> compile -> activate -> assign kompletan tok iz portala.
2. Non-admin ne može pristupiti scene management UI-u.
3. Nema API permission izmjena u ovoj story.

</frozen-after-approval>
