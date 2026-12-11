import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Expand,
  GripHorizontal,
  GripVertical,
  LocateFixed,
  Minus,
  Plus,
  RotateCcw,
} from "lucide-react";
import { Modal } from "../ui/Common";

function computeSchemaMetrics(fontSize, containerWidth) {
  const baseFont = Math.min(24, Math.max(11, Number(fontSize) || 14));
  let containerScale = 1;
  if (containerWidth > 0) {
    if (containerWidth < 420) {
      containerScale = Math.max(0.86, containerWidth / 420);
    } else {
      containerScale = Math.min(1.16, 0.94 + (containerWidth - 420) / 1600);
    }
  }

  const effectiveFont = baseFont * containerScale;
  const headerFontPx = Math.round(Math.max(13, Math.min(24, effectiveFont + 1)));
  const colFontPx = Math.round(Math.max(12, Math.min(22, effectiveFont)));
  const typeFontPx = Math.round(Math.max(10, Math.min(18, effectiveFont - 2)));
  const badgeFontPx = Math.round(Math.max(9, Math.min(15, effectiveFont - 3)));
  const metaFontPx = Math.round(Math.max(10, Math.min(16, effectiveFont - 2)));

  const cardWidth = Math.round(Math.max(232, 256 + (colFontPx - 14) * 14));
  const headerHeight = Math.round(Math.max(34, headerFontPx * 2.1 + 5));
  const bodyTopPad = 4;
  const rowHeight = Math.round(Math.max(24, colFontPx * 1.85 + 3));
  const footerRowHeight = Math.round(Math.max(22, metaFontPx * 1.8 + 4));
  const colGap = Math.round(Math.max(32, 38 * containerScale));
  const rowGap = Math.round(Math.max(16, 20 * containerScale));
  const canvasPad = Math.round(Math.max(14, 18 * containerScale));

  return {
    containerScale,
    headerFontPx,
    colFontPx,
    typeFontPx,
    badgeFontPx,
    metaFontPx,
    cardWidth,
    headerHeight,
    bodyTopPad,
    rowHeight,
    footerRowHeight,
    colGap,
    rowGap,
    canvasPad,
  };
}

/**
 * Fallback pure-JS parser for CREATE TABLE DDL so Admin Editor and pre-PGlite states
 * can render interactive schema diagrams immediately from schema_sql.
 */
export function parseSchemaSqlToInspection(schemaSql, rowCountsByTable = null) {
  const sql = String(schemaSql || "").trim();
  if (!sql) return null;

  const tables = [];
  const relationships = [];
  const tableRegex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:["`]?(\w+)["`]?\.)?["`]?(\w+)["`]?\s*\(([\s\S]*?)\)\s*;/gi;
  let match;

  while ((match = tableRegex.exec(sql)) !== null) {
    const schema = match[1] || "public";
    const name = match[2];
    const body = match[3] || "";

    // Split top-level comma items outside parentheses
    const items = [];
    let buf = "";
    let depth = 0;
    let inQuote = null;
    for (let i = 0; i < body.length; i += 1) {
      const ch = body[i];
      if (ch === "'" || ch === '"') {
        inQuote = inQuote === ch ? null : inQuote === null ? ch : inQuote;
        buf += ch;
        continue;
      }
      if (!inQuote) {
        if (ch === "(") depth += 1;
        else if (ch === ")") depth = Math.max(0, depth - 1);
        else if (ch === "," && depth === 0) {
          if (buf.trim()) items.push(buf.trim());
          buf = "";
          continue;
        }
      }
      buf += ch;
    }
    if (buf.trim()) items.push(buf.trim());

    const columns = [];
    const pkCols = new Set();
    const uqCols = new Set();
    const uniqueConstraints = [];

    for (const rawLine of items) {
      const line = rawLine.replace(/\s+/g, " ").trim();
      const upper = line.toUpperCase();

      if (upper.startsWith("UNIQUE")) {
        const uMatch = line.match(/UNIQUE\s*\(([^)]+)\)/i);
        if (uMatch) {
          const cols = uMatch[1].split(",").map((c) => c.trim().replace(/["`]/g, ""));
          if (cols.length === 1) uqCols.add(cols[0]);
          else if (cols.length > 1) uniqueConstraints.push(cols);
        }
        continue;
      }
      if (upper.startsWith("PRIMARY KEY")) {
        const pMatch = line.match(/PRIMARY\s+KEY\s*\(([^)]+)\)/i);
        if (pMatch) {
          pMatch[1]
            .split(",")
            .map((c) => c.trim().replace(/["`]/g, ""))
            .forEach((c) => pkCols.add(c));
        }
        continue;
      }
      if (upper.startsWith("CHECK") || upper.startsWith("CONSTRAINT") || upper.startsWith("FOREIGN KEY")) {
        const fkTableMatch = line.match(
          /FOREIGN\s+KEY\s*\(\s*["`]?(\w+)["`]?\s*\)\s+REFERENCES\s+(?:["`]?(\w+)["`]?\.)?["`]?(\w+)["`]?\s*\(\s*["`]?(\w+)["`]?\s*\)/i
        );
        if (fkTableMatch) {
          relationships.push({
            constraintName: `fk_${name}_${fkTableMatch[1]}`,
            sourceSchema: schema,
            sourceTable: name,
            sourceColumn: fkTableMatch[1],
            targetSchema: fkTableMatch[2] || "public",
            targetTable: fkTableMatch[3],
            targetColumn: fkTableMatch[4],
          });
        }
        continue;
      }

      const colMatch = line.match(/^["`]?(\w+)["`]?\s+([A-Za-z_][A-Za-z0-9_]*(?:\s*\([^)]*\))?)(.*)$/);
      if (!colMatch) continue;
      const colName = colMatch[1];
      let colType = colMatch[2].toLowerCase().replace(/\s+/g, "");
      if (colType === "int") colType = "int";
      else if (colType === "integer") colType = "int";
      const rest = colMatch[3] || "";
      const restUpper = rest.toUpperCase();
      const isPrimaryKey = /\bPRIMARY\s+KEY\b/i.test(restUpper);
      const isNotNull = /\bNOT\s+NULL\b/i.test(restUpper) || isPrimaryKey;
      const isUnique = /\bUNIQUE\b/i.test(restUpper);

      const refMatch = rest.match(
        /REFERENCES\s+(?:["`]?(\w+)["`]?\.)?["`]?(\w+)["`]?\s*\(\s*["`]?(\w+)["`]?\s*\)/i
      );
      if (refMatch) {
        relationships.push({
          constraintName: `fk_${name}_${colName}`,
          sourceSchema: schema,
          sourceTable: name,
          sourceColumn: colName,
          targetSchema: refMatch[1] || "public",
          targetTable: refMatch[2],
          targetColumn: refMatch[3],
        });
      }

      columns.push({
        name: colName,
        dataType: colType,
        nullable: !isNotNull,
        isPrimaryKey,
        isUnique,
        isForeignKey: Boolean(refMatch),
        references: refMatch
          ? {
              schema: refMatch[1] || "public",
              table: refMatch[2],
              column: refMatch[3],
            }
          : null,
      });
    }

    for (const c of columns) {
      if (pkCols.has(c.name)) {
        c.isPrimaryKey = true;
        c.nullable = false;
      }
      if (uqCols.has(c.name)) c.isUnique = true;
    }

    const rowCnt =
      rowCountsByTable?.[name] ?? rowCountsByTable?.[name.toLowerCase()] ?? null;

    tables.push({
      schema,
      name,
      fullName: schema === "public" ? name : `${schema}.${name}`,
      columns,
      uniqueConstraints,
      rowCount: rowCnt,
    });
  }

  return tables.length > 0 ? { schemas: ["public"], tables, relationships } : null;
}

function getCardHeight(table, metrics) {
  const colCount = Math.max(1, (table.columns || []).length);
  const footerCount = (table.uniqueConstraints || []).length;
  return (
    metrics.headerHeight +
    metrics.bodyTopPad +
    colCount * metrics.rowHeight +
    8 +
    (footerCount > 0 ? footerCount * metrics.footerRowHeight + 4 : 0)
  );
}

function getLayoutColumnCount(tableCount, levelCount, containerWidth) {
  if (tableCount <= 1) return 1;
  if (containerWidth > 0 && containerWidth < 420) return 1;
  if (tableCount >= 5) {
    if (containerWidth >= 980 && levelCount >= 4) return Math.min(4, tableCount);
    return 3;
  }
  if (containerWidth > 0 && containerWidth < 720) return Math.min(2, tableCount);
  return Math.min(Math.max(1, levelCount), tableCount);
}

function computeLayeredPositions(tables, relationships, metrics, maxCols = 4) {
  if (!tables || tables.length === 0) return {};

  const outgoing = new Map();
  tables.forEach((t) => outgoing.set(t.name, new Set()));

  for (const rel of relationships || []) {
    if (rel.sourceTable && rel.targetTable && rel.sourceTable !== rel.targetTable) {
      if (outgoing.has(rel.sourceTable) && outgoing.has(rel.targetTable)) {
        outgoing.get(rel.sourceTable).add(rel.targetTable);
      }
    }
  }

  // Topological depth: roots (0 outgoing non-self FKs) -> level 0, children -> max(parent)+1
  const levelMap = new Map();
  const visiting = new Set();
  const getLevel = (name) => {
    if (levelMap.has(name)) return levelMap.get(name);
    if (visiting.has(name)) return 0;
    visiting.add(name);
    const deps = outgoing.get(name) || new Set();
    let maxParent = -1;
    for (const dep of deps) {
      maxParent = Math.max(maxParent, getLevel(dep));
    }
    visiting.delete(name);
    const lvl = maxParent + 1;
    levelMap.set(name, lvl);
    return lvl;
  };
  tables.forEach((t) => getLevel(t.name));

  const byCol = new Map();
  tables.forEach((t) => {
    const lvl = levelMap.get(t.name) || 0;
    if (!byCol.has(lvl)) byCol.set(lvl, []);
    byCol.get(lvl).push(t);
  });

  const sortedLevels = Array.from(byCol.keys()).sort((a, b) => a - b);
  let columnsList = sortedLevels.map((lvl) => byCol.get(lvl));

  const maxAllowedPerCol = maxCols > 0 ? Math.ceil(tables.length / maxCols) : tables.length;
  const needsBalancedPacking =
    maxCols > 0 &&
    (columnsList.length !== Math.min(maxCols, tables.length) ||
      columnsList.some((col) => col.length > maxAllowedPerCol));

  if (needsBalancedPacking) {
    const orderedTables = columnsList.flat();
    const targetCols = Math.max(1, Math.min(maxCols, orderedTables.length));
    const rebalanced = Array.from({ length: targetCols }, () => []);
    const perCol = Math.ceil(orderedTables.length / targetCols);
    orderedTables.forEach((tbl, idx) => {
      const colIdx = Math.min(targetCols - 1, Math.floor(idx / perCol));
      rebalanced[colIdx].push(tbl);
    });
    columnsList = rebalanced.filter((col) => col.length > 0);
  }

  const colHeights = columnsList.map((list) =>
    list.reduce((sum, t, idx) => sum + getCardHeight(t, metrics) + (idx > 0 ? metrics.rowGap : 0), 0)
  );
  const maxColHeight = Math.max(...colHeights, 320);

  const positions = {};
  columnsList.forEach((list, colIdx) => {
    const totalH = colHeights[colIdx];
    let curY = metrics.canvasPad + Math.max(0, Math.round((maxColHeight - totalH) / 2));
    const curX = metrics.canvasPad + colIdx * (metrics.cardWidth + metrics.colGap);
    for (const tbl of list) {
      positions[tbl.fullName || tbl.name] = { x: curX, y: curY };
      curY += getCardHeight(tbl, metrics) + metrics.rowGap;
    }
  });

  return positions;
}

function getColumnOffsetY(table, colName, metrics) {
  const idx = (table.columns || []).findIndex((c) => c.name === colName);
  const effectiveIdx = idx >= 0 ? idx : 0;
  return (
    metrics.headerHeight +
    metrics.bodyTopPad +
    effectiveIdx * metrics.rowHeight +
    metrics.rowHeight / 2
  );
}

function VisualizerCanvas({
  tables,
  relationships,
  rowCountsByTable,
  title,
  heightClass = "",
  initialHeight = 400,
  fillHeight = false,
  fontSize = 14,
  onOpenFullscreen,
  isFullscreen = false,
}) {
  const viewportRef = useRef(null);
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const [customHeightPx, setCustomHeightPx] = useState(initialHeight);
  const [isResizingHeight, setIsResizingHeight] = useState(false);

  const tableKeyList = useMemo(
    () => tables.map((t) => `${t.fullName || t.name}:${t.columns?.length || 0}`).join("|"),
    [tables]
  );

  const metrics = useMemo(
    () => computeSchemaMetrics(fontSize, viewportSize.width),
    [fontSize, viewportSize.width]
  );

  // Reference metrics decouple font-size setting from auto-fit zoom so + / - visibly enlarges table text
  const refMetrics = useMemo(
    () => computeSchemaMetrics(14, viewportSize.width),
    [viewportSize.width]
  );

  const levelCount = useMemo(() => {
    const outgoing = new Map();
    tables.forEach((t) => outgoing.set(t.name, new Set()));
    for (const rel of relationships || []) {
      if (rel.sourceTable && rel.targetTable && rel.sourceTable !== rel.targetTable) {
        if (outgoing.has(rel.sourceTable) && outgoing.has(rel.targetTable)) {
          outgoing.get(rel.sourceTable).add(rel.targetTable);
        }
      }
    }
    const memo = new Map();
    const visit = new Set();
    const lvl = (n) => {
      if (memo.has(n)) return memo.get(n);
      if (visit.has(n)) return 0;
      visit.add(n);
      let m = -1;
      for (const d of outgoing.get(n) || []) m = Math.max(m, lvl(d));
      visit.delete(n);
      const res = m + 1;
      memo.set(n, res);
      return res;
    };
    return Math.max(1, ...tables.map((t) => lvl(t.name) + 1));
  }, [tables, relationships]);

  const maxCols = useMemo(
    () => getLayoutColumnCount(tables.length, levelCount, viewportSize.width),
    [tables.length, levelCount, viewportSize.width]
  );

  const [positions, setPositions] = useState(() =>
    computeLayeredPositions(tables, relationships, metrics, maxCols)
  );
  const [zoom, setZoom] = useState(0.88);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [draggingNodeKey, setDraggingNodeKey] = useState(null);
  const [isPanning, setIsPanning] = useState(false);
  const [hoveredTable, setHoveredTable] = useState(null);
  const [hoveredEdgeIdx, setHoveredEdgeIdx] = useState(null);

  const dragMetaRef = useRef(null);
  const hasCustomPositionsRef = useRef(false);
  const hasManualZoomRef = useRef(false);

  // Observe container resize (split pane drag, window resize, vertical resize)
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    let rafId = null;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const w = Math.round(rect.width);
        const h = Math.round(rect.height);
        setViewportSize((prev) =>
          prev.width === w && prev.height === h ? prev : { width: w, height: h }
        );
      });
    });
    ro.observe(el);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  // Recompute positions cleanly when schema tables, font metrics, or responsive column breakpoint change
  useEffect(() => {
    if (!hasCustomPositionsRef.current) {
      setPositions(computeLayeredPositions(tables, relationships, metrics, maxCols));
    }
  }, [tableKeyList, metrics, maxCols, tables, relationships]);

  const bounds = useMemo(() => {
    let maxX = 640;
    let maxY = 420;
    for (const t of tables) {
      const k = t.fullName || t.name;
      const pos = positions[k] || { x: metrics.canvasPad, y: metrics.canvasPad };
      maxX = Math.max(maxX, pos.x + metrics.cardWidth + metrics.canvasPad);
      maxY = Math.max(maxY, pos.y + getCardHeight(t, metrics) + metrics.canvasPad);
    }
    return { width: maxX, height: maxY };
  }, [tables, positions, metrics]);

  const fitViewToContainer = useCallback(
    (overridePositions = null, fitAllExplicit = false) => {
      const el = viewportRef.current;
      if (!el || tables.length === 0) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const posSource = fitAllExplicit
        ? overridePositions || positions
        : computeLayeredPositions(tables, relationships, refMetrics, maxCols);
      const calcMetrics = fitAllExplicit ? metrics : refMetrics;

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const t of tables) {
        const k = t.fullName || t.name;
        const p = posSource[k] || { x: calcMetrics.canvasPad, y: calcMetrics.canvasPad };
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x + calcMetrics.cardWidth);
        maxY = Math.max(maxY, p.y + getCardHeight(t, calcMetrics));
      }

      const contentW = Math.max(260, maxX - minX + calcMetrics.canvasPad * 1.4);
      const contentH = Math.max(220, maxY - minY + calcMetrics.canvasPad * 1.4);
      const widthZoom = rect.width / contentW;
      const heightZoom = rect.height / contentH;

      let nextZoom;
      if (fitAllExplicit) {
        nextZoom = Math.min(1.4, Math.max(0.35, Math.min(widthZoom, heightZoom)));
      } else if (maxCols === 1 && tables.length > 2) {
        // Mobile single-column stack: fit card width crisply without shrinking height microscopic
        nextZoom = Math.min(1.0, Math.max(0.75, widthZoom));
      } else {
        const minAutoZoom = rect.width < 420 ? 0.5 : 0.56;
        const maxAutoZoom = isFullscreen ? 1.12 : 1.0;
        const rawZoom = Math.min(widthZoom, heightZoom);
        nextZoom = Math.min(maxAutoZoom, Math.max(minAutoZoom, rawZoom));
      }

      const activeFirstPos = (overridePositions || positions)[tables[0]?.fullName || tables[0]?.name] || {
        x: metrics.canvasPad,
        y: metrics.canvasPad,
      };
      const originX = fitAllExplicit || maxCols > 1 ? minX : Math.min(minX, activeFirstPos.x);
      const originY = fitAllExplicit || maxCols > 1 ? minY : Math.min(minY, activeFirstPos.y);

      const offsetX = Math.max(
        8,
        Math.round((rect.width - contentW * nextZoom) / 2 - (originX - calcMetrics.canvasPad * 0.7) * nextZoom)
      );
      const offsetY =
        maxCols === 1 && tables.length > 2 && !fitAllExplicit
          ? Math.round(12 - (originY - calcMetrics.canvasPad * 0.6) * nextZoom)
          : Math.max(
              6,
              Math.round((rect.height - contentH * nextZoom) / 2 - (originY - calcMetrics.canvasPad * 0.7) * nextZoom)
            );

      setZoom(Number(nextZoom.toFixed(2)));
      setPan({ x: offsetX, y: offsetY });
    },
    [tables, positions, relationships, refMetrics, metrics, maxCols, isFullscreen]
  );

  // Reset custom flags & re-layout when schema tables change
  useEffect(() => {
    hasCustomPositionsRef.current = false;
    hasManualZoomRef.current = false;
    const fresh = computeLayeredPositions(tables, relationships, metrics, maxCols);
    setPositions(fresh);
    const raf = requestAnimationFrame(() => fitViewToContainer(fresh, false));
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableKeyList]);

  // Responsively refit view whenever the problem pane / viewport size changes
  useEffect(() => {
    if (viewportSize.width <= 0 || hasManualZoomRef.current) return;
    const raf = requestAnimationFrame(() => fitViewToContainer(null, false));
    return () => cancelAnimationFrame(raf);
  }, [viewportSize.width, viewportSize.height, maxCols, fitViewToContainer]);

  useEffect(() => {
    const handlePointerMove = (e) => {
      const meta = dragMetaRef.current;
      if (!meta) return;
      const dx = e.clientX - meta.startX;
      const dy = e.clientY - meta.startY;
      if (meta.type === "node") {
        hasCustomPositionsRef.current = true;
        setPositions((prev) => ({
          ...prev,
          [meta.key]: {
            x: Math.max(10, Math.round(meta.origX + dx / meta.zoom)),
            y: Math.max(10, Math.round(meta.origY + dy / meta.zoom)),
          },
        }));
      } else if (meta.type === "pan") {
        setPan({
          x: Math.round(meta.origPanX + dx),
          y: Math.round(meta.origPanY + dy),
        });
      } else if (meta.type === "height") {
        setCustomHeightPx(Math.min(760, Math.max(260, Math.round(meta.origHeight + dy))));
      }
    };

    const handlePointerUp = () => {
      if (!dragMetaRef.current) return;
      dragMetaRef.current = null;
      setDraggingNodeKey(null);
      setIsPanning(false);
      setIsResizingHeight(false);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, []);

  const handleResetLayout = () => {
    hasCustomPositionsRef.current = false;
    hasManualZoomRef.current = false;
    const fresh = computeLayeredPositions(tables, relationships, metrics, maxCols);
    setPositions(fresh);
    requestAnimationFrame(() => fitViewToContainer(fresh, false));
  };

  const tableByName = useMemo(() => {
    const m = new Map();
    for (const t of tables) {
      m.set(t.name, t);
      if (t.fullName) m.set(t.fullName, t);
    }
    return m;
  }, [tables]);

  const edges = useMemo(() => {
    return (relationships || []).map((rel, idx) => {
      const srcTable = tableByName.get(rel.sourceTable);
      const tgtTable = tableByName.get(rel.targetTable);
      if (!srcTable || !tgtTable) return null;

      const srcKey = srcTable.fullName || srcTable.name;
      const tgtKey = tgtTable.fullName || tgtTable.name;
      const srcPos = positions[srcKey] || { x: 0, y: 0 };
      const tgtPos = positions[tgtKey] || { x: 0, y: 0 };

      const srcCol = (srcTable.columns || []).find((c) => c.name === rel.sourceColumn);
      const isNullable = Boolean(srcCol?.nullable);

      const srcY = srcPos.y + getColumnOffsetY(srcTable, rel.sourceColumn, metrics);
      const tgtY = tgtPos.y + getColumnOffsetY(tgtTable, rel.targetColumn, metrics);
      const isSelf = srcKey === tgtKey;

      let pathD = "";
      let forkTransform = "";
      let dotX = 0;
      let dotY = 0;

      if (isSelf) {
        const rightX = srcPos.x + metrics.cardWidth;
        const loopX = rightX + 46;
        pathD = `M ${rightX} ${srcY} C ${loopX} ${srcY}, ${loopX} ${tgtY}, ${rightX} ${tgtY}`;
        forkTransform = `translate(${rightX}, ${srcY}) rotate(180)`;
        dotX = rightX;
        dotY = tgtY;
      } else {
        const tgtCenterX = tgtPos.x + metrics.cardWidth / 2;
        const srcCenterX = srcPos.x + metrics.cardWidth / 2;
        const goRightFromTarget = srcCenterX >= tgtCenterX;

        const tgtX = goRightFromTarget ? tgtPos.x + metrics.cardWidth : tgtPos.x;
        const srcX = goRightFromTarget ? srcPos.x : srcPos.x + metrics.cardWidth;

        const dist = Math.max(40, Math.abs(srcX - tgtX) * 0.5);
        const c1x = goRightFromTarget ? tgtX + dist : tgtX - dist;
        const c2x = goRightFromTarget ? srcX - dist : srcX + dist;

        pathD = `M ${tgtX} ${tgtY} C ${c1x} ${tgtY}, ${c2x} ${srcY}, ${srcX} ${srcY}`;
        forkTransform = goRightFromTarget
          ? `translate(${srcX}, ${srcY}) rotate(0)`
          : `translate(${srcX}, ${srcY}) rotate(180)`;
        dotX = tgtX;
        dotY = tgtY;
      }

      return {
        idx,
        rel,
        srcKey,
        tgtKey,
        isNullable,
        pathD,
        forkTransform,
        dotX,
        dotY,
      };
    }).filter(Boolean);
  }, [relationships, tableByName, positions, metrics]);

  const totalRows = useMemo(
    () =>
      tables.reduce((acc, t) => {
        const cnt = rowCountsByTable?.[t.name] ?? t.rowCount ?? 0;
        return acc + Number(cnt || 0);
      }, 0),
    [tables, rowCountsByTable]
  );

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-2xl border border-sky-200/80 bg-white shadow-xs ${
        fillHeight ? "h-full min-h-[380px] flex-1" : ""
      }`}
    >
      {/* Streamlined Single-Row Schema Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-100 bg-gradient-to-r from-sky-50/80 via-white to-blue-50/50 px-3 py-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span
            className="truncate text-xs font-bold tracking-tight text-slate-900"
            title="Drag table headers to arrange layout"
          >
            {title || "Interactive Schema"}
          </span>
          <span className="rounded-full border border-sky-200/80 bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-sky-800">
            {tables.length} tables{totalRows > 0 ? ` • ${totalRows.toLocaleString()} rows` : ""}
          </span>
          <span className="hidden items-center gap-2.5 text-[10px] font-medium text-slate-500 xl:inline-flex">
            <span className="inline-flex items-center gap-1" title="Solid connector = NOT NULL Foreign Key">
              <span className="inline-block h-0.5 w-3 bg-sky-600" />
              Req
            </span>
            <span className="inline-flex items-center gap-1" title="Dashed connector = Nullable Foreign Key">
              <span className="inline-block h-0.5 w-3 border-t-2 border-dashed border-violet-600" />
              Null
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <div className="inline-flex items-center rounded-lg border border-sky-200/80 bg-white p-0.5 shadow-2xs">
            <button
              type="button"
              onClick={() => {
                hasManualZoomRef.current = true;
                setZoom((z) => Math.max(0.35, Number((z - 0.1).toFixed(2))));
              }}
              title="Zoom out"
              aria-label="Zoom out"
              className="rounded p-1 text-slate-600 transition-colors hover:bg-sky-50 hover:text-sky-800"
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="min-w-[38px] text-center font-mono text-[11px] font-bold text-slate-700">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => {
                hasManualZoomRef.current = true;
                setZoom((z) => Math.min(1.8, Number((z + 0.1).toFixed(2))));
              }}
              title="Zoom in"
              aria-label="Zoom in"
              className="rounded p-1 text-slate-600 transition-colors hover:bg-sky-50 hover:text-sky-800"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              hasManualZoomRef.current = true;
              fitViewToContainer(null, true);
            }}
            title="Fit entire schema to canvas"
            className="inline-flex items-center gap-1 rounded-lg border border-sky-200/80 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-sky-50 hover:text-sky-800"
          >
            <LocateFixed className="h-3 w-3 text-sky-600" />
            Fit
          </button>

          <button
            type="button"
            onClick={handleResetLayout}
            title="Auto-arrange table positions"
            className="inline-flex items-center gap-1 rounded-lg border border-sky-200/80 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-sky-50 hover:text-sky-800"
          >
            <RotateCcw className="h-3 w-3 text-sky-600" />
            Reset
          </button>

          {onOpenFullscreen && !isFullscreen && (
            <button
              type="button"
              onClick={onOpenFullscreen}
              title="Expand interactive visualizer full screen"
              className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs transition-all hover:from-sky-600 hover:to-blue-700"
            >
              <Expand className="h-3 w-3" />
              Expand
            </button>
          )}
        </div>
      </div>

      {/* Dotted Interactive Pan & Drag Viewport */}
      <div
        ref={viewportRef}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          setIsPanning(true);
          dragMetaRef.current = {
            type: "pan",
            startX: e.clientX,
            startY: e.clientY,
            origPanX: pan.x,
            origPanY: pan.y,
          };
        }}
        style={{
          backgroundColor: "#f8fbff",
          backgroundImage: "radial-gradient(#bae6fd 1.15px, transparent 1.15px)",
          backgroundSize: "18px 18px",
          touchAction: "none",
          height: isFullscreen || heightClass || fillHeight ? undefined : `${customHeightPx}px`,
        }}
        className={`relative w-full select-none overflow-hidden ${
          fillHeight ? "flex-1 min-h-[260px] sm:min-h-[340px]" : isFullscreen ? heightClass || "h-[74vh]" : heightClass || ""
        } ${isPanning ? "cursor-grabbing" : "cursor-grab"}`}
      >
        {/* Scaled Workspace Transform Container */}
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: "0 0",
            width: `${bounds.width}px`,
            height: `${bounds.height}px`,
          }}
          className="relative"
        >
          {/* Relationship Bezier Connector Layer */}
          <svg
            width={bounds.width}
            height={bounds.height}
            className="pointer-events-none absolute inset-0 overflow-visible"
          >
            {edges.map((edge) => {
              const isRelatedToHover =
                hoveredEdgeIdx === edge.idx ||
                (hoveredTable &&
                  (edge.srcKey === hoveredTable || edge.tgtKey === hoveredTable));
              const dimOther =
                (hoveredTable || hoveredEdgeIdx !== null) && !isRelatedToHover;
              const strokeColor = edge.isNullable
                ? isRelatedToHover
                  ? "#6d28d9"
                  : "#8b5cf6"
                : isRelatedToHover
                ? "#0369a1"
                : "#0284c7";

              return (
                <g
                  key={edge.idx}
                  style={{ opacity: dimOther ? 0.2 : 1, transition: "opacity 150ms ease" }}
                >
                  {/* Invisible wider hit target for hover */}
                  <path
                    d={edge.pathD}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={14}
                    className="pointer-events-auto cursor-pointer"
                    onPointerEnter={() => setHoveredEdgeIdx(edge.idx)}
                    onPointerLeave={() => setHoveredEdgeIdx(null)}
                  >
                    <title>
                      {edge.rel.sourceTable}.{edge.rel.sourceColumn} → {edge.rel.targetTable}.{edge.rel.targetColumn}
                    </title>
                  </path>

                  <path
                    d={edge.pathD}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={isRelatedToHover ? 2.8 : 2}
                    strokeDasharray={edge.isNullable ? "6 4" : undefined}
                    strokeLinecap="round"
                  />

                  {/* One-side (PK) connector dot */}
                  <circle cx={edge.dotX} cy={edge.dotY} r={4} fill={strokeColor} />

                  {/* Many-side (FK) crow's-foot fork */}
                  <g transform={edge.forkTransform}>
                    <line
                      x1="0"
                      y1="0"
                      x2="-11"
                      y2="-5.5"
                      stroke={strokeColor}
                      strokeWidth={isRelatedToHover ? 2.5 : 1.9}
                      strokeLinecap="round"
                    />
                    <line
                      x1="0"
                      y1="0"
                      x2="-11"
                      y2="5.5"
                      stroke={strokeColor}
                      strokeWidth={isRelatedToHover ? 2.5 : 1.9}
                      strokeLinecap="round"
                    />
                    <line
                      x1="0"
                      y1="0"
                      x2="-11"
                      y2="0"
                      stroke={strokeColor}
                      strokeWidth={isRelatedToHover ? 2.5 : 1.9}
                      strokeLinecap="round"
                    />
                  </g>
                </g>
              );
            })}
          </svg>

          {/* Draggable Table Cards */}
          {tables.map((table) => {
            const key = table.fullName || table.name;
            const pos = positions[key] || { x: metrics.canvasPad, y: metrics.canvasPad };
            const isDragging = draggingNodeKey === key;
            const isHovered = hoveredTable === key;
            const rowCnt = rowCountsByTable?.[table.name] ?? table.rowCount;
            const uniqueList = table.uniqueConstraints || [];

            return (
              <div
                key={key}
                onPointerEnter={() => setHoveredTable(key)}
                onPointerLeave={() => setHoveredTable(null)}
                onPointerDown={(e) => e.stopPropagation()}
                style={{
                  transform: `translate(${pos.x}px, ${pos.y}px)`,
                  width: `${metrics.cardWidth}px`,
                }}
                className={`absolute left-0 top-0 overflow-hidden rounded-xl border bg-white transition-shadow ${
                  isDragging
                    ? "z-30 border-sky-500 shadow-2xl ring-2 ring-sky-300"
                    : isHovered
                    ? "z-20 border-sky-400 shadow-lg ring-2 ring-sky-200/80"
                    : "z-10 border-sky-200/90 shadow-md"
                }`}
              >
                {/* Draggable Table Header */}
                <div
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.stopPropagation();
                    setDraggingNodeKey(key);
                    dragMetaRef.current = {
                      type: "node",
                      key,
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: pos.x,
                      origY: pos.y,
                      zoom,
                    };
                  }}
                  style={{ height: `${metrics.headerHeight}px` }}
                  className="flex cursor-grab items-center justify-between gap-2 bg-gradient-to-r from-sky-500 to-blue-600 px-3 text-white active:cursor-grabbing"
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <GripVertical className="h-4 w-4 shrink-0 opacity-80" />
                    <span
                      style={{ fontSize: `${metrics.headerFontPx}px`, lineHeight: 1.2 }}
                      className="truncate font-mono font-bold tracking-tight"
                    >
                      {table.name}
                    </span>
                  </div>
                  {rowCnt !== null && rowCnt !== undefined && (
                    <span
                      style={{ fontSize: `${metrics.metaFontPx}px` }}
                      className="shrink-0 rounded-md bg-white/20 px-2 py-0.5 font-mono font-bold text-white"
                    >
                      {rowCnt} rows
                    </span>
                  )}
                </div>

                {/* Column Rows */}
                <div style={{ paddingTop: `${metrics.bodyTopPad}px` }} className="divide-y divide-slate-100/90 pb-2">
                  {(table.columns || []).map((col) => {
                    const isFkHighlighted =
                      hoveredEdgeIdx !== null &&
                      edges[hoveredEdgeIdx] &&
                      ((edges[hoveredEdgeIdx].srcKey === key &&
                        edges[hoveredEdgeIdx].rel.sourceColumn === col.name) ||
                        (edges[hoveredEdgeIdx].tgtKey === key &&
                          edges[hoveredEdgeIdx].rel.targetColumn === col.name));

                    return (
                      <div
                        key={col.name}
                        style={{ height: `${metrics.rowHeight}px` }}
                        className={`flex items-center justify-between gap-2 px-3 ${
                          isFkHighlighted ? "bg-sky-50" : "hover:bg-sky-50/40"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="flex min-w-[2.2rem] shrink-0 items-center gap-0.5">
                            {col.isPrimaryKey ? (
                              <span
                                style={{ fontSize: `${metrics.badgeFontPx}px`, lineHeight: 1.2 }}
                                className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-mono font-extrabold text-amber-800"
                              >
                                PK
                              </span>
                            ) : col.isForeignKey ? (
                              <span
                                style={{ fontSize: `${metrics.badgeFontPx}px`, lineHeight: 1.2 }}
                                className="rounded border border-sky-300 bg-sky-50 px-1.5 py-0.5 font-mono font-extrabold text-sky-700"
                              >
                                FK
                              </span>
                            ) : col.isUnique ? (
                              <span
                                style={{ fontSize: `${metrics.badgeFontPx}px`, lineHeight: 1.2 }}
                                className="rounded border border-violet-300 bg-violet-50 px-1.5 py-0.5 font-mono font-extrabold text-violet-700"
                              >
                                UQ
                              </span>
                            ) : null}
                          </span>

                          <span
                            style={{ fontSize: `${metrics.colFontPx}px`, lineHeight: 1.25 }}
                            className={`truncate font-mono ${
                              col.isPrimaryKey
                                ? "font-bold text-slate-950"
                                : "font-semibold text-slate-800"
                            }`}
                            title={
                              col.references
                                ? `References ${col.references.table}.${col.references.column}`
                                : col.name
                            }
                          >
                            {col.name}
                            {col.nullable && !col.isPrimaryKey ? (
                              <span className="font-bold text-violet-600">?</span>
                            ) : null}
                          </span>
                        </div>

                        <span
                          style={{ fontSize: `${metrics.typeFontPx}px`, lineHeight: 1.2 }}
                          className="shrink-0 font-mono font-medium text-slate-500"
                        >
                          {col.dataType}
                        </span>
                      </div>
                    );
                  })}

                  {uniqueList.map((cols, ui) => (
                    <div
                      key={`uq-${ui}`}
                      style={{
                        height: `${metrics.footerRowHeight}px`,
                        fontSize: `${metrics.metaFontPx}px`,
                      }}
                      className="flex items-center px-3 font-mono font-semibold text-violet-700"
                    >
                      UNIQUE ({cols.join(", ")})
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Active Edge Hover Banner */}
        {hoveredEdgeIdx !== null && edges[hoveredEdgeIdx] && (
          <div className="pointer-events-none absolute bottom-3 left-3 z-40 rounded-lg border border-sky-300 bg-white/95 px-3 py-1.5 font-mono text-xs font-semibold text-sky-900 shadow-md backdrop-blur-xs">
            {edges[hoveredEdgeIdx].rel.sourceTable}.{edges[hoveredEdgeIdx].rel.sourceColumn} →{" "}
            {edges[hoveredEdgeIdx].rel.targetTable}.{edges[hoveredEdgeIdx].rel.targetColumn}{" "}
            <span className="text-slate-500">
              ({edges[hoveredEdgeIdx].isNullable ? "nullable FK" : "required FK"})
            </span>
          </div>
        )}
      </div>

      {/* Bottom Vertical Resize Grip for Inline Schema Visualizer */}
      {!isFullscreen && !heightClass && !fillHeight && (
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize interactive schema visualizer height"
          title="Drag vertically to resize schema visualizer height (double-click to reset)"
          onPointerDown={(e) => {
            e.preventDefault();
            setIsResizingHeight(true);
            dragMetaRef.current = {
              type: "height",
              startX: e.clientX,
              startY: e.clientY,
              origHeight: customHeightPx,
            };
          }}
          onDoubleClick={() => setCustomHeightPx(initialHeight)}
          className={`flex h-4 cursor-row-resize items-center justify-center border-t border-sky-100 transition-colors ${
            isResizingHeight ? "bg-sky-200 text-sky-900" : "bg-sky-50/70 text-sky-400 hover:bg-sky-100 hover:text-sky-700"
          }`}
        >
          <GripHorizontal className="h-3.5 w-3.5" />
        </div>
      )}
    </div>
  );
}

export default function InteractiveSchemaVisualizer({
  inspection = null,
  schemaSql = "",
  rowCountsByTable = null,
  title = "",
  heightClass = "",
  initialHeight = 400,
  fillHeight = false,
  fontSize = 14,
}) {
  const [fullscreenOpen, setFullscreenOpen] = useState(false);

  const resolvedData = useMemo(() => {
    if (inspection?.tables?.length > 0) {
      return {
        tables: inspection.tables,
        relationships: inspection.relationships || [],
      };
    }
    const parsed = parseSchemaSqlToInspection(schemaSql, rowCountsByTable);
    return parsed || { tables: [], relationships: [] };
  }, [inspection, schemaSql, rowCountsByTable]);

  if (!resolvedData.tables || resolvedData.tables.length === 0) {
    return null;
  }

  return (
    <>
      <VisualizerCanvas
        tables={resolvedData.tables}
        relationships={resolvedData.relationships}
        rowCountsByTable={rowCountsByTable}
        title={title}
        heightClass={heightClass}
        initialHeight={initialHeight}
        fillHeight={fillHeight}
        fontSize={fontSize}
        onOpenFullscreen={() => setFullscreenOpen(true)}
      />

      <Modal
        open={fullscreenOpen}
        onClose={() => setFullscreenOpen(false)}
        title={title || "Interactive Schema Visualizer"}
        subtitle="Drag tables to arrange your view, zoom, and hover relationship lines."
        maxWidth="max-w-6xl"
      >
        <VisualizerCanvas
          tables={resolvedData.tables}
          relationships={resolvedData.relationships}
          rowCountsByTable={rowCountsByTable}
          title={title}
          heightClass="h-[74vh]"
          fontSize={Math.max(15, Number(fontSize) || 15)}
          isFullscreen
        />
      </Modal>
    </>
  );
}
