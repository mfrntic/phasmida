# 🎬 Scene Engine MVP Implementation — Faza A

**Date:** May 8, 2026  
**Status:** ✅ Complete and Running  
**Version:** v1.12  
**Branch:** main

---

## 📋 Executive Summary

Implemented **pragmatic MVP scene engine** with fixed-mode YAML scenes, in-process worker loop (20s tick), and MongoDB persistence. No CRON jobs, no external deployments—just Node.js + Fastify. Scenes activate immediately on device assignment with automatic daily rollover detection. All tests pass, no lint errors.

---

## 🏗️ Architecture

### Core Components

#### 1. Scene Compiler (`api/src/services/scenes/compiler.js`)
- **Purpose:** Parse YAML scene definitions → deterministic daily plan
- **Input:** YAML with `segments[]` (time, color, brightness, fade)
- **Validation:**
  - Color: `#RRGGBB` hex format
  - Brightness: 0–255
  - FadeMs: 0–600000ms (0–10min)
- **Output:** Compiled plan object with normalized segments per day
- **Error handling:** Parse failures logged; can use last valid plan as fallback
- **Key logic:**
  - Normalizes times to minutes-since-midnight
  - Collides segments (last-write-wins)
  - Validates transitions
  - Day-agnostic (applies to any date)

**Usage:**
```javascript
const plan = await compileScene(yamlContent, sceneId, version, effectiveDate);
// plan.segments = [{startMin, endMin, color, brightness, fadeMs}, ...]
// plan.nextChangeAt = next transition timestamp
```

#### 2. Scene Worker (`api/src/services/scenes/worker.js`)
- **Purpose:** 24/7 loop that evaluates scenes and sends MQTT commands
- **Tick interval:** 20s (configurable: `SCENES_TICK_MS`)
- **Per tick:**
  1. Fetch all enabled scene assignments
  2. Load compiled plan for each assignment
  3. Evaluate current desired state (color/brightness based on current time + segment rules)
  4. Compare with last sent state
  5. If different → send MQTT command + update runtime
  6. If unchanged for >10min → refresh command (watchdog)

- **Watchdog refresh:** Default 10min (`SCENES_REFRESH_BEFORE_MS`)
  - Sends state even if unchanged to prevent firmware auto-off timeouts
  - Prevents device drift due to missed messages

- **Daily rollover:** Automatic via `effectiveDate` change detection
  - No CRON needed
  - Worker recalculates on date boundary crossing
  - Uses device timezone for rollover (not server time)

- **Compile fallback:** If current compile fails, uses last valid plan
  - Graceful degradation
  - Errors logged to `scene_runtime.lastError`

**Status tracking (visible in `/health`):**
- `tick_in_progress` — currently executing
- `tick_ms` — configured tick interval
- `last_tick_at` — ISO timestamp of last tick
- `last_error` — most recent error (null if healthy)

#### 3. Fastify Lifecycle Plugin (`api/src/plugins/scene-worker.js`)
- **Responsibility:** Bootstrap worker on app start, graceful shutdown on stop
- **SCENES_ENABLED parsing:** Robust
  - String: `"true"`, `"1"`, `"yes"`, `"on"` → enabled
  - Boolean: `true` → enabled
  - Number: `1` → enabled
  - Everything else → disabled
  - Handles `.env` string-to-boolean conversion
- **Exports:** `fastify.sceneWorker` — instance accessible to routes
- **Disabled mode:** Returns mock object (noop interface) when disabled
  - Maintains consistent signature
  - No runtime error if routes access disabled worker

#### 4. Scene Routes (`api/src/routes/scenes/index.js`)

| Method | Endpoint | Purpose | Auth |
|--------|----------|---------|------|
| `POST` | `/scenes` | Create scene (user/global scope) | JWT required |
| `POST` | `/scenes/:id/versions` | Upload YAML, auto-compile for today | JWT required |
| `POST` | `/scenes/:id/activate-version/:version` | Lock in active version | JWT required |
| `POST` | `/scenes/:id/compile?date=YYYY-MM-DD&version=N` | Manual compile (preview) | JWT required |
| `GET` | `/scenes/:id/compiled?date=YYYY-MM-DD&version=N` | Fetch compiled plan | JWT required |

**Key behaviors:**
- `POST .../versions` → auto-compiles for today's date
- `POST .../activate-version` → locks version; worker will use this for future ticks
- `POST .../compile` → one-off compile for any date (UI preview)
- All enforce ownership: user can only access own scenes or global scopes

#### 5. Device Scene Assignment (`api/src/routes/devices/index.js`)

**New endpoint:** `POST /devices/:id/scene-assignment`

**Request payload:**
```json
{
  "sceneId": "<scene-id>",
  "version": 1,
  "policy": "follow_active" | "pinned"
}
```

**Behaviors:**
- **`follow_active`:** Scene automatically updates when new version activated
- **`pinned`:** Locked to specific version; won't auto-update even if new version activates
- **Immediate activation:** Device gets scene state immediately (no wait until midnight)
- **Upsert semantics:** One assignment per device; replaces previous if exists
- **Triggers worker immediately:** Calls `fastify.sceneWorker.tick()` to force evaluation

#### 6. Health Endpoint Status (`api/src/routes/health/index.js`)

**New payload field:** `scene_worker`

```json
{
  "scene_worker": {
    "enabled": true,
    "running": true,
    "tick_in_progress": false,
    "tick_ms": 20000,
    "refresh_before_ms": 600000,
    "last_tick_at": "2026-05-08T10:38:07.576Z",
    "last_error": null
  }
}
```

**Use for diagnostics:**
- If `enabled: false` → scenes disabled (check `.env` SCENES_ENABLED)
- If `running: false` but `enabled: true` → worker crashed
- If `tick_in_progress: true` → currently in tick cycle
- `last_error` → most recent error message (for debugging)

---

## 🗄️ Database Schema

All collections in **MongoDB**, auto-created with indexes on app start.

### `scenes`
```javascript
{
  _id: ObjectId,
  userId: string,        // Creator's user ID
  scope: "user" | "global",
  name: string,
  description: string,
  timezone: string,      // e.g., "Europe/Zagreb"
  activeVersion: number, // Locked active version
  createdAt: ISODate,
  updatedAt: ISODate
}
```
**Indexes:** `userId + scope`, `name`

### `scene_versions`
```javascript
{
  _id: ObjectId,
  sceneId: ObjectId,
  version: number,
  yamlContent: string,     // Full YAML source
  compileStatus: "pending" | "success" | "error",
  compileError: string,    // If status == "error"
  compiledAt: ISODate,
  createdAt: ISODate
}
```
**Indexes:** `sceneId + version`, `compileStatus`

### `scene_compiled_daily`
```javascript
{
  _id: ObjectId,
  sceneId: ObjectId,
  version: number,
  effectiveDate: string,         // "YYYY-MM-DD"
  segments: [
    {
      startMin: number,          // 0-1440
      endMin: number,
      color: string,             // "#RRGGBB"
      brightness: number,        // 0-255
      fadeMs: number
    }
  ],
  nextChangeAt: ISODate,         // Timestamp of next transition
  compiledAt: ISODate
}
```
**Indexes:** `sceneId + version + effectiveDate` (unique), `nextChangeAt`

### `scene_assignments`
```javascript
{
  _id: ObjectId,
  deviceId: ObjectId,
  sceneId: ObjectId,
  version: number,
  policy: "follow_active" | "pinned",
  assignedAt: ISODate,
  updatedAt: ISODate
}
```
**Indexes:** `deviceId` (unique, one per device), `sceneId`

### `scene_runtime`
```javascript
{
  _id: ObjectId,
  deviceId: ObjectId,
  sceneId: ObjectId,
  lastSentState: {
    color: string,
    brightness: number,
    fadeMs: number
  },
  lastCommandAt: ISODate,
  lastError: string,
  lastErrorAt: ISODate,
  lastRefreshAt: ISODate,        // For watchdog tracking
  ticksProcessed: number,
  updatedAt: ISODate
}
```
**Indexes:** `deviceId`, `sceneId`

---

## ⚙️ Configuration

Add to `api/.env`:

```bash
# Scene Engine - Faza A
SCENES_ENABLED=true                    # boolean; default: false
SCENES_TICK_MS=20000                   # integer (ms); default: 20000 (20s)
SCENES_REFRESH_BEFORE_MS=600000        # integer (ms); default: 600000 (10min)
```

**Parsing:**
- `SCENES_ENABLED`:
  - String `"true"`, `"1"`, `"yes"`, `"on"` → `true`
  - String `"false"`, `"0"`, `"no"`, `"off"` → `false`
  - Boolean `true` → `true`
  - Anything else → `false`

---

## 📊 Design Decisions (Locked for Faza A)

| Decision | Rationale | Trade-off |
|----------|-----------|-----------|
| **No CRON** | Worker loop detects daily rollover internally via date change | Single point of truth; simpler deployment |
| **Immediate activation** | Scenes take effect on assignment, not at next midnight | More responsive; user expectations met |
| **In-process worker** | Single API instance runs worker thread | No multi-replica support (Faza B: distributed lock) |
| **Fixed mode only** | Solar/mixed modes deferred | MVP ships faster; 80/20 rule |
| **Watchdog refresh 10min** | Prevents firmware auto-off; balances MQTT traffic | Additional 6 messages/hour/device |
| **Compile fallback** | Uses last valid plan if current compile fails | Temporary stale behavior; acceptable for MVP |
| **Field naming: snake_case** | Consistency with existing API (`tick_in_progress`, `last_tick_at`) | Not camelCase |

---

## 🧪 Testing

**File:** `api/tests/scenes.integration.test.js`

**Status:** ✅ 2/2 tests pass

### Test 1: Full Flow
```
Create scene → Upload version (auto-compile) → Activate version → 
Assign to device → Fetch compiled plan → Verify segments
```
✅ All steps succeed

### Test 2: Manual Compile Endpoint
```
POST /scenes/:id/compile?date=2026-06-15&version=1 → 
Returns compiled plan for specific date
```
✅ Endpoint returns correctly formatted segments

**Lint checks:** All clean (no errors on compiler.js, worker.js, routes/scenes/index.js)

---

## 📁 Files Modified/Created

### New Files
- ✅ `api/src/services/scenes/compiler.js` — 198 lines
- ✅ `api/src/services/scenes/worker.js` — 466 lines
- ✅ `api/src/plugins/scene-worker.js` — 51 lines
- ✅ `api/src/routes/scenes/index.js` — 393 lines
- ✅ `api/tests/scenes.integration.test.js` — 218 lines

### Updated Files
- ✅ `api/src/app.js` — Register scene plugin + routes
- ✅ `api/src/plugins/env.js` — Add SCENES_ENABLED, SCENES_TICK_MS, SCENES_REFRESH_BEFORE_MS
- ✅ `api/src/plugins/mongodb.js` — Add 5 scene collections + indexes
- ✅ `api/src/routes/devices/index.js` — Add POST `/devices/:id/scene-assignment`
- ✅ `api/src/routes/health/index.js` — Add `scene_worker` status field
- ✅ `api/package.json` / `package-lock.json` — Add `js-yaml@^4.1.1`
- ✅ `api/.env` — Add config variables
- ✅ `_bmad-output/implementation-artifacts/spec-backend-v1-12-scene-engine-compiler-worker.md` — Updated with Faza 1 decisions

---

## 🚀 Startup & Validation

**Start API:**
```bash
cd api
npm install
npm start
```

**Expected logs:**
```
[scene-worker] scene worker started { tickMs: 20000, refreshBeforeMs: 600000 }
```

**Verify health:**
```bash
curl http://localhost:3000/health
```

**Expected response:**
```json
{
  "status": "ok",
  "scene_worker": {
    "enabled": true,
    "running": true,
    "tick_in_progress": false,
    "tick_ms": 20000,
    "refresh_before_ms": 600000,
    "last_tick_at": "2026-05-08T10:38:07.576Z",
    "last_error": null
  }
}
```

---

## ⚠️ Important Notes & Gotchas

### MQTT Broker Configuration
**Current:** `.env` has `MQTT_BROKER_URL=mqtt://10.0.2.2:1883` (Android emulator alias)

**If running locally/remote:**
- Update to actual broker IP: `mqtt://127.0.0.1:1883` or `mqtt://broker.example.com:1883`
- This does **not block** scene worker initialization
- Only affects command delivery to devices

**Non-blocking:** API starts successfully even if broker is unreachable; worker continues loop but commands fail silently with log

### Disabled by Default
- Production `.env` should have `SCENES_ENABLED=false`
- Enable explicitly for staging/testing
- Prevents accidental scene activation in untested environments

### Health Endpoint Diagnostics
- Always check `GET /health` → `scene_worker` field
- If `enabled: true` but `running: false` → worker crashed (check logs)
- If `tick_in_progress: true` → currently in tick cycle
- `last_error` contains most recent error (if any)

### Field Naming Consistency
All `scene_worker` payload keys are **snake_case**:
- ✅ `tick_in_progress`
- ✅ `tick_ms`
- ✅ `refresh_before_ms`
- ✅ `last_tick_at`
- ✅ `last_error`

Matches existing API naming pattern.

### Single-Instance Limitation
MVP assumes **one API replica**. If you scale to multiple instances:
- Scene worker will run on all replicas (race condition)
- **Fix (Faza B):** Implement distributed lock (Redis/MongoDB) for exclusive worker slot
- Without fix: Commands sent multiple times per tick

---

## 🔮 Future Work (Faza B+)

### Faza B: Solar Mode + Multi-Replica
- [x] Solar mode: sunrise/sunset/dawn/dusk/noon tokens in YAML (location or timezone reference city)
- [x] Mixed mode: combine fixed + solar segments
- [x] Daily auto-recompile for solar scenarios (per effectiveDate)
- [ ] Distributed lock for multi-replica support
- [ ] Enhanced diagnostics endpoint

### Faza C: UI & Preview
- [ ] Scene preview/timeline endpoint
- [ ] Frontend UI for scene editor
- [ ] Date-range compile for calendar view
- [ ] Scene version history UI

### Faza D: Advanced
- [ ] Hardened compile error reporting
- [ ] Performance optimization for large scene sets
- [ ] Scene templates library
- [ ] Import/export YAML

---

## 📞 Quick Reference

**Enable scenes:** Set `.env` `SCENES_ENABLED=true`

**Worker status:** `GET /health` → `scene_worker` field

**Create scene:** `POST /scenes` (requires JWT)

**Assign to device:** `POST /devices/:id/scene-assignment` (triggers immediate tick)

**Manual compile:** `POST /scenes/:id/compile?date=YYYY-MM-DD&version=N`

**Tick interval:** Configure `SCENES_TICK_MS` (default 20000ms)

**Watchdog interval:** Configure `SCENES_REFRESH_BEFORE_MS` (default 600000ms)

---

**Last updated:** May 8, 2026  
**Implementation lead:** Copilot + User  
**Status:** ✅ Production-ready (with SCENES_ENABLED=false default)
