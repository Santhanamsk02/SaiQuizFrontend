import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, Award, BarChart3, CheckCircle2, Clock, Users } from "lucide-react";
import PortalLayout from "../../components/layout/PortalLayout";
import { Badge, Card, EmptyState, Spinner, StatCard } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";
import { adminApi } from "../../services/api";
import AttemptDetailModal from "../../components/admin/AttemptDetailModal";
import ResultsTableCard from "../../components/results/ResultsTableCard";
import ScoreRing from "../../components/results/ScoreRing";

export default function AdminResultsByQuizPage() {
  const { quizId } = useParams();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [quizzes, setQuizzes] = useState([]);
  const [selectedQuizId, setSelectedQuizId] = useState(quizId || "");
  const [loadingList, setLoadingList] = useState(true);
  const [loadingResults, setLoadingResults] = useState(false);
  const [report, setReport] = useState(null);
  const [inspectAttemptId, setInspectAttemptId] = useState(null);

  useEffect(() => {
    adminApi
      .listQuizzes()
      .then((list) => {
        setQuizzes(list);
        if (!quizId && list.length > 0) {
          setSelectedQuizId(String(list[0].id));
        }
      })
      .catch((err) => addToast(err.message || "Failed to load quizzes", "error"))
      .finally(() => setLoadingList(false));
  }, [quizId, addToast]);

  useEffect(() => {
    if (quizId) setSelectedQuizId(quizId);
  }, [quizId]);

  useEffect(() => {
    if (!selectedQuizId) {
      setReport(null);
      return;
    }
    setLoadingResults(true);
    adminApi
      .getQuizResults(selectedQuizId)
      .then(setReport)
      .catch((err) => addToast(err.message || "Failed to load quiz results", "error"))
      .finally(() => setLoadingResults(false));
  }, [selectedQuizId, addToast]);

  const handleSelectQuiz = (id) => {
    setSelectedQuizId(id);
    navigate(id ? `/admin/results/quiz/${id}` : "/admin/results/quiz");
  };

  const summary = report?.summary || {};
  const quiz = report?.quiz;

  return (
    <PortalLayout
      title="Results by Quiz"
      subtitle="Analyze cohort performance, attempt history, and proctoring integrity per quiz"
    >
      {loadingList ? (
        <Spinner label="Loading quizzes..." />
      ) : quizzes.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No quizzes found"
          description="Create a quiz and assign it to students to see results here."
        />
      ) : (
        <div className="space-y-6">
          {/* Quiz Selector */}
          <Card className="p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label htmlFor="quiz-selector" className="text-sm font-semibold text-slate-800">
                Select Quiz
              </label>
              <select
                id="quiz-selector"
                value={selectedQuizId}
                onChange={(e) => handleSelectQuiz(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 sm:max-w-md focus:border-brand-600 focus:outline-none"
              >
                {quizzes.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.title} ({q.completed_count}/{q.assigned_count} completed)
                  </option>
                ))}
              </select>
            </div>
          </Card>

          {loadingResults ? (
            <Spinner label="Loading quiz analytics..." />
          ) : (
            report && (
              <>
                {/* Quiz Context Banner */}
                <Card className="flex flex-col justify-between gap-5 p-6 md:flex-row md:items-center">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="info">
                        {quiz.questions_to_ask
                          ? `${quiz.effective_question_count} random from ${quiz.question_count} Qs`
                          : `${quiz.question_count} Questions`}
                      </Badge>
                      <Badge variant="neutral">
                        Max {quiz.max_attempts || 1} Attempt{(quiz.max_attempts || 1) === 1 ? "" : "s"}
                      </Badge>
                      <Badge variant="neutral">Pass ≥ {quiz.passing_percentage}%</Badge>
                    </div>
                    <h2 className="text-xl font-bold text-slate-900">{quiz.title}</h2>
                    {quiz.description && (
                      <p className="max-w-2xl text-sm text-slate-600">{quiz.description}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {quiz.duration_minutes} mins
                      </span>
                      <span className="font-mono">
                        Total Pool Marks: {quiz.total_marks}
                      </span>
                      <span>
                        Max Violations: {quiz.max_violations}
                      </span>
                    </div>
                  </div>

                  {summary.average_percentage != null && (
                    <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 px-5 py-3.5">
                      <ScoreRing
                        percentage={summary.average_percentage}
                        passed={summary.average_percentage >= quiz.passing_percentage}
                        size={82}
                        strokeWidth={8}
                      />
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          Cohort Average
                        </p>
                        <p className="font-mono text-lg font-bold text-slate-900">
                          {summary.average_percentage}%
                        </p>
                        <p className="text-xs text-slate-500">
                          Range: {summary.lowest_percentage}% – {summary.highest_percentage}%
                        </p>
                      </div>
                    </div>
                  )}
                </Card>

                {/* KPI Cards */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard
                    label="Assigned Students"
                    value={summary.total_assigned ?? 0}
                    hint={`${summary.completed_count ?? 0} attempts finished • ${summary.pending_count ?? 0} pending`}
                    icon={Users}
                    tone="brand"
                  />
                  <StatCard
                    label="Average Score"
                    value={summary.average_percentage != null ? `${summary.average_percentage}%` : "—"}
                    hint={
                      summary.highest_percentage != null
                        ? `High: ${summary.highest_percentage}% • Low: ${summary.lowest_percentage}%`
                        : "No completed attempts"
                    }
                    icon={Award}
                    tone="emerald"
                  />
                  <StatCard
                    label="Pass Rate"
                    value={summary.pass_rate != null ? `${summary.pass_rate}%` : "—"}
                    hint={`Pass threshold: ${quiz.passing_percentage}%`}
                    icon={CheckCircle2}
                    tone="slate"
                  />
                  <StatCard
                    label="Malpractice Flags"
                    value={summary.total_violations ?? 0}
                    hint={`${summary.terminated_count ?? 0} auto-terminated`}
                    icon={AlertTriangle}
                    tone={summary.total_violations > 0 ? "rose" : "emerald"}
                  />
                </div>

                {/* Modern Filterable + Exportable Results Table */}
                <ResultsTableCard
                  title={`Student Submissions — ${quiz.title}`}
                  mode="quiz"
                  results={report.results}
                  emptyText="This quiz has not been assigned to any students yet."
                  exportFilename={`quiz_${quiz.id}_results.csv`}
                  onInspectAttempt={setInspectAttemptId}
                />
              </>
            )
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
