import { Award, Crown, Flame, Medal, Shield, Swords, Trophy, XCircle } from "lucide-react";

export const MEDAL_META = {
  gold: {
    key: "gold",
    label: "Gold",
    rankLabel: "1st Place",
    shortLabel: "1st • Gold",
    icon: Crown,
    badgeClass:
      "border-amber-300 bg-gradient-to-r from-amber-100 via-yellow-50 to-amber-100 text-amber-900 shadow-2xs",
    cardClass:
      "border-amber-300 bg-gradient-to-br from-amber-50 via-yellow-50/80 to-white text-amber-950",
    iconClass: "text-amber-600",
    podiumBg: "from-amber-400 to-yellow-500",
  },
  silver: {
    key: "silver",
    label: "Silver",
    rankLabel: "2nd Place",
    shortLabel: "2nd • Silver",
    icon: Medal,
    badgeClass:
      "border-slate-300 bg-gradient-to-r from-slate-100 via-white to-slate-200 text-slate-800 shadow-2xs",
    cardClass:
      "border-slate-300 bg-gradient-to-br from-slate-50 via-white to-slate-100/70 text-slate-900",
    iconClass: "text-slate-600",
    podiumBg: "from-slate-400 to-slate-500",
  },
  bronze: {
    key: "bronze",
    label: "Bronze",
    rankLabel: "3rd Place",
    shortLabel: "3rd • Bronze",
    icon: Award,
    badgeClass:
      "border-orange-300 bg-gradient-to-r from-orange-100 via-amber-50 to-orange-100 text-orange-900 shadow-2xs",
    cardClass:
      "border-orange-300 bg-gradient-to-br from-orange-50 via-amber-50/60 to-white text-orange-950",
    iconClass: "text-orange-600",
    podiumBg: "from-orange-400 to-amber-600",
  },
  lost: {
    key: "lost",
    label: "Lost",
    rankLabel: "4th / Unfinished",
    shortLabel: "Lost",
    icon: XCircle,
    badgeClass: "border-rose-200 bg-rose-50/80 text-rose-700",
    cardClass: "border-rose-200 bg-gradient-to-br from-rose-50/60 to-white text-rose-900",
    iconClass: "text-rose-500",
    podiumBg: "from-rose-400 to-rose-500",
  },
};

export function getMedalMeta(medal) {
  return MEDAL_META[String(medal || "").toLowerCase()] || MEDAL_META.lost;
}

export function MedalBadge({ medal, showRank = false, compact = false }) {
  const meta = getMedalMeta(medal);
  const Icon = meta.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-extrabold ${meta.badgeClass} ${
        compact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-1 text-xs"
      }`}
    >
      <Icon className={`${compact ? "h-3 w-3" : "h-3.5 w-3.5"} shrink-0 ${meta.iconClass}`} />
      <span>{showRank ? meta.shortLabel : meta.label}</span>
    </span>
  );
}

export function TierBadge({ tier = "Unranked" }) {
  const map = {
    Grandmaster: "border-purple-300 bg-gradient-to-r from-purple-100 to-indigo-100 text-purple-900",
    Diamond: "border-sky-300 bg-gradient-to-r from-sky-100 to-cyan-100 text-sky-900",
    Gold: "border-amber-300 bg-gradient-to-r from-amber-100 to-yellow-100 text-amber-900",
    Silver: "border-slate-300 bg-gradient-to-r from-slate-100 to-slate-200 text-slate-800",
    Bronze: "border-orange-300 bg-gradient-to-r from-orange-100 to-amber-100 text-orange-900",
    Challenger: "border-blue-200 bg-blue-50 text-blue-800",
    Unranked: "border-slate-200 bg-slate-50 text-slate-600",
  };
  const cls = map[tier] || map.Challenger;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${cls}`}>
      <Shield className="h-3 w-3 shrink-0" />
      {tier}
    </span>
  );
}

export function QuestionModeBadge({ mode }) {
  if (mode === "sql") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
        SQL Only
      </span>
    );
  }
  if (mode === "both") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-purple-200 bg-purple-50 px-2 py-0.5 text-[10px] font-bold text-purple-800">
        Coding + SQL
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-800">
      Coding Only
    </span>
  );
}

/**
 * Reusable 4-Medal Trophy Cabinet + Friendly Arena Stats strip for Hub & Student Profile pages.
 */
export function FriendlyMatchTrophyShelf({ stats, compact = false }) {
  const gold = stats?.gold_count ?? 0;
  const silver = stats?.silver_count ?? 0;
  const bronze = stats?.bronze_count ?? 0;
  const lost = stats?.loss_count ?? 0;
  const totalMatches = stats?.total_matches ?? 0;
  const streak = stats?.win_streak ?? 0;
  const globalRank = stats?.global_rank;
  const totalRanked = stats?.total_ranked_players ?? 0;
  const tierLabel = stats?.tier_label || "Unranked";
  const points = stats?.rating_points ?? 0;

  const tiles = [
    { key: "gold", count: gold, title: "Gold", sub: "1st Place" },
    { key: "silver", count: silver, title: "Silver", sub: "2nd Place" },
    { key: "bronze", count: bronze, title: "Bronze", sub: "3rd Place" },
    { key: "lost", count: lost, title: "Lost", sub: "4th / Exit" },
  ];

  return (
    <div className="space-y-3">
      {/* Top Tier + Rank Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <TierBadge tier={tierLabel} />
          <span className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50/70 px-2.5 py-0.5 font-mono text-xs font-bold text-sky-900">
            <Swords className="h-3.5 w-3.5 text-sky-600" />
            {totalMatches} {totalMatches === 1 ? "Match" : "Matches"}
          </span>
          {streak > 0 && (
            <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800">
              <Flame className="h-3.5 w-3.5 text-amber-600" />
              {streak} Win Streak
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5 text-xs">
          <span className="font-mono font-bold text-slate-600">{points} pts</span>
          {globalRank && (
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-0.5 font-mono font-extrabold text-slate-900 shadow-2xs">
              <Trophy className="h-3 w-3 text-amber-500" />
              #{globalRank}
              {totalRanked > 0 && <span className="text-slate-400">/{totalRanked}</span>}
            </span>
          )}
        </div>
      </div>

      {/* 4 Medal Tiles Grid */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {tiles.map((tile) => {
          const meta = MEDAL_META[tile.key];
          const Icon = meta.icon;
          return (
            <div
              key={tile.key}
              className={`flex items-center gap-2.5 rounded-2xl border bg-gradient-to-br p-2.5 shadow-2xs transition-transform hover:-translate-y-0.5 sm:p-3 ${meta.cardClass}`}
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/90 shadow-xs ring-1 ring-black/5">
                <Icon className={`h-4.5 w-4.5 ${meta.iconClass}`} />
              </div>
              <div className="min-w-0">
                <p className="font-mono text-lg font-black leading-none sm:text-xl">{tile.count}</p>
                <p className="mt-0.5 text-xs font-extrabold">{tile.title}</p>
                {!compact && (
                  <p className="text-[10px] font-semibold opacity-75">{tile.sub}</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
