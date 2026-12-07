import { useMemo, useRef, useState } from 'react';
import type { Note } from '../types/note';
import { buildKnowledgeGraph } from '../utils/links';

interface GraphViewProps {
  notes: Note[];
  activeNoteId: string | null;
  onSelectNote: (id: string) => void;
  onClose: () => void;
}

interface PositionedNode {
  id: string;
  title: string;
  pinned: boolean;
  degree: number;
  x: number;
  y: number;
}

const CANVAS_WIDTH = 900;
const CANVAS_HEIGHT = 560;

function computeInitialPositions(
  nodes: ReturnType<typeof buildKnowledgeGraph>['nodes'],
  edges: ReturnType<typeof buildKnowledgeGraph>['edges'],
): Record<string, { x: number; y: number }> {
  const positions: Record<string, { x: number; y: number }> = {};
  const count = nodes.length;
  if (count === 0) return positions;

  const cx = CANVAS_WIDTH / 2;
  const cy = CANVAS_HEIGHT / 2;
  const radius = Math.min(CANVAS_WIDTH, CANVAS_HEIGHT) * 0.34;

  nodes.forEach((node, idx) => {
    const angle = (2 * Math.PI * idx) / count - Math.PI / 2;
    positions[node.id] = {
      x: cx + Math.cos(angle) * (count === 1 ? 0 : radius),
      y: cy + Math.sin(angle) * (count === 1 ? 0 : radius),
    };
  });

  if (count <= 2) return positions;

  // Lightweight deterministic force-directed relaxation
  for (let iter = 0; iter < 90; iter++) {
    const forces: Record<string, { fx: number; fy: number }> = {};
    for (const n of nodes) {
      forces[n.id] = { fx: 0, fy: 0 };
    }

    // Repulsion between all pairs
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const dx = positions[a.id].x - positions[b.id].x;
        const dy = positions[a.id].y - positions[b.id].y;
        const distSq = dx * dx + dy * dy + 0.01;
        const dist = Math.sqrt(distSq);
        const repulse = 4200 / distSq;
        const fx = (dx / dist) * repulse;
        const fy = (dy / dist) * repulse;
        forces[a.id].fx += fx;
        forces[a.id].fy += fy;
        forces[b.id].fx -= fx;
        forces[b.id].fy -= fy;
      }
    }

    // Spring attraction along edges
    for (const edge of edges) {
      const pA = positions[edge.sourceId];
      const pB = positions[edge.targetId];
      if (!pA || !pB) continue;
      const dx = pB.x - pA.x;
      const dy = pB.y - pA.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const ideal = 165;
      const spring = (dist - ideal) * 0.04;
      const fx = (dx / dist) * spring;
      const fy = (dy / dist) * spring;
      forces[edge.sourceId].fx += fx;
      forces[edge.sourceId].fy += fy;
      forces[edge.targetId].fx -= fx;
      forces[edge.targetId].fy -= fy;
    }

    // Gentle gravity toward center + clamping
    for (const n of nodes) {
      const p = positions[n.id];
      forces[n.id].fx += (cx - p.x) * 0.012;
      forces[n.id].fy += (cy - p.y) * 0.012;

      p.x = Math.max(70, Math.min(CANVAS_WIDTH - 70, p.x + forces[n.id].fx));
      p.y = Math.max(55, Math.min(CANVAS_HEIGHT - 55, p.y + forces[n.id].fy));
    }
  }

  return positions;
}

export function GraphView({
  notes,
  activeNoteId,
  onSelectNote,
  onClose,
}: GraphViewProps) {
  const { nodes, edges } = useMemo(() => buildKnowledgeGraph(notes), [notes]);
  const initialPositions = useMemo(
    () => computeInitialPositions(nodes, edges),
    [nodes, edges],
  );

  const [dragOverrides, setDragOverrides] = useState<
    Record<string, { x: number; y: number }>
  >({});
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const draggingRef = useRef<{ id: string; moved: boolean } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const positionedNodes: PositionedNode[] = useMemo(
    () =>
      nodes.map((node) => {
        const pos = dragOverrides[node.id] ?? initialPositions[node.id] ?? { x: 450, y: 280 };
        return {
          ...node,
          x: pos.x,
          y: pos.y,
        };
      }),
    [nodes, dragOverrides, initialPositions],
  );

  const positionById = useMemo(() => {
    const map = new Map<string, PositionedNode>();
    for (const n of positionedNodes) {
      map.set(n.id, n);
    }
    return map;
  }, [positionedNodes]);

  const neighborSet = useMemo(() => {
    if (!hoveredNodeId) return null;
    const set = new Set<string>([hoveredNodeId]);
    for (const edge of edges) {
      if (edge.sourceId === hoveredNodeId) set.add(edge.targetId);
      if (edge.targetId === hoveredNodeId) set.add(edge.sourceId);
    }
    return set;
  }, [hoveredNodeId, edges]);

  const orphanCount = nodes.filter((n) => n.degree === 0).length;

  const toSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * CANVAS_WIDTH,
      y: ((clientY - rect.top) / rect.height) * CANVAS_HEIGHT,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return;
    const coords = toSvgCoords(event.clientX, event.clientY);
    if (!coords) return;
    draggingRef.current.moved = true;
    const clampedX = Math.max(50, Math.min(CANVAS_WIDTH - 50, coords.x));
    const clampedY = Math.max(40, Math.min(CANVAS_HEIGHT - 40, coords.y));
    const nodeId = draggingRef.current.id;
    setDragOverrides((prev) => ({
      ...prev,
      [nodeId]: { x: clampedX, y: clampedY },
    }));
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
  };

  return (
    <section className="graph-pane" aria-label="Knowledge Graph">
      <header className="graph-header">
        <div>
          <h2>Knowledge Graph</h2>
          <p className="graph-stats">
            {nodes.length} note{nodes.length === 1 ? '' : 's'} · {edges.length} connection
            {edges.length === 1 ? '' : 's'} · {orphanCount} unlinked
          </p>
        </div>
        <div className="graph-actions">
          <button
            type="button"
            className="ghost-btn"
            onClick={() => setDragOverrides({})}
            disabled={Object.keys(dragOverrides).length === 0}
          >
            Reset Layout
          </button>
          <button type="button" className="icon-btn" onClick={onClose}>
            Back to Editor
          </button>
        </div>
      </header>

      <div className="graph-canvas-wrap">
        {nodes.length === 0 ? (
          <div className="graph-empty">
            Create notes and link them with <code>[[Wiki Links]]</code> to visualize your Second Brain.
          </div>
        ) : (
          <svg
            ref={svgRef}
            className="graph-svg"
            viewBox={`0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
          >
            {edges.map((edge) => {
              const source = positionById.get(edge.sourceId);
              const target = positionById.get(edge.targetId);
              if (!source || !target) return null;
              const isHighlighted =
                !neighborSet ||
                (neighborSet.has(edge.sourceId) && neighborSet.has(edge.targetId));

              return (
                <line
                  key={`${edge.sourceId}-${edge.targetId}`}
                  x1={source.x}
                  y1={source.y}
                  x2={target.x}
                  y2={target.y}
                  className={`graph-edge ${isHighlighted ? 'is-highlighted' : 'is-dimmed'}`}
                />
              );
            })}

            {positionedNodes.map((node) => {
              const isActive = node.id === activeNoteId;
              const isDimmed = neighborSet !== null && !neighborSet.has(node.id);
              const radius = 8 + Math.min(node.degree, 6) * 2.2;

              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  className={`graph-node ${isActive ? 'is-active' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                  onPointerEnter={() => setHoveredNodeId(node.id)}
                  onPointerLeave={() => setHoveredNodeId(null)}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    draggingRef.current = { id: node.id, moved: false };
                  }}
                  onClick={() => {
                    if (draggingRef.current?.moved) return;
                    onSelectNote(node.id);
                    onClose();
                  }}
                >
                  <circle r={radius} />
                  <text y={radius + 15} textAnchor="middle">
                    {node.title.length > 26 ? `${node.title.slice(0, 25)}…` : node.title}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </section>
  );
}
