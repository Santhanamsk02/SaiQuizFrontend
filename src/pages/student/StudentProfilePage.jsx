import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Code2,
  Database,
  ExternalLink,
  Eye,
  FileText,
  Flame,
  GraduationCap,
  KeyRound,
  Mail,
  Pencil,
  Phone,
  Sparkles,
  Swords,
  Trophy,
  Zap,
} from "lucide-react";
import { studentApi } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import PortalLayout from "../../components/layout/PortalLayout";
import {
  FriendlyMatchTrophyShelf,
  MedalBadge,
  QuestionModeBadge,
} from "../../components/friendly/FriendlyMatchBadges";
import { Badge, Button, Card, Modal, Spinner } from "../../components/ui/Common";
import { SyntaxCodeViewer } from "../../components/lms/RichTextToolbar";
import { formatDateTime } from "../../utils/formatters";
import { useToast } from "../../components/ui/ToastContext";

function formatShortDuration(sec) {
  if (sec === null || sec === undefined) return "—";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

function difficultyVariant(diff) {
  if (diff === "Easy") return "success";
  if (diff === "Hard") return "danger";
  return "warning";
}

function getHeatmapColor(count) {
  if (!count || count <= 0) return "bg-sky-100/70 border-sky-200/50";
  if (count === 1) return "bg-emerald-200 border-emerald-300";
  if (count <= 3) return "bg-emerald-400 border-emerald-500";
  if (count <= 6) return "bg-emerald-500 border-emerald-600";
  return "bg-teal-600 border-teal-700";
}

function formatHeatmapDate(isoDate) {
  if (!isoDate) return "";
  try {
    const dt = new Date(`${isoDate}T00:00:00Z`);
    return dt.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
  } catch {
    return isoDate;
  }
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default function StudentProfilePage() {
  const { studentId } = useParams();
  const { user, refreshUser } = useAuth();
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [activityTab, setActivityTab] = useState("solved"); // "solved" | "attempted" | "quizzes"
  const [hoveredDay, setHoveredDay] = useState(null); // { date, count, left, top }
  const [selectedDay, setSelectedDay] = useState(null); // { date, count }

  // Submission & Question Preview Modal state (peer & self code viewer)
  const [submissionModalOpen, setSubmissionModalOpen] = useState(false);
  const [submissionLoading, setSubmissionLoading] = useState(false);
  const [submissionDetail, setSubmissionDetail] = useState(null);
  const [submissionTab, setSubmissionTab] = useState("code"); // "code" | "question"

  const isOwnProfile = !studentId || Number(studentId) === Number(user?.id);

  // Edit profile modal state
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState({
    name: "",
    phone: "",
    current_password: "",
    new_password: "",
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    const req = isOwnProfile
      ? studentApi.getMyProfile()
      : studentApi.getPeerProfile(studentId);

    req
      .then((res) => {
        if (active) setProfile(res);
      })
      .catch((err) => {
        if (active) {
          setProfile(null);
          addToast(err.message || "Failed to load student profile.", "error");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [addToast, isOwnProfile, studentId]);

  useEffect(() => {
    setHoveredDay(null);
    setSelectedDay(null);
  }, [studentId]);

  useEffect(() => {
    if (!hoveredDay) return undefined;
    const clearHover = () => setHoveredDay(null);
    window.addEventListener("scroll", clearHover, { passive: true, capture: true });
    return () => window.removeEventListener("scroll", clearHover, { capture: true });
  }, [hoveredDay]);

  const showDayTooltip = (day, targetEl) => {
    if (!day || !targetEl) return;
    const rect = targetEl.getBoundingClientRect();
    const clampedLeft = Math.min(
      Math.max(96, rect.left + rect.width / 2),
      typeof window !== "undefined" ? window.innerWidth - 115 : 600
    );
    const placeBelow = rect.top < 70;
    setHoveredDay({
      date: day.date,
      count: day.count || 0,
      left: clampedLeft,
      top: placeBelow ? rect.bottom + 8 : rect.top - 8,
      placeBelow,
    });
  };

  const openSubmissionModal = async (targetSid, item) => {
    if (!targetSid || !item?.id) return;
    setSubmissionModalOpen(true);
    setSubmissionLoading(true);
    setSubmissionDetail(null);
    setSubmissionTab("code");
    try {
      const detail = await studentApi.getPeerSubmissionDetail(targetSid, item.id);
      setSubmissionDetail(detail);
    } catch (err) {
      addToast(err.message || "Unable to load submitted solution details.", "error");
      setSubmissionModalOpen(false);
    } finally {
      setSubmissionLoading(false);
    }
  };

  const openEditModal = () => {
    if (!profile?.student) return;
    setEditForm({
      name: profile.student.name || "",
      phone: profile.student.phone || "",
      current_password: "",
      new_password: "",
    });
    setEditOpen(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const cleanedName = editForm.name.trim();
    if (cleanedName.length < 2) {
      addToast("Full name must be at least 2 characters.", "warning");
      return;
    }
    if (editForm.new_password && editForm.new_password.length < 6) {
      addToast("New password must be at least 6 characters.", "warning");
      return;
    }
    if (editForm.new_password && !editForm.current_password) {
      addToast("Enter your current password to change password.", "warning");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: cleanedName,
        phone: editForm.phone.trim() || null,
        ...(editForm.new_password
          ? {
              current_password: editForm.current_password,
              new_password: editForm.new_password,
            }
          : {}),
      };
      const updated = await studentApi.updateMyProfile(payload);
      setProfile(updated);
      await refreshUser();
      setEditOpen(false);
      addToast("Profile updated successfully.", "success");
    } catch (err) {
      addToast(err.message || "Failed to update profile.", "error");
    } finally {
      setSaving(false);
    }
  };

  const heatmapMonths = useMemo(() => {
    const days = profile?.heatmap || [];
    if (days.length === 0) return [];

    const monthGroups = [];
    let currentGroup = null;
    for (const day of days) {
      const ym = day.date.slice(0, 7); // "YYYY-MM"
      if (!currentGroup || currentGroup.ym !== ym) {
        const dt = new Date(`${day.date}T00:00:00Z`);
        currentGroup = {
          ym,
          year: dt.getUTCFullYear(),
          monthIndex: dt.getUTCMonth(),
          baseLabel: MONTH_NAMES[dt.getUTCMonth()],
          days: [],
        };
        monthGroups.push(currentGroup);
      }
      currentGroup.days.push(day);
    }

    const firstMonthIdx = monthGroups[0]?.monthIndex;
    const lastMonthIdx = monthGroups[monthGroups.length - 1]?.monthIndex;
    const duplicateEdgeMonth = monthGroups.length > 1 && firstMonthIdx === lastMonthIdx;

    return monthGroups.map((grp, idx) => {
      const firstDt = new Date(`${grp.days[0].date}T00:00:00Z`);
      const padStart = firstDt.getUTCDay(); // 0 = Sun
      const padded = [
        ...Array.from({ length: padStart }, () => null),
        ...grp.days,
      ];
      while (padded.length % 7 !== 0) {
        padded.push(null);
      }
      const weeks = [];
      for (let i = 0; i < padded.length; i += 7) {
        weeks.push(padded.slice(i, i + 7));
      }

      let label = grp.baseLabel;
      if (duplicateEdgeMonth && (idx === 0 || idx === monthGroups.length - 1)) {
        label = `${grp.baseLabel} '${String(grp.year).slice(-2)}`;
      }
      return {
        ...grp,
        label,
        weeks,
      };
    });
  }, [profile]);

  if (loading) {
    return (
      <PortalLayout title="My Profile" subtitle="Coding practice mastery, streaks, and assessment history.">
        <Card className="p-12">
          <Spinner label="Loading student profile..." />
        </Card>
      </PortalLayout>
    );
  }

  if (!profile) {
    return (
      <PortalLayout title="My Profile">
        <Card className="p-8 text-center text-sm text-rose-700">
          Unable to load profile details.
        </Card>
      </PortalLayout>
    );
  }

  const { student, rank, total_students, coding_summary, quiz_summary, topic_breakdown, heatmap_stats } = profile;
  const codingTotal = coding_summary?.total || 0;
  const codingSolved = coding_summary?.solved || 0;
  const codingAttempted = coding_summary?.attempted || 0;
  const codingRevisit = coding_summary?.revisit || 0;
  const codingUnanswered = coding_summary?.unanswered ?? Math.max(0, codingTotal - codingSolved - codingAttempted - codingRevisit);
  const codingPct = codingTotal > 0 ? Math.round((codingSolved / codingTotal) * 100) : 0;

  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (codingPct / 100) * circumference;

  const initials = (student?.name || "S")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

  return (
    <PortalLayout
      title={isOwnProfile ? "Student Profile & Activity" : `${student?.name || "Student"}'s Profile`}
      subtitle={
        isOwnProfile
          ? "Track your coding mastery, activity streak, and quiz assessment performance."
          : `Inspecting peer coding mastery, streak activity, and problem solving history (Rank #${rank}).`
      }
      actions={
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {!isOwnProfile && (
            <Link to="/student/leaderboard">
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Leaderboard
              </Button>
            </Link>
          )}
          <Link to="/student/leaderboard">
            <Button variant={isOwnProfile ? "secondary" : "primary"} size="sm">
              <Trophy className="h-3.5 w-3.5 text-amber-500 sm:h-4 sm:w-4" />
              Leaderboard
            </Button>
          </Link>
          {isOwnProfile && (
            <>
              <Link to="/student/practice">
                <Button variant="primary" size="sm">
                  <Code2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  <span className="sm:hidden">Arena</span>
                  <span className="hidden sm:inline">Practice Arena</span>
                </Button>
              </Link>
              <Link to="/student/results" className="hidden sm:inline-flex">
                <Button variant="secondary" size="sm">
                  <BarChart3 className="h-4 w-4" />
                  Quiz Analysis
                </Button>
              </Link>
            </>
          )}
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[330px_minmax(0,1fr)] xl:items-start">
        {/* LEFT COLUMN: Identity, Quiz Performance, Topic Mastery */}
        <div className="space-y-5">
          {/* Student Identity Hero Card (Clean banner + well-spaced name below banner) */}
          <Card className="overflow-hidden">
            <div className="h-20 bg-gradient-to-r from-sky-500 via-blue-600 to-cyan-500" />
            <div className="px-5 pb-5">
              <div className="-mt-10 flex items-end justify-between gap-3">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border-4 border-white bg-gradient-to-br from-sky-500 to-blue-700 font-mono text-2xl font-extrabold text-white shadow-lg">
                  {initials}
                </div>
                {isOwnProfile && (
                  <Button variant="secondary" size="sm" onClick={openEditModal}>
                    <Pencil className="h-3.5 w-3.5 text-sky-600" />
                    Edit Profile
                  </Button>
                )}
              </div>

              <div className="mt-3.5">
                <h2 className="break-words text-xl font-extrabold leading-snug text-slate-900">
                  {student?.name}
                </h2>
                <Link
                  to="/student/leaderboard"
                  className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-900 transition-colors hover:bg-sky-100"
                >
                  <Trophy className="h-3.5 w-3.5 text-amber-500" />
                  Rank #{rank} of {total_students} Students
                </Link>
              </div>

              <div className="mt-4 space-y-2 border-t border-sky-100 pt-3.5 text-xs text-slate-600">
                {isOwnProfile && student?.email && (
                  <div className="flex items-center gap-2">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                    <span className="break-all">{student.email}</span>
                  </div>
                )}
                {isOwnProfile && (
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                    <span>{student?.phone || "No phone number added"}</span>
                  </div>
                )}
                {student?.created_at && (
                  <div className="flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                    <span>Joined {new Date(student.created_at).toLocaleDateString()}</span>
                  </div>
                )}
              </div>
            </div>
          </Card>

          {/* Assessment Summary Card */}
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <GraduationCap className="h-4 w-4 text-sky-600" />
                Quiz Performance
              </h3>
              {isOwnProfile && (
                <Link to="/student/results" className="text-xs font-semibold text-sky-700 hover:underline">
                  Details
                </Link>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-sky-100 bg-sky-50/50 p-3">
                <p className="text-[11px] font-semibold text-slate-500">Attended</p>
                <p className="mt-0.5 font-mono text-lg font-extrabold text-slate-900">
                  {quiz_summary?.total_quizzes_attended || 0}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3">
                <p className="text-[11px] font-semibold text-slate-500">Passed</p>
                <p className="mt-0.5 font-mono text-lg font-extrabold text-emerald-700">
                  {quiz_summary?.passed_attempts || 0}
                </p>
              </div>
              <div className="rounded-xl border border-sky-100 bg-sky-50/50 p-3">
                <p className="text-[11px] font-semibold text-slate-500">Average</p>
                <p className="mt-0.5 font-mono text-lg font-extrabold text-sky-800">
                  {quiz_summary?.average_percentage || 0}%
                </p>
              </div>
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3">
                <p className="text-[11px] font-semibold text-slate-500">Best Score</p>
                <p className="mt-0.5 font-mono text-lg font-extrabold text-indigo-700">
                  {quiz_summary?.best_percentage || 0}%
                </p>
              </div>
            </div>
          </Card>

          {/* Topic Mastery Breakdown */}
          <Card className="p-5">
            <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              <Sparkles className="h-4 w-4 text-sky-600" />
              Topics Progress
            </h3>
            {topic_breakdown?.length === 0 ? (
              <p className="text-xs text-slate-500">No coding topics added yet.</p>
            ) : (
              <div className="space-y-3">
                {topic_breakdown.slice(0, 8).map((t) => {
                  const pct = t.total > 0 ? Math.round((t.solved / t.total) * 100) : 0;
                  return (
                    <div key={t.topic} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="truncate text-slate-800">{t.topic}</span>
                        <span className="font-mono text-slate-600">
                          {t.solved}/{t.total}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-sky-100">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* RIGHT COLUMN: Full-Width Coding Mastery + 365-Day Heatmap + Recent Submissions Tabs */}
        <div className="min-w-0 space-y-5">
          {/* Coding Mastery Hero Card */}
          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Coding Mastery Overview
              </h3>
              <Badge variant="info">{codingPct}% Complete</Badge>
            </div>

            <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-[auto_1fr_190px]">
              {/* Circular Solve Ring */}
              <div className="relative mx-auto flex h-36 w-36 shrink-0 items-center justify-center">
                <svg className="-rotate-90 h-36 w-36" viewBox="0 0 124 124">
                  <circle
                    cx="62"
                    cy="62"
                    r={radius}
                    fill="none"
                    stroke="#e0f2fe"
                    strokeWidth="10"
                  />
                  <circle
                    cx="62"
                    cy="62"
                    r={radius}
                    fill="none"
                    stroke="url(#profileRingGrad)"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    className="transition-all duration-500"
                  />
                  <defs>
                    <linearGradient id="profileRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#0284c7" />
                      <stop offset="100%" stopColor="#10b981" />
                    </linearGradient>
                  </defs>
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <div className="flex items-baseline gap-0.5">
                    <span className="font-mono text-2xl font-extrabold text-slate-900">
                      {codingSolved}
                    </span>
                    <span className="font-mono text-xs text-slate-400">/{codingTotal}</span>
                  </div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                    Solved
                  </span>
                </div>
              </div>

              {/* Difficulty Breakdown Bars */}
              <div className="w-full space-y-2.5">
                {[
                  {
                    label: "Easy",
                    hint: "10m",
                    solved: coding_summary?.easy_solved || 0,
                    total: coding_summary?.easy_total || 0,
                    cls: "border-emerald-200 bg-emerald-50/70 text-emerald-800",
                    bar: "bg-emerald-500",
                  },
                  {
                    label: "Medium",
                    hint: "20m",
                    solved: coding_summary?.medium_solved || 0,
                    total: coding_summary?.medium_total || 0,
                    cls: "border-amber-200 bg-amber-50/70 text-amber-900",
                    bar: "bg-amber-500",
                  },
                  {
                    label: "Hard",
                    hint: "50m",
                    solved: coding_summary?.hard_solved || 0,
                    total: coding_summary?.hard_total || 0,
                    cls: "border-rose-200 bg-rose-50/70 text-rose-900",
                    bar: "bg-rose-500",
                  },
                ].map((d) => {
                  const p = d.total > 0 ? Math.round((d.solved / d.total) * 100) : 0;
                  return (
                    <div key={d.label} className={`rounded-xl border px-3.5 py-2.5 ${d.cls}`}>
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>
                          {d.label}{" "}
                          <span className="font-mono text-[10px] font-semibold opacity-75">
                            ({d.hint})
                          </span>
                        </span>
                        <span className="font-mono">
                          {d.solved}/{d.total}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white">
                        <div
                          className={`h-full rounded-full ${d.bar}`}
                          style={{ width: `${p}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Status Summary Tiles */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-2">
                <div className="min-w-0 rounded-xl border border-emerald-200 bg-emerald-50/50 px-2.5 py-2 text-center md:text-left">
                  <p className="truncate text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                    Solved
                  </p>
                  <p className="font-mono text-lg font-extrabold text-emerald-800">{codingSolved}</p>
                </div>
                <div className="min-w-0 rounded-xl border border-purple-200 bg-purple-50/60 px-2.5 py-2 text-center md:text-left">
                  <p className="truncate text-[10px] font-bold uppercase tracking-wide text-purple-700">
                    Revisit
                  </p>
                  <p className="font-mono text-lg font-extrabold text-purple-800">{codingRevisit}</p>
                </div>
                <div className="min-w-0 rounded-xl border border-amber-200 bg-amber-50/50 px-2.5 py-2 text-center md:text-left">
                  <p className="truncate text-[10px] font-bold uppercase tracking-wide text-amber-800">
                    Attempted
                  </p>
                  <p className="font-mono text-lg font-extrabold text-amber-900">{codingAttempted}</p>
                </div>
                <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-center md:text-left">
                  <p className="truncate text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    Unsolved
                  </p>
                  <p className="font-mono text-lg font-extrabold text-slate-800">{codingUnanswered}</p>
                </div>
              </div>
            </div>
          </Card>

          {/* Friendly Match Medals & Trophy Cabinet */}
          <Card className="border-sky-200/80 bg-gradient-to-br from-white via-sky-50/40 to-amber-50/30 p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600">
                <Swords className="h-4 w-4 text-sky-600" />
                Friendly Match Arena Medals
              </h3>
              <Link
                to="/student/friendly-match"
                className="text-xs font-bold text-sky-700 hover:underline"
              >
                Open Friendly Match Arena →
              </Link>
            </div>
            <FriendlyMatchTrophyShelf stats={profile?.friendly_match_stats || {}} compact />
          </Card>

          {/* 365-Day Activity Contribution Heatmap */}
          <Card className="p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  <span className="font-mono text-sky-700">
                    {heatmap_stats?.total_submissions_year || 0}
                  </span>{" "}
                  coding &amp; quiz activities in the past year
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-600">
                <span className="inline-flex items-center gap-1 rounded-lg border border-sky-100 bg-sky-50/70 px-2.5 py-1">
                  <Zap className="h-3.5 w-3.5 text-sky-600" />
                  Active days: <strong className="font-mono">{heatmap_stats?.active_days || 0}</strong>
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200/80 bg-amber-50/70 px-2.5 py-1">
                  <Flame className="h-3.5 w-3.5 text-amber-600" />
                  Max streak: <strong className="font-mono">{heatmap_stats?.max_streak || 0}</strong>
                </span>
              </div>
            </div>

            <div className="overflow-x-auto pb-1">
              <div
                className="grid w-full min-w-[640px] gap-2 md:min-w-0 lg:gap-2.5"
                style={{
                  gridTemplateColumns: heatmapMonths
                    .map((m) => `minmax(0, ${m.weeks.length}fr)`)
                    .join(" "),
                }}
              >
                {heatmapMonths.map((month) => (
                  <div key={month.ym} className="min-w-0 flex flex-col">
                    <div
                      className="grid gap-[2px] sm:gap-[3px]"
                      style={{
                        gridTemplateColumns: `repeat(${month.weeks.length}, minmax(0, 1fr))`,
                      }}
                    >
                      {month.weeks.map((week, wIdx) => (
                        <div key={wIdx} className="flex flex-col gap-[2px] sm:gap-[3px]">
                          {week.map((day, dIdx) =>
                            day ? (
                              <button
                                key={day.date}
                                type="button"
                                aria-label={`${formatHeatmapDate(day.date)}: ${day.count} activity${
                                  day.count === 1 ? "" : " items"
                                }`}
                                onMouseEnter={(e) => showDayTooltip(day, e.currentTarget)}
                                onMouseLeave={() => setHoveredDay(null)}
                                onFocus={(e) => showDayTooltip(day, e.currentTarget)}
                                onBlur={() => setHoveredDay(null)}
                                onClick={(e) => {
                                  setSelectedDay({ date: day.date, count: day.count || 0 });
                                  showDayTooltip(day, e.currentTarget);
                                }}
                                className={`aspect-square w-full cursor-pointer rounded-[2px] border transition-transform hover:scale-125 focus:scale-125 focus:outline-none focus:ring-2 focus:ring-sky-500 sm:rounded-[3px] ${getHeatmapColor(
                                  day.count
                                )} ${
                                  (hoveredDay?.date || selectedDay?.date) === day.date
                                    ? "ring-2 ring-sky-600 ring-offset-1"
                                    : ""
                                }`}
                              />
                            ) : (
                              <div
                                key={`pad-${month.ym}-${wIdx}-${dIdx}`}
                                aria-hidden="true"
                                className="aspect-square w-full"
                              />
                            )
                          )}
                        </div>
                      ))}
                    </div>
                    <span className="mt-2 truncate text-center text-[10px] font-semibold text-slate-500 sm:text-[11px]">
                      {month.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {hoveredDay &&
              typeof document !== "undefined" &&
              createPortal(
                <div
                  role="tooltip"
                  style={{
                    left: `${hoveredDay.left}px`,
                    top: `${hoveredDay.top}px`,
                    transform: hoveredDay.placeBelow
                      ? "translate(-50%, 0)"
                      : "translate(-50%, -100%)",
                  }}
                  className="pointer-events-none fixed z-50 whitespace-nowrap rounded-xl border border-slate-700/80 bg-slate-900/95 px-3 py-1.5 text-center text-xs text-white shadow-lg backdrop-blur-xs"
                >
                  <p className="font-bold text-white">{formatHeatmapDate(hoveredDay.date)}</p>
                  <p className="text-[11px] font-semibold text-emerald-300">
                    {hoveredDay.count === 0
                      ? "No activities recorded"
                      : `${hoveredDay.count} ${hoveredDay.count === 1 ? "activity" : "activities"}`}
                  </p>
                </div>,
                document.body
              )}

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-sky-100/70 pt-2.5 text-[11px] text-slate-500">
              <div className="min-w-0">
                {hoveredDay || selectedDay ? (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/80 px-2.5 py-1 font-semibold text-sky-900">
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                    <span>
                      {formatHeatmapDate((hoveredDay || selectedDay).date)}:{" "}
                      <strong className="font-mono text-emerald-700">
                        {(hoveredDay || selectedDay).count}
                      </strong>{" "}
                      {(hoveredDay || selectedDay).count === 1 ? "activity" : "activities"}
                    </span>
                  </span>
                ) : (
                  <span>Hover or tap any day square to inspect exact date &amp; count</span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <span>Less</span>
                {[0, 1, 2, 4, 7].map((lvl) => (
                  <span
                    key={lvl}
                    className={`inline-block h-2.5 w-2.5 rounded-[2px] border ${getHeatmapColor(lvl)}`}
                  />
                ))}
                <span>More</span>
              </div>
            </div>
          </Card>

          {/* Tabbed Recent Submissions / Activity */}
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-100 bg-sky-50/50 px-3.5 py-2.5 sm:px-5 sm:py-3">
              <div className="flex max-w-full items-center gap-1 overflow-x-auto pb-0.5 sm:gap-1.5 sm:pb-0">
                {[
                  { id: "solved", label: `Recent Solved (${profile.recent_solved?.length || 0})` },
                  { id: "attempted", label: `In Progress (${profile.recent_attempted?.length || 0})` },
                  { id: "quizzes", label: `Quiz History (${profile.recent_quizzes?.length || 0})` },
                  {
                    id: "matches",
                    label: `Friendly Matches (${profile.friendly_match_stats?.recent_matches?.length || 0})`,
                  },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActivityTab(tab.id)}
                    className={`shrink-0 rounded-xl px-2.5 py-1.5 text-xs font-bold transition-all sm:px-3 ${
                      activityTab === tab.id
                        ? "border border-sky-200 bg-white text-sky-800 shadow-xs"
                        : "text-slate-600 hover:bg-white/70 hover:text-slate-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <Link
                to="/student/practice"
                className="text-xs font-semibold text-sky-700 hover:underline"
              >
                Explore all problems
              </Link>
            </div>

            {activityTab === "solved" && (
              <div className="divide-y divide-slate-100">
                {(profile.recent_solved || []).length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    {isOwnProfile
                      ? "Solve your first coding problem in the Practice Arena to see your recent accepted submissions here."
                      : `${student?.name || "This student"} has not completed a coding or SQL problem yet.`}
                  </div>
                ) : (
                  profile.recent_solved.map((item) =>
                    !isOwnProfile ? (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => openSubmissionModal(student?.id, item)}
                        className="flex w-full flex-col gap-2.5 px-4 py-3.5 text-left transition-colors hover:bg-sky-50/60 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {item.title}
                            </p>
                            <p className="text-xs text-slate-500">
                              {item.topic} • {item.best_passed_count}/{item.total_count} passed
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:gap-2.5">
                          <Badge variant={difficultyVariant(item.difficulty)}>
                            {item.difficulty}
                          </Badge>
                          <span className="font-mono text-xs text-slate-500">
                            {formatShortDuration(item.best_elapsed_seconds)}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800">
                            <Eye className="h-3.5 w-3.5 text-sky-600" />
                            View Code &amp; Question
                          </span>
                        </div>
                      </button>
                    ) : (
                      <div
                        key={item.id}
                        className="flex flex-col gap-2.5 px-4 py-3.5 transition-colors hover:bg-sky-50/40 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5"
                      >
                        <Link
                          to={
                            item.question_type === "sql"
                              ? `/student/sql-practice/${item.id}`
                              : `/student/practice/${item.id}`
                          }
                          className="flex min-w-0 flex-1 items-center gap-3"
                        >
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900 hover:text-sky-700">
                              {item.title}
                            </p>
                            <p className="text-xs text-slate-500">
                              {item.topic} • {item.best_passed_count}/{item.total_count} passed
                            </p>
                          </div>
                        </Link>
                        <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:gap-2.5">
                          <Badge variant={difficultyVariant(item.difficulty)}>
                            {item.difficulty}
                          </Badge>
                          <span className="font-mono text-xs text-slate-500">
                            {formatShortDuration(item.best_elapsed_seconds)}
                          </span>
                          <button
                            type="button"
                            onClick={() => openSubmissionModal(student?.id, item)}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-xs font-semibold text-sky-800 hover:bg-sky-50"
                          >
                            <Eye className="h-3.5 w-3.5 text-sky-600" />
                            View Code
                          </button>
                        </div>
                      </div>
                    )
                  )
                )}
              </div>
            )}

            {activityTab === "attempted" && (
              <div className="divide-y divide-slate-100">
                {(profile.recent_attempted || []).length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    No unfinished coding attempts right now.
                  </div>
                ) : (
                  profile.recent_attempted.map((item) =>
                    !isOwnProfile ? (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => openSubmissionModal(student?.id, item)}
                        className="flex w-full flex-col gap-2.5 px-4 py-3.5 text-left transition-colors hover:bg-sky-50/60 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <Clock className="h-4 w-4 shrink-0 text-amber-600" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {item.title}
                            </p>
                            <p className="text-xs text-slate-500">
                              {item.topic} • Best: {item.best_passed_count}/{item.total_count} passed
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:gap-2.5">
                          <Badge variant={difficultyVariant(item.difficulty)}>
                            {item.difficulty}
                          </Badge>
                          <span className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800">
                            <Eye className="h-3.5 w-3.5 text-sky-600" />
                            View Attempt
                          </span>
                        </div>
                      </button>
                    ) : (
                      <div
                        key={item.id}
                        className="flex flex-col gap-2.5 px-4 py-3.5 transition-colors hover:bg-sky-50/40 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5"
                      >
                        <Link
                          to={
                            item.question_type === "sql"
                              ? `/student/sql-practice/${item.id}`
                              : `/student/practice/${item.id}`
                          }
                          className="flex min-w-0 flex-1 items-center gap-3"
                        >
                          <Clock className="h-4 w-4 shrink-0 text-amber-600" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900 hover:text-sky-700">
                              {item.title}
                            </p>
                            <p className="text-xs text-slate-500">
                              {item.topic} • Best: {item.best_passed_count}/{item.total_count} passed
                            </p>
                          </div>
                        </Link>
                        <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:gap-2.5">
                          <Badge variant={difficultyVariant(item.difficulty)}>
                            {item.difficulty}
                          </Badge>
                          <button
                            type="button"
                            onClick={() => openSubmissionModal(student?.id, item)}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-xs font-semibold text-sky-800 hover:bg-sky-50"
                          >
                            <Eye className="h-3.5 w-3.5 text-sky-600" />
                            View Code
                          </button>
                          <Link
                            to={
                              item.question_type === "sql"
                                ? `/student/sql-practice/${item.id}`
                                : `/student/practice/${item.id}`
                            }
                            className="rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900 hover:bg-amber-200"
                          >
                            Continue
                          </Link>
                        </div>
                      </div>
                    )
                  )
                )}
              </div>
            )}

            {activityTab === "quizzes" && (
              <div className="divide-y divide-slate-100">
                {(profile.recent_quizzes || []).length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    No completed quizzes yet.
                  </div>
                ) : (
                  profile.recent_quizzes.map((att) =>
                    isOwnProfile ? (
                      <Link
                        key={att.attempt_id}
                        to={`/student/result/${att.attempt_id}`}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-sky-50/50"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {att.quiz_title}{" "}
                            <span className="font-mono text-xs text-slate-400">
                              (Attempt #{att.attempt_number})
                            </span>
                          </p>
                          <p className="text-xs text-slate-500">
                            {formatDateTime(att.submitted_at)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-xs font-bold text-slate-700">
                            {att.score}/{att.max_score} ({att.percentage}%)
                          </span>
                          <Badge variant={att.passed ? "success" : "danger"}>
                            {att.passed ? "Passed" : "Needs Review"}
                          </Badge>
                        </div>
                      </Link>
                    ) : (
                      <div
                        key={att.attempt_id}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {att.quiz_title}{" "}
                            <span className="font-mono text-xs text-slate-400">
                              (Attempt #{att.attempt_number})
                            </span>
                          </p>
                          <p className="text-xs text-slate-500">
                            {formatDateTime(att.submitted_at)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-xs font-bold text-slate-700">
                            {att.score}/{att.max_score} ({att.percentage}%)
                          </span>
                          <Badge variant={att.passed ? "success" : "danger"}>
                            {att.passed ? "Passed" : "Needs Review"}
                          </Badge>
                        </div>
                      </div>
                    )
                  )
                )}
              </div>
            )}

            {activityTab === "matches" && (
              <div className="divide-y divide-slate-100">
                {(profile.friendly_match_stats?.recent_matches || []).length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    {isOwnProfile
                      ? "Challenge online friends in the Friendly Match Arena to earn Gold, Silver, and Bronze medals!"
                      : `${student?.name || "This student"} hasn't completed a friendly match yet.`}
                  </div>
                ) : (
                  profile.friendly_match_stats.recent_matches.map((fm) => (
                    <div
                      key={fm.match_id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-sky-50/40"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-bold text-slate-900">{fm.title}</p>
                          <QuestionModeBadge mode={fm.question_mode} />
                        </div>
                        <p className="text-xs text-slate-500">
                          <span className="font-mono font-semibold text-slate-700">{fm.match_code}</span>{" "}
                          • Solved {fm.solved_count}/{fm.total_questions} • {fm.player_count} Players
                          {fm.ended_at && ` • ${formatDateTime(fm.ended_at)}`}
                        </p>
                      </div>
                      <MedalBadge medal={fm.medal} showRank />
                    </div>
                  ))
                )}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Edit Student Profile Modal */}
      <Modal
        open={editOpen}
        onClose={() => !saving && setEditOpen(false)}
        title="Edit Student Profile"
        subtitle="Update your display name, contact number, or account password."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div>
            <label
              htmlFor="edit-profile-name"
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500"
            >
              Full Name *
            </label>
            <input
              id="edit-profile-name"
              type="text"
              required
              minLength={2}
              maxLength={150}
              value={editForm.name}
              onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="edit-profile-email"
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500"
            >
              Email Address (Login ID)
            </label>
            <input
              id="edit-profile-email"
              type="email"
              disabled
              value={student?.email || ""}
              className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500"
            />
          </div>

          <div>
            <label
              htmlFor="edit-profile-phone"
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500"
            >
              Phone Number
            </label>
            <input
              id="edit-profile-phone"
              type="text"
              maxLength={25}
              value={editForm.phone}
              onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
              placeholder="+91 9876543210"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="space-y-3 rounded-xl border border-sky-100 bg-sky-50/50 p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-900">
              <KeyRound className="h-3.5 w-3.5 text-sky-600" />
              Change Password (Optional)
            </p>
            <div>
              <label
                htmlFor="edit-current-password"
                className="mb-1 block text-xs font-semibold text-slate-600"
              >
                Current Password
              </label>
              <input
                id="edit-current-password"
                type="password"
                value={editForm.current_password}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, current_password: e.target.value }))
                }
                placeholder="Required only if setting a new password"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="edit-new-password"
                className="mb-1 block text-xs font-semibold text-slate-600"
              >
                New Password
              </label>
              <input
                id="edit-new-password"
                type="password"
                minLength={6}
                value={editForm.new_password}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, new_password: e.target.value }))
                }
                placeholder="At least 6 characters"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button
              variant="secondary"
              disabled={saving}
              onClick={() => setEditOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Submitted Code & Question Inspection Modal */}
      <Modal
        open={submissionModalOpen}
        onClose={() => setSubmissionModalOpen(false)}
        title={submissionDetail ? submissionDetail.title : "Loading Submission..."}
        subtitle={
          submissionDetail
            ? `${submissionDetail.student_name}'s ${
                submissionDetail.question_type === "sql" ? "SQL" : "Java"
              } submission • ${submissionDetail.best_passed_count}/${
                submissionDetail.total_count
              } passed`
            : "Fetching problem statement and submitted code..."
        }
        maxWidth="max-w-4xl"
      >
        {submissionLoading ? (
          <div className="py-10">
            <Spinner label="Loading submitted code & question..." />
          </div>
        ) : submissionDetail ? (
          <div className="space-y-4">
            {/* Status & Problem Metadata Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-100 bg-sky-50/60 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant={submissionDetail.status === "solved" ? "success" : "warning"}>
                  {submissionDetail.status === "solved" ? "Solved" : "Attempted"}
                </Badge>
                <Badge variant={difficultyVariant(submissionDetail.difficulty)}>
                  {submissionDetail.difficulty}
                </Badge>
                <Badge variant="info">{submissionDetail.topic}</Badge>
                {submissionDetail.database_name && (
                  <Badge variant="violet">
                    <Database className="mr-1 inline h-3 w-3" />
                    {submissionDetail.database_name}
                  </Badge>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-semibold text-slate-600">
                <span>
                  Best: {submissionDetail.best_passed_count}/{submissionDetail.total_count}
                </span>
                {submissionDetail.best_elapsed_seconds != null && (
                  <span>• {formatShortDuration(submissionDetail.best_elapsed_seconds)}</span>
                )}
                <span>• {submissionDetail.attempts_count} run(s)</span>
              </div>
            </div>

            {/* Section Toggle Tabs */}
            <div className="inline-flex w-full rounded-xl border border-sky-200 bg-sky-50/70 p-1 sm:w-auto">
              <button
                type="button"
                onClick={() => setSubmissionTab("code")}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all sm:flex-initial ${
                  submissionTab === "code"
                    ? "bg-white text-sky-800 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                <span>{isOwnProfile ? "Your Submitted Code" : `${submissionDetail.student_name}'s Code`}</span>
              </button>
              <button
                type="button"
                onClick={() => setSubmissionTab("question")}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all sm:flex-initial ${
                  submissionTab === "question"
                    ? "bg-white text-sky-800 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Problem &amp; Examples</span>
              </button>
            </div>

            {submissionTab === "code" ? (
              submissionDetail.code ? (
                <SyntaxCodeViewer
                  code={submissionDetail.code}
                  language={submissionDetail.language}
                  filename={submissionDetail.language === "sql" ? "query.sql" : "Solution.java"}
                />
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                  No saved code was recorded for this submission yet.
                </div>
              )
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Question Description
                  </p>
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">
                    {submissionDetail.description || submissionDetail.prompt}
                  </p>
                </div>

                {(submissionDetail.example_testcases || []).length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Sample Examples
                    </p>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {submissionDetail.example_testcases.map((ex, idx) => (
                        <div
                          key={idx}
                          className="space-y-1.5 rounded-xl border border-sky-100 bg-sky-50/40 p-3 font-mono text-xs"
                        >
                          {ex.input !== undefined && (
                            <div className="break-words text-slate-700">
                              <strong className="text-slate-900">Input:</strong> {ex.input}
                            </div>
                          )}
                          {ex.output !== undefined && (
                            <div className="break-words text-emerald-800">
                              <strong>Output:</strong> {ex.output}
                            </div>
                          )}
                          {ex.explanation && (
                            <div className="font-sans text-[11px] text-slate-600">
                              {ex.explanation}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {(submissionDetail.constraints || []).length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Constraints
                    </p>
                    <ul className="space-y-1 font-mono text-xs text-slate-700">
                      {submissionDetail.constraints.map((c, idx) => (
                        <li key={idx} className="break-words">• {c}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <Button variant="secondary" size="sm" onClick={() => setSubmissionModalOpen(false)}>
                Close
              </Button>
              <Link
                to={
                  submissionDetail.question_type === "sql"
                    ? `/student/sql-practice/${submissionDetail.bank_item_id}`
                    : `/student/practice/${submissionDetail.bank_item_id}`
                }
                onClick={() => setSubmissionModalOpen(false)}
              >
                <Button variant="primary" size="sm">
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{isOwnProfile ? "Open in Editor" : "Solve in Practice Arena"}</span>
                </Button>
              </Link>
            </div>
          </div>
        ) : null}
      </Modal>
    </PortalLayout>
  );
}
