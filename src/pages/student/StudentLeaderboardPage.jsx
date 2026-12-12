import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Code2,
  Database,
  Flame,
  GraduationCap,
  Medal,
  Search,
  Sparkles,
  Trophy,
  User,
  Users,
  Zap,
} from "lucide-react";
import { studentApi } from "../../services/api";
import PortalLayout from "../../components/layout/PortalLayout";
import { Badge, Button, Card, Spinner } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";

function getInitials(name) {
  return (name || "S")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}

function getRankVisual(rank) {
  if (rank === 1) {
    return {
      badge: "border-amber-300 bg-gradient-to-br from-amber-100 to-yellow-50 text-amber-800",
      podiumBorder: "border-amber-300/90 bg-gradient-to-b from-amber-50/70 via-white to-white shadow-md",
      avatar: "from-amber-400 to-orange-500",
      label: "1st Place",
      icon: Trophy,
    };
  }
  if (rank === 2) {
    return {
      badge: "border-slate-300 bg-gradient-to-br from-slate-100 to-white text-slate-700",
      podiumBorder: "border-sky-200 bg-gradient-to-b from-sky-50/60 via-white to-white shadow-sm",
      avatar: "from-sky-400 to-blue-600",
      label: "2nd Place",
      icon: Medal,
    };
  }
  if (rank === 3) {
    return {
      badge: "border-orange-300 bg-gradient-to-br from-orange-100 to-amber-50 text-orange-800",
      podiumBorder: "border-cyan-200 bg-gradient-to-b from-cyan-50/50 via-white to-white shadow-sm",
      avatar: "from-cyan-500 to-sky-600",
      label: "3rd Place",
      icon: Award,
    };
  }
  return {
    badge: "border-sky-200 bg-sky-50 text-sky-800",
    podiumBorder: "border-sky-200 bg-white",
    avatar: "from-sky-500 to-blue-600",
    label: `#${rank}`,
    icon: null,
  };
}

const SORT_OPTIONS = [
  { id: "rank", label: "Global Rank" },
  { id: "solved", label: "Problems Solved" },
  { id: "max_streak", label: "Max Streak" },
  { id: "quiz_avg", label: "Quiz Avg" },
];

export default function StudentLeaderboardPage() {
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [sortBy, setSortBy] = useState("rank");

  const loadLeaderboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await studentApi.getLeaderboard();
      setData(res);
    } catch (err) {
      addToast(err.message || "Failed to load student leaderboard.", "error");
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadLeaderboard();
  }, [loadLeaderboard]);

  const allEntries = useMemo(() => data?.entries || [], [data]);
  const myEntry = useMemo(
    () => allEntries.find((e) => e.is_current_user) || null,
    [allEntries]
  );

  const topThree = useMemo(
    () => [...allEntries].sort((a, b) => a.rank - b.rank).slice(0, 3),
    [allEntries]
  );

  const visibleEntries = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const filtered = q
      ? allEntries.filter((e) => (e.name || "").toLowerCase().includes(q))
      : [...allEntries];

    if (sortBy === "solved") {
      filtered.sort((a, b) => b.total_solved - a.total_solved || b.max_streak - a.max_streak || a.rank - b.rank);
    } else if (sortBy === "max_streak") {
      filtered.sort((a, b) => b.max_streak - a.max_streak || b.total_solved - a.total_solved || a.rank - b.rank);
    } else if (sortBy === "quiz_avg") {
      filtered.sort((a, b) => b.quiz_avg_percentage - a.quiz_avg_percentage || b.total_solved - a.total_solved || a.rank - b.rank);
    } else {
      filtered.sort((a, b) => a.rank - b.rank);
    }
    return filtered;
  }, [allEntries, searchText, sortBy]);

  const getProfileUrl = (entry) =>
    entry.is_current_user ? "/student/profile" : `/student/leaderboard/${entry.student_id}`;

  return (
    <PortalLayout
      title="Student Leaderboard"
      subtitle="Compare problem solving progress, longest streaks, and inspect peer coding profiles."
      actions={
        <div className="flex flex-wrap gap-2">
          <Link to="/student/practice">
            <Button variant="secondary" size="sm">
              <Code2 className="h-4 w-4 text-sky-600" />
              Coding Practice
            </Button>
          </Link>
          <Link to="/student/profile">
            <Button variant="primary" size="sm">
              <User className="h-4 w-4" />
              My Profile
            </Button>
          </Link>
        </div>
      }
    >
      {loading ? (
        <Card className="p-12">
          <Spinner label="Loading student leaderboard..." />
        </Card>
      ) : !data ? (
        <Card className="p-8 text-center text-sm text-rose-700">
          Unable to load leaderboard data.
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Personal Standing Banner */}
          {myEntry && (
            <Card className="overflow-hidden border-sky-200/90 bg-gradient-to-r from-sky-50/90 via-white to-blue-50/70 p-4 shadow-sm sm:p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 font-mono text-xl font-extrabold text-white shadow-md">
                    #{myEntry.rank}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-extrabold text-slate-900 sm:text-lg">
                        {myEntry.name}
                      </span>
                      <Badge variant="info">Your Standing</Badge>
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-slate-600">
                      Ranked <strong className="font-mono text-sky-800">#{data.my_rank}</strong> out of{" "}
                      <strong className="font-mono text-slate-800">{data.total_students}</strong> active students
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-xl border border-sky-200/80 bg-white px-3.5 py-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Solved
                    </p>
                    <p className="mt-0.5 font-mono text-lg font-extrabold text-emerald-700">
                      {myEntry.total_solved}
                      <span className="text-xs font-semibold text-slate-400">
                        /{data.total_problems}
                      </span>
                    </p>
                  </div>
                  <div className="rounded-xl border border-amber-200/80 bg-white px-3.5 py-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Max Streak
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 font-mono text-lg font-extrabold text-amber-700">
                      <Flame className="h-4 w-4 text-amber-500" />
                      {myEntry.max_streak}d
                    </p>
                  </div>
                  <div className="rounded-xl border border-sky-200/80 bg-white px-3.5 py-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Current Streak
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 font-mono text-lg font-extrabold text-sky-700">
                      <Zap className="h-4 w-4 text-sky-500" />
                      {myEntry.current_streak}d
                    </p>
                  </div>
                  <div className="rounded-xl border border-indigo-200/80 bg-white px-3.5 py-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Quiz Avg
                    </p>
                    <p className="mt-0.5 font-mono text-lg font-extrabold text-indigo-700">
                      {myEntry.quiz_avg_percentage}%
                    </p>
                  </div>
                </div>
              </div>
            </Card>
          )}

          {/* Top 3 Podium Cards */}
          {topThree.length > 0 && !searchText.trim() && sortBy === "rank" && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {topThree.map((entry) => {
                const vis = getRankVisual(entry.rank);
                const RankIcon = vis.icon;
                const solvePct =
                  entry.total_problems > 0
                    ? Math.round((entry.total_solved / entry.total_problems) * 100)
                    : 0;

                return (
                  <Card
                    key={entry.student_id}
                    className={`flex flex-col justify-between p-5 transition-all hover:-translate-y-0.5 hover:shadow-md ${vis.podiumBorder}`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-extrabold ${vis.badge}`}
                        >
                          {RankIcon && <RankIcon className="h-3.5 w-3.5" />}
                          {vis.label}
                        </span>
                        {entry.is_current_user && <Badge variant="info">You</Badge>}
                      </div>

                      <div className="mt-4 flex items-center gap-3">
                        <div
                          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br font-mono text-base font-extrabold text-white shadow-sm ${vis.avatar}`}
                        >
                          {getInitials(entry.name)}
                        </div>
                        <div className="min-w-0">
                          <h3 className="truncate text-base font-extrabold text-slate-900">
                            {entry.name}
                          </h3>
                          <p className="text-xs font-medium text-slate-500">
                            {entry.active_days} active {entry.active_days === 1 ? "day" : "days"}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-2.5">
                        <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 px-3 py-2">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                            Solved
                          </p>
                          <p className="font-mono text-lg font-extrabold text-emerald-700">
                            {entry.total_solved}
                            <span className="text-xs font-semibold text-emerald-600/70">
                              /{entry.total_problems}
                            </span>
                          </p>
                        </div>
                        <div className="rounded-xl border border-amber-100 bg-amber-50/70 px-3 py-2">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                            Max Streak
                          </p>
                          <p className="flex items-center gap-1 font-mono text-lg font-extrabold text-amber-700">
                            <Flame className="h-4 w-4 text-amber-500" />
                            {entry.max_streak}d
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                          <span>Completion</span>
                          <span className="font-mono">{solvePct}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-sky-100">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all duration-300"
                            style={{ width: `${solvePct}%` }}
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-semibold text-slate-500">
                          <span>Java: {entry.coding_solved}</span>
                          <span>•</span>
                          <span>SQL: {entry.sql_solved}</span>
                          <span>•</span>
                          <span>Quiz: {entry.quiz_avg_percentage}%</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 border-t border-sky-100 pt-3">
                      <Link to={getProfileUrl(entry)} className="block">
                        <Button variant="secondary" size="sm" className="w-full justify-between">
                          <span>View Student Profile</span>
                          <ArrowRight className="h-3.5 w-3.5 text-sky-600" />
                        </Button>
                      </Link>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}

          {/* Filter & Full Rankings Table */}
          <Card className="overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-sky-100 bg-gradient-to-r from-sky-50/80 via-white to-blue-50/50 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-4.5 w-4.5 text-sky-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  All Student Rankings ({visibleEntries.length})
                </h2>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Search student by name..."
                    aria-label="Search student by name"
                    className="w-full rounded-xl border border-sky-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none sm:w-56"
                  />
                </div>

                <div
                  className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-sky-200/80 bg-sky-50/60 p-1"
                  role="group"
                  aria-label="Sort leaderboard"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSortBy(opt.id)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                        sortBy === opt.id
                          ? "bg-white text-sky-800 shadow-xs ring-1 ring-sky-200"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {visibleEntries.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No students match &ldquo;{searchText}&rdquo;.
              </div>
            ) : (
              <>
                {/* Desktop / Tablet Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-sky-100 bg-sky-50/40 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th scope="col" className="px-3 py-3 xl:px-4">Rank</th>
                        <th scope="col" className="px-3 py-3 xl:px-4">Student</th>
                        <th scope="col" className="px-3 py-3">Solved</th>
                        <th scope="col" className="px-3 py-3">Difficulty</th>
                        <th scope="col" className="px-3 py-3">Streak</th>
                        <th scope="col" className="hidden px-3 py-3 xl:table-cell">Days</th>
                        <th scope="col" className="px-3 py-3">Quiz Avg</th>
                        <th scope="col" className="px-3 py-3 text-right xl:px-4">Profile</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleEntries.map((entry) => {
                        const vis = getRankVisual(entry.rank);
                        const profileUrl = getProfileUrl(entry);
                        return (
                          <tr
                            key={entry.student_id}
                            onClick={() => navigate(profileUrl)}
                            className={`cursor-pointer transition-colors ${
                              entry.is_current_user
                                ? "bg-sky-50/80 hover:bg-sky-100/70"
                                : "hover:bg-sky-50/40"
                            }`}
                          >
                            <td className="px-3 py-3 xl:px-4">
                              <span
                                className={`inline-flex min-w-[2.25rem] items-center justify-center rounded-lg border px-2 py-1 font-mono text-xs font-extrabold ${vis.badge}`}
                              >
                                #{entry.rank}
                              </span>
                            </td>

                            <td className="px-3 py-3 xl:px-4">
                              <div className="flex items-center gap-2.5">
                                <div
                                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br font-mono text-xs font-extrabold text-white shadow-2xs ${vis.avatar}`}
                                >
                                  {getInitials(entry.name)}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="max-w-[140px] truncate text-sm font-bold text-slate-900 xl:max-w-[200px]">
                                      {entry.name}
                                    </span>
                                    {entry.is_current_user && <Badge variant="info">You</Badge>}
                                  </div>
                                  <div className="mt-0.5 flex items-center gap-2 text-[11px] font-medium text-slate-500">
                                    <span className="inline-flex items-center gap-1">
                                      <Code2 className="h-3 w-3 text-sky-600" />
                                      {entry.coding_solved} Java
                                    </span>
                                    <span>•</span>
                                    <span className="inline-flex items-center gap-1">
                                      <Database className="h-3 w-3 text-indigo-600" />
                                      {entry.sql_solved} SQL
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="whitespace-nowrap px-3 py-3">
                              <div className="flex items-center gap-1 font-mono text-sm font-extrabold text-emerald-700">
                                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                <span>{entry.total_solved}</span>
                                <span className="text-xs font-semibold text-slate-400">
                                  /{entry.total_problems}
                                </span>
                              </div>
                            </td>

                            <td className="whitespace-nowrap px-3 py-3">
                              <div className="flex items-center gap-1 font-mono text-[10px] font-bold">
                                <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700 border border-emerald-200/80">
                                  E:{entry.easy_solved}
                                </span>
                                <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-800 border border-amber-200/80">
                                  M:{entry.medium_solved}
                                </span>
                                <span className="rounded bg-rose-50 px-1.5 py-0.5 text-rose-700 border border-rose-200/80">
                                  H:{entry.hard_solved}
                                </span>
                              </div>
                            </td>

                            <td className="whitespace-nowrap px-3 py-3">
                              <div className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-amber-200/80 bg-amber-50/70 px-2 py-1 font-mono font-bold text-amber-800">
                                <Flame className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                                <span>{entry.max_streak}d</span>
                              </div>
                              {entry.current_streak > 0 && (
                                <p className="mt-0.5 whitespace-nowrap font-mono text-[10px] font-semibold text-sky-700">
                                  {entry.current_streak}d active
                                </p>
                              )}
                            </td>

                            <td className="hidden whitespace-nowrap px-3 py-3 font-mono font-semibold text-slate-700 xl:table-cell">
                              {entry.active_days}
                            </td>

                            <td className="whitespace-nowrap px-3 py-3">
                              <div className="inline-flex items-center gap-1 font-mono font-bold text-slate-800">
                                <GraduationCap className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                                {entry.quiz_avg_percentage}%
                              </div>
                              <p className="text-[10px] text-slate-400">
                                {entry.quizzes_attended} quiz{entry.quizzes_attended === 1 ? "" : "zes"}
                              </p>
                            </td>

                            <td
                              className="whitespace-nowrap px-3 py-3 text-right xl:px-4"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Link to={profileUrl}>
                                <Button variant="secondary" size="sm">
                                  <Sparkles className="h-3.5 w-3.5 text-sky-600" />
                                  Profile
                                </Button>
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Stacked Cards */}
                <div className="divide-y divide-sky-100 md:hidden">
                  {visibleEntries.map((entry) => {
                    const vis = getRankVisual(entry.rank);
                    const profileUrl = getProfileUrl(entry);
                    return (
                      <div
                        key={entry.student_id}
                        className={`space-y-3 p-4 ${entry.is_current_user ? "bg-sky-50/70" : "bg-white"}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`inline-flex shrink-0 items-center justify-center rounded-lg border px-2 py-1 font-mono text-xs font-extrabold ${vis.badge}`}
                            >
                              #{entry.rank}
                            </span>
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br font-mono text-xs font-extrabold text-white ${vis.avatar}`}
                            >
                              {getInitials(entry.name)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="truncate text-sm font-bold text-slate-900">
                                  {entry.name}
                                </p>
                                {entry.is_current_user && <Badge variant="info">You</Badge>}
                              </div>
                              <p className="text-[11px] text-slate-500">
                                {entry.active_days} active days • Quiz {entry.quiz_avg_percentage}%
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div className="rounded-lg border border-emerald-100 bg-emerald-50/50 px-2 py-1.5">
                            <p className="text-[10px] font-bold uppercase text-emerald-700">Solved</p>
                            <p className="font-mono text-sm font-extrabold text-emerald-800">
                              {entry.total_solved}/{entry.total_problems}
                            </p>
                          </div>
                          <div className="rounded-lg border border-amber-100 bg-amber-50/60 px-2 py-1.5">
                            <p className="text-[10px] font-bold uppercase text-amber-800">Max Streak</p>
                            <p className="font-mono text-sm font-extrabold text-amber-800">
                              {entry.max_streak}d
                            </p>
                          </div>
                          <div className="rounded-lg border border-sky-100 bg-sky-50/50 px-2 py-1.5">
                            <p className="text-[10px] font-bold uppercase text-sky-700">Java / SQL</p>
                            <p className="font-mono text-sm font-extrabold text-sky-900">
                              {entry.coding_solved}/{entry.sql_solved}
                            </p>
                          </div>
                        </div>

                        <Link to={profileUrl} className="block">
                          <Button variant="secondary" size="sm" className="w-full justify-center">
                            View Profile
                            <ArrowRight className="h-3.5 w-3.5 text-sky-600" />
                          </Button>
                        </Link>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </Card>
        </div>
      )}
    </PortalLayout>
  );
}
