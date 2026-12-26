import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  BookOpenCheck,
  CalendarClock,
  Clock,
  Code2,
  Database,
  Eye,
  GitBranch,
  ListChecks,
  Play,
  RotateCcw,
  ShieldCheck,
  Swords,
  Trophy,
} from "lucide-react";
import PortalLayout from "../../components/layout/PortalLayout";
import { Badge, Button, Card, EmptyState, Spinner } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";
import { studentApi } from "../../services/api";
import { cheerpjRuntime } from "../../engine/cheerpjRuntime";
import { formatDateTime, statusMeta } from "../../utils/formatters";
import { SingaariGoalCard } from "../../singaari/GoalTracker";

const CARD_ACCENTS = [
  "from-brand-500 to-violet-500",
  "from-sky-500 to-cyan-500",
  "from-emerald-500 to-teal-500",
  "from-amber-500 to-orange-500",
];

export default function StudentDashboardPage() {
  const { addToast } = useToast();
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadAssignments = useCallback(async () => {
    setLoading(true);
    try {
      const list = await studentApi.listAssignments();
      setAssignments(list);
    } catch (err) {
      addToast(err.message || "Failed to load allotted quizzes", "error");
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadAssignments();
    // Pre-warm Java 17 CheerpJ runtime quietly in the background while student browses dashboard
    cheerpjRuntime.prewarmWhenIdle(1200);
  }, [loadAssignments]);

  const activeAvailable = assignments.filter((a) => a.can_start_new_attempt).length;
  const totalCompleted = assignments.reduce((sum, a) => sum + (a.attempts_used || 0), 0);

  return (
    <PortalLayout
      title="My Allotted Quizzes"
      subtitle="Attend assigned assessments in full-screen proctored mode"
      actions={
        <Link to="/student/results">
          <Button variant="secondary" size="sm">
            <BarChart3 className="h-4 w-4 text-sky-600" />
            Full Result Analysis
          </Button>
        </Link>
      }
    >
      {/* Hero Proctoring & Quick-Launch Banner */}
      <div
        data-singaari-tour="dashboard"
        className="hero-mesh mb-5 overflow-hidden rounded-2xl border border-sky-200/80 p-4 text-slate-900 shadow-sm sm:mb-6 sm:p-6"
      >
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-start gap-3">
            <div className="shrink-0 rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 p-2.5 text-white shadow-md shadow-sky-500/25">
              <ShieldCheck className="h-5 w-5 sm:h-6 sm:w-6" />
            </div>
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-white/90 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-700">
                Student Command Center
              </span>
              <h2 className="mt-1.5 text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                Proctored Assessment &amp; Practice Hub
              </h2>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600 sm:text-sm">
                Quizzes run in fullscreen proctored mode. Explore structured courses, coding
                arenas, and SQL challenges right below.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:shrink-0 sm:gap-3">
            <div className="rounded-xl border border-sky-200/80 bg-white/95 px-3.5 py-2.5 shadow-2xs sm:min-w-[104px] sm:px-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-sky-700 sm:text-[11px]">
                Available
              </p>
              <p className="font-mono text-lg font-extrabold text-slate-900 sm:text-xl">
                {activeAvailable}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200/80 bg-white/95 px-3.5 py-2.5 shadow-2xs sm:min-w-[104px] sm:px-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 sm:text-[11px]">
                Submitted
              </p>
              <p className="font-mono text-lg font-extrabold text-slate-900 sm:text-xl">
                {totalCompleted}
              </p>
            </div>
          </div>
        </div>

        {/* Quick Practice Track Navigation Grid (zero horizontal scrollbars on mobile) */}
        <div className="mt-4 grid grid-cols-2 gap-2 border-t border-sky-200/60 pt-3.5 sm:flex sm:flex-wrap sm:items-center">
          {[
            { to: "/student/courses", label: "Courses", icon: BookOpen, cls: "text-sky-700 border-sky-200 bg-white hover:border-sky-300 hover:bg-sky-50" },
            { to: "/student/roadmap", label: "Roadmaps", icon: GitBranch, cls: "text-violet-700 border-violet-200 bg-white hover:border-violet-300 hover:bg-violet-50" },
            { to: "/student/friendly-match", label: "Friendly Match", icon: Swords, cls: "text-rose-700 border-rose-200 bg-white hover:border-rose-300 hover:bg-rose-50" },
            { to: "/student/practice", label: "Java Arena", icon: Code2, cls: "text-blue-700 border-blue-200 bg-white hover:border-blue-300 hover:bg-blue-50" },
            { to: "/student/sql-practice", label: "SQL Arena", icon: Database, cls: "text-indigo-700 border-indigo-200 bg-white hover:border-indigo-300 hover:bg-indigo-50" },
            { to: "/student/mcq-practice", label: "MCQ Bank", icon: ListChecks, cls: "text-emerald-700 border-emerald-200 bg-white hover:border-emerald-300 hover:bg-emerald-50" },
            { to: "/student/leaderboard", label: "Leaderboard", icon: Trophy, cls: "text-amber-700 border-amber-200 bg-white hover:border-amber-300 hover:bg-amber-50 col-span-2 sm:col-span-1" },
          ].map((quick) => {
            const QuickIcon = quick.icon;
            return (
              <Link
                key={quick.to}
                to={quick.to}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold shadow-2xs transition-all hover:-translate-y-0.5 sm:justify-start ${quick.cls}`}
              >
                <QuickIcon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{quick.label}</span>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Singaari Daily Goal Card */}
      <SingaariGoalCard />

      {loading ? (
        <Spinner label="Loading allotted quizzes..." />
      ) : assignments.length === 0 ? (
        <EmptyState
          icon={BookOpenCheck}
          title="No quizzes allotted yet"
          description="When your administrator assigns a quiz to you, it will appear here."
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {assignments.map((item, idx) => {
            const meta = statusMeta(item.attempt_status || item.status);
            const accent = CARD_ACCENTS[idx % CARD_ACCENTS.length];
            const isExpired =
              !item.has_in_progress_attempt &&
              item.attempts_used < item.max_attempts &&
              item.due_at &&
              new Date(item.due_at).getTime() < Date.now();
            const history = item.attempt_history || [];

            return (
              <Card
                key={item.assignment_id}
                hover
                className="relative flex flex-col justify-between overflow-hidden p-4 sm:p-6"
              >
                <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${accent}`} />
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-base font-bold text-slate-900 sm:text-lg">
                        {item.quiz_title}
                      </h3>
                      {item.quiz_description && (
                        <p className="mt-1 line-clamp-2 text-sm text-slate-600">
                          {item.quiz_description}
                        </p>
                      )}
                    </div>
                    <Badge variant={meta.variant}>{meta.label}</Badge>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
                      <Clock className="h-3.5 w-3.5 text-brand-600" />
                      {item.duration_minutes} mins
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono">
                      {item.effective_question_count} Qs
                      {item.questions_to_ask ? ` (random from ${item.question_count})` : ""}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono">
                      Attempts: {item.attempts_used} / {item.max_attempts}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                      Max {item.max_violations} warnings
                    </span>
                    {item.show_answer && (
                      <Badge variant="sky">Instant Answer Lock</Badge>
                    )}
                  </div>

                  {item.due_at && (
                    <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
                      <CalendarClock className="h-3.5 w-3.5" />
                      Due: {formatDateTime(item.due_at)}
                    </p>
                  )}

                  {history.length > 0 && (
                    <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Attempt History
                      </p>
                      {history.map((att) => (
                        <div
                          key={att.attempt_id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white px-3 py-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <Award
                              className={`h-3.5 w-3.5 shrink-0 ${
                                att.passed ? "text-emerald-600" : "text-rose-600"
                              }`}
                            />
                            <span className="font-mono font-semibold text-slate-800">
                              #{att.attempt_number}: {att.score}/{att.max_score} ({att.percentage}%)
                            </span>
                            <Badge variant={att.passed ? "success" : "danger"}>
                              {att.passed ? "Passed" : "Failed"}
                            </Badge>
                          </div>
                          <Link
                            to={`/student/result/${att.attempt_id}`}
                            className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View Report
                          </Link>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-xs text-slate-500">
                    Assigned {formatDateTime(item.assigned_at)}
                  </span>

                  {item.can_start_new_attempt ? (
                    <Link to={`/student/exam/${item.assignment_id}`} className="w-full sm:w-auto">
                      <Button size="sm" className="w-full sm:w-auto">
                        {item.attempts_used > 0 && !item.has_in_progress_attempt ? (
                          <RotateCcw className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                        {item.has_in_progress_attempt
                          ? "Resume Exam"
                          : item.attempts_used > 0
                          ? `Retake (Attempt #${item.attempts_used + 1})`
                          : "Attend Quiz"}
                      </Button>
                    </Link>
                  ) : isExpired ? (
                    <Badge variant="danger">Past Due Date</Badge>
                  ) : (
                    <Badge variant="neutral">All Attempts Used</Badge>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </PortalLayout>
  );
}
