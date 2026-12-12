import { useMemo } from "react";
import { CheckCircle2, ChevronDown, ChevronRight, Flame, ShieldAlert, Sparkles } from "lucide-react";

export const DIFFICULTY_LEVELS = ["Easy", "Medium", "Hard"];

export function normalizeDifficulty(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "easy") return "Easy";
  if (s === "hard") return "Hard";
  return "Medium";
}

export const DIFFICULTY_STYLES = {
  Easy: {
    label: "Easy",
    short: "E",
    text: "text-emerald-700",
    bg: "bg-emerald-50",
    border: "border-emerald-200",
    dot: "bg-emerald-500",
    bar: "bg-emerald-500",
    headerBg: "bg-gradient-to-r from-emerald-50/90 via-emerald-50/40 to-white",
    stroke: "#10b981",
    ringBg: "ring-emerald-200",
    icon: CheckCircle2,
  },
  Medium: {
    label: "Medium",
    short: "M",
    text: "text-amber-700",
    bg: "bg-amber-50",
    border: "border-amber-200",
    dot: "bg-amber-500",
    bar: "bg-amber-500",
    headerBg: "bg-gradient-to-r from-amber-50/90 via-amber-50/40 to-white",
    stroke: "#f59e0b",
    ringBg: "ring-amber-200",
    icon: Flame,
  },
  Hard: {
    label: "Hard",
    short: "H",
    text: "text-rose-700",
    bg: "bg-rose-50",
    border: "border-rose-200",
    dot: "bg-rose-500",
    bar: "bg-rose-500",
    headerBg: "bg-gradient-to-r from-rose-50/90 via-rose-50/40 to-white",
    stroke: "#f43f5e",
    ringBg: "ring-rose-200",
    icon: ShieldAlert,
  },
};

/**
 * Compute total and solved counts broken down by Easy / Medium / Hard.
 * Accepts an array of question objects (`{ difficulty, status }`).
 */
export function computeDifficultyBreakdown(questions = [], { deduplicateById = false } = {}) {
  const counts = {
    Easy: { total: 0, solved: 0 },
    Medium: { total: 0, solved: 0 },
    Hard: { total: 0, solved: 0 },
  };
  const seen = deduplicateById ? new Set() : null;

  (questions || []).forEach((q) => {
    if (!q) return;
    if (seen) {
      if (seen.has(q.id)) return;
      seen.add(q.id);
    }
    const diff = normalizeDifficulty(q.difficulty);
    counts[diff].total += 1;
    if (q.status === "solved") {
      counts[diff].solved += 1;
    }
  });

  return counts;
}

/**
 * Crisp visual difficulty pill with shape dot + accessible text label.
 */
export function DifficultyPill({ difficulty, compact = false }) {
  const norm = normalizeDifficulty(difficulty);
  const style = DIFFICULTY_STYLES[norm];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-bold ${style.bg} ${style.border} ${style.text} ${
        compact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-0.5 text-[11px]"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {style.label}
    </span>
  );
}

/**
 * Stacked 3-segment bar showing difficulty mix of a topic, optionally clickable to filter.
 */
export function TopicDifficultyBar({
  breakdown,
  showSolved = false,
  activeFilter = "All",
  onFilterChange = null,
}) {
  const total =
    breakdown.Easy.total + breakdown.Medium.total + breakdown.Hard.total;

  return (
    <div className="space-y-2">
      {/* Proportional stacked bar */}
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100 ring-1 ring-slate-200/70">
        {DIFFICULTY_LEVELS.map((diff) => {
          const item = breakdown[diff];
          if (!item.total || total === 0) return null;
          const widthPct = (item.total / total) * 100;
          const style = DIFFICULTY_STYLES[diff];
          return (
            <div
              key={diff}
              title={`${diff}: ${showSolved ? `${item.solved}/` : ""}${item.total}`}
              style={{ width: `${widthPct}%` }}
              className={`h-full transition-all duration-300 ${style.bar} ${
                activeFilter !== "All" && activeFilter !== diff ? "opacity-30" : ""
              }`}
            />
          );
        })}
      </div>

      {/* Interactive Filter / Breakdown Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        {onFilterChange && (
          <button
            type="button"
            onClick={() => onFilterChange("All")}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-all ${
              activeFilter === "All"
                ? "border-sky-500 bg-sky-600 text-white shadow-2xs"
                : "border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:text-slate-900"
            }`}
          >
            <span>All</span>
            <span className="font-mono opacity-80">{total}</span>
          </button>
        )}

        {DIFFICULTY_LEVELS.map((diff) => {
          const item = breakdown[diff];
          const style = DIFFICULTY_STYLES[diff];
          const isSelected = activeFilter === diff;
          const countLabel = showSolved ? `${item.solved}/${item.total}` : `${item.total}`;

          if (onFilterChange) {
            return (
              <button
                key={diff}
                type="button"
                onClick={() => onFilterChange(isSelected ? "All" : diff)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-all ${
                  isSelected
                    ? `${style.bg} ${style.border} ${style.text} ring-2 ${style.ringBg}`
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${style.dot}`} />
                <span>{diff}</span>
                <span className="font-mono text-[10px] opacity-85">{countLabel}</span>
              </button>
            );
          }

          return (
            <span
              key={diff}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-bold ${style.bg} ${style.border} ${style.text}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
              <span>{diff}</span>
              <span className="font-mono text-[10px]">{countLabel}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Multi-arc SVG radial progress & Easy/Medium/Hard telemetry card.
 * Inspired cleanly by modern coding tracker widgets while staying cohesive with our Sky-White portal palette.
 */
export function RoadmapDifficultyTelemetry({ breakdown, showSolved = true }) {
  const { total, solved, arcs } = useMemo(() => {
    const t = breakdown.Easy.total + breakdown.Medium.total + breakdown.Hard.total;
    const s = breakdown.Easy.solved + breakdown.Medium.solved + breakdown.Hard.solved;

    const r = 36;
    const circ = 2 * Math.PI * r;
    const gap = t > 0 ? 5 : 0;
    let offset = 0;

    const segs = DIFFICULTY_LEVELS.map((diff) => {
      const item = breakdown[diff];
      if (!item.total || t === 0) return null;
      const trackLen = Math.max(0, (item.total / t) * circ - gap);
      const ratio = showSolved ? item.solved / item.total : 1;
      const fillLen = trackLen * ratio;
      const startOffset = offset;
      offset += (item.total / t) * circ;
      return {
        diff,
        trackLen,
        fillLen,
        startOffset,
        color: DIFFICULTY_STYLES[diff].stroke,
        circ,
      };
    }).filter(Boolean);

    return { total: t, solved: s, arcs: segs };
  }, [breakdown, showSolved]);

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-sky-200/80 bg-white/95 p-3.5 shadow-xs sm:flex-row sm:items-center sm:gap-4">
      {/* Segmented SVG Donut Ring */}
      <div className="relative flex h-24 w-24 shrink-0 items-center justify-center self-center sm:self-auto">
        <svg viewBox="0 0 92 92" className="h-24 w-24 -rotate-90">
          <circle
            cx="46"
            cy="46"
            r="36"
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="7"
          />
          {arcs.map((seg) => (
            <g key={seg.diff}>
              <circle
                cx="46"
                cy="46"
                r="36"
                fill="none"
                stroke={seg.color}
                strokeOpacity="0.22"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={`${seg.trackLen} ${seg.circ}`}
                strokeDashoffset={-seg.startOffset}
              />
              {seg.fillLen > 0 && (
                <circle
                  cx="46"
                  cy="46"
                  r="36"
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={`${seg.fillLen} ${seg.circ}`}
                  strokeDashoffset={-seg.startOffset}
                />
              )}
            </g>
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono text-lg font-extrabold leading-none text-slate-900">
            {showSolved ? solved : total}
          </span>
          <span className="mt-0.5 font-mono text-[10px] font-bold text-slate-400">
            {showSolved ? `/ ${total}` : "total"}
          </span>
          <span className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-sky-700">
            {showSolved ? "Solved" : "Problems"}
          </span>
        </div>
      </div>

      {/* Easy / Medium / Hard Stat Bars */}
      <div className="min-w-[205px] flex-1 space-y-2">
        <div className="flex items-center justify-between gap-4 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          <span className="inline-flex shrink-0 items-center gap-1 text-sky-700">
            <Sparkles className="h-3 w-3" />
            Difficulty Mix
          </span>
          <span className="shrink-0">{showSolved ? "Solved / Total" : "Count"}</span>
        </div>

        {DIFFICULTY_LEVELS.map((diff) => {
          const item = breakdown[diff];
          const style = DIFFICULTY_STYLES[diff];
          const barPct =
            item.total > 0
              ? showSolved
                ? Math.round((item.solved / item.total) * 100)
                : total > 0
                ? Math.round((item.total / total) * 100)
                : 0
              : 0;
          return (
            <div key={diff} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className={`inline-flex items-center gap-1.5 font-bold ${style.text}`}>
                  <span className={`h-2 w-2 rounded-full ${style.dot}`} />
                  {diff}
                </span>
                <span className="font-mono text-[11px] font-bold text-slate-700">
                  {showSolved ? (
                    <>
                      {item.solved}
                      <span className="text-slate-400">/{item.total}</span>
                    </>
                  ) : (
                    item.total
                  )}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${style.bar}`}
                  style={{ width: `${barPct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Reusable collapsible Difficulty Group wrapper ("Easy", "Medium", "Hard") used by both Admin & Student Roadmaps.
 */
export function DifficultyGroupSection({
  difficulty,
  totalCount,
  solvedCount = null,
  expanded = true,
  onToggle,
  children,
}) {
  const norm = normalizeDifficulty(difficulty);
  const style = DIFFICULTY_STYLES[norm];
  const Icon = style.icon;
  const pct =
    solvedCount != null && totalCount > 0
      ? Math.round((solvedCount / totalCount) * 100)
      : null;

  return (
    <div className={`overflow-hidden rounded-xl border ${style.border} bg-white shadow-2xs`}>
      <button
        type="button"
        onClick={onToggle}
        className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors hover:brightness-98 ${style.headerBg}`}
      >
        <div className="flex min-w-0 items-center gap-2">
          {expanded ? (
            <ChevronDown className={`h-4 w-4 shrink-0 ${style.text}`} />
          ) : (
            <ChevronRight className={`h-4 w-4 shrink-0 ${style.text}`} />
          )}
          <Icon className={`h-4 w-4 shrink-0 ${style.text}`} />
          <span className={`text-xs font-extrabold tracking-tight ${style.text}`}>
            {style.label}
          </span>
          <span
            className={`rounded-full border bg-white/90 px-2 py-0.5 font-mono text-[10px] font-bold ${style.border} ${style.text}`}
          >
            {solvedCount != null ? `${solvedCount}/${totalCount} solved` : `${totalCount} Qs`}
          </span>
        </div>

        {pct != null && (
          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-white/90 ring-1 ring-slate-200/70 sm:block">
              <div
                className={`h-full rounded-full transition-all duration-300 ${style.bar}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="font-mono text-[10px] font-bold text-slate-500">{pct}%</span>
          </div>
        )}
      </button>

      {expanded && <div className="divide-y divide-slate-100 border-t border-slate-100">{children}</div>}
    </div>
  );
}

