import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Award,
  BarChart3,
  CheckCircle2,
  Eye,
  Search,
  ShieldAlert,
  ShieldCheck,
  Target,
  TrendingUp,
} from "lucide-react";
import PortalLayout from "../../components/layout/PortalLayout";
import { Badge, Button, Card, EmptyState, Spinner, StatCard } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";
import { studentApi } from "../../services/api";
import {
  formatDateTime,
  formatDurationSeconds,
  questionTypeLabel,
  statusMeta,
} from "../../utils/formatters";
import ScoreRing from "../../components/results/ScoreRing";

export default function StudentAllResultsPage() {
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [search, setSearch] = useState("");
  const [outcomeFilter, setOutcomeFilter] = useState("all");

  useEffect(() => {
    studentApi
      .getAllResults()
      .then(setData)
      .catch((err) => addToast(err.message || "Failed to load result analysis", "error"))
      .finally(() => setLoading(false));
  }, [addToast]);

  const summary = data?.summary || {};
  const byType = data?.by_question_type || [];
  const attempts = data?.attempts || [];

  const filteredAttempts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return attempts.filter((att) => {
      if (outcomeFilter === "passed" && !att.passed) return false;
      if (outcomeFilter === "failed" && att.passed) return false;
      if (
        outcomeFilter === "flagged" &&
        !(att.violation_count > 0 || att.status === "terminated_malpractice")
      ) {
        return false;
      }
      if (q && !att.quiz_title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [attempts, search, outcomeFilter]);

  return (
    <PortalLayout
      title="Full Result Analysis"
      subtitle="Comprehensive analytics across every quiz attempt you have completed"
      actions={
        <Link to="/student">
          <Button variant="secondary" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Allotted Quizzes
          </Button>
        </Link>
      }
    >
      {loading ? (
        <Spinner label="Analyzing your quiz results..." />
      ) : attempts.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No completed quizzes yet"
          description="Attend and submit an allotted quiz to unlock your full performance breakdown and analytics."
          action={
            <Link to="/student">
              <Button>Go to Allotted Quizzes</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Hero Summary Banner */}
          <Card className="overflow-hidden border-sky-200/80 bg-gradient-to-r from-white via-sky-50/70 to-blue-50/80 p-5 sm:p-6">
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
              <div className="space-y-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-white px-3 py-1 text-xs font-semibold text-sky-800 shadow-sm">
                  <TrendingUp className="h-3.5 w-3.5 text-sky-600" />
                  Cumulative Performance Summary
                </span>
                <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                  {summary.total_quizzes_attended} Quiz
                  {summary.total_quizzes_attended === 1 ? "" : "zes"} Attended (
                  {summary.total_attempts} Attempt{summary.total_attempts === 1 ? "" : "s"})
                </h2>
                <p className="max-w-xl text-sm text-slate-600">
                  You have passed <strong>{summary.passed_count}</strong> attempt
                  {summary.passed_count === 1 ? "" : "s"} with a{" "}
                  <strong>{summary.pass_rate}%</strong> pass rate and{" "}
                  <strong>{summary.clean_attempts}</strong> clean proctored session
                  {summary.clean_attempts === 1 ? "" : "s"}.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-sky-200/80 bg-white/95 px-4 py-3.5 shadow-sm sm:flex-nowrap sm:gap-5 sm:px-5 sm:py-4">
                <ScoreRing
                  percentage={summary.average_percentage ?? 0}
                  passed={(summary.average_percentage ?? 0) >= 50}
                  size={92}
                />
                <div className="space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
                    Overall Average
                  </p>
                  <p className="font-mono text-2xl font-bold text-slate-900">
                    {summary.average_percentage ?? 0}%
                  </p>
                  <p className="text-xs text-slate-500">
                    Best: {summary.highest_percentage}% • Low: {summary.lowest_percentage}%
                  </p>
                </div>
              </div>
            </div>
          </Card>

          {/* 4 KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              className="animate-fade-in-up stagger-1"
              label="Total Attempts"
              value={summary.total_attempts ?? 0}
              hint={`Across ${summary.total_quizzes_attended ?? 0} distinct quizzes`}
              icon={BarChart3}
              tone="sky"
            />
            <StatCard
              className="animate-fade-in-up stagger-2"
              label="Average Score"
              value={summary.average_percentage != null ? `${summary.average_percentage}%` : "—"}
              hint={`Highest: ${summary.highest_percentage ?? 0}%`}
              icon={Award}
              tone="brand"
            />
            <StatCard
              className="animate-fade-in-up stagger-3"
              label="Pass Rate"
              value={summary.pass_rate != null ? `${summary.pass_rate}%` : "—"}
              hint={`${summary.passed_count ?? 0} passed • ${summary.failed_count ?? 0} failed`}
              icon={CheckCircle2}
              tone="emerald"
            />
            <StatCard
              className="animate-fade-in-up stagger-4"
              label="Exam Integrity"
              value={`${summary.clean_attempts ?? 0}/${summary.total_attempts ?? 0}`}
              hint={`${summary.total_violations ?? 0} total warning(s) logged`}
              icon={summary.total_violations > 0 ? ShieldAlert : ShieldCheck}
              tone={summary.total_violations > 0 ? "amber" : "emerald"}
            />
          </div>

          {/* Performance by Question Format */}
          {byType.length > 0 && (
            <Card className="p-5 sm:p-6">
              <div className="mb-4 flex items-center gap-2">
                <Target className="h-4 w-4 text-sky-600" />
                <h3 className="text-base font-bold text-slate-900">
                  Accuracy by Question Format
                </h3>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {byType.map((item) => (
                  <div
                    key={item.question_type}
                    className="rounded-xl border border-sky-100 bg-sky-50/40 p-4"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-800">
                        {questionTypeLabel(item.question_type)}
                      </span>
                      <span className="font-mono text-slate-500">{item.total_questions} Qs</span>
                    </div>
                    <div className="mt-2 flex items-baseline justify-between">
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {item.earned_marks} / {item.max_marks} pts
                      </span>
                      <span className="font-mono text-xs font-bold text-sky-700">
                        {item.accuracy_percentage}%
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white ring-1 ring-sky-100">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-500 to-blue-600 transition-all"
                        style={{ width: `${Math.min(100, Math.max(0, item.accuracy_percentage))}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      {item.correct_count} of {item.total_questions} fully correct
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Attended Quiz History Table & Cards */}
          <Card className="overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-sky-100 px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Attended Quizzes History ({filteredAttempts.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Click View Report on any attempt to inspect every question and answer
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative w-full sm:w-56">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search quiz title..."
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <select
                  aria-label="Filter attended quizzes"
                  value={outcomeFilter}
                  onChange={(e) => setOutcomeFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-sky-500 focus:outline-none"
                >
                  <option value="all">All Outcomes</option>
                  <option value="passed">Passed</option>
                  <option value="failed">Failed</option>
                  <option value="flagged">Flagged / Terminated</option>
                </select>
              </div>
            </div>

            {filteredAttempts.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No attended quizzes match your filter.
              </div>
            ) : (
              <>
                {/* Mobile Cards */}
                <div className="divide-y divide-slate-100 md:hidden">
                  {filteredAttempts.map((att) => {
                    const meta = statusMeta(att.status);
                    return (
                      <div key={att.attempt_id} className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-bold text-slate-900">{att.quiz_title}</p>
                            <p className="text-xs text-slate-500">
                              Attempt #{att.attempt_number}/{att.max_attempts} •{" "}
                              {formatDateTime(att.submitted_at)}
                            </p>
                          </div>
                          <Badge variant={att.passed ? "success" : "danger"}>
                            {att.passed ? "Passed" : "Failed"}
                          </Badge>
                        </div>

                        <div className="space-y-1.5 rounded-xl border border-sky-100 bg-sky-50/40 p-3">
                          <div className="flex items-center justify-between font-mono text-xs">
                            <span className="font-semibold text-slate-700">
                              Score: {att.score}/{att.max_score} ({att.correct_count}/
                              {att.total_questions} Qs)
                            </span>
                            <span
                              className={`font-bold ${
                                att.passed ? "text-emerald-700" : "text-rose-700"
                              }`}
                            >
                              {att.percentage}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white">
                            <div
                              className={`h-full rounded-full ${
                                att.passed ? "bg-emerald-500" : "bg-rose-500"
                              }`}
                              style={{ width: `${Math.max(0, Math.min(100, att.percentage))}%` }}
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <Badge variant={meta.variant}>{meta.label}</Badge>
                            <span className="font-mono text-slate-500">
                              {formatDurationSeconds(att.duration_seconds)}
                            </span>
                          </div>
                          <Link to={`/student/result/${att.attempt_id}`}>
                            <Button variant="secondary" size="sm">
                              <Eye className="h-3.5 w-3.5" />
                              View Report
                            </Button>
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-sky-50/60 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-6 py-3">Quiz</th>
                        <th className="px-4 py-3">Attempt</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Score & Accuracy</th>
                        <th className="px-4 py-3">Outcome</th>
                        <th className="px-4 py-3">Duration</th>
                        <th className="px-4 py-3">Integrity</th>
                        <th className="px-4 py-3">Submitted</th>
                        <th className="px-6 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {filteredAttempts.map((att) => {
                        const meta = statusMeta(att.status);
                        return (
                          <tr key={att.attempt_id} className="transition-colors hover:bg-sky-50/30">
                            <td className="px-6 py-3.5">
                              <p className="font-semibold text-slate-900">{att.quiz_title}</p>
                              <p className="text-xs text-slate-500">
                                {att.correct_count} / {att.total_questions} questions correct
                              </p>
                            </td>
                            <td className="px-4 py-3.5">
                              <span className="inline-flex rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                                #{att.attempt_number} / {att.max_attempts}
                              </span>
                            </td>
                            <td className="px-4 py-3.5">
                              <Badge variant={meta.variant}>{meta.label}</Badge>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="min-w-[140px] space-y-1">
                                <div className="flex items-center justify-between font-mono text-xs">
                                  <span className="font-semibold text-slate-900">
                                    {att.score}/{att.max_score}
                                  </span>
                                  <span
                                    className={`font-bold ${
                                      att.passed ? "text-emerald-700" : "text-rose-700"
                                    }`}
                                  >
                                    {att.percentage}%
                                  </span>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                  <div
                                    className={`h-full rounded-full ${
                                      att.passed ? "bg-emerald-500" : "bg-rose-500"
                                    }`}
                                    style={{
                                      width: `${Math.max(0, Math.min(100, att.percentage))}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <Badge variant={att.passed ? "success" : "danger"}>
                                {att.passed ? "Passed" : "Failed"}
                              </Badge>
                            </td>
                            <td className="px-4 py-3.5 font-mono text-xs text-slate-600">
                              {formatDurationSeconds(att.duration_seconds)}
                            </td>
                            <td className="px-4 py-3.5">
                              {att.violation_count > 0 ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono text-xs font-semibold text-rose-700">
                                  <ShieldAlert className="h-3 w-3" />
                                  {att.violation_count}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                                  <ShieldCheck className="h-3.5 w-3.5" />
                                  Clean
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3.5 text-xs text-slate-500">
                              {formatDateTime(att.submitted_at)}
                            </td>
                            <td className="px-6 py-3.5 text-right">
                              <Link to={`/student/result/${att.attempt_id}`}>
                                <Button variant="secondary" size="sm">
                                  <Eye className="h-3.5 w-3.5" />
                                  View Report
                                </Button>
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </Card>
        </div>
      )}
    </PortalLayout>
  );
}
