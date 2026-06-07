'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  useReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import styles from './lineage.module.css';
import BiosystemNode from './BiosystemNode';
import { buildFlowLayout } from './flowLayout';

const nodeTypes = { biosystem: BiosystemNode };

function matchesQuery(biosystem, query) {
  if (!query) return true;
  const q = query.toLowerCase();
  return (
    String(biosystem.label || '').toLowerCase().includes(q) ||
    String(biosystem.species || '').toLowerCase().includes(q)
  );
}

function LineageCanvas({
  items,
  focusId = null,
  embedded = false,
  direction = 'TB',
  searchQuery = '',
}) {
  const router = useRouter();
  const { fitView } = useReactFlow();
  const didInitialFit = useRef(false);

  const layout = useMemo(
    () => buildFlowLayout(items, { direction, focusId, compact: embedded }),
    [items, direction, focusId, embedded]
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(layout.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(layout.edges);

  // Re-sync when the underlying data/layout changes (live refresh, focus).
  useEffect(() => {
    setNodes(layout.nodes);
    setEdges(layout.edges);
  }, [layout, setNodes, setEdges]);

  // Apply search highlight by dimming non-matching nodes.
  useEffect(() => {
    setNodes((current) =>
      current.map((node) => {
        const dimmed = searchQuery
          ? !matchesQuery(node.data.biosystem, searchQuery)
          : false;
        if (node.data.dimmed === dimmed) return node;
        return { ...node, data: { ...node.data, dimmed } };
      })
    );
  }, [searchQuery, setNodes]);

  const handleNodeClick = useCallback(
    (_event, node) => {
      router.push(`/portal/biosystems/${node.id}`);
    },
    [router]
  );

  const handleInit = useCallback(() => {
    if (didInitialFit.current) return;
    didInitialFit.current = true;
    window.requestAnimationFrame(() => {
      fitView({ padding: embedded ? 0.18 : 0.24, duration: 600, maxZoom: 1.1 });
    });
  }, [fitView, embedded]);

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onNodeClick={handleNodeClick}
      onInit={handleInit}
      nodeTypes={nodeTypes}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable
      minZoom={0.2}
      maxZoom={1.6}
      proOptions={{ hideAttribution: true }}
      fitView
      fitViewOptions={{ padding: embedded ? 0.18 : 0.24, maxZoom: 1.1 }}
    >
      <Background variant={BackgroundVariant.Dots} gap={22} size={1.4} color="var(--portal-grid)" />
      <Controls showInteractive={false} />
      {embedded ? null : (
        <MiniMap
          pannable
          zoomable
          nodeColor={(node) => (node.data?.biosystem?._online ? 'var(--portal-accent)' : 'var(--portal-border-strong)')}
          maskColor="rgba(15, 30, 22, 0.12)"
        />
      )}
    </ReactFlow>
  );
}

export default function LineageMap(props) {
  return (
    <ReactFlowProvider>
      <LineageCanvas {...props} />
    </ReactFlowProvider>
  );
}
