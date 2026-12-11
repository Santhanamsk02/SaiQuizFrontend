import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  ShieldAlert,
  ShieldCheck,
  Target,
} from "lucide-react";
import PortalLayout from "../../components/layout/PortalLayout";
import { Badge, Button, Card, Spinner } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";
import { studentApi } from "../../services/api";
import { formatDateTime, formatDurationSeconds, statusMeta } from "../../utils/formatters";
import ScoreRing from "../../components/results/ScoreRing";
import QuestionBreakdownList from "../../components/results/QuestionBreakdownList";

export default function StudentResultPage() {
  const { attemptId } = useParams();
  const [searchParams] = useSearchParams();
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState(null);

  const rawReturnTo = searchParams.get("returnTo") || "";
  const returnTo = rawReturnTo.startsWith("/student/") ? rawReturnTo : "";

  useEffect(() => {
    studentApi
      .getAttemptResult(attemptId)
      .then(setResult)
      .catch((err) => addToast(err.message || "Failed to load result", "error"))
      .finally(() => setLoading(false));
  }, [attemptId, addToast]);

  const meta = statusMeta(result?.status);
  const details = result?.graded_details || [];
  const correctCount = details.filter((d) => d.is_correct).length;
  const durationSeconds =
    result?.started_at && result?.submitted_at
      ? Math.max(
          0,
          Math.floor(
            (new Date(result.submitted_at).getTime() -
              new Date(result.started_at).getTime()) /
              1000
          )
        )
      : null;

  return (
    <PortalLayout
      title="Assessment Report"
      subtitle={result ? result.quiz_title : "Detailed quiz performance"}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {returnTo && (
            <Link to={returnTo}>
              <Button variant="primary" size="sm">
                <ArrowLeft className="h-4 w-4" />
                Back to Course
              </Button>
            </Link>
          )}
          <Link to="/student">
            <Button variant="secondary" size="sm">
              <ArrowLeft className="h-4 w-4" />
              Back to Quizzes
            </Button>
          </Link>
        </div>
      }
    >
      {loading ? (
        <Spinner label="Loading your result..." />
      ) : !result ? null : (
        <div className="space-y-6">
          {result.status === "terminated_malpractice" && (
            <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div>
                <p className="font-bold">Exam Auto-Terminated Due to Malpractice Warnings</p>
                <p className="mt-0.5 text-xs text-rose-700">
                  You reached the maximum limit of {result.max_violations} proctoring violations.
                  Your recorded answers up to that point were graded below.
                </p>
              </div>
            </div>
          )}

          {/* Hero Result Card */}
          <Card className="overflow-hidden">
            <div className="flex flex-col justify-between gap-5 p-4 sm:p-6 md:flex-row md:items-center md:gap-6">
              <div className="min-w-0 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={result.passed ? "success" : "danger"}>
                    {result.passed ? "Passed" : "Did Not Pass"}
                  </Badge>
                  <Badge variant={meta.variant}>{meta.label}</Badge>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
                    Attempt #{result.attempt_number} of {result.max_attempts}
                  </span>
                </div>

                <div>
                  <h2 className="break-words text-lg font-bold tracking-tight text-slate-900 sm:text-2xl">
                    {result.quiz_title}
                  </h2>
                  <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarCheck2 className="h-3.5 w-3.5 text-slate-400" />
                      Submitted {formatDateTime(result.submitted_at)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      Duration: {formatDurationSeconds(durationSeconds)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-4 rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3.5 sm:flex-nowrap sm:justify-start sm:gap-5 sm:px-5 sm:py-4">
                <ScoreRing percentage={result.percentage} passed={result.passed} size={92} />
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Final Score
                  </p>
                  <p className="font-mono text-2xl font-bold text-slate-900">
                    {result.score} <span className="text-base font-medium text-slate-500">/ {result.max_score}</span>
                  </p>
                  <p className="text-xs text-slate-600">
                    {correctCount} of {details.length} questions fully correct
                  </p>
                </div>
              </div>
            </div>

            {/* Key Metrics Strip */}
            <div className="grid grid-cols-2 divide-y divide-slate-200 border-t border-slate-200 bg-slate-50/60 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
              <div className="p-4">
                <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <Target className="h-3.5 w-3.5 text-brand-600" />
                  Accuracy
                </p>
                <p className="mt-1 font-mono text-base font-bold text-slate-900">
                  {details.length > 0 ? Math.round((correctCount / details.length) * 100) : 0}%
                </p>
              </div>

              <div className="p-4">
                <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  Correct Answers
                </p>
                <p className="mt-1 font-mono text-base font-bold text-slate-900">
                  {correctCount} / {details.length}
                </p>
              </div>

              <div className="p-4">
                <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <Clock className="h-3.5 w-3.5 text-slate-500" />
                  Time Spent
                </p>
                <p className="mt-1 font-mono text-base font-bold text-slate-900">
                  {formatDurationSeconds(durationSeconds)}
                </p>
              </div>

              <div className="p-4">
                <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  {result.violation_count > 0 ? (
                    <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  )}
                  Exam Integrity
                </p>
                <p
                  className={`mt-1 font-mono text-base font-bold ${
                    result.violation_count > 0 ? "text-rose-700" : "text-emerald-700"
                  }`}
                >
                  {result.violation_count === 0
                    ? "Clean (0 flags)"
                    : `${result.violation_count} / ${result.max_violations} flags`}
                </p>
              </div>
            </div>
          </Card>

          {/* Breakdown & Filters */}
          <section className="space-y-3">
            <h3 className="text-base font-bold text-slate-900">
              Question Breakdown & Review
            </h3>
            <QuestionBreakdownList
              details={details}
              answerLabel="Your Answer"
              expectedLabel="Correct Answer"
            />
          </section>
        </div>
      )}
    </PortalLayout>
  );
}
