import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  GitBranch,
  GripHorizontal,
  Link2,
  LocateFixed,
  Minus,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { computeDifficultyBreakdown, DIFFICULTY_LEVELS, DIFFICULTY_STYLES } from "./RoadmapDifficultyStats";

export const CARD_WIDTH = 232;
export const CARD_HEIGHT = 104;

/**
 * Clean topological layered layout for DAG / tree roadmaps so branches never overlap.
 */
export function computeAutoTreeLayout(nodes = [], edges = []) {
  if (!nodes.length) return [];

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const inDegree = new Map();
  const childrenMap = new Map();

  nodes.forEach((n) => {
    inDegree.set(n.id, 0);
    childrenMap.set(n.id, []);
  });

  edges.forEach((e) => {
    if (byId.has(e.source) && byId.has(e.target) && e.source !== e.target) {
      childrenMap.get(e.source).push(e.target);
      inDegree.set(e.target, (inDegree.get(e.target) || 0) + 1);
    }
  });

  // Topological level calculation using longest path from any root
  const levelMap = new Map();
  const queue = [];
  const tempIn = new Map(inDegree);

  nodes.forEach((n) => {
    if ((tempIn.get(n.id) || 0) === 0) {
      levelMap.set(n.id, 0);
      queue.push(n.id);
    }
  });

  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    const currLvl = levelMap.get(curr) || 0;
    for (const nxt of childrenMap.get(curr) || []) {
      const candidateLvl = currLvl + 1;
      if ((levelMap.get(nxt) || 0) < candidateLvl) {
        levelMap.set(nxt, candidateLvl);
      }
      tempIn.set(nxt, (tempIn.get(nxt) || 1) - 1);
      if (tempIn.get(nxt) === 0) {
        queue.push(nxt);
      }
    }
  }

  // Fallback for any disconnected/cyclic nodes
  let maxLvl = 0;
  nodes.forEach((n) => {
    if (!levelMap.has(n.id)) levelMap.set(n.id, 0);
    maxLvl = Math.max(maxLvl, levelMap.get(n.id) || 0);
  });

  const rows = Array.from({ length: maxLvl + 1 }, () => []);
  const sortedByOrder = [...nodes].sort(
    (a, b) => (a.order_index ?? 0) - (b.order_index ?? 0)
  );
  sortedByOrder.forEach((n) => {
    rows[levelMap.get(n.id) || 0].push(n);
  });

  const xGap = 52;
  const yGap = 86;
  const centerX = 480;
  const posById = new Map();

  rows.forEach((rowNodes, lvl) => {
    const totalRowW =
      rowNodes.length * CARD_WIDTH + Math.max(0, rowNodes.length - 1) * xGap;
    const startX = centerX - totalRowW / 2;
    const y = 44 + lvl * (CARD_HEIGHT + yGap);
    rowNodes.forEach((node, idx) => {
      posById.set(node.id, {
        x: Math.round(startX + idx * (CARD_WIDTH + xGap)),
        y: Math.round(y),
      });
    });
  });

  return nodes.map((n) => ({
    ...n,
    ...(posById.get(n.id) || { x: n.x, y: n.y }),
  }));
}

export default function RoadmapDiagramCanvas({
  nodes = [],
  edges = [],
  mode = "student", // "admin" | "student"
  fitTrigger = "",
  selectedNodeId = null,
  selectedEdgeId = null,
  linkingFromId = null,
  placeMode = false,
  onSelectNode,
  onSelectEdge,
  onMoveNode,
  onAddChildBranch,
  onStartLinkFrom,
  onCompleteLinkTo,
  onDeleteNode,
  onDeleteEdge,
  onCanvasPlaceAt,
  heightClass = "h-[540px] lg:h-[620px]",
}) {
  const containerRef = useRef(null);
  const [zoom, setZoom] = useState(0.95);
  const [pan, setPan] = useState({ x: 40, y: 24 });
  const [hoveredNodeId, setHoveredNodeId] = useState(null);
  const [dragState, setDragState] = useState(null); // { type: "node" | "pan", nodeId?, startX, startY, origX, origY }

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  // Fit diagram neatly into container viewport
  const fitView = useCallback(() => {
    if (!containerRef.current || nodes.length === 0) {
      setZoom(0.95);
      setPan({ x: 40, y: 24 });
      return;
    }
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width < 50 || rect.height < 50) return;
    const cw = Math.max(240, rect.width - 32);

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    nodes.forEach((n) => {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + CARD_WIDTH);
      maxY = Math.max(maxY, n.y + CARD_HEIGHT + (mode === "admin" ? 36 : 0));
    });

    const topReserve = 66;
    const availH = Math.max(200, rect.height - topReserve - 24);
    const contentW = Math.max(200, maxX - minX);
    const contentH = Math.max(120, maxY - minY);
    const scaleX = cw / contentW;
    const scaleY = availH / contentH;
    const nextZoom = Math.min(1.04, Math.max(0.34, Math.min(scaleX, scaleY) * 0.92));

    const scaledW = contentW * nextZoom;
    const scaledH = contentH * nextZoom;
    const offsetX = Math.round((rect.width - scaledW) / 2 - minX * nextZoom);
    const offsetY = Math.round(
      topReserve + Math.max(8, (availH - scaledH) / 2) - minY * nextZoom
    );

    setZoom(Number(nextZoom.toFixed(2)));
    setPan({ x: offsetX, y: offsetY });
  }, [nodes, mode]);

  const fitViewRef = useRef(fitView);
  fitViewRef.current = fitView;

  // Auto-fit when roadmap data loads, track switches, or Auto-Arrange increments fitTrigger
  const lastFitRef = useRef("");
  useEffect(() => {
    if (nodes.length === 0) {
      lastFitRef.current = "";
      return undefined;
    }
    const key = `${fitTrigger}:${nodes.length > 0 ? "1" : "0"}`;
    if (lastFitRef.current !== key) {
      lastFitRef.current = key;
      const id = requestAnimationFrame(() => fitViewRef.current());
      const timer = setTimeout(() => fitViewRef.current(), 60);
      return () => {
        cancelAnimationFrame(id);
        clearTimeout(timer);
      };
    }
    return undefined;
  }, [nodes.length, fitTrigger]);

  // Re-fit when container width changes cleanly across desktop / tablet / mobile breakpoints
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    let lastW = 0;
    let rafId = 0;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.round(entry.contentRect.width);
      if (w < 50) return;
      if (lastW === 0 || Math.abs(w - lastW) > 20) {
        lastW = w;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => fitViewRef.current());
      }
    });
    ro.observe(el);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!dragState) return undefined;
    const onMove = (e) => {
      const dx = e.clientX - dragState.startX;
      const dy = e.clientY - dragState.startY;
      if (dragState.type === "pan") {
        setPan({
          x: dragState.origX + dx,
          y: dragState.origY + dy,
        });
      } else if (dragState.type === "node" && onMoveNode) {
        onMoveNode(
          dragState.nodeId,
          Math.round(dragState.origX + dx / zoom),
          Math.round(dragState.origY + dy / zoom)
        );
      }
    };
    const onUp = () => setDragState(null);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragState, onMoveNode, zoom]);

  const handleBackgroundPointerDown = (e) => {
    if (e.target.closest("[data-roadmap-node]") || e.target.closest("[data-roadmap-control]")) {
      return;
    }
    if (mode === "admin" && placeMode && onCanvasPlaceAt && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const logicalX = Math.round((e.clientX - rect.left - pan.x) / zoom - CARD_WIDTH / 2);
      const logicalY = Math.round((e.clientY - rect.top - pan.y) / zoom - CARD_HEIGHT / 2);
      onCanvasPlaceAt(logicalX, logicalY);
      return;
    }
    onSelectEdge?.(null);
    setDragState({
      type: "pan",
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    });
  };

  const handleNodePointerDown = (e, node) => {
    e.stopPropagation();
    if (mode === "admin" && linkingFromId) {
      if (linkingFromId !== node.id) {
        onCompleteLinkTo?.(node.id);
      }
      return;
    }
    onSelectNode?.(node.id);
    if (mode === "admin") {
      setDragState({
        type: "node",
        nodeId: node.id,
        startX: e.clientX,
        startY: e.clientY,
        origX: node.x,
        origY: node.y,
      });
    }
  };

  // Compute SVG bounding dimensions safely large enough for all nodes
  const svgBounds = useMemo(() => {
    let maxX = 1600;
    let maxY = 1400;
    let minX = -400;
    let minY = -200;
    nodes.forEach((n) => {
      minX = Math.min(minX, n.x - 160);
      minY = Math.min(minY, n.y - 160);
      maxX = Math.max(maxX, n.x + CARD_WIDTH + 240);
      maxY = Math.max(maxY, n.y + CARD_HEIGHT + 240);
    });
    return {
      minX,
      minY,
      w: maxX - minX,
      h: maxY - minY,
    };
  }, [nodes]);

  const activeFocusId = hoveredNodeId || selectedNodeId;

  return (
    <div
      ref={containerRef}
      onPointerDown={handleBackgroundPointerDown}
      style={{
        backgroundImage:
          "radial-gradient(circle, rgba(14, 165, 233, 0.2) 1.3px, transparent 1.3px)",
        backgroundSize: `${Math.round(22 * zoom)}px ${Math.round(22 * zoom)}px`,
        backgroundPosition: `${pan.x}px ${pan.y}px`,
        touchAction: "none",
      }}
      className={`relative w-full overflow-hidden rounded-2xl border border-sky-200/90 bg-gradient-to-br from-slate-50 via-white to-sky-50/40 shadow-inner ${heightClass} ${
        placeMode && mode === "admin"
          ? "cursor-crosshair"
          : dragState?.type === "pan"
          ? "cursor-grabbing"
          : "cursor-grab"
      }`}
    >
      {/* Top Overlay Toolbar */}
      <div
        data-roadmap-control="true"
        className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-center justify-between gap-2"
      >
        <div className="pointer-events-auto inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-sky-200/80 bg-white/95 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 shadow-sm backdrop-blur-sm">
          {mode === "admin" ? (
            placeMode ? (
              <span className="inline-flex items-center gap-1 font-bold text-sky-700">
                <Sparkles className="h-3.5 w-3.5 text-sky-600" />
                Click anywhere on the canvas to drop a new Topic node
              </span>
            ) : linkingFromId ? (
              <span className="inline-flex items-center gap-1 font-bold text-indigo-700">
                <Link2 className="h-3.5 w-3.5 text-indigo-600" />
                Click another topic node to branch from &ldquo;{nodeMap.get(linkingFromId)?.title}&rdquo;
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <GitBranch className="h-3.5 w-3.5 text-sky-600" />
                <span>Drag nodes to move • Click node to add branch or edit questions</span>
              </span>
            )
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <GitBranch className="h-3.5 w-3.5 text-sky-600" />
              <span>Click any topic to view &amp; solve ordered questions</span>
            </span>
          )}
        </div>

        <div className="pointer-events-auto inline-flex items-center gap-1 rounded-xl border border-sky-200/80 bg-white/95 p-1 shadow-sm backdrop-blur-sm">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.35, Number((z - 0.1).toFixed(2))))}
            aria-label="Zoom out"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 hover:bg-sky-50 hover:text-sky-800"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[44px] text-center font-mono text-[11px] font-bold text-slate-700">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))))}
            aria-label="Zoom in"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 hover:bg-sky-50 hover:text-sky-800"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <span className="mx-0.5 h-4 w-px bg-slate-200" />
          <button
            type="button"
            onClick={fitView}
            title="Fit roadmap to view"
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-sky-800 hover:bg-sky-50"
          >
            <LocateFixed className="h-3.5 w-3.5 text-sky-600" />
            <span>Fit</span>
          </button>
        </div>
      </div>

      {/* Transformed Logical Space */}
      <div
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: "0 0",
        }}
        className="relative h-0 w-0"
      >
        {/* SVG Branch Curves */}
        <svg
          width={svgBounds.w}
          height={svgBounds.h}
          viewBox={`${svgBounds.minX} ${svgBounds.minY} ${svgBounds.w} ${svgBounds.h}`}
          style={{ left: `${svgBounds.minX}px`, top: `${svgBounds.minY}px` }}
          className="pointer-events-none absolute overflow-visible"
        >
          <defs>
            <marker
              id="roadmap-arrow-muted"
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="3"
              orient="auto"
            >
              <path d="M0,0 L0,6 L6,3 z" fill="#94a3b8" />
            </marker>
            <marker
              id="roadmap-arrow-active"
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="3"
              orient="auto"
            >
              <path d="M0,0 L0,6 L6,3 z" fill="#0284c7" />
            </marker>
          </defs>

          {edges.map((edge) => {
            const srcNode = nodeMap.get(edge.source);
            const tgtNode = nodeMap.get(edge.target);
            if (!srcNode || !tgtNode) return null;

            const sx = srcNode.x + CARD_WIDTH / 2;
            const sy = srcNode.y + CARD_HEIGHT;
            const tx = tgtNode.x + CARD_WIDTH / 2;
            const ty = tgtNode.y - 3;

            const deltaY = Math.max(38, Math.abs(ty - sy) * 0.52);
            const d = `M ${sx} ${sy} C ${sx} ${sy + deltaY}, ${tx} ${ty - deltaY}, ${tx} ${ty}`;

            const isEdgeSelected = selectedEdgeId === edge.id;
            const isConnectedFocus =
              isEdgeSelected ||
              activeFocusId === edge.source ||
              activeFocusId === edge.target;

            const midX = (sx + tx) / 2;
            const midY = (sy + ty) / 2;

            return (
              <g key={edge.id} className={mode === "admin" ? "pointer-events-auto cursor-pointer" : ""}>
                {/* Wide hit area for easy edge clicking in Admin mode */}
                {mode === "admin" && (
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth="18"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onSelectEdge?.(isEdgeSelected ? null : edge.id);
                    }}
                  />
                )}
                <path
                  d={d}
                  fill="none"
                  stroke={isEdgeSelected ? "#e11d48" : isConnectedFocus ? "#0284c7" : "#cbd5e1"}
                  strokeWidth={isEdgeSelected ? 3 : isConnectedFocus ? 2.6 : 2}
                  strokeLinecap="round"
                  markerEnd={
                    isConnectedFocus ? "url(#roadmap-arrow-active)" : "url(#roadmap-arrow-muted)"
                  }
                  className="transition-colors duration-150"
                />
                {mode === "admin" && isEdgeSelected && (
                  <g
                    transform={`translate(${midX}, ${midY})`}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onDeleteEdge?.(edge.id);
                    }}
                  >
                    <circle r="13" fill="#e11d48" stroke="#ffffff" strokeWidth="2" />
                    <path
                      d="M -4 -4 L 4 4 M 4 -4 L -4 4"
                      stroke="#ffffff"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                  </g>
                )}
              </g>
            );
          })}
        </svg>

        {/* Interactive Node Cards */}
        {nodes.map((node, idx) => {
          const isSelected = selectedNodeId === node.id;
          const isLinkSource = linkingFromId === node.id;
          const totalQ = node.total_count ?? node.question_ids?.length ?? 0;
          const solvedQ = node.solved_count ?? 0;
          const pct = totalQ > 0 ? Math.round((solvedQ / totalQ) * 100) : 0;
          const isMastered = mode === "student" && totalQ > 0 && solvedQ === totalQ;
          const diffCounts = computeDifficultyBreakdown(node.questions || []);

          return (
            <div
              key={node.id}
              data-roadmap-node="true"
              style={{
                left: `${node.x}px`,
                top: `${node.y}px`,
                width: `${CARD_WIDTH}px`,
                minHeight: `${CARD_HEIGHT}px`,
              }}
              onPointerDown={(e) => handleNodePointerDown(e, node)}
              onMouseEnter={() => setHoveredNodeId(node.id)}
              onMouseLeave={() => setHoveredNodeId(null)}
              className={`group absolute select-none rounded-2xl border px-3.5 py-2.5 transition-shadow ${
                isLinkSource
                  ? "border-indigo-500 bg-gradient-to-br from-indigo-600 to-blue-700 text-white shadow-lg ring-4 ring-indigo-300/60"
                  : isSelected
                  ? "border-sky-500 bg-gradient-to-br from-sky-600 to-blue-700 text-white shadow-xl ring-4 ring-sky-300/60"
                  : isMastered
                  ? "border-emerald-500 bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-md hover:shadow-lg"
                  : "border-indigo-500/40 bg-gradient-to-br from-indigo-600 to-blue-700 text-white shadow-md hover:border-sky-300 hover:shadow-xl"
              } ${mode === "admin" ? "cursor-move" : "cursor-pointer"}`}
            >
              {/* Top Row: Order # + Topic Meta */}
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-md bg-white/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white/95">
                  #{idx + 1}
                  {mode === "admin" && <GripHorizontal className="h-3 w-3 opacity-80" />}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-black/20 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-100">
                  {isMastered && <CheckCircle2 className="h-3 w-3 text-emerald-300" />}
                  {mode === "student" ? `${solvedQ}/${totalQ} solved` : `${totalQ} Qs`}
                </span>
              </div>

              {/* Topic Title */}
              <p className="mt-1.5 truncate text-center text-[13px] font-extrabold tracking-tight text-white">
                {node.title}
              </p>

              {/* Micro Easy / Medium / Hard Breakdown Strip */}
              <div className="mt-1.5 flex items-center justify-center gap-1.5 font-mono text-[9.5px] font-bold">
                {DIFFICULTY_LEVELS.map((diff) => {
                  const st = DIFFICULTY_STYLES[diff];
                  const item = diffCounts[diff];
                  return (
                    <span
                      key={diff}
                      className="inline-flex items-center gap-1 rounded-md bg-black/15 px-1.5 py-0.5 text-white/95"
                      title={`${diff}: ${mode === "student" ? `${item.solved}/${item.total}` : item.total}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                      <span>
                        {st.short} {mode === "student" ? `${item.solved}/${item.total}` : item.total}
                      </span>
                    </span>
                  );
                })}
              </div>

              {/* NeetCode-style Progress Bar Track */}
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/25">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isMastered
                      ? "bg-emerald-300"
                      : mode === "student" && solvedQ > 0
                      ? "bg-emerald-400"
                      : "bg-white/75"
                  }`}
                  style={{
                    width:
                      mode === "student"
                        ? `${Math.max(solvedQ > 0 ? 10 : 0, pct)}%`
                        : totalQ > 0
                        ? "100%"
                        : "28%",
                  }}
                />
              </div>

              {/* Admin Floating Quick-Branch Controls below Selected Node */}
              {mode === "admin" && isSelected && !linkingFromId && (
                <div
                  data-roadmap-control="true"
                  onPointerDown={(e) => e.stopPropagation()}
                  className="absolute left-1/2 top-full z-30 mt-2 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-xl border border-sky-200 bg-white/95 p-1 text-slate-700 shadow-lg backdrop-blur-sm"
                >
                  <button
                    type="button"
                    onClick={() => onAddChildBranch?.(node.id)}
                    title="Create a new child topic branched from this node"
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-sky-700"
                  >
                    <Plus className="h-3 w-3" />
                    Branch
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartLinkFrom?.(node.id)}
                    title="Draw a branch arrow from this node to an existing topic"
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-bold text-indigo-800 hover:bg-indigo-100"
                  >
                    <Link2 className="h-3 w-3" />
                    Link
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteNode?.(node.id)}
                    title="Delete this topic node"
                    aria-label="Delete topic node"
                    className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 p-1 text-rose-600 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Empty Canvas State */}
      {nodes.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center">
          <div className="max-w-sm rounded-2xl border border-sky-200 bg-white/90 p-5 shadow-sm backdrop-blur-sm">
            <GitBranch className="mx-auto mb-2 h-8 w-8 text-sky-500" />
            <p className="text-sm font-bold text-slate-900">
              {mode === "admin" ? "Start Building Your Visual Roadmap" : "No Roadmap Topics Yet"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {mode === "admin"
                ? 'Click "Seed from QB Topics" above to auto-generate a branched diagram, or click "+ Add Root Topic" to create custom branches.'
                : "Your instructor hasn't published topics to this roadmap yet."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
