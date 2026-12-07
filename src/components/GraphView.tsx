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
const MIN_ZOOM = 0.45;
const MAX_ZOOM = 2.5;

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

  for (let iter = 0; iter < 90; iter++) {
    const forces: Record<string, { fx: number; fy: number }> = {};
    for (const n of nodes) {
      forces[n.id] = { fx: 0, fy: 0 };
    }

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

    for (const edge of edges) {
      const pA = positions[edge.sourceId];
      const pB = positions[edge.targetId];
      if (!pA || !pB) continue;
      const dx = pB.x - pA.x;
      const dy = pB.y - pA.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const ideal = edge.kind === 'explicit' ? 160 : 200;
      const spring = (dist - ideal) * 0.04;
      const fx = (dx / dist) * spring;
      const fy = (dy / dist) * spring;
      forces[edge.sourceId].fx += fx;
      forces[edge.sourceId].fy += fy;
      forces[edge.targetId].fx -= fx;
      forces[edge.targetId].fy -= fy;
    }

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
  const [includeAutoLinks, setIncludeAutoLinks] = useState(true);
  const { nodes, edges } = useMemo(
    () => buildKnowledgeGraph(notes, includeAutoLinks),
    [notes, includeAutoLinks],
  );
  const initialPositions = useMemo(
    () => computeInitialPositions(nodes, edges),
    [nodes, edges],
  );

  const [dragOverrides, setDragOverrides] = useState<
    Record<string, { x: number; y: number }>
  >({});
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });

  const draggingNodeRef = useRef<{ id: string; moved: boolean } | null>(null);
  const panningRef = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);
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

  const explicitCount = edges.filter((e) => e.kind === 'explicit').length;
  const autoCount = edges.filter((e) => e.kind === 'auto').length;
  const orphanCount = nodes.filter((n) => n.degree === 0).length;

  const toWorldCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const svgX = ((clientX - rect.left) / rect.width) * CANVAS_WIDTH;
    const svgY = ((clientY - rect.top) / rect.height) * CANVAS_HEIGHT;
    return {
      x: (svgX - pan.x) / zoom,
      y: (svgY - pan.y) / zoom,
    };
  };

  const handlePointerDownCanvas = (event: React.PointerEvent<SVGSVGElement>) => {
    if (draggingNodeRef.current) return;
    panningRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      originX: pan.x,
      originY: pan.y,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (draggingNodeRef.current) {
      const coords = toWorldCoords(event.clientX, event.clientY);
      if (!coords) return;
      draggingNodeRef.current.moved = true;
      const nodeId = draggingNodeRef.current.id;
      setDragOverrides((prev) => ({
        ...prev,
        [nodeId]: { x: coords.x, y: coords.y },
      }));
      return;
    }

    if (panningRef.current && svgRef.current) {
      const rect = svgRef.current.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const scaleX = CANVAS_WIDTH / rect.width;
      const scaleY = CANVAS_HEIGHT / rect.height;
      const dx = (event.clientX - panningRef.current.startX) * scaleX;
      const dy = (event.clientY - panningRef.current.startY) * scaleY;
      setPan({
        x: panningRef.current.originX + dx,
        y: panningRef.current.originY + dy,
      });
    }
  };

  const handlePointerUp = () => {
    draggingNodeRef.current = null;
    panningRef.current = null;
  };

  const handleWheel = (event: React.WheelEvent<SVGSVGElement>) => {
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.12 : 0.9;
    setZoom((prev) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((prev * factor).toFixed(2)))));
  };

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setDragOverrides({});
  };

  return (
    <section className="graph-pane" aria-label="Knowledge Graph">
      <header className="graph-header">
        <div>
          <h2>Knowledge Graph</h2>
          <p className="graph-stats">
            {nodes.length} notes · {explicitCount} wiki links · {autoCount} auto-discovered · {orphanCount} unlinked
          </p>
        </div>
        <div className="graph-actions">
          <label className="graph-toggle-label">
            <input
              type="checkbox"
              checked={includeAutoLinks}
              onChange={(e) => setIncludeAutoLinks(e.target.checked)}
            />
            <span>Auto-links</span>
          </label>
          <div className="view-mode-group" role="group" aria-label="Graph zoom controls">
            <button
              type="button"
              className="mode-btn"
              title="Zoom out"
              onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Number((z * 0.85).toFixed(2))))}
            >
              −
            </button>
            <button
              type="button"
              className="mode-btn"
              title="Reset zoom & layout"
              onClick={handleResetView}
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              className="mode-btn"
              title="Zoom in"
              onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Number((z * 1.15).toFixed(2))))}
            >
              +
            </button>
          </div>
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
          <>
            <svg
            ref={svgRef}
            className="graph-svg"
            viewBox={`0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`}
            onPointerDown={handlePointerDownCanvas}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            onWheel={handleWheel}
          >
            <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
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
                    className={`graph-edge kind-${edge.kind} ${isHighlighted ? 'is-highlighted' : 'is-dimmed'}`}
                  >
                    {edge.kind === 'auto' && edge.sharedEntities && (
                      <title>Auto-linked via: {edge.sharedEntities.join(', ')}</title>
                    )}
                  </line>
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
                      draggingNodeRef.current = { id: node.id, moved: false };
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (draggingNodeRef.current?.moved) return;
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
            </g>
          </svg>
          <div className="graph-legend">
            <span><i className="legend-line is-solid" /> Wiki Link</span>
            <span><i className="legend-line is-dashed" /> Auto-discovered</span>
            <span>Scroll to zoom · Drag background to pan · Click node to open</span>
          </div>
          </>
        )}
      </div>
    </section>
  );
}
