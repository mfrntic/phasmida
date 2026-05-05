---
title: "Care Log — Backend API + Frontend Wiring"
type: "feature"
created: "2026-05-05"
status: "in-review"
baseline_commit: "7fc7bab90d8922402631498567892676ed4edb5c"
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `CareLogPanel` prikazuje tri hardkodirana mock unosa i onemogućen gumb "Add care entry". Nema backend kolekcije niti API-ja za care log.

**Approach:** Dodati `care_log` MongoDB kolekciju + Fastify API rute pod `/biosystem/:id/care-log`, pa spojiti `CareLogPanel` s pravim podacima i implementirati modal za dodavanje unosa.

## Boundaries & Constraints

**Always:**
- Svi API endpointi zahtijevaju `verifyUserJwt`; biosystem mora pripadati autentificiranom korisniku
- Nepostojeći ili tuđi resursi vraćaju `404` (ne `403`) — sprječava existence leakage
- Tagovi su fiksni enum: `feed`, `clean`, `vet`, `note` — bez `mist`
- Frontend koristi `useAuthenticatedFetch` + `getCoreApiBaseUrl()` (isti pattern kao ostatak portala)
- Nova CSS klasa samo ako nijedno postojeće pravilo u `portal.module.css` ne odgovara

**Ask First:**
- Ako `occurred_at` u requesta nije valjan ISO string — da li odbiti (400) ili ignorirati i koristiti `now`?

**Never:**
- Stranica s punim history-jem care loga (roadmap, idući story)
- Edit postojećih unosa
- Care log na biosystem detail stranici (`biosystems/[id]/page.js`)
- TypeScript, novi CSS modul za modal

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| POST — happy path | valid tag, optional note, valid biosystemId | 201 `{ id, tag, note, occurred_at }` | — |
| POST — invalid tag | `tag: "mist"` | 400 `INVALID_TAG` | reject |
| POST — note too long | note > 500 chars | 400 `NOTE_TOO_LONG` | reject |
| POST — unowned biosystem | biosystemId belongs to other user | 404 `NOT_FOUND` | no ownership leak |
| GET — cursor pagination | `before=<iso>` | entries with `occurred_at < before`, newest first | — |
| GET — empty | no entries for biosystem | `{ entries: [] }` | — |
| DELETE — own entry | valid entryId + owner match | 204 no body | — |
| DELETE — foreign entry | entryId owned by other user | 404 `NOT_FOUND` | — |

</frozen-after-approval>

## Code Map

- `api/src/plugins/mongodb.js` — `ensureCollections`: dodati `care_log` kolekciju + 2 indexa
- `api/src/routes/biosystem/index.js` — registrirati `care-log` sub-plugin pri dnu `biosystemRoutes`
- `api/src/routes/biosystem/care-log.js` — NOVO: Fastify plugin s GET / POST / DELETE rutama
- `api/tests/care-log.integration.test.js` — NOVO: 10 integration testova
- `web/app/portal/components/CareLogPanel.js` — zamijeniti mock s fetch + state + modal trigger
- `web/app/portal/components/AddCareEntryModal.js` — NOVO: tag selector + note + datetime + submit
- `web/app/portal/page.js` — proslijediti `biosystemId={activeBiosystem?.id ?? null}` u `<CareLogPanel>`

## Tasks & Acceptance

**Execution:**
- [x] `api/src/plugins/mongodb.js` — dodati `care_log` collection + indexe `{ biosystem_id, occurred_at }` i `{ owner_id }` unutar `ensureCollections`
- [x] `api/src/routes/biosystem/care-log.js` — kreirati Fastify plugin; `GET /` (list, cursor), `POST /` (create, validacija taga i note duljine), `DELETE /:entryId` (hard delete); ownership guard za svaki poziv
- [x] `api/src/routes/biosystem/index.js` — dodati `fastify.register(require('./care-log'), { prefix: '/:id/care-log' })` pri dnu `biosystemRoutes` funkcije
- [x] `api/tests/care-log.integration.test.js` — 10 testova; koristiti isti setup pattern kao `biosystem.integration.test.js`
- [x] `web/app/portal/components/AddCareEntryModal.js` — kreirati modal: 4 tag gumba, textarea (max 500), datetime-local input, POST na submit, zatvori na cancel/success
- [x] `web/app/portal/components/CareLogPanel.js` — prihvatiti `biosystemId` prop; `useEffect` fetch limit=5; renderirati entries s tag labelom + relativnim vremenom; empty state; loading state (opacity); "Add care entry" otvara `AddCareEntryModal`; na POST success prepend u listu
- [x] `web/app/portal/page.js` — promijeniti `<CareLogPanel />` u `<CareLogPanel biosystemId={activeBiosystem?.id ?? null} />`

**Acceptance Criteria:**
- Given startup, when app boots, then `care_log` collection and indexes exist
- Given valid auth + owned biosystem, when POST with valid tag, then 201 with entry id
- Given invalid tag value, when POST, then 400 INVALID_TAG
- Given note > 500 chars, when POST, then 400 NOTE_TOO_LONG
- Given unowned biosystemId, when any endpoint called, then 404 (not 403)
- Given entries exist, when GET with `before` cursor, then only older entries returned, newest first
- Given own entry, when DELETE, then 204 and entry removed from DB
- Given foreign entry, when DELETE, then 404
- Given CareLogPanel with biosystemId, when mounted, then real entries rendered (max 5)
- Given no entries, when CareLogPanel mounted, then empty state shown, add button still active
- Given "Add care entry" clicked, when form submitted successfully, then new entry prepended without page reload

## Spec Change Log

## Design Notes

**Ownership guard pattern (care-log.js):** Kopirati `parseBiosystemId` helper iz `biosystem/index.js` — `ObjectId.isValid` provjera, pa `findOne({ _id, owner_id })`, vraća `null` i šalje 404 ako ne pronađe. Ne koristiti `try/catch` oko `new ObjectId` ako je `isValid` već prošao.

**Sub-plugin registracija:** `fastify.register(require('./care-log'), { prefix: '/:id/care-log' })` unutar `biosystemRoutes` funkcije (ne `module.exports`). Parametar `:id` je dostupan u sub-pluginu kao `request.params.id`.

**Modal bez novog CSS modula:** Koristiti `styles` iz `../portal.module.css` (isti import kao u `CareLogPanel.js`). Za overlay koristiti `position: fixed; inset: 0` inline styling ili tražiti postojeće modal klase u CSS-u.

**Tag ikone:** `FiDroplet` (feed), `FiTrash2` (clean), `FiHeart` (vet), `FiFileText` (note) — sve iz `react-icons/fi`.

## Verification

**Commands:**
- `cd api ; node --test tests/care-log.integration.test.js` — expected: 10 pass, 0 fail
- `cd web ; npm run lint` — expected: no errors
