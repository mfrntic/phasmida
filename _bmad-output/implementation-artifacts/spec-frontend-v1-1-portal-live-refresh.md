---
title: 'Frontend v1.1 Portal Live Refresh via Polling'
type: 'story'
created: '2026-05-05'
status: 'done'
completed: '2026-05-08'
baseline_commit: 'b2174bbf332f911667c1a48abf83b24d5729ca1f'
language: 'en'
context:
  - '{project-root}/web/app/portal/page.js'
  - '{project-root}/web/app/portal/biosystems/page.js'
  - '{project-root}/web/app/portal/devices/page.js'
  - '{project-root}/web/app/portal/devices/[id]/page.js'
  - '{project-root}/web/app/portal/components/CareLogPanel.js'
  - '{project-root}/web/app/portal/components/AlertsPanel.js'
  - '{project-root}/web/app/portal/biosystems/utils.js'
  - '{project-root}/web/lib/use-core-api-availability.js'
  - '{project-root}/web/docs/PORTAL_DASHBOARD.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-backend-v1-7-telemetry-read.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-backend-v1-8-alert-system.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-backend-v1-9-care-log.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Portal data is currently loaded once on mount and then stays stale. Telemetry values, online/offline status, open alerts, and care log entries do not refresh unless the user reloads the page manually. This breaks the intended "live feel" described in `web/docs/PORTAL_DASHBOARD.md` and causes `relativeTime()` / status pills to drift away from reality.

**Approach:** Implement lightweight client-side polling with a shared portal polling hook and apply it to the existing portal data loaders. The frontend should re-fetch current dashboard data every 30 seconds without introducing page flicker, losing local UI state, or refetching expensive historical chart ranges unnecessarily.

This story deliberately chooses polling over SSE/WebSocket because it is the smallest safe step that fits the current architecture and existing API contracts.

## Scope and Non-Goals

**In scope:**
- Shared polling hook for client components in `web/lib`
- Homepage overview refresh every 30 seconds
- Biosystems page refresh every 30 seconds
- Devices page refresh every 30 seconds
- Device detail page refresh of latest telemetry and online status every 30 seconds
- Care log refresh for the active biosystem every 30 seconds
- Hidden-tab pause and visibility-triggered refresh
- Separate `initial loading` vs `background refreshing` behavior so the UI remains stable

**Out of scope:**
- WebSocket, SSE, MQTT bridge, or any push-based browser transport
- New backend aggregation endpoint in this story
- Polling full historical telemetry chart ranges every 30 seconds
- Refactoring all portal data-fetching into a new global state library
- Reworking alert/care-log information architecture
- Mobile-specific redesign

## Critical Implementation Warnings

### ⚠️ Do NOT Merge `isLoading` and `isRefreshing`

**Wrong:**
```js
const [loading, setLoading] = useState(false);
if (loading) return <Spinner />;
// ... later during polling:
setLoading(true); // ❌ This causes UI flicker!
```

**Right:**
```js
const [isLoading, setIsLoading] = useState(false);      // Initial only
const [isRefreshing, setIsRefreshing] = useState(false); // Background only
if (isLoading) return <Spinner />;                       // Only first load
// ... later during polling:
setIsRefreshing(true); // ✅ Does NOT re-render skeleton
```

### ⚠️ Per-Endpoint In-Flight Guards (Not Global)

If you use a single global flag like `const globalInFlight = useRef(false)`, slow endpoints will block others. Instead, **each consumer function must guard itself**:

```js
// ❌ WRONG: Single global lock
const inFlight = useRef(false);
const loadBiosystems = async () => { ... };
const loadDevices = async () => { ... };
// If loadBiosystems is slow, loadDevices is blocked!

// ✅ RIGHT: Each gets its own lock
const biosystemsInFlight = useRef(false);
const devicesInFlight = useRef(false);
const loadBiosystems = async () => {
  if (biosystemsInFlight.current) return;
  biosystemsInFlight.current = true;
  try { ... } finally { biosystemsInFlight.current = false; }
};
const loadDevices = async () => {
  if (devicesInFlight.current) return;
  devicesInFlight.current = true;
  try { ... } finally { devicesInFlight.current = false; }
};
```

### ⚠️ Avoid Clearing Good Data on Background Failure

**Wrong:**
```js
try {
  const data = await fetch(...);
  setData(data);
} catch {
  setData([]); // ❌ Clears previously rendered data
}
```

**Right:**
```js
try {
  const data = await fetch(...);
  setData(data);
  setError('');
} catch {
  setError('Refresh failed'); // ✅ Keeps old data visible
  // Do NOT setData([])
}
```

### ⚠️ Care Log Optimistic Add Pitfall

**Wrong:**
```js
const handleSuccess = (newEntry) => {
  setEntries((prev) => [newEntry, ...prev]); // ❌ Optimistic prepend
};
// Later, polling fetches and overwrites
```

**Right:**
```js
const handleSuccess = (newEntry) => {
  // Only prepend if server returned full object
  if (newEntry && newEntry.id) {
    setEntries((prev) => [newEntry, ...prev].slice(0, 5));
    // Do NOT trigger polling manually — next cycle handles it
  }
  setShowModal(false);
};
```

### ⚠️ Chart Range Must NOT Depend on Polling Interval

**Wrong:**
```js
usePortalPolling({
  run: async () => {
    await loadLatestTelemetry();
    await fetchAllTelemetryPages(...); // ❌ Re-fetches chart every 30s!
  },
});
```

**Right:**
```js
// Polling: latest only
usePortalPolling({
  run: async () => {
    await loadLatestTelemetry();
  },
});

// Chart: range-driven only
useEffect(() => {
  void fetchAllTelemetryPages(selectedRange);
}, [selectedRange]); // Only fetch when range changes
```

**Always:**
- Use the existing frontend fetch pattern: `useAuthenticatedFetch()` + `getCoreApiBaseUrl()`.
- Keep this story frontend-only. Reuse current core API routes exactly as they are.
- Reuse the existing polling style already present in `web/lib/use-core-api-availability.js`; do not introduce a new data dependency such as SWR or TanStack Query for this scope.
- Preserve current local UI state during background refresh:
  - active biosystem selection on `/portal`
  - current filter/search/view state on list screens
  - selected probe and selected range on `/portal/devices/[id]`
- Separate `isLoading` from background refresh state so cards/tables do not disappear every 30 seconds.
- Prevent overlapping requests. If one polling cycle is still in flight, skip starting another one.
- Pause polling while the document is hidden and trigger one refresh when the tab becomes visible again.
- Continue to use `queueMicrotask(() => { void load...(); })` or a compatible pattern that does not violate the project's `react-hooks/set-state-in-effect` lint rule.
- Keep historical chart fetching range-driven, not interval-driven.

**Ask First:**
- Should alerts and care-log polling use the same 30-second interval as telemetry, or should they be relaxed to 60 seconds to reduce backend load? Current assumption: keep all portal overview data at 30 seconds for UX consistency.
- Should the UI expose a visible "Refreshing…" affordance, or should background refresh stay silent unless an error occurs? Current assumption: silent refresh with optional small metadata line only if easy.

**Never:**
- Do not add WebSocket/SSE code in this story.
- Do not refetch `GET /devices/:id/telemetry?from=...` chart history every 30 seconds.
- Do not reset list pages to loading skeletons during background polling.
- Do not change authentication flow, token storage, or route protection.
- Do not add a new CSS module unless an existing portal style cannot cover the new state.

## I/O and Edge-Case Matrix

| Scenario | Input / State | Expected Behavior | Error Handling |
|---|---|---|---|
| Initial load | Authenticated user opens `/portal` | Existing initial fetch runs immediately and renders current snapshot | Existing page-level error handling remains |
| Poll tick while page visible | 30 seconds elapsed, previous run finished | Re-fetch current overview data and update cards/status/alerts in place | If request fails, keep last good data and surface non-blocking error state |
| Poll tick while previous fetch still running | Slow network / API | Skip the new tick; do not overlap requests | No duplicate fetches |
| Tab hidden | `document.hidden === true` | Suspend interval-driven refresh work | No user-visible change |
| Tab becomes visible again | User returns to portal tab | Trigger one immediate refresh | Keep current data until new data arrives |
| Homepage active biosystem removed from latest response | Previously selected biosystem no longer exists | Fallback to first available biosystem | No crash |
| Devices/biosystems page background refresh | User changed search/filter/view state | Server data updates, local filter/search/view state stays intact | No reset of toolbar state |
| Device detail page background refresh | Probe tab selected, range selected | Latest readings/status refresh; active probe remains selected if still available | If active probe disappears, fallback to first available probe |
| Chart data | Polling occurs on device detail page | Historical chart data is not automatically re-fetched on 30-second timer | Chart only refreshes on range change or future explicit manual refresh |
| Care log add success | User submits a new care entry | Optimistic prepend still works; next poll reconciles server truth | No duplicate entry after poll |
| Temporary backend failure during polling | 5xx/network error during background refresh | Previously rendered data remains visible | Error may be stored, but page should not revert to empty state |

</frozen-after-approval>

## Code Map

- `web/lib/use-core-api-availability.js` — existing polling pattern to mirror
- `web/lib/use-portal-polling.js` — NEW shared hook for portal polling lifecycle
- `web/app/portal/page.js` — convert one-shot `loadOverview()` usage into initial load + polling
- `web/app/portal/biosystems/page.js` — poll list/status/probe summary data
- `web/app/portal/devices/page.js` — poll device list and status data
- `web/app/portal/devices/[id]/page.js` — poll device record + latest readings only; keep chart fetch separate
- `web/app/portal/components/CareLogPanel.js` — poll entries for active biosystem
- `web/app/portal/components/AlertsPanel.js` — presentational only, no fetch logic needed if parent supplies refreshed alerts
- `web/app/portal/biosystems/utils.js` — existing `isOnline()` / `relativeTime()` semantics remain source of truth for online state rendering

## Recommended Technical Shape

### Shared Hook

Create `web/lib/use-portal-polling.js` with this precise API:

```js
usePortalPolling({
  enabled,              // boolean: only poll if true
  intervalMs: 30000,    // polling interval while visible
  run,                  // async () => Promise; function to execute on each tick
  refreshOnVisible: true, // boolean: trigger one immediate refresh when tab becomes visible
})
```

**Required behavior:**

1. **Immediate run on mount** — Call `run()` once immediately via `queueMicrotask()` when enabled, before setting interval.

2. **Visibility-aware interval** — Attach document visibility listener:
   - When tab becomes hidden: clear interval, do not execute `run()`
   - When tab becomes visible: if `refreshOnVisible: true`, invoke `run()` immediately, then restart interval
   - On unmount: remove listener and clear interval

3. **Per-endpoint in-flight guard** — Do NOT use a global lock. Instead:
   ```js
   const inFlightRef = useRef(false);
   const run = useCallback(async () => {
     if (inFlightRef.current) return; // skip if already running
     inFlightRef.current = true;
     try {
       // your fetch logic here
     } finally {
       inFlightRef.current = false;
     }
   }, [...deps]);
   ```
   This ensures **each consumer function guards itself** — if biosystems page is slow, devices page still polls normally.

4. **No external state management** — The hook returns `null` (or void). Consumers manage their own `isLoading`, `isRefreshing`, and `error` state separately. The hook only schedules when to call `run()`.

5. **Lint-safe pattern** — Use `queueMicrotask()` exactly like existing code in `web/app/portal/page.js` to avoid `react-hooks/set-state-in-effect` warnings.

**Example implementation sketch:**
```js
export function usePortalPolling({ enabled, intervalMs = 30000, run, refreshOnVisible = true }) {
  useEffect(() => {
    if (!enabled) return;

    // Run immediately on mount
    queueMicrotask(() => { void run(); });

    // Set up visibility listener
    const handleVisibilityChange = () => {
      if (document.hidden) {
        // Tab hidden: stop scheduling new runs
      } else {
        // Tab visible: refresh immediately if enabled
        if (refreshOnVisible) {
          queueMicrotask(() => { void run(); });
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Set up interval only while visible
    let intervalId;
    const startInterval = () => {
      if (document.hidden) return;
      intervalId = setInterval(() => {
        if (!document.hidden) {
          queueMicrotask(() => { void run(); });
        }
      }, intervalMs);
    };

    startInterval();

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (intervalId) clearInterval(intervalId);
    };
  }, [enabled, intervalMs, run, refreshOnVisible]);
}
```

### Page-Level State Pattern

Each polling page should follow this strict pattern:

```js
export default function MyPortalPage() {
  const [data, setData] = useState([]);
  const [isLoading, setIsLoading] = useState(false);    // Initial load ONLY
  const [isRefreshing, setIsRefreshing] = useState(false); // Background refresh ONLY
  const [error, setError] = useState('');               // Preserved on background failure
  const [filter, setFilter] = useState('all');          // UI state, independent

  // Load function: used both for initial fetch and polling
  const loadData = useCallback(async () => {
    if (!auth.user) return;
    
    // Guard: skip if already in-flight
    // (see in-flight guard pattern in hook section above)
    
    try {
      const res = await authedFetch(...);
      const payload = await res.json();
      if (res.ok) {
        setData(payload);  // Update data
        setError('');      // Clear error on success
      } else {
        // Background failure: preserve existing data, just set error
        setError('Failed to refresh');
      }
    } catch {
      setError('Network error during refresh');
    }
  }, [auth.user, authedFetch]);

  // Distinguish initial load from polling
  useEffect(() => {
    if (!auth.user) return;
    setIsLoading(true); // Only for initial fetch
    queueMicrotask(() => {
      void loadData().finally(() => setIsLoading(false));
    });
  }, [auth.user, loadData]);

  // Set up polling with shared hook
  usePortalPolling({
    enabled: !!auth.user && data.length > 0, // Start polling only after initial load succeeds
    intervalMs: 30000,
    run: async () => {
      setIsRefreshing(true);
      try {
        await loadData();
      } finally {
        setIsRefreshing(false);
      }
    },
    refreshOnVisible: true,
  });

  // Rendering: check isLoading FIRST (empty state), then show data
  if (isLoading) return <LoadingSkeletons />;
  if (error && !data.length) return <ErrorState error={error} />;
  
  return (
    <div>
      {/* Background refresh is silent — do NOT show spinner again */}
      {isRefreshing && <small>Refreshing…</small>}
      
      {/* Render filtered data */}
      <items>
        {data.filter(matchesFilter(filter)).map(...)}
      </items>
    </div>
  );
}
```

**Key principles:**
- `isLoading`: Only true during initial load. When true, show loading skeleton/spinner.
- `isRefreshing`: Only true during background polling. When true, keep existing UI visible and optionally show small "Refreshing…" indicator.
- `error`: Persists across background failures. Only clear it when new data arrives successfully.
- Filter/search state: **Completely independent** from fetch state. User changes to filter do not trigger fetch.
- **Polling starts only after initial load succeeds** — avoid race conditions.

### Homepage Specific Rule

`web/app/portal/page.js` currently performs N+1 latest telemetry requests after loading devices. Keep that implementation in this story for minimal risk. If backend load becomes a problem, address it in a follow-up backend story with a single aggregated overview endpoint.

### Care Log Specific Rule

On `web/app/portal/components/CareLogPanel.js`:
- Poll `GET /biosystem/:id/care-log` every 30 seconds
- **Important:** When user adds a new entry via `AddCareEntryModal`:
  1. Do NOT append optimistic entry to state immediately
  2. On successful `POST /biosystem/:id/care-log`, wait for server response containing the new entry's full object (id, timestamp, etc.)
  3. Prepend that entry to the list via `setEntries((prev) => [newEntry, ...prev].slice(0, 5))`
  4. **Do NOT trigger polling refresh manually** — let the next 30-second cycle fetch server truth
  5. This avoids duplicate entries when polling fetch arrives

- Alternative (if optimistic prepend is needed for UX):
  - Temporarily mark entry with `isOptimistic: true`
  - When polling refresh happens within 5 seconds, merge/deduplicate based on `timestamp` + `tag`
  - Remove `isOptimistic` flag when server confirms

**Rationale:** Care log entries are mutable (user can delete later), so optimistic state can drift. The safer pattern is server-response-driven, not locally-optimistic.

### Device Detail Specific Rule

On `web/app/portal/devices/[id]/page.js`:
- Poll `GET /devices/:id/telemetry/latest` and `GET /devices/` lookup every 30 seconds
- Do not poll `fetchAllTelemetryPages(...)` on the same 30-second interval
- Keep chart history fetch tied to `range` changes only
- If user changes the probe tab selection or range during polling, the next refresh should respect the current selection (i.e., do not reset the selected probe).

## Tasks

### Phase 1: Foundation Hook
- [x] Create `web/lib/use-portal-polling.js` with visibility-aware interval lifecycle:
  - [x] Implement immediate run on mount via `queueMicrotask()`
  - [x] Attach/remove document visibility listener
  - [x] Pause interval when `document.hidden === true`
  - [x] Trigger immediate refresh when tab becomes visible (if `refreshOnVisible: true`)
  - [x] Ensure lint passes (no `react-hooks/set-state-in-effect` warnings)

### Phase 2: Homepage Portal
- [x] Refactor `web/app/portal/page.js`:
  - [x] Keep existing `loadOverview()` logic unchanged
  - [x] Separate `isLoading` (initial fetch) from `isRefreshing` (background polling)
  - [x] Wire up `usePortalPolling()` hook with `enabled` only after initial load succeeds
  - [x] Ensure active biosystem selection persists across polling refreshes
  - [x] Verify spinner appears only on initial load, not on background refresh
  - [ ] Test: manually verify after 30s, telemetry values update without page flicker

### Phase 3: Biosystems List
- [x] Refactor `web/app/portal/biosystems/page.js`:
  - [x] Separate `isLoading` from `isRefreshing`
  - [x] Implement per-endpoint in-flight guard in `loadData()` using `useRef(inFlightRef)`
  - [x] Preserve filter/view/query state across polling refreshes
  - [ ] Verify online/offline status updates every 30s without UI jitter

### Phase 4: Devices List
- [x] Refactor `web/app/portal/devices/page.js`:
  - [x] Separate `isLoading` from `isRefreshing`
  - [x] Implement per-endpoint in-flight guard
  - [x] Preserve filter/search state across polling refreshes
  - [ ] Verify online/offline state and `last_seen_at` updates every 30s

### Phase 5: Device Detail
- [x] Refactor `web/app/portal/devices/[id]/page.js`:
  - [x] Split polling into two independent streams:
    - Device record + latest telemetry every 30s (uses `usePortalPolling`)
    - Chart history only on range/probe change (NOT on polling timer) — via `probeKeySet` + `range` deps
  - [x] Ensure probe tab selection persists across polling refreshes
  - [ ] Verify latest sensor values update, but chart does not re-fetch

### Phase 6: Care Log + Alerts
- [x] Refactor `web/app/portal/components/CareLogPanel.js`:
  - [x] Wire up `usePortalPolling()` to refresh care log entries every 30 seconds
  - [x] **Implement server-response-driven add** (NOT optimistic prepend) per "Care Log Specific Rule"
  - [ ] Test: add new entry and verify it appears without duplication after polling refresh
- [x] Update `AlertsPanel.js` if needed:
  - [x] If parent (`web/app/portal/page.js`) already polls alerts, no changes needed
  - [ ] Verify alert count and list update when polling refreshes

### Phase 7: Testing & Verification
- [ ] Manual QA:
  - [ ] Open portal, keep open >30s, confirm data updates without reload
  - [ ] Hide tab for >30s, return, confirm immediate refresh
  - [ ] Simulate network failure during polling, confirm last good data stays on screen
  - [ ] Verify chart does not re-fetch every 30s on device detail
  - [ ] Test on Slow 3G throttle: confirm UI remains stable, no spinner flicker
- [x] Lint verification:
  - [x] Run `cd web && npm run lint` — no new violations in touched files
  - [x] Double-check no `react-hooks/set-state-in-effect` in touched files
- [ ] Browser DevTools:
  - [ ] Network tab: confirm polling requests every 30s, no extra chart fetches
  - [ ] React Profiler: verify no unnecessary component re-renders on background refresh

## Acceptance Criteria

### Data Freshness
- Given an authenticated user on `/portal`, when 30 seconds pass and fresh telemetry exists on the backend, then visible current metric values update without a full page reload
- Given an attached device changes from offline to online (or inverse), when polling refresh runs, then portal status pills and derived online counts update accordingly
- Given new unresolved alerts exist on the backend, when polling refresh runs on `/portal`, then `AlertsPanel` reflects the updated alert list and count
- Given a new care-log entry exists for the active biosystem, when polling refresh runs, then `CareLogPanel` shows the new entry without manual reload
- Given the user is on `/portal/biosystems`, when polling refresh runs, then biosystem online/offline summaries and probe-derived status update while search/filter/view state remains unchanged
- Given the user is on `/portal/devices`, when polling refresh runs, then device online/offline status and last-seen values update while search/filter/view state remains unchanged
- Given the user is on `/portal/devices/[id]`, when polling refresh runs, then latest sensor values and online state update, but the historical chart is not re-fetched just because 30 seconds elapsed

### UI Stability
- Given an initial page load on `/portal/biosystems`, when the page renders, then loading skeleton appears until data arrives
- Given data has arrived on `/portal/biosystems`, when background polling runs, then the list stays visible (no skeleton flash), only data updates in place
- Given the user has filtered the device list to "offline" devices, when polling refresh runs and a device comes online, then the device list updates dynamically while the "offline" filter remains active
- Given the user has selected a probe and range on `/portal/devices/[id]`, when polling refresh runs, then the selected probe and range remain unchanged and the latest telemetry for that probe refreshes

### Error Resilience
- Given a polling request fails after at least one successful render, when the failure occurs, then the last good data remains on screen and the UI does not collapse back to empty/loading state
- Given the homepage has loaded 5 devices and one device's telemetry endpoint times out during polling, then the other 4 devices' data still refreshes and the timeout does not block the overall cycle
- Given the backend returns a 5xx error during polling, when it recovers on the next cycle, then the UI re-attempts and re-displays fresh data without manual intervention

### Visibility and Tab Management
- Given the browser tab is hidden, when the polling interval elapses, then no new refresh request is started until the tab becomes visible again
- Given the browser tab becomes visible again after being hidden for >30 seconds, when focus returns, then one immediate refresh is triggered and subsequent polls resume at normal 30-second intervals
- Given a user hides the tab during a slow polling request, when the request completes while hidden, then the result is silently discarded (not rendered)

### Care Log Specific
- Given the user adds a new care-log entry via the modal, when the POST succeeds, then the new entry from the server response appears in the list immediately (not optimistic)
- Given a new care-log entry is added and the next polling cycle runs within 5 seconds, then the entry does not appear duplicated in the list

### Chart History (Device Detail)
- Given the user views a device detail page with a 24-hour telemetry chart, when 30 seconds of polling passes, then the chart data does not re-fetch and the chart remains unchanged until the user manually changes the range selector
- Given the user changes the range from "1h" to "24h" on the chart, when the change occurs, then `fetchAllTelemetryPages()` runs independently of the polling interval

## Follow-Up Story Candidate

If request volume becomes too high because homepage and biosystems pages each perform one telemetry request per device, create a backend follow-up story:

- `Backend vNext Portal Overview Aggregation Endpoint`
- Goal: replace multiple frontend polling calls with a single ownership-safe overview response containing biosystems, device online state, latest telemetry, open alerts, and care-log preview metadata

## Verification

**Suggested commands once implementation starts:**
- `cd web ; npm run lint`
- Manual verification in browser on:
  - `/portal`
  - `/portal/biosystems`
  - `/portal/devices`
  - `/portal/devices/[id]`

**Manual QA checklist once implemented:**
- Keep portal open for >30 seconds and confirm telemetry/status changes without reload
- Hide the tab for >30 seconds, return, and confirm one refresh occurs
- Simulate backend failure and confirm last good data remains visible
- Confirm chart network traffic does not repeat every 30 seconds on device detail

## Performance & Monitoring

### Network Behavior to Verify

Open **Chrome DevTools → Network** tab and keep portal open for 2+ minutes:

1. **Homepage (`/portal`):** Expect requests every 30 seconds:
   - 1x `GET /biosystem/`
   - 1x `GET /devices/`
   - 1x `GET /alerts?resolved=false&limit=20`
   - N x `GET /devices/:id/telemetry/latest` (one per attached device)
   - **Total:** 3 + N requests every 30s

2. **Biosystems page:** Expect every 30 seconds:
   - 1x `GET /biosystem/`
   - 1x `GET /devices/`
   - N x `GET /devices/:id/telemetry/probes` (if implemented per story details)
   - **Total:** 2 + N requests every 30s

3. **Devices page:** Expect every 30 seconds:
   - 1x `GET /devices/`
   - 1x `GET /biosystem/`
   - **Total:** 2 requests every 30s

4. **Device detail (`/portal/devices/[id]`):** Expect every 30 seconds:
   - 1x `GET /devices/`
   - 1x `GET /devices/:id/telemetry/latest`
   - **NO additional** `GET /devices/:id/telemetry?from=...&to=...` requests
   - **Total:** 2 requests every 30s (chart only fetches on range change)

### Tab Visibility Behavior

1. **Hide tab** for >30 seconds while portal is open
2. Open DevTools Network tab and **check timestamp of last request** before hiding
3. **Return to tab** — should see **one new request** immediately (refresh-on-visible)
4. Subsequent requests resume 30-second cadence from that point

### React DevTools Profiler

1. Open **React DevTools → Profiler**
2. Start recording
3. Keep portal open for 1+ polling cycle (30 seconds)
4. Stop recording

**Expect:**
- Initial render: large component tree
- At 30s mark: **only data-dependent components re-render** (cards, lists, status pills)
- **No full tree re-renders** on background polling
- Component render time remains <50ms per cycle

### Backend Load Estimation

**N = number of attached devices on homepage**

- **Initial load:** 3 requests + N telemetry
- **Every 30 seconds:** 3 + N requests
- **Per hour:** ~120 requests per active user + 2N per device
- **Example:** 20 devices = 120 + 40 = ~160 requests/hour per user

If this becomes problematic, escalate to backend follow-up story for aggregated overview endpoint.

## Troubleshooting Guide

| Symptom | Likely Cause | Fix |
|---------|--------------|-----|
| Loading spinner appears every 30s | `isLoading` and `isRefreshing` are merged | Separate state into two booleans |
| Polling requests lag behind | Global in-flight guard blocking | Use per-endpoint guards |
| Data disappears after polling error | Error handler clears data | Keep data on background failure, only set error |
| Care log shows duplicates | Optimistic add + polling race | Use server-response-driven add only |
| Chart re-fetches every 30s | Chart fetch inside polling function | Move chart fetch to range change effect |
| Tab hidden, no refresh on return | Visibility listener not attached | Verify `document.addEventListener('visibilitychange')` in hook |
| Lint error: `react-hooks/set-state-in-effect` | setState outside queueMicrotask | Always use `queueMicrotask(() => void setState())` |