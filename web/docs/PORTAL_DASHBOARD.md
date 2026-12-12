# Portal Dashboard — Design & Development Guide

> Status: **Mock-only prototype** (no backend wiring). Telemetry will move to MQTT in a separate project; this document describes the UX/IA of the dashboard and guides further iteration.

The portal dashboard at `/portal` is the **heart of Phasmida Smart Cloud**. It is a single, role-aware surface where a keeper sees the live state of their terraria and an admin sees the same view plus administrative sections. Everything is built around one principle: *one terrarium in focus at a time, with everything important about it visible without scrolling on a desktop screen.*

---

## 1. Goals & Non-goals

### Goals
- **Glanceability.** A keeper opens the portal and within 2 seconds knows whether anything is wrong.
- **Single focus.** The dashboard always centers one *active terrarium*; switching is a single click.
- **Live feel.** Charts, video, alerts and status all update visually; "live" is communicated through pulsing dots, badges, and recent timestamps.
- **Friendly, not enterprise.** Soft cards, rounded corners, generous spacing, expressive metrics. Not a NOC dashboard.
- **Design parity with the public site.** Same typography (`--font-display` Cinzel for titles, sans for body), same accent palette, same auth/menu patterns ([HeaderAuthControls](../app/components/HeaderAuthControls.js) ↔ [PortalUserMenu](../app/portal/components/PortalUserMenu.js)).

### Non-goals (for now)
- Multi-terrarium grid view (deliberately deferred — keepers focus one at a time).
- Configuration screens (thresholds, schedules, automations) — separate sub-pages.
- Real-time push (SSE/WebSocket) — wait for MQTT bridge.
- Mobile-first layout — desktop is primary; mobile gracefully reflows.

---

## 2. Information architecture

```
/portal                       Dashboard (this document)
/portal/devices               My devices (list)
/portal/devices/[id]          Device detail (deep telemetry, raw)
/portal/admin/users           Admin: all users (admins only)
/portal/admin/devices         Admin: all devices (admins only)
```

The sidebar groups navigation in two sections:
- **My Space** — Overview, My Devices
- **Administration** — Accounts (Users, API Keys), Hardware (Devices, Firmware, RGB Scenes), Content (Blog) (rendered only when `auth.user.role === 'admin'`)

The topbar is intentionally light: workspace context (email + role), `ThemeToggleIcon`, and `PortalUserMenu` (mirrors public header).

### Devices page (`/portal/devices`)

Designed as a **showcase of the keeper's terraria**, not an enterprise asset list. Assumption: a hobbyist will realistically have 1–10 terraria, never 100+.

- **Hero** with title, count + online summary, and a primary "Pair new device" CTA.
- **Toolbar** with search (name + species), status filter chips (All / Online / Offline), and a **view toggle (grid ⇄ table)**.
- **Default view: rich tile grid** (`auto-fill, minmax(360px, 1fr)`).
  - Each tile is a clickable card with:
    - Cover header — gradient background (forest green when online, slate when offline), species (italic), terrarium label (display font), live status pill in the corner.
    - Body — two side-by-side metric cells (temperature + humidity) with value, unit, target band visualization and red dot when out of range.
    - Footer — lighting mode, fogger state, "last seen Xm ago", "Open →" CTA.
- **Alternate view: dense table** with the same columns plus species and lighting; useful for power users with many devices.
- The view choice is local UI state today; eventually persist in user prefs.

### Device detail (`/portal/devices/[id]`)

Same vocabulary as the dashboard, scoped to one device:
- Back link → active-terrarium header (title, species, device type, last seen, status pill).
- 2-column layout: metrics column (temperature / humidity / lighting / fogger) + video stream card.
- Full-width telemetry chart with 6h / 24h / 7d range tabs and shaded target areas.
- No alerts/care log here — those belong to the global dashboard.

---

## 3. Dashboard layout

```
┌──────────────────────────────────────────────────────────────────┐
│ HERO  (eyebrow • title • subtitle)              KPI · KPI · KPI │
├──────────────────────────────────────────────────────────────────┤
│ [chip] [chip] [chip]   ← Terrarium switcher                     │
├──────────────────────────────────────────────────────────────────┤
│ Active terrarium title · species · last seen     status pill →  │
├─────────────────────┬───────────────────────────┬───────────────┤
│ Metrics column      │ Video stream              │ Alerts        │
│ • Temperature card  │ 16:9 frame                │ Care log      │
│ • Humidity card     │ LIVE badge / offline      │               │
│ • Lighting mini     │ Snapshot / Fullscreen     │               │
│ • Fogger mini       │                           │               │
├─────────────────────┴───────────────────────────┤               │
│ Telemetry chart (6h / 24h / 7d tabs)            │               │
│ Temperature + Humidity, target ranges shaded    │               │
└─────────────────────────────────────────────────┴───────────────┘
```

CSS grid template (desktop):

```css
grid-template-columns: minmax(280px, 1fr) minmax(360px, 1.2fr) minmax(300px, 1fr);
grid-template-areas:
  'metrics video side'
  'chart   chart side';
```

Breakpoints:
- `≤1280px` → 2 columns: metrics + video on top, chart full-width, side at bottom.
- `≤980px`  → single column stack.

---

## 4. Components

All dashboard components live in [web/app/portal/components/](../app/portal/components/).

| Component | Responsibility | Key props |
| --- | --- | --- |
| `TerrariumSwitcher` | Chip-style selector that switches the active terrarium | `terraria`, `activeId`, `onSelect` |
| `MetricCard` | Single metric (temp/humidity) with value, unit, target band visualization, in-range/out-of-range status | `kind`, `label`, `value`, `unit`, `target` |
| `VideoStreamCard` | 16:9 placeholder for live camera; LIVE pulse badge or offline state; snapshot/fullscreen actions | `terrarium` |
| `TelemetryChart` | Recharts line chart, dual Y-axis, optional shaded `ReferenceArea` for target ranges | `points`, `targets`, `height` |
| `AlertsPanel` | Severity-coloured list (critical/warning/info) with relative timestamps | `alerts` |
| `PortalUserMenu` | Topbar user dropdown (mirror of `HeaderAuthControls`) | — |
| `ThemeToggleIcon` | Sun/moon icon toggling `html.dark` | — |

### Composition rules
- **One terrarium at a time.** All metric/video/chart cards read from the *active terrarium*. The switcher is the only place where terrarium identity changes.
- **No cross-component data fetching.** Today everything is read from `mock-data.js`. When we wire backends, replace the mock import with a hook (`useTerraria`, `useTelemetry(deviceId, range)`); component APIs stay the same.
- **Cards are dumb.** Components do not know about routing, auth, or persistence. Side effects live in the page.

---

## 5. Visual language

- **Type.** Display: Cinzel (`--font-display`) for hero/active titles. Body: app sans.
- **Colors.** Reuse `--portal-*` tokens (defined in [globals.css](../app/globals.css)). Accent = forest green; humidity highlight = soft blue (`#66a6ff`); danger = `#d66a6a`; warning amber = `#c2882a`.
- **Cards.** 14px border-radius, 1px hairline borders, subtle gradient surfaces (`color-mix(... var(--portal-accent) ...)`).
- **States.**
  - Online: green dot with halo, "online" pill.
  - Offline: red dot with halo, "offline" pill, video shows offline state, ghost buttons disabled.
  - Out-of-range metric: red border-left + dot, status reads "Out of range".
- **Live signals.** Pulsing red dot on the LIVE badge (`@keyframes pulseLive`), relative time strings ("2m ago").

### Dark mode
Every dashboard surface uses `--portal-*` CSS variables — no hardcoded greys/whites in cards. Adding the dark theme is "set the variables under `html.dark`"; no component changes needed.

---

## 6. State & data model (mock contract)

[mock-data.js](../app/portal/mock-data.js) defines the shapes the real backend should eventually conform to.

```ts
type Terrarium = {
  id: string;
  label: string;          // "ChamberOne · Living Room"
  species: string;        // "Phyllium philippinicum"  (italicized in UI)
  device_type: string;    // hardware SKU
  status: 'online' | 'offline';
  last_seen_at: string;   // ISO
  targets: {
    temperature: { min: number; max: number; unit: '°C' };
    humidity:    { min: number; max: number; unit: '%'  };
  };
  current: { temperature: number; humidity: number };
  lighting: { mode: string; on: boolean; nextChangeIn: string };
  fogger:   { on: boolean; lastBurst: string };
  lastFed:  string;
  cameraStreamLabel: string; // "Live · 1080p" | "Stream offline"
};

type TelemetryPoint = { timestamp: string; temperature: number; humidity: number };

type Alert = {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  deviceId: string;
  title: string;
  detail: string;
  at: string; // ISO
};
```

Telemetry generator (`generateSeries`) produces a smooth sinusoidal day-cycle so charts read naturally during demos.

---

## 7. Roadmap

### Near term (still mock)
- [ ] **Configurable target ranges UI** — small editor in device settings; charts already shade ranges from `targets`.
- [ ] **Snapshot gallery** — mock thumbnails under the video stream.
- [ ] **Care log persistence** — promote the timeline to its own page; add tags (feed, mist, clean, vet).
- [ ] **Multi-metric chart toggle** — let the user toggle temp/humidity series independently.
- [ ] **Empty state for "no devices yet"** — onboarding card with a CTA to claim a device.

### Medium term (wire-up phase)
- [ ] Replace `mock-data.js` imports with hooks: `useTerraria()`, `useTelemetry(deviceId, range)`, `useAlerts()`.
- [ ] **MQTT bridge → SSE** for browser. Hooks subscribe; UI components do not change.
- [ ] **Live current values** update in place (smooth tween on metric value + bar dot).
- [ ] **Alert acknowledgement** (mark as read, snooze, mute by device).
- [ ] **WebRTC / HLS** for the video card. Today it is a placeholder.

### Longer term
- [ ] **Multi-terrarium grid** as an opt-in view (toggle next to the switcher).
- [ ] **Historical comparison** (overlay last week vs this week).
- [ ] **Anomaly hints** (e.g. "humidity drifts down every evening — check fogger schedule").
- [ ] **Mobile companion** — same components, vertical layout, push notifications via PWA.
- [ ] **Public share link** for a single terrarium (read-only "tank cam").

---

## 8. Implementation notes & conventions

- **Mock-only, no backend changes.** Telemetry endpoints intentionally do not exist; do not add them in this codebase.
- **`use client` boundary.** Every component using state, effects, or react-icons is a client component. `page.js` itself is a client component because of `useState`/`useMemo`.
- **Hydration.** The portal layout uses a `useSyncExternalStore` hydration gate to avoid SSR/CSR mismatch when reading auth from `sessionStorage`. Do not introduce `useEffect`-based mounted flags (blocks the `react-hooks/set-state-in-effect` lint rule).
- **Routing protection.** Authenticated routes are gated by [proxy.js](../proxy.js) (replaces deprecated `middleware.js` in Next.js 16) plus client-side redirect in `PortalLayout`.
- **Styling.** All dashboard styles live in [portal.module.css](../app/portal/portal.module.css). Do not import `app/page.module.css` from portal components — keep the visual language portable but the modules independent.
- **Icons.** `react-icons/fi` (Feather) is the default; `react-icons/md` is used sparingly (`MdOutlineWaterDrop`, `MdCloudOff`).
- **Accessibility.** Switcher chips use `role="tablist"` / `aria-selected`; alerts are `role="status"` where appropriate; the user menu has `aria-haspopup="menu"` and Escape/outside-click handlers.

---

## 9. File map

```
web/app/portal/
├── layout.js                       # shell, sidebar, topbar (PortalUserMenu + ThemeToggleIcon)
├── page.js                         # dashboard composition (this document)
├── portal.module.css               # all portal styling
├── mock-data.js                    # mock terraria, telemetry, alerts, admin lists
├── components/
│   ├── AlertsPanel.js
│   ├── MetricCard.js
│   ├── PortalUserMenu.js
│   ├── TelemetryChart.js
│   ├── TerrariumSwitcher.js
│   ├── ThemeToggleIcon.js
│   └── VideoStreamCard.js
├── devices/
│   ├── page.js                     # my devices list
│   └── [id]/page.js                # device detail (raw telemetry)
└── admin/
    ├── users/page.js               # admin: users
    └── devices/page.js             # admin: devices
```

---

## 10. Open questions

- **Where does video live physically?** RTSP from the device → relay (WebRTC/HLS) hosted where? This affects card actions ("Snapshot" needs a still endpoint; "Fullscreen" needs a player route).
- **Alert taxonomy.** Severity rules (when does "humidity below target for X minutes" become *warning* vs *critical*?). Likely belongs to the MQTT/rules engine.
- **Per-terrarium personalization.** Custom names, cover photos, species autocomplete linked to the public catalog?
- **Sharing & multi-user.** Can a household share a terrarium with read-only access? Implications for auth and the user menu.

These are tracked here so the next iteration of the dashboard can answer them deliberately rather than by accident.
