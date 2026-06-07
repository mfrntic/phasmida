import dagre from '@dagrejs/dagre';

export const NODE_WIDTH = 248;
export const NODE_HEIGHT = 132;

/**
 * Convert an enriched flat biosystem list into React Flow nodes + edges with
 * positions computed by dagre. Edges follow the single `parent_id` lineage.
 *
 * @param {Array} items   enriched biosystems (carry parent_id, _online, etc.)
 * @param {object} opts
 * @param {'TB'|'LR'} [opts.direction='TB']
 * @param {string|null} [opts.focusId]  id to mark as the focused node
 * @param {boolean} [opts.compact=false] tighter spacing for embedded views
 */
export function buildFlowLayout(items, opts = {}) {
  const { direction = 'TB', focusId = null, compact = false } = opts;
  const present = new Set(items.map((item) => String(item.id)));

  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({
    rankdir: direction,
    nodesep: compact ? 24 : 42,
    ranksep: compact ? 56 : 88,
    marginx: 24,
    marginy: 24,
  });

  items.forEach((item) => {
    graph.setNode(String(item.id), { width: NODE_WIDTH, height: NODE_HEIGHT });
  });

  const edges = [];
  items.forEach((item) => {
    const parentKey = item.parent_id != null ? String(item.parent_id) : null;
    if (!parentKey || !present.has(parentKey)) return;
    graph.setEdge(parentKey, String(item.id));
    edges.push({
      id: `e-${parentKey}-${item.id}`,
      source: parentKey,
      target: String(item.id),
      type: 'smoothstep',
      animated: !!item._online,
      style: {
        stroke: item._online ? 'var(--portal-accent)' : 'var(--portal-border-strong)',
        strokeWidth: item._online ? 2.4 : 1.6,
      },
    });
  });

  dagre.layout(graph);

  const nodes = items.map((item) => {
    const pos = graph.node(String(item.id));
    return {
      id: String(item.id),
      type: 'biosystem',
      position: {
        x: (pos?.x ?? 0) - NODE_WIDTH / 2,
        y: (pos?.y ?? 0) - NODE_HEIGHT / 2,
      },
      data: {
        biosystem: item,
        focused: focusId != null && String(item.id) === String(focusId),
      },
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
    };
  });

  return { nodes, edges };
}
