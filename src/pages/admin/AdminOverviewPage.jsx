import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  ClipboardList,
  Database,
  Eye,
  Plus,
  UserPlus,
  Users,
} from "lucide-react";
import PortalLayout from "../../components/layout/PortalLayout";
import { Badge, Button, Card, EmptyState, Spinner, StatCard } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";
import { adminApi, singaariApi } from "../../services/api";
import { formatDateTime, statusMeta } from "../../utils/formatters";
import AttemptDetailModal from "../../components/admin/AttemptDetailModal";

export default function AdminOverviewPage() {
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [llmStatus, setLlmStatus] = useState(null);
  const [inspectAttemptId, setInspectAttemptId] = useState(null);

  useEffect(() => {
    adminApi
      .getOverview()
      .then(setData)
      .catch((err) => addToast(err.message || "Failed to load overview", "error"))
      .finally(() => setLoading(false));
    singaariApi
      .adminGetLlmStatus()
      .then(setLlmStatus)
      .catch(() => {});
  }, [addToast]);

  const stats = data?.stats || {};
  const activity = data?.recent_activity || [];

  return (
    <PortalLayout
      title="Administrator Overview"
      subtitle="Monitor students, quizzes, question bank, and exam integrity"
      actions={
        <>
          <Link to="/admin/students">
            <Button variant="secondary" size="sm">
              <UserPlus className="h-4 w-4" />
              Add Student
            </Button>
          </Link>
          <Link to="/admin/quizzes/new">
            <Button size="sm">
              <Plus className="h-4 w-4" />
              Create Quiz
            </Button>
          </Link>
        </>
      }
    >
      {loading ? (
        <Spinner label="Loading portal overview..." />
      ) : (
        <div className="space-y-6">
          {/* KPI Grid */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              className="animate-fade-in-up stagger-1"
              label="Registered Students"
              value={stats.total_students ?? 0}
              icon={Users}
              tone="brand"
            />
            <StatCard
              className="animate-fade-in-up stagger-2"
              label="Active Quizzes"
              value={stats.total_quizzes ?? 0}
              hint={`${stats.total_bank_questions ?? 0} in Question Bank`}
              icon={BookOpenCheck}
              tone="sky"
            />
            <StatCard
              className="animate-fade-in-up stagger-3"
              label="Completed Attempts"
              value={stats.completed_attempts ?? 0}
              hint={`${stats.total_assignments ?? 0} total allotted`}
              icon={CheckCircle2}
              tone="emerald"
            />
            <StatCard
              className="animate-fade-in-up stagger-4"
              label="Average Score"
              value={stats.average_percentage != null ? `${stats.average_percentage}%` : "—"}
              hint={`${stats.flagged_attempts ?? 0} attempts with violations`}
              icon={AlertTriangle}
              tone={stats.flagged_attempts > 0 ? "amber" : "brand"}
            />
          </div>

          {/* Quick Shortcuts Strip */}
          <div className="grid gap-3 sm:grid-cols-3">
            <Link
              to="/admin/question-bank"
              className="group flex items-center justify-between rounded-2xl border border-violet-200/80 bg-gradient-to-br from-violet-50 to-white p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-violet-100 p-2.5 text-violet-700">
                  <Database className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">Question Bank</p>
                  <p className="text-xs text-slate-500">Upload Excel/CSV by topic</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-violet-600 transition-transform group-hover:translate-x-1" />
            </Link>

            <Link
              to="/admin/quizzes/new"
              className="group flex items-center justify-between rounded-2xl border border-sky-200/80 bg-gradient-to-br from-sky-50 to-white p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-sky-100 p-2.5 text-sky-700">
                  <Plus className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">Quiz Builder</p>
                  <p className="text-xs text-slate-500">Random pools & multi-attempt</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-sky-600 transition-transform group-hover:translate-x-1" />
            </Link>

            <Link
              to="/admin/results/quiz"
              className="group flex items-center justify-between rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50 to-white p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-emerald-100 p-2.5 text-emerald-700">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">Quiz Analytics</p>
                  <p className="text-xs text-slate-500">Inspect results & violations</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-emerald-600 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>

          {/* Recent Activity */}
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4 sm:px-6">
              <div>
                <h2 className="text-base font-bold text-slate-900">Recent Quiz Activity</h2>
                <p className="text-xs text-slate-500">Latest student assignments and submissions</p>
              </div>
              <Link
                to="/admin/results/quiz"
                className="text-xs font-semibold text-brand-700 hover:underline"
              >
                Explore all results →
              </Link>
            </div>

            {activity.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={ClipboardList}
                  title="No quiz activity yet"
                  description="Start by adding students and creating a quiz to assign."
                />
              </div>
            ) : (
              <>
                {/* Mobile Card List */}
                <div className="divide-y divide-slate-100 md:hidden">
                  {activity.map((row) => {
                    const meta = statusMeta(row.attempt_status || row.assignment_status);
                    return (
                      <div key={row.row_key || row.assignment_id} className="space-y-2.5 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">{row.student_name}</p>
                            <p className="truncate text-xs text-slate-500">{row.quiz_title}</p>
                          </div>
                          <Badge variant={meta.variant}>{meta.label}</Badge>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                          <span className="font-mono font-semibold text-slate-900">
                            {row.percentage != null
                              ? `${row.score}/${row.max_score} (${row.percentage}%)`
                              : "Not graded"}
                          </span>
                          <span>
                            Flags:{" "}
                            <strong className={row.violation_count > 0 ? "text-rose-700" : "text-emerald-700"}>
                              {row.violation_count}
                            </strong>
                          </span>
                        </div>

                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[11px] text-slate-400">
                            {formatDateTime(row.submitted_at)}
                          </span>
                          {row.attempt_id && row.attempt_status !== "in_progress" && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setInspectAttemptId(row.attempt_id)}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Inspect
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-6 py-3">Student</th>
                        <th className="px-6 py-3">Quiz</th>
                        <th className="px-6 py-3">Status</th>
                        <th className="px-6 py-3">Score</th>
                        <th className="px-6 py-3">Violations</th>
                        <th className="px-6 py-3">Submitted</th>
                        <th className="px-6 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {activity.map((row) => {
                        const meta = statusMeta(row.attempt_status || row.assignment_status);
                        return (
                          <tr key={row.row_key || row.assignment_id} className="hover:bg-slate-50/70">
                            <td className="px-6 py-3.5">
                              <p className="font-semibold text-slate-900">{row.student_name}</p>
                              <p className="text-xs text-slate-500">{row.student_email}</p>
                            </td>
                            <td className="px-6 py-3.5 font-medium text-slate-800">
                              <span>{row.quiz_title}</span>
                              {row.attempt_number && (
                                <span className="ml-2 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                                  #{row.attempt_number}/{row.max_attempts}
                                </span>
                              )}
                            </td>
                            <td className="px-6 py-3.5">
                              <Badge variant={meta.variant}>{meta.label}</Badge>
                            </td>
                            <td className="px-6 py-3.5 font-mono text-xs font-semibold text-slate-900">
                              {row.percentage != null
                                ? `${row.score}/${row.max_score} (${row.percentage}%)`
                                : "—"}
                            </td>
                            <td className="px-6 py-3.5 font-mono text-xs">
                              <span
                                className={
                                  row.violation_count > 0
                                    ? "font-semibold text-rose-700"
                                    : "text-slate-500"
                                }
                              >
                                {row.violation_count}
                              </span>
                            </td>
                            <td className="px-6 py-3.5 text-xs text-slate-500">
                              {formatDateTime(row.submitted_at)}
                            </td>
                            <td className="px-6 py-3.5 text-right">
                              {row.attempt_id && row.attempt_status !== "in_progress" ? (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => setInspectAttemptId(row.attempt_id)}
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  Inspect
                                </Button>
                              ) : (
                                <span className="text-xs text-slate-400">—</span>
                              )}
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

          {/* Singaari LLM Key Health (read-only, masked keys) */}
          {llmStatus && (
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4 sm:px-6">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Singaari LLM Key Health</h2>
                  <p className="text-xs text-slate-500">
                    Strategy: <strong className="uppercase">{llmStatus.strategy}</strong> | {llmStatus.total_keys} configured key(s) (masked)
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => singaariApi.adminGetLlmStatus().then(setLlmStatus).catch(() => {})}
                >
                  Refresh
                </Button>
              </div>
              {llmStatus.keys?.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-xs">
                    <thead className="bg-slate-50 text-left font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-2.5">Slot</th>
                        <th className="px-5 py-2.5">Provider / Model</th>
                        <th className="px-5 py-2.5">Key</th>
                        <th className="px-5 py-2.5">Status</th>
                        <th className="px-5 py-2.5">Success / Fail</th>
                        <th className="px-5 py-2.5">Last Error</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {llmStatus.keys.map((k) => (
                        <tr key={k.slot}>
                          <td className="px-5 py-2.5 font-mono font-bold text-slate-700">#{k.slot}</td>
                          <td className="px-5 py-2.5">
                            <p className="font-semibold text-slate-900">{k.label || k.provider}</p>
                            <p className="font-mono text-[11px] text-slate-500">{k.model}</p>
                          </td>
                          <td className="px-5 py-2.5 font-mono text-slate-600">{k.masked_key}</td>
                          <td className="px-5 py-2.5">
                            <Badge
                              variant={
                                k.status === "healthy"
                                  ? "success"
                                  : k.status === "cooling_down"
                                  ? "warning"
                                  : "danger"
                              }
                            >
                              {k.status}
                            </Badge>
                          </td>
                          <td className="px-5 py-2.5 font-mono text-slate-700">
                            {k.success_count} / {k.failure_count}
                          </td>
                          <td className="px-5 py-2.5 text-slate-500">
                            {k.last_error_code ? `HTTP ${k.last_error_code}` : "None"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-5 text-xs text-slate-500">
                  No LLM API keys configured in backend environment. Singaari will use her rule-based fallback replies.
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      <AttemptDetailModal
        attemptId={inspectAttemptId}
        open={Boolean(inspectAttemptId)}
        onClose={() => setInspectAttemptId(null)}
      />
    </PortalLayout>
  );
}
