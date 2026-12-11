import { useEffect, useId, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, GitBranch, Maximize2, Plus, RotateCcw, Trash2, X, ZoomIn, ZoomOut } from "lucide-react";

const NODE_SHAPE_META = {
  start_end: { label: "Start / End", fill: "#ecfeff", stroke: "#0891b2", text: "#155e75", rx: 22 },
  process: { label: "Process", fill: "#f0f9ff", stroke: "#0284c7", text: "#0c4a6e", rx: 10 },
  decision: { label: "Decision", fill: "#fefce8", stroke: "#ca8a04", text: "#713f12", rx: 4 },
  service: { label: "API / Service", fill: "#eef2ff", stroke: "#4f46e5", text: "#312e81", rx: 12 },
  database: { label: "Database", fill: "#ecfdf5", stroke: "#059669", text: "#065f46", rx: 14 },
};

function computeDiagramLayout(nodes, edges, direction = "LR") {
  const safeNodes = Array.isArray(nodes) ? nodes : [];
  if (safeNodes.length === 0) return { laidOut: [], width: 400, height: 180 };

  const outMap = new Map();
  const inDegree = new Map();
  safeNodes.forEach((n) => {
    outMap.set(n.id, []);
    inDegree.set(n.id, 0);
  });

  (edges || []).forEach((e) => {
    if (e.from && e.to && outMap.has(e.from) && inDegree.has(e.to) && e.from !== e.to) {
      outMap.get(e.from).push(e.to);
      inDegree.set(e.to, (inDegree.get(e.to) || 0) + 1);
    }
  });

  const levelMap = new Map();
  const visiting = new Set();
  const getLevel = (id) => {
    if (levelMap.has(id)) return levelMap.get(id);
    if (visiting.has(id)) return 0;
    visiting.add(id);
    let maxLvl = 0;
    for (const [src, targets] of outMap.entries()) {
      if (targets.includes(id)) {
        maxLvl = Math.max(maxLvl, getLevel(src) + 1);
      }
    }
    visiting.delete(id);
    levelMap.set(id, maxLvl);
    return maxLvl;
  };
  safeNodes.forEach((n) => getLevel(n.id));

  const byLvl = new Map();
  safeNodes.forEach((n) => {
    const l = levelMap.get(n.id) || 0;
    if (!byLvl.has(l)) byLvl.set(l, []);
    byLvl.get(l).push(n);
  });

  const levels = Array.from(byLvl.keys()).sort((a, b) => a - b);
  const boxW = 156;
  const boxH = 54;
  const gapMajor = 74;
  const gapMinor = 32;
  const pad = 28;

  const maxPerLvl = Math.max(...levels.map((l) => byLvl.get(l).length), 1);
  const posMap = new Map();

  if (direction === "TB") {
    const totalW = Math.max(360, maxPerLvl * boxW + (maxPerLvl - 1) * gapMinor + pad * 2);
    levels.forEach((l, li) => {
      const grp = byLvl.get(l);
      const grpW = grp.length * boxW + (grp.length - 1) * gapMinor;
      let startX = Math.round((totalW - grpW) / 2);
      const y = pad + li * (boxH + gapMajor);
      grp.forEach((n) => {
        posMap.set(n.id, { ...n, x: startX, y, w: boxW, h: boxH });
        startX += boxW + gapMinor;
      });
    });
    const totalH = pad * 2 + levels.length * boxH + Math.max(0, levels.length - 1) * gapMajor;
    return { laidOut: Array.from(posMap.values()), posMap, width: totalW, height: totalH };
  }

  // Left-to-Right
  const totalH = Math.max(180, maxPerLvl * boxH + (maxPerLvl - 1) * gapMinor + pad * 2);
  levels.forEach((l, li) => {
    const grp = byLvl.get(l);
    const grpH = grp.length * boxH + (grp.length - 1) * gapMinor;
    let startY = Math.round((totalH - grpH) / 2);
    const x = pad + li * (boxW + gapMajor);
    grp.forEach((n) => {
      posMap.set(n.id, { ...n, x, y: startY, w: boxW, h: boxH });
      startY += boxH + gapMinor;
    });
  });
  const totalW = Math.max(400, pad * 2 + levels.length * boxW + Math.max(0, levels.length - 1) * gapMajor);
  return { laidOut: Array.from(posMap.values()), posMap, width: totalW, height: totalH };
}

function DiagramSvgCanvas({ layout, edges, direction, markerId, svgStyle, className = "mx-auto block w-full" }) {
  return (
    <svg
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      style={svgStyle}
      className={className}
    >
      <defs>
        <marker
          id={markerId}
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#0284c7" />
        </marker>
      </defs>

      {(edges || []).map((edge, idx) => {
        const src = layout.posMap?.get(edge.from);
        const dst = layout.posMap?.get(edge.to);
        if (!src || !dst) return null;

        let x1, y1, x2, y2, pathD, lx, ly;
        if (direction === "TB") {
          x1 = src.x + src.w / 2;
          y1 = src.y + src.h;
          x2 = dst.x + dst.w / 2;
          y2 = dst.y;
          const midY = (y1 + y2) / 2;
          pathD = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
          lx = (x1 + x2) / 2;
          ly = midY;
        } else {
          x1 = src.x + src.w;
          y1 = src.y + src.h / 2;
          x2 = dst.x;
          y2 = dst.y + dst.h / 2;
          const midX = (x1 + x2) / 2;
          pathD = `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;
          lx = midX;
          ly = (y1 + y2) / 2 - 6;
        }

        return (
          <g key={`${edge.from}_${edge.to}_${idx}`}>
            <path
              d={pathD}
              fill="none"
              stroke="#0284c7"
              strokeWidth="2"
              markerEnd={`url(#${markerId})`}
            />
            {edge.label && (
              <g>
                <rect
                  x={lx - Math.min(46, edge.label.length * 3.5 + 8)}
                  y={ly - 10}
                  width={Math.min(92, edge.label.length * 7 + 16)}
                  height={18}
                  rx="6"
                  fill="#ffffff"
                  stroke="#bae6fd"
                  strokeWidth="1"
                />
                <text
                  x={lx}
                  y={ly + 3}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="600"
                  fill="#0369a1"
                >
                  {edge.label.slice(0, 16)}
                </text>
              </g>
            )}
          </g>
        );
      })}

      {layout.laidOut.map((node) => {
        const style = NODE_SHAPE_META[node.shape] || NODE_SHAPE_META.process;
        const cx = node.x + node.w / 2;
        const cy = node.y + node.h / 2;

        return (
          <g key={node.id}>
            {node.shape === "decision" ? (
              <polygon
                points={`${cx},${node.y - 4} ${node.x + node.w + 4},${cy} ${cx},${node.y + node.h + 4} ${node.x - 4},${cy}`}
                fill={style.fill}
                stroke={style.stroke}
                strokeWidth="2"
              />
            ) : (
              <rect
                x={node.x}
                y={node.y}
                width={node.w}
                height={node.h}
                rx={style.rx}
                fill={style.fill}
                stroke={style.stroke}
                strokeWidth="2"
              />
            )}
            <text
              x={cx}
              y={cy + 4}
              textAnchor="middle"
              fontSize="12"
              fontWeight="700"
              fill={style.text}
            >
              {(node.label || "Node").slice(0, 20)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function DiagramRenderer({ data = {} }) {
  const {
    diagram_type = "flowchart",
    direction = "LR",
    title = "",
    nodes = [],
    edges = [],
  } = data || {};

  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [expanded, setExpanded] = useState(false);
  const [zoom, setZoom] = useState(1.25);

  useEffect(() => {
    if (!expanded) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [expanded]);

  const layout = useMemo(
    () => computeDiagramLayout(nodes, edges, direction),
    [nodes, edges, direction]
  );

  const canvasBgStyle = {
    backgroundColor: "#f8fbff",
    backgroundImage: "radial-gradient(#bae6fd 1px, transparent 1px)",
    backgroundSize: "16px 16px",
  };

  const displayTitle =
    title || (diagram_type === "architecture" ? "System Architecture" : "Flowchart Diagram");

  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-sky-200/90 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-100 bg-gradient-to-r from-sky-50/90 via-white to-blue-50/50 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-sky-600" />
            <span className="text-xs font-bold text-slate-900">{displayTitle}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-sky-200 bg-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-700">
              {diagram_type === "architecture" ? "Architecture" : "Flowchart"} • {direction}
            </span>
            {nodes.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setZoom(1.25);
                  setExpanded(true);
                }}
                aria-label="Expand diagram fullscreen"
                title="Expand flowchart"
                className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-sky-700 transition-colors hover:border-sky-300 hover:bg-sky-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span>Expand</span>
              </button>
            )}
          </div>
        </div>

        {nodes.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Add nodes to visualize this diagram.
          </div>
        ) : (
          <div className="overflow-x-auto p-3" style={canvasBgStyle}>
            <DiagramSvgCanvas
              layout={layout}
              edges={edges}
              direction={direction}
              markerId={`lms-diagram-inline-${uid}`}
              svgStyle={{ minWidth: `${Math.min(layout.width, 620)}px`, maxHeight: "380px" }}
            />
          </div>
        )}
      </div>

      {expanded &&
        (typeof document !== "undefined"
          ? createPortal(
              <div
                className="animate-fade-in fixed inset-0 z-50 flex flex-col bg-sky-950/35 p-2 backdrop-blur-[2px] sm:p-5"
                role="dialog"
                aria-modal="true"
                aria-label={`Expanded ${displayTitle}`}
                onClick={() => setExpanded(false)}
              >
                <div
                  className="animate-scale-in flex h-full w-full flex-col overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-2xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-100 bg-gradient-to-r from-sky-50 via-white to-blue-50/70 px-4 py-3 sm:px-6">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <GitBranch className="h-4.5 w-4.5 shrink-0 text-sky-600" />
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-extrabold text-slate-900 sm:text-base">
                          {displayTitle}
                        </h3>
                        <p className="text-[11px] font-medium text-slate-500">
                          {diagram_type === "architecture" ? "Architecture" : "Flowchart"} • {direction} • {nodes.length} nodes
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.2).toFixed(2))))}
                        aria-label="Zoom out diagram"
                        title="Zoom out"
                        className="rounded-lg border border-sky-200 bg-white p-1.5 text-slate-700 hover:bg-sky-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                      >
                        <ZoomOut className="h-4 w-4" />
                      </button>
                      <span className="min-w-[50px] text-center font-mono text-xs font-bold text-sky-800">
                        {Math.round(zoom * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.2).toFixed(2))))}
                        aria-label="Zoom in diagram"
                        title="Zoom in"
                        className="rounded-lg border border-sky-200 bg-white p-1.5 text-slate-700 hover:bg-sky-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                      >
                        <ZoomIn className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setZoom(1.25)}
                        aria-label="Reset diagram zoom"
                        title="Reset zoom"
                        className="rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-sky-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpanded(false)}
                        aria-label="Close expanded diagram"
                        title="Close (Esc)"
                        className="ml-1 inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                      >
                        <X className="h-4 w-4" />
                        <span className="hidden sm:inline">Close</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 overflow-auto p-4 sm:p-6" style={canvasBgStyle}>
                    <div className="flex min-h-full min-w-full items-center justify-center">
                      <DiagramSvgCanvas
                        layout={layout}
                        edges={edges}
                        direction={direction}
                        markerId={`lms-diagram-expanded-${uid}`}
                        className="block shrink-0"
                        svgStyle={{
                          width: `${Math.round(layout.width * zoom)}px`,
                          height: `${Math.round(layout.height * zoom)}px`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>,
              document.body
            )
          : null)}
    </>
  );
}

export function DiagramBlockEditor({ data, onChange }) {
  const nodes = Array.isArray(data?.nodes) ? data.nodes : [];
  const edges = Array.isArray(data?.edges) ? data.edges : [];

  const updateField = (patch) => onChange({ ...data, ...patch });

  const addNode = () => {
    const id = `n${Date.now().toString(36).slice(-4)}`;
    updateField({
      nodes: [...nodes, { id, label: `Step ${nodes.length + 1}`, shape: "process" }],
    });
  };

  const updateNode = (idx, patch) => {
    const next = nodes.map((n, i) => (i === idx ? { ...n, ...patch } : n));
    updateField({ nodes: next });
  };

  const removeNode = (idx) => {
    const removed = nodes[idx];
    const nextNodes = nodes.filter((_, i) => i !== idx);
    const nextEdges = removed
      ? edges.filter((e) => e.from !== removed.id && e.to !== removed.id)
      : edges;
    updateField({ nodes: nextNodes, edges: nextEdges });
  };

  const addEdge = () => {
    if (nodes.length < 2) return;
    updateField({
      edges: [...edges, { from: nodes[0].id, to: nodes[1].id, label: "" }],
    });
  };

  const updateEdge = (idx, patch) => {
    updateField({
      edges: edges.map((e, i) => (i === idx ? { ...e, ...patch } : e)),
    });
  };

  const removeEdge = (idx) => {
    updateField({ edges: edges.filter((_, i) => i !== idx) });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <input
          type="text"
          value={data?.title || ""}
          onChange={(e) => updateField({ title: e.target.value })}
          placeholder="Diagram Title (e.g. Auth Architecture)"
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-sky-500 focus:outline-none sm:col-span-1"
        />
        <select
          value={data?.diagram_type || "flowchart"}
          onChange={(e) => updateField({ diagram_type: e.target.value })}
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold focus:border-sky-500 focus:outline-none"
        >
          <option value="flowchart">Flowchart Diagram</option>
          <option value="architecture">System Architecture</option>
        </select>
        <select
          value={data?.direction || "LR"}
          onChange={(e) => updateField({ direction: e.target.value })}
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold focus:border-sky-500 focus:outline-none"
        >
          <option value="LR">Horizontal (Left → Right)</option>
          <option value="TB">Vertical (Top → Bottom)</option>
        </select>
      </div>

      {/* Nodes */}
      <div className="space-y-2 rounded-xl border border-sky-100 bg-sky-50/40 p-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
            Nodes ({nodes.length})
          </span>
          <button
            type="button"
            onClick={addNode}
            className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-50"
          >
            <Plus className="h-3.5 w-3.5" /> Add Node
          </button>
        </div>
        <div className="space-y-2">
          {nodes.map((node, idx) => (
            <div key={node.id} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={node.label || ""}
                onChange={(e) => updateNode(idx, { label: e.target.value })}
                placeholder="Node label"
                className="min-w-0 w-full flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-sky-500 focus:outline-none sm:w-auto sm:min-w-[160px]"
              />
              <select
                value={node.shape || "process"}
                onChange={(e) => updateNode(idx, { shape: e.target.value })}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
              >
                {Object.entries(NODE_SHAPE_META).map(([k, m]) => (
                  <option key={k} value={k}>
                    {m.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => removeNode(idx)}
                aria-label="Remove node"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Connections */}
      <div className="space-y-2 rounded-xl border border-sky-100 bg-sky-50/40 p-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
            Connections ({edges.length})
          </span>
          <button
            type="button"
            disabled={nodes.length < 2}
            onClick={addEdge}
            className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-50 disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" /> Add Connection
          </button>
        </div>
        <div className="space-y-2">
          {edges.map((edge, idx) => (
            <div key={idx} className="flex flex-wrap items-center gap-2">
              <select
                value={edge.from}
                onChange={(e) => updateEdge(idx, { from: e.target.value })}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label || n.id}
                  </option>
                ))}
              </select>
              <ArrowRight className="h-3.5 w-3.5 text-sky-600" />
              <select
                value={edge.to}
                onChange={(e) => updateEdge(idx, { to: e.target.value })}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label || n.id}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={edge.label || ""}
                onChange={(e) => updateEdge(idx, { label: e.target.value })}
                placeholder="Edge label (optional)"
                className="min-w-0 w-full flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:w-auto sm:min-w-[120px]"
              />
              <button
                type="button"
                onClick={() => removeEdge(idx)}
                aria-label="Remove connection"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Live Preview */}
      <DiagramRenderer data={data} />
    </div>
  );
}
