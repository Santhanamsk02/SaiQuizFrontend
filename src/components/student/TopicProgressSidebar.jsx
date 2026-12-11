import { Play, Sparkles } from "lucide-react";
import { Badge, Button, Card } from "../ui/Common";

export default function TopicProgressSidebar({
  title,
  stats,
  onStartNext,
  hasNextUnsolved = false,
  itemLabel = "coding problem",
}) {
  const total = stats?.total || 0;
  const solved = stats?.solved || 0;
  const attempted = stats?.attempted || 0;
  const revisit = stats?.revisit || 0;
  const unanswered = stats?.unanswered ?? Math.max(0, total - solved - attempted - revisit);
  const pct = total > 0 ? Math.round((solved / total) * 100) : 0;

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (pct / 100) * circumference;

  const diffRows = [
    {
      label: "Easy",
      timeHint: "10m",
      solved: stats?.easy_solved || 0,
      total: stats?.easy_total || 0,
      barClass: "bg-emerald-500",
      cardClass: "border-emerald-200/80 bg-emerald-50/60",
      textClass: "text-emerald-700",
    },
    {
      label: "Medium",
      timeHint: "20m",
      solved: stats?.medium_solved || 0,
      total: stats?.medium_total || 0,
      barClass: "bg-amber-500",
      cardClass: "border-amber-200/80 bg-amber-50/60",
      textClass: "text-amber-700",
    },
    {
      label: "Hard",
      timeHint: "50m",
      solved: stats?.hard_solved || 0,
      total: stats?.hard_total || 0,
      barClass: "bg-rose-500",
      cardClass: "border-rose-200/80 bg-rose-50/60",
      textClass: "text-rose-700",
    },
  ];

  return (
    <Card className="overflow-hidden p-4 sm:p-5 lg:sticky lg:top-20">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-sky-100/80 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-sky-800">
            <Sparkles className="h-3 w-3 text-sky-600" />
            Topic Progress
          </div>
          <h2 className="mt-2 truncate text-xl font-extrabold tracking-tight text-slate-900">
            {title}
          </h2>
          <p className="text-xs text-slate-500">
            {total} {itemLabel}{total === 1 ? "" : "s"} • {pct}% mastered
          </p>
        </div>
      </div>

      {hasNextUnsolved && (
        <Button
          onClick={onStartNext}
          size="md"
          className="mb-5 w-full shadow-md shadow-sky-500/20"
        >
          <Play className="h-4 w-4" />
          Practice Next Problem
        </Button>
      )}

      {/* Radial Ring + Difficulty Breakdown */}
      <div className="grid grid-cols-1 gap-4 rounded-2xl border border-sky-100 bg-gradient-to-br from-sky-50/70 via-white to-blue-50/70 p-4 sm:grid-cols-2 lg:grid-cols-1">
        <div className="flex flex-col items-center justify-center rounded-xl border border-sky-100 bg-white/90 p-4 shadow-xs">
          <div className="relative flex h-32 w-32 items-center justify-center">
            <svg className="-rotate-90 h-32 w-32" viewBox="0 0 120 120">
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke="#e0f2fe"
                strokeWidth="10"
              />
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke="url(#practiceRingGrad)"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-500 ease-out"
              />
              <defs>
                <linearGradient id="practiceRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#0ea5e9" />
                  <stop offset="100%" stopColor="#10b981" />
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <div className="flex items-baseline gap-0.5">
                <span className="font-mono text-2xl font-extrabold text-slate-900">{solved}</span>
                <span className="font-mono text-xs font-semibold text-slate-400">/{total}</span>
              </div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
                Solved
              </span>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold">
            <Badge variant="purple">{revisit} Revisit</Badge>
            <Badge variant="warning">{attempted} Attempted</Badge>
            <Badge variant="neutral">{unanswered} Unanswered</Badge>
          </div>
        </div>

        <div className="space-y-2.5">
          {diffRows.map((row) => {
            const fillPct = row.total > 0 ? Math.round((row.solved / row.total) * 100) : 0;
            return (
              <div
                key={row.label}
                className={`rounded-xl border px-3.5 py-2.5 ${row.cardClass}`}
              >
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className={row.textClass}>
                    {row.label}{" "}
                    <span className="font-mono text-[10px] font-semibold opacity-75">
                      ({row.timeHint})
                    </span>
                  </span>
                  <span className="font-mono text-slate-800">
                    {row.solved} / {row.total}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/90">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${row.barClass}`}
                    style={{ width: `${fillPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
