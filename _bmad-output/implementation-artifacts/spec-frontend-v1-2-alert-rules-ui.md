---
title: 'Frontend v1.2 Portal Alert Rules UI'
type: 'story'
created: '2026-05-07'
status: 'deferred'
deferred_reason: 'Biosystem targets (v1.10) auto-generate systemManaged alert rules for all bound devices, covering the primary use case. Custom per-device rules (above/below, IAQ, email notify, configurable cooldown/severity) remain valid but are low-priority until a concrete user need surfaces.'
language: 'en'
context:
  - '{project-root}/web/app/portal/page.js'
  - '{project-root}/web/app/portal/components/AlertsPanel.js'
  - '{project-root}/web/app/portal/devices/[id]/page.js'
  - '{project-root}/web/app/portal/portal.module.css'
  - '{project-root}/web/lib/use-authenticated-fetch.js'
  - '{project-root}/web/lib/use-auth.js'
  - '{project-root}/api/src/routes/alerts/index.js'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-backend-v1-8-alert-system.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The backend alert system (v1.8) exposes a full CRUD API for alert rules (`GET/POST /api/alerts/rules`, `PATCH/DELETE /api/alerts/rules/:id`), but the portal has no UI for managing those rules. Users can only see fired alerts in `AlertsPanel` — they cannot create, edit, enable/disable, or delete the threshold rules that generate them. This makes the alert system functionally invisible to end users.

**Approach:** Add an **Alert Rules** settings panel, accessible from the device detail page (per-device scope). The panel renders a list of existing rules for the current device with inline enable/disable toggle and delete action. A "New rule" button opens a modal form for creating a rule. Editing an existing rule opens the same modal pre-filled. No new top-level route is needed — rules live in context of their device.

The form collects: metric, condition, threshold (single number or min/max range for `outside_range`), severity (`warning`/`critical`), cooldown (preset options: 5 min, 15 min, 1 h, 4 h), and optional `notifyEmail` toggle. The `notifyEmail` toggle is shown but disabled with a tooltip ("Available on Advanced tier") for Free users until subscription gating is surfaced.

## Scope and Non-Goals

**In scope:**
- `AlertRulesPanel` component on the device detail page, below `AlertsPanel`
- `AlertRuleModal` — create/edit modal with full field set
- Inline enable/disable toggle (`PATCH /api/alerts/rules/:id` with `{ enabled: true/false }`)
- Delete rule with confirmation popover
- Optimistic UI for enable/disable toggle (revert on API error)
- `notifyEmail` field shown, disabled for Free tier with tooltip
- Empty state illustration when no rules exist yet

**Out of scope:**
- Global alert rules management screen (across all devices)
- Alert rule templates or presets
- Duplicate-rule detection or conflict warnings
- Bulk operations (select all, delete all)
- Alert history export or analytics
- Subscription tier enforcement — show the field, gate on backend (v1.8 already enforces on `notifyEmail`)

## API Contract

All endpoints require `Authorization: Bearer <jwt>`.

| Method | Path | Use |
|--------|------|-----|
| `GET` | `/api/alerts/rules?deviceId=:id` | Load rules for a device |
| `POST` | `/api/alerts/rules` | Create a rule |
| `PATCH` | `/api/alerts/rules/:ruleId` | Update (enabled toggle or full edit) |
| `DELETE` | `/api/alerts/rules/:ruleId` | Delete a rule |

**Rule shape (request body for POST/PATCH):**
```json
{
  "deviceId": "<ObjectId>",
  "metric": "temperature",
  "condition": "above",
  "threshold": 28,
  "severity": "warning",
  "cooldownMs": 900000,
  "notifyEmail": false,
  "enabled": true
}
```

**Valid values:**
- `metric`: `temperature`, `humidity`, `iaq` (backend normalises aliases)
- `condition`: `above`, `below`, `outside_range`
- `threshold`: number for `above`/`below`; `{ min, max }` object for `outside_range`
- `severity`: `warning`, `critical`
- `cooldownMs`: any integer (UI exposes presets: 300000, 900000, 3600000, 14400000)

## I/O & Edge-Case Matrix

| Scenario | State | Expected behaviour |
|----------|-------|--------------------|
| Load rules — device has none | `GET` returns `[]` | Show empty state: "No alert rules yet. Add one to get notified." |
| Load rules — API error | `GET` fails | Show error banner; do not crash panel |
| Create rule — success | `POST 201` | Close modal, insert rule at top of list |
| Create rule — validation error | `POST 400` (e.g. `INVALID_METRIC`) | Show field-level error in modal, do not close |
| Enable/disable toggle — success | `PATCH 200` | Rule `enabled` field updates instantly (optimistic) |
| Enable/disable toggle — API error | `PATCH 5xx` | Revert toggle, show toast "Failed to update rule" |
| Delete — success | `DELETE 200` | Animate rule out of list |
| Delete — confirm step | User clicks delete | Show inline confirmation (popover: "Delete rule?" + Confirm/Cancel) before calling API |
| `outside_range` threshold | User selects `outside_range` condition | Modal shows two inputs: `Min` and `Max`; single threshold input hides |
| `notifyEmail` — Free user | User is not on Advanced tier | Toggle rendered but `disabled`, hover shows "Email notifications available on Advanced plan" |

## Critical Implementation Notes

### ⚠️ Optimistic enable/disable — revert pattern

```js
// Correct pattern — revert on failure:
const previousEnabled = rule.enabled;
setRules(prev => prev.map(r => r._id === ruleId ? { ...r, enabled: !r.enabled } : r));
try {
  await fetch(`/api/alerts/rules/${ruleId}`, { method: 'PATCH', body: JSON.stringify({ enabled: !previousEnabled }) });
} catch {
  // revert
  setRules(prev => prev.map(r => r._id === ruleId ? { ...r, enabled: previousEnabled } : r));
  showToast('Failed to update rule');
}
```

### ⚠️ Threshold field switching

When `condition` changes between `above`/`below` and `outside_range`, the threshold state shape changes (`number` vs `{ min, max }`). Reset threshold state on condition change to avoid sending malformed payloads.

```js
const handleConditionChange = (newCondition) => {
  setCondition(newCondition);
  setThreshold(newCondition === 'outside_range' ? { min: '', max: '' } : '');
};
```

### ⚠️ cooldownMs — store and send as ms, display as human label

The API stores and accepts milliseconds. The UI must only expose presets and convert internally:
```js
const COOLDOWN_OPTIONS = [
  { label: '5 min', ms: 300000 },
  { label: '15 min', ms: 900000 },
  { label: '1 hour', ms: 3600000 },
  { label: '4 hours', ms: 14400000 },
];
```

</frozen-after-approval>

## Code Map

- `web/app/portal/devices/[id]/page.js` — Add `<AlertRulesPanel deviceId={device._id} />` below the existing `<AlertsPanel>`.
- `web/app/portal/components/AlertRulesPanel.js` — NEW: list of rules for a device with enable/disable toggle, edit, and delete actions. Owns the rules fetch and mutation state.
- `web/app/portal/components/AlertRuleModal.js` — NEW: create/edit modal form. Accepts `rule` prop (null for create, existing rule for edit) and `onSave(payload)` / `onClose()` callbacks.
- `web/app/portal/portal.module.css` — Add styles: `.alertRulesCard`, `.ruleRow`, `.ruleToggle`, `.ruleDeletePopover`, `.ruleModalOverlay`, `.ruleForm`, `.ruleFormRow`, `.ruleThresholdRange`.

## Tasks & Acceptance

**Execution:**
- [ ] `web/app/portal/components/AlertRulesPanel.js` — Create component: fetch rules from `GET /api/alerts/rules?deviceId=:id` on mount, render list or empty state, wire enable/disable toggle with optimistic update, wire delete with confirmation popover, open `AlertRuleModal` for create/edit -- Users can see and manage alert rules for their device.
- [ ] `web/app/portal/components/AlertRuleModal.js` — Create modal: controlled form with metric select, condition select, threshold input(s) (switches on `outside_range`), severity select, cooldown select (presets), `notifyEmail` toggle (disabled if not Advanced tier), submit to `POST` or `PATCH`, display field-level validation errors from API response -- Users can create and edit alert rules.
- [ ] `web/app/portal/devices/[id]/page.js` — Import and render `<AlertRulesPanel deviceId={...} />` below `<AlertsPanel>` in the device detail layout -- Alert rules panel is reachable from the device detail screen.
- [ ] `web/app/portal/portal.module.css` — Add styles for AlertRulesPanel and AlertRuleModal -- UI is styled consistently with existing portal design.

**Acceptance Criteria:**
- Given a device with no alert rules, when the user views the device detail page, then `AlertRulesPanel` shows an empty-state message with a "New rule" button.
- Given the user fills in a valid rule form and submits, when the `POST` request succeeds, then the modal closes and the new rule appears at the top of the list.
- Given the user toggles an enabled rule to disabled, when the `PATCH` succeeds, then the toggle reflects the new state; if the request fails, then the toggle reverts to its previous state.
- Given the user clicks delete and confirms, when `DELETE` succeeds, then the rule disappears from the list.
- Given the user selects `outside_range` as condition, then two threshold inputs (`Min`, `Max`) are shown instead of one.
- Given a Free-tier user, when they view the `notifyEmail` toggle, then it is disabled with a tooltip explaining Advanced plan requirement.
