import { normalizeMetricKey } from '../../utils/metrics';

const ONLINE_WINDOW_MS = 5 * 60 * 1000;

export function isIsoOnline(lastSeenAt) {
  if (!lastSeenAt) return false;
  return Date.now() - new Date(lastSeenAt).getTime() < ONLINE_WINDOW_MS;
}

export function pickLatestIso(a, b) {
  if (!a) return b || null;
  if (!b) return a || null;
  const ta = new Date(a).getTime();
  const tb = new Date(b).getTime();
  return ta >= tb ? a : b;
}

function createdAtMs(value) {
  const ts = value ? new Date(value).getTime() : Number.NaN;
  return Number.isFinite(ts) ? ts : 0;
}

export function compareLineageOrder(a, b) {
  const ai = Number.isInteger(a.order_index) && a.order_index >= 0 ? a.order_index : null;
  const bi = Number.isInteger(b.order_index) && b.order_index >= 0 ? b.order_index : null;

  if (ai != null && bi != null) {
    if (ai !== bi) return ai - bi;
    return createdAtMs(a.created_at) - createdAtMs(b.created_at);
  }
  if (ai != null) return -1;
  if (bi != null) return 1;
  return createdAtMs(a.created_at) - createdAtMs(b.created_at);
}

/**
 * Build a forest (array of root nodes) from a flat list of biosystems that
 * carry a `parent_id`. Each returned node gets a `children` array and a
 * `depth` (0-based). Orphans (parent missing) are promoted to roots so nothing
 * is ever lost from the view.
 */
export function buildLineageForest(items) {
  const byId = new Map();
  const roots = [];

  items.forEach((item) => {
    byId.set(String(item.id), { ...item, children: [] });
  });

  byId.forEach((node) => {
    const parentKey = node.parent_id != null ? String(node.parent_id) : null;
    if (!parentKey || !byId.has(parentKey)) {
      roots.push(node);
      return;
    }
    byId.get(parentKey).children.push(node);
  });

  const assignDepth = (nodes, depth) => {
    nodes.sort(compareLineageOrder);
    nodes.forEach((node) => {
      node.depth = depth;
      assignDepth(node.children, depth + 1);
    });
  };
  assignDepth(roots, 0);

  return roots;
}

/** Flatten a forest into an ordered list, preserving tree order. */
export function flattenForest(forest) {
  const out = [];
  const walk = (nodes) => {
    nodes.forEach((node) => {
      out.push(node);
      if (node.children?.length) walk(node.children);
    });
  };
  walk(forest);
  return out;
}

/** Collect the id of a node plus all of its descendants. */
export function collectSubtreeIds(node, acc = new Set()) {
  if (!node) return acc;
  acc.add(String(node.id));
  (node.children || []).forEach((child) => collectSubtreeIds(child, acc));
  return acc;
}

/**
 * Given a flat enriched list and a focus id, return the relevant slice for an
 * embedded view: the focus node, its full ancestor chain, and its descendants.
 */
export function sliceLineageForFocus(items, focusId) {
  if (!focusId) return items;
  const byId = new Map(items.map((item) => [String(item.id), item]));
  const focus = byId.get(String(focusId));
  if (!focus) return items;

  const keep = new Set();

  // Ancestors (walk up).
  let cursor = focus;
  while (cursor) {
    keep.add(String(cursor.id));
    const parentKey = cursor.parent_id != null ? String(cursor.parent_id) : null;
    cursor = parentKey ? byId.get(parentKey) : null;
  }

  // Descendants (walk down).
  const childrenByParent = new Map();
  items.forEach((item) => {
    const parentKey = item.parent_id != null ? String(item.parent_id) : null;
    if (!parentKey) return;
    if (!childrenByParent.has(parentKey)) childrenByParent.set(parentKey, []);
    childrenByParent.get(parentKey).push(item);
  });
  const stack = [String(focusId)];
  while (stack.length) {
    const current = stack.pop();
    keep.add(current);
    (childrenByParent.get(current) || []).forEach((child) => stack.push(String(child.id)));
  }

  return items.filter((item) => keep.has(String(item.id)));
}

const PRIMARY_METRIC_KEYS = ['temperature', 'humidity'];

/**
 * Reduce a device's latest-per-probe telemetry entries into a flat metric map
 * keyed by normalized metric name, keeping the most recent reading per metric.
 */
export function reduceLatestEntriesToMetrics(entries, accumulator = {}) {
  if (!Array.isArray(entries)) return accumulator;

  entries.forEach((entry) => {
    const timestamp = entry?.timestamp || entry?.received_at || null;
    const measurements = entry?.measurements;
    if (!measurements || typeof measurements !== 'object') return;

    Object.entries(measurements).forEach(([metricKey, raw]) => {
      const key = normalizeMetricKey(metricKey);
      if (!key) return;

      let value = raw;
      let unit = '';
      if (raw && typeof raw === 'object') {
        value = raw.value;
        unit = typeof raw.unit === 'string' ? raw.unit : '';
      }
      if (typeof value !== 'number' || !Number.isFinite(value)) return;

      const existing = accumulator[key];
      if (existing && pickLatestIso(existing.timestamp, timestamp) === existing.timestamp) {
        return;
      }
      accumulator[key] = { key, label: metricKey, value, unit, timestamp };
    });
  });

  return accumulator;
}

/** Pick the most relevant metrics (temp/humidity first) for compact display. */
export function pickPrimaryMetrics(metricMap, limit = 2) {
  if (!metricMap) return [];
  const ordered = [];
  PRIMARY_METRIC_KEYS.forEach((key) => {
    if (metricMap[key]) ordered.push(metricMap[key]);
  });
  Object.values(metricMap).forEach((metric) => {
    if (!PRIMARY_METRIC_KEYS.includes(metric.key) && ordered.length < limit) {
      ordered.push(metric);
    }
  });
  return ordered.slice(0, limit);
}
