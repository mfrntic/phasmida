---
title: "Story — Biosystem Lineage & Hierarchy (Parent → Derived Cultures)"
version: "0.1 (draft)"
date: 2026-06-05
status: draft
owner: Product + Backend + Frontend
team: "Full-stack"
relates-to:
  - "api/src/routes/biosystem/index.js"
  - "api/src/schemas/biosystem.js"
  - "api/src/plugins/mongodb.js"
  - "web/app/portal/biosystems/page.js"
  - "web/app/portal/biosystems/[id]/page.js"
  - "web/app/portal/biosystems/new/page.js"
  - "web/app/portal/biosystems/BiosystemTile.js"
---

# Story — Biosystem Lineage & Hierarchy

> A "culture" in Phasmida is a **biosystem**. This story keeps that vocabulary:
> we never say "culture" in code or UI — we say **biosystem**, and we describe
> relationships between biosystems as **lineage** (parent → derived).

## 1. Why this story exists

Today every biosystem is a flat, standalone record owned by a user. There is no
way to express that one biosystem was **split / propagated** out of another.

Real keepers constantly do this. Example from the field:

- `Springtails on Coal` — the **origin** biosystem.
- `Springtails — Jar A` and `Springtails — Jar B` — two new biosystems
  **derived from** `Springtails on Coal`.

The keeper thinks of the origin as the parent and the two jars as its
**descendants**. The product currently cannot represent that mental model, so
provenance, propagation history, and "where did this culture come from" are
lost.

This story introduces a **self-referential hierarchy** on biosystems and — more
importantly — a **hierarchical UX experience** for creating, viewing, and
managing lineage. The data model is the easy part; the value is in the
interaction and visualization.

---

## 2. Story Goal

Allow a biosystem to be linked to a **parent biosystem**, forming a lineage
tree (forest, since a user has many independent roots). Surface that lineage in
the portal so a keeper can:

- derive (split) a new biosystem from an existing one in a couple of clicks,
- optionally inherit species / targets / type from the parent at creation,
- see ancestry (breadcrumb to the root) and descendants (the derived tree),
- navigate and manage the whole family from one place.

---

## 3. User Story

As a biosystem keeper,
I want to mark a biosystem as **derived from** another biosystem,
so that I can track lineage, provenance, and propagation as a visual tree
instead of an unrelated flat list.

---

## 4. Scope

### In scope
- Self-referential `parent_id` edge on `bioactive_systems` (same owner only).
- Cycle prevention and ownership validation on create / move.
- Defined delete behavior (re-parent vs. block — see open decisions).
- API: accept and return `parent_id`, expose `child_count`, and a lineage/tree read endpoint.
- Frontend: lineage section on detail page, "Derive biosystem" flow, hierarchical/grouped list view, lineage badges on tiles.
- Backfill existing records with `parent_id: null`.

### Out of scope (for v1)
- **Live** inherited targets (changing parent targets auto-updates children). v1 uses **copy-on-derive** only.
- Cross-owner lineage / shared lineage.
- Moving devices automatically between parent and child.
- Lineage analytics (generation counts, age-of-line, etc.).
- Merging two lineages.

---

## 5. Current State Summary

Relevant existing behavior (verified in code):

- Collection: `bioactive_systems`, one document per biosystem, keyed by `owner_id`.
  - Fields today: `label`, `species`, `targets[]`, `biosystem_type`, `description`,
    `hero_image_url`, `order_index`, `created_at`, `updated_at`.
  - No relationship field exists between biosystems.
- API: `api/src/routes/biosystem/index.js`
  - `POST /biosystem` create, `GET /biosystem` list, `GET /biosystem/:id` detail,
    `PATCH /biosystem/:id` update, `DELETE /biosystem/:id` (cascade-unassigns
    devices, sets `device.biosystem_id = null`).
  - `order_index` is **flat per owner**: `getNextOrderIndex(owner_id)` finds the
    max across all of the owner's biosystems; `POST /biosystem/reorder` rewrites
    indices for the whole flat list.
- Schema: `api/src/schemas/biosystem.js` defines `biosystemFields` and three
  views (`biosystemListItem`, `biosystemDetail`, `biosystemMutationResponse`).
  All views are explicit allow-lists, so any new field must be added here or it
  will be stripped from responses.
- Indexes: `api/src/plugins/mongodb.js` creates indexes on `devices` and
  `care_log` by `biosystem_id`, but has no index dedicated to lineage.
- Frontend list: `web/app/portal/biosystems/page.js` loads the flat list,
  normalizes, sorts by `order_index`, supports drag-to-reorder (only when
  `filter === 'all'` and no search query), and live-updates over WebSocket.
- Frontend tile: `web/app/portal/biosystems/BiosystemTile.js` renders cover,
  type tag, device/probe badges, targets grid, description, footer.
- Frontend detail: `web/app/portal/biosystems/[id]/page.js` (+ co-located
  `BiosystemDetailsForm.js`, `BiosystemHeroBanner.js`, `AttachedDevicesSection.js`).
- Create: `web/app/portal/biosystems/new/page.js`.

---

## 6. Proposed Data Model

Add to each `bioactive_systems` document:

| Field | Type | Notes |
|---|---|---|
| `parent_id` | `ObjectId \| null` | Direct ancestor biosystem. `null` = root. Must belong to the same `owner_id`. |
| `derived_at` | `Date \| null` | When the split happened (defaults to `created_at` when derived). Optional. |
| `derivation_note` | `string \| null` | Free text, e.g. "split into new jar, ~30 individuals". Optional, max 500. |

Design decisions baked in:

- **Single edge (`parent_id`) is canonical.** The tree is computed from edges;
  we do not store a `children[]` array (avoids dual-write drift, mirrors how the
  codebase already avoids duplicated state — see `spec-backend-v1-13`).
- **Forest, not a single tree.** A user has many roots. A root is any biosystem
  with `parent_id == null`.
- **Optional denormalization (decide later):** `root_id` (the lineage root) and
  `depth` can be added for fast grouping and cheap "show whole lineage" queries.
  Start without them; add only if read patterns demand it.

### Integrity rules
1. `parent_id` must reference an existing biosystem owned by the same user.
2. A biosystem cannot be its own parent.
3. **No cycles**: the new parent must not be a descendant of the node being moved.
   Walk ancestors of the proposed parent; reject if the node id appears.
4. Optional soft **max depth** (e.g. 10) to keep the UI tree sane — decision below.

### Index
Add `bioactive_systems` index on `{ owner_id: 1, parent_id: 1 }` in
`api/src/plugins/mongodb.js` for fast children/forest queries.

---

## 7. Backend Changes

### 7.1 Schema (`api/src/schemas/biosystem.js`)
- Add to `biosystemFields`: `parent_id` (string, nullable), `derived_at`
  (date-time, nullable), `derivation_note` (string, nullable),
  `child_count` (integer, computed, min 0).
- Add `parent_id`, `child_count` to **all three views**; add `derived_at` /
  `derivation_note` to detail (and mutation response).

### 7.2 Create (`POST /biosystem`)
- Accept optional `parent_id`, `derivation_note`, `derived_at`.
- Validate parent ownership + existence + cycle (trivially: a brand-new doc
  can't create a cycle, only ownership/existence needed here).
- `order_index` becomes **scoped to siblings** under the same `parent_id`
  (see 7.6).

### 7.3 Update (`PATCH /biosystem/:id`)
- Accept `parent_id` (move within the forest), `derivation_note`, `derived_at`.
- Run full validation: ownership, self-reference, **cycle check** against
  descendants, optional depth check.
- Moving a node moves its whole subtree implicitly (edges unchanged for
  descendants).

### 7.4 Detail (`GET /biosystem/:id`)
- Return `parent_id`, `derived_at`, `derivation_note`, `child_count`.
- Optionally include a small `ancestors[]` breadcrumb (id + label, root→parent)
  and `children[]` (id + label + device_count) to power the detail UI in one
  request.

### 7.5 New: lineage / tree reads
Pick one (or both):
- `GET /biosystem/:id/lineage` → `{ ancestors[], node, descendants[] }`
  (descendants as a nested tree). Best for the detail page.
- `GET /biosystem/tree` → full forest for the current owner, each node with
  `children[]`. Best for the list page's hierarchical view.

Implementation note: build the tree in one query (`find({ owner_id })`) then
assemble in memory — the per-owner record count is small.

### 7.6 Reorder / ordering with hierarchy (**breaking-ish**)
Today `order_index` and `POST /biosystem/reorder` assume a single flat list.
With a tree, ordering must be **per sibling group** (within a `parent_id`):
- `getNextOrderIndex(owner_id)` → `getNextOrderIndex(owner_id, parent_id)`.
- `reorder` payload items should be scoped to one parent at a time, or carry the
  `parent_id` so the server can validate siblings.
- Migration: existing flat indices remain valid for roots (all currently have
  `parent_id == null`), so no destructive reindex is required at launch.

### 7.7 Delete (`DELETE /biosystem/:id`) — **decision required**
Current behavior unassigns devices, then deletes. With children we must choose:
- **(A) Re-parent children** to the deleted node's parent (grandparent), or to
  `null` if it was a root. Non-destructive, recommended default.
- **(B) Block delete** while children exist; force the user to move/delete them
  first. Safest, most explicit.
- **(C) Cascade delete** the subtree. Most dangerous; only behind an explicit
  "delete this biosystem and all derived biosystems" confirmation.

Recommendation: **(A)** as default, with the option to expose **(C)** later as
an explicit destructive action.

### 7.8 Migration / backfill
- One-time backfill: `updateMany({ parent_id: { $exists: false } }, { $set: { parent_id: null } })`.
- Add the new index.
- All views already null-default missing fields, so reads stay backward
  compatible.

---

## 8. Frontend UX — "the magic"

This is where the feature earns its keep. Proposed experience, in layers:

### 8.1 Deriving a biosystem (the core action)

There are **two entry points** into creating a derived biosystem; both end in
the same create flow and produce the same `parent_id` edge:

1. **Top-down — from the parent (primary, the natural flow).** Standing on a
   biosystem, the keeper creates a child from it directly:
   - A primary action **"Derive new biosystem"** (a.k.a. split / propagate) on
     the parent's **detail page**.
   - A quick **"Derive"** action on the parent's **tile / table row** (context
     menu or hover action) so it works straight from the list too.
   - In both cases `parent_id` is **implicit from context** — the keeper never
     has to pick the parent manually.
2. **Bottom-up — from the create form (secondary).** When creating a biosystem
   manually via `new/page.js`, an optional **"Parent biosystem"** picker lets
   the keeper attach it to an existing biosystem. The picker excludes invalid
   targets per the cycle rule (here: just self is N/A since it's new).

Shared create behavior for both entry points:
- Opens the create flow with `parent_id` pre-filled (top-down) or chosen
  (bottom-up) and a clear banner: *"Derived from {parent.label}"*.
- **Inheritance at creation (copy-on-derive)**: pre-fill `species`,
  `biosystem_type`, and `targets[]` from the parent, each individually
  toggleable ("inherit" checkboxes). Optionally inherit the hero image.
- Capture an optional `derivation_note` and `derived_at` date.

### 8.2 Detail page — Lineage section
- **Ancestry breadcrumb**: `Root › … › Parent › (this)` with clickable chips.
- **Descendants tree**: an indented/collapsible tree of derived biosystems,
  each row showing label, online dot, device count, last activity.
- **Parent control**: change/clear parent (move in tree) with a picker that
  excludes self + descendants (mirrors backend cycle rule).
- Empty states: "This is a root biosystem" / "No derived biosystems yet —
  Derive one".

### 8.3 List page — hierarchical view
- Add a **view mode**: existing `grid` / `table` plus a new **`lineage`**
  (tree) mode, toggled like the current grid/list switch.
- In lineage mode: roots at top level, derived biosystems nested with
  expand/collapse and a connecting indent/guide line.
- Drag-to-reorder becomes **drag within siblings**; dragging onto another
  biosystem can offer "make derived of…" (re-parent) — guarded by the cycle
  rule. (Phase this carefully; reorder + re-parent in one gesture is subtle.)

### 8.4 Tile / row badges (cheap wins, ship early)
- On `BiosystemTile.js`: a small **"Derived from {parent.label}"** chip, and a
  **"N derived"** badge when `child_count > 0` (reuse `deviceCountBadge`
  styling).
- In `BiosystemTable.js`: a lineage/parent column or an indent prefix.

### 8.5 Visualization candidate (stretch)
- A compact **lineage graph** (Mermaid-style or a simple SVG tree) on the
  detail page or a dedicated `/portal/biosystems/lineage` view, giving the
  keeper a "family tree" at a glance.

### 8.6 Real-time
- Reuse the existing `biosystem_updated` WebSocket signal so lineage changes
  (new derived biosystem, re-parent, delete) refresh the tree live, like the
  current list already does.

---

## 9. Open Decisions (resolve before build)

1. **Delete semantics**: re-parent (A), block (B), or optional cascade (C)?
   _Recommended: A default; C later behind explicit confirm._
2. **Targets inheritance**: copy-on-derive only (v1) vs. live linked targets
   (future)? _Recommended: copy-on-derive for v1._
3. **Max depth**: enforce a soft cap (e.g. 10) or unlimited? _Recommended: soft
   cap to protect the tree UI._
4. **Ordering model**: confirm per-sibling `order_index` and the reorder payload
   shape (scoped per parent).
5. **Denormalization**: add `root_id` / `depth` now, or only if reads get slow?
   _Recommended: defer._
6. **Vocabulary in UI**: "Derive" vs "Split" vs "Propagate" — pick one term and
   use it consistently.
7. **Lineage read endpoint**: per-node `:id/lineage`, full `/tree`, or both?

---

## 10. Acceptance Criteria (draft)

- [ ] A biosystem can be created with a `parent_id`; the API rejects a parent
      owned by another user or a non-existent parent.
- [ ] A biosystem's parent can be changed via PATCH; cycles and self-reference
      are rejected with a clear error.
- [ ] Detail response exposes `parent_id`, `child_count`, and ancestry +
      descendants needed by the UI.
- [ ] Deleting a biosystem follows the chosen delete semantics without orphaning
      children or losing device assignments unexpectedly.
- [ ] List page offers a hierarchical (lineage) view with expand/collapse.
- [ ] Detail page shows ancestry breadcrumb + descendants tree + "Derive new
      biosystem" action with optional inheritance.
- [ ] Tiles/rows show parent chip and "N derived" badge.
- [ ] Existing flat biosystems keep working (all treated as roots) with no
      manual migration by the user.
- [ ] Lineage changes propagate live over the existing WebSocket channel.

---

## 11. Suggested Implementation Phases

1. **Backend foundation**: schema fields, validation (ownership + cycle),
   create/patch/detail, index, backfill. Ship behind no UI yet.
2. **Read API**: `child_count`, ancestors/children in detail, lineage/tree
   endpoint.
3. **Frontend cheap wins**: parent chip + "N derived" badge on tiles/rows
   (read-only).
4. **Derive flow**: "Derive new biosystem" with copy-on-derive inheritance.
5. **Detail lineage section**: breadcrumb + descendants tree + change-parent.
6. **List hierarchical view**: tree mode + per-sibling reorder.
7. **Stretch**: lineage graph visualization; optional cascade delete.

---

## 12. Risks & Notes

- **Ordering regression**: moving from flat to per-sibling `order_index` is the
  most likely place to introduce subtle reorder bugs. Keep roots' existing
  indices intact and add sibling-scoping incrementally.
- **Schema allow-lists**: every new field must be added to the explicit views in
  `api/src/schemas/biosystem.js` or it silently disappears from responses.
- **Cycle checks** must run on every re-parent, including deep moves; cover with
  tests (self, direct child, deep descendant, cross-owner).
- **UX overreach**: combining reorder + re-parent in one drag gesture is
  powerful but error-prone; consider a dedicated "Move / change parent" control
  before unifying it with drag-reorder.
