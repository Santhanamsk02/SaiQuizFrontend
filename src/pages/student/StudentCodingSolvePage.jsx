import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  AlarmClock,
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  PauseCircle,
  RotateCcw,
} from "lucide-react";
import { studentApi } from "../../services/api";
import CodingExamWorkspace from "../../components/student/CodingExamWorkspace";
import SqlExamWorkspace from "../../components/student/SqlExamWorkspace";
import { Badge, Button, Card, Modal, Spinner } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";
import { formatCountdown } from "../../utils/formatters";

const DIFFICULTY_TARGET_SECONDS = {
  Easy: 10 * 60,
  Medium: 20 * 60,
  Hard: 50 * 60,
};

function difficultyVariant(diff) {
  if (diff === "Easy") return "success";
  if (diff === "Hard") return "danger";
  return "warning";
}

export default function StudentCodingSolvePage() {
  const { bankItemId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const queueIds = useMemo(() => {
    const raw = location.state?.queueIds;
    return Array.isArray(raw) ? raw : [];
  }, [location.state]);

  const currentQueueIdx = queueIds.findIndex((id) => String(id) === String(bankItemId));
  const prevQuestionId = currentQueueIdx > 0 ? queueIds[currentQueueIdx - 1] : null;
  const nextQuestionId =
    currentQueueIdx !== -1 && currentQueueIdx < queueIds.length - 1
      ? queueIds[currentQueueIdx + 1]
      : null;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [problem, setProblem] = useState(null);
  const [answer, setAnswer] = useState({});
  const [progress, setProgress] = useState(null);
  const [statusUpdating, setStatusUpdating] = useState(false);

  // Practice Timer State (auto-starts only when student begins typing code)
  const [timerStarted, setTimerStarted] = useState(false);
  const [timerPausedByEval, setTimerPausedByEval] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [timeUpModalOpen, setTimeUpModalOpen] = useState(false);
  const timeUpShownRef = useRef(false);
  const elapsedRef = useRef(0);
  const saveTimerRef = useRef(null);
  const lastCodeRef = useRef("");

  useEffect(() => {
    elapsedRef.current = elapsedSeconds;
  }, [elapsedSeconds]);

  // Load problem & saved progress
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setTimerStarted(false);
    setTimerPausedByEval(false);
    setElapsedSeconds(0);
    elapsedRef.current = 0;
    timeUpShownRef.current = false;
    setTimeUpModalOpen(false);
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);

    studentApi
      .getPracticeQuestion(bankItemId)
      .then((res) => {
        if (!active) return;
        setProblem(res);
        setProgress(res.progress);
        const starter =
          res.payload?.starter_code ||
          res.payload?.method_definition?.starter_code ||
          "";
        const initialCode = res.progress?.last_code ?? starter;
        lastCodeRef.current = initialCode;
        setAnswer({
          code: initialCode,
          passed_count: res.progress?.best_passed_count || 0,
          total_count: res.progress?.total_count || (res.payload?.test_cases?.length || 0),
          overall_status:
            res.progress?.status === "solved"
              ? "Accepted"
              : res.progress?.status === "revisit"
              ? "Revisit"
              : res.progress?.status === "attempted"
              ? "Attempted"
              : "NOT_EVALUATED",
          evaluated_code: null,
          test_results: [],
        });
      })
      .catch((err) => {
        if (active) setError(err.message || "Unable to load practice problem.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [bankItemId]);

  const targetSeconds = useMemo(() => {
    const diff = problem?.difficulty || "Medium";
    return DIFFICULTY_TARGET_SECONDS[diff] || (problem?.recommended_minutes || 20) * 60;
  }, [problem]);

  // Tick timer every second after student starts typing (paused during Java testcase evaluation)
  useEffect(() => {
    if (!problem || !timerStarted || timerPausedByEval) return undefined;

    const interval = setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + 1;
        if (next >= targetSeconds && !timeUpShownRef.current) {
          timeUpShownRef.current = true;
          setTimeUpModalOpen(true);
        }
        return next;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [problem, timerStarted, timerPausedByEval, targetSeconds]);

  const handleAnswerChange = useCallback(
    (nextAns) => {
      setAnswer(nextAns);
      if (!problem) return;

      const starter = (
        problem.payload?.starter_code ||
        problem.payload?.method_definition?.starter_code ||
        ""
      ).trim();
      const nextCode = typeof nextAns?.code === "string" ? nextAns.code : "";

      // Start difficulty timer automatically as soon as the student begins typing
      if (nextCode !== lastCodeRef.current && nextCode.trim() !== starter) {
        lastCodeRef.current = nextCode;
        setTimerStarted(true);

        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = setTimeout(() => {
          studentApi
            .savePracticeDraft(problem.id, nextCode, elapsedRef.current)
            .then((savedProg) => setProgress(savedProg))
            .catch(() => {});
        }, 1200);
      }
    },
    [problem]
  );

  const handleSubmissionComplete = useCallback(
    async ({ code, passed, total, isAccepted }) => {
      if (!problem) return;
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      setTimerStarted(true);
      try {
        const updated = await studentApi.submitPracticeAttempt(problem.id, {
          code,
          passed_count: passed,
          total_count: total,
          elapsed_seconds: elapsedRef.current,
        });
        setProgress(updated);
        if (isAccepted && updated?.status === "revisit") {
          addToast("All testcases passed! Problem kept in Revisit list.", "info");
        } else if (isAccepted) {
          addToast("All testcases passed! Problem marked as Solved.", "success");
        }
      } catch (err) {
        addToast(err.message || "Could not save submission status.", "error");
      }
    },
    [problem, addToast]
  );

  const handleResetTimer = () => {
    setTimerStarted(false);
    setElapsedSeconds(0);
    elapsedRef.current = 0;
    timeUpShownRef.current = false;
    setTimeUpModalOpen(false);
  };

  const handleToggleRevisit = async () => {
    if (!problem || statusUpdating) return;
    const isCurrentlyRevisit = progress?.status === "revisit";
    const nextStatus = isCurrentlyRevisit
      ? progress?.total_count > 0 && progress?.best_passed_count >= progress?.total_count
        ? "solved"
        : (progress?.attempts_count || 0) > 0
        ? "attempted"
        : "unanswered"
      : "revisit";

    setStatusUpdating(true);
    try {
      const updated = await studentApi.updatePracticeStatus(problem.id, nextStatus);
      setProgress(updated);
      addToast(
        nextStatus === "revisit"
          ? "Marked as Revisit (purple) for extra practice."
          : `Revisit flag removed (${nextStatus}).`,
        nextStatus === "revisit" ? "info" : "success"
      );
    } catch (err) {
      addToast(err.message || "Could not update Revisit status.", "error");
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleResetToUnsolved = async () => {
    if (!problem || statusUpdating) return;
    setStatusUpdating(true);
    try {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      const updated = await studentApi.updatePracticeStatus(problem.id, "unanswered");
      setProgress(updated);
      const starter =
        problem.payload?.starter_code ||
        problem.payload?.method_definition?.starter_code ||
        "";
      lastCodeRef.current = starter;
      setAnswer({
        code: starter,
        passed_count: 0,
        total_count: problem.payload?.test_cases?.length || 0,
        overall_status: "NOT_EVALUATED",
        evaluated_code: null,
        test_results: [],
      });
      handleResetTimer();
      addToast("Problem reset to Unsolved. Code & timer cleared!", "success");
    } catch (err) {
      addToast(err.message || "Could not reset problem.", "error");
    } finally {
      setStatusUpdating(false);
    }
  };

  const isSqlProblem =
    problem?.question_type === "sql" || location.pathname.startsWith("/student/sql-practice");
  const practiceHubPath = isSqlProblem ? "/student/sql-practice" : "/student/practice";
  const practiceHubLabel = isSqlProblem ? "SQL Practice Hub" : "Practice Hub";

  if (loading) {
    return (
      <div className="portal-canvas flex min-h-screen items-center justify-center p-6">
        <Spinner
          label={
            location.pathname.startsWith("/student/sql-practice")
              ? "Loading SQL challenge & PostgreSQL sandbox..."
              : "Loading coding challenge & Java 17 sandbox..."
          }
        />
      </div>
    );
  }

  if (error || !problem) {
    return (
      <div className="portal-canvas flex min-h-screen items-center justify-center p-6">
        <Card className="max-w-md p-6 text-center">
          <p className="text-base font-bold text-rose-700">{error || "Problem not found."}</p>
          <Link to={practiceHubPath} className="mt-4 inline-block">
            <Button variant="secondary">Back to {practiceHubLabel}</Button>
          </Link>
        </Card>
      </div>
    );
  }

  const remainingSeconds = Math.max(0, targetSeconds - elapsedSeconds);
  const overtimeSeconds = Math.max(0, elapsedSeconds - targetSeconds);
  const isOvertime = elapsedSeconds >= targetSeconds;
  const targetMinutes = Math.round(targetSeconds / 60);
  const statusValue = progress?.status || "unanswered";

  return (
    <div className="portal-canvas flex min-h-screen flex-col">
      {/* Top Practice IDE Bar */}
      <header className="sticky top-0 z-30 border-b border-sky-100 bg-gradient-to-r from-white/95 via-white/95 to-sky-50/90 px-3 py-2.5 shadow-sm backdrop-blur-md sm:px-5">
        <div className="flex w-full flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <Link to={practiceHubPath}>
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-3.5 w-3.5" />
                {practiceHubLabel}
              </Button>
            </Link>

            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h1 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                {problem.payload?.title || problem.prompt}
              </h1>
              <Badge variant={difficultyVariant(problem.difficulty)}>
                {problem.difficulty}
              </Badge>
              <Badge variant="info">{problem.topic}</Badge>
              {statusValue === "solved" ? (
                <Badge variant="success">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Solved
                </Badge>
              ) : statusValue === "revisit" ? (
                <Badge variant="purple">
                  <Bookmark className="h-3.5 w-3.5" />
                  Revisit
                </Badge>
              ) : statusValue === "attempted" ? (
                <Badge variant="warning">Attempted</Badge>
              ) : (
                <Badge variant="neutral">Unanswered</Badge>
              )}
            </div>
          </div>

          {/* Right Controls: Revisit / Reset Status + Auto-Start Difficulty Timer + Problem Prev/Next */}
          <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={statusUpdating}
                onClick={handleToggleRevisit}
                title={
                  statusValue === "revisit"
                    ? "Remove Revisit status"
                    : "Mark problem to Revisit later"
                }
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-all disabled:opacity-50 ${
                  statusValue === "revisit"
                    ? "border-purple-500/40 bg-gradient-to-r from-purple-500 to-violet-600 text-white shadow-sm hover:from-purple-600 hover:to-violet-700"
                    : "border-purple-200 bg-purple-50/70 text-purple-700 hover:bg-purple-100"
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" />
                {statusValue === "revisit" ? "Revisit On" : "Mark Revisit"}
              </button>

              {statusValue !== "unanswered" && (
                <button
                  type="button"
                  disabled={statusUpdating}
                  onClick={handleResetToUnsolved}
                  title="Reset back to Unsolved and clear saved code"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset to Unsolved
                </button>
              )}
            </div>

            <div
              className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                timerPausedByEval
                  ? "border-sky-300 bg-sky-50 text-sky-800"
                  : !timerStarted
                  ? "border-slate-200 bg-slate-50 text-slate-600"
                  : isOvertime
                  ? "border-amber-300 bg-amber-50 text-amber-800"
                  : remainingSeconds <= 60
                  ? "border-rose-300 bg-rose-50 text-rose-700"
                  : "border-sky-200 bg-sky-50/70 text-sky-900"
              }`}
              title={`Recommended solve target for ${problem.difficulty}: ${targetMinutes} minutes`}
            >
              {timerPausedByEval ? (
                <PauseCircle className="h-4 w-4 text-sky-600" />
              ) : (
                <AlarmClock className="h-4 w-4 text-sky-600" />
              )}

              {!timerStarted ? (
                <span>
                  Target {targetMinutes}m <span className="font-normal text-slate-500">(starts when typing)</span>
                </span>
              ) : isOvertime ? (
                <span className="font-mono">
                  Target Passed • +{formatCountdown(overtimeSeconds)} ({formatCountdown(elapsedSeconds)} total)
                </span>
              ) : (
                <span className="font-mono">
                  {formatCountdown(remainingSeconds)} left
                  <span className="ml-1.5 font-sans text-[11px] font-medium opacity-75">
                    • {formatCountdown(elapsedSeconds)} taken
                  </span>
                </span>
              )}

              {timerPausedByEval && (
                <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-700">
                  Paused
                </span>
              )}

              {timerStarted && (
                <button
                  type="button"
                  onClick={handleResetTimer}
                  title="Reset practice timer"
                  aria-label="Reset practice timer"
                  className="ml-1 rounded p-0.5 text-slate-400 hover:bg-white hover:text-slate-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {queueIds.length > 1 && (
              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!prevQuestionId}
                  onClick={() =>
                    prevQuestionId &&
                    navigate(`${practiceHubPath}/${prevQuestionId}`, { state: { queueIds } })
                  }
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!nextQuestionId}
                  onClick={() =>
                    nextQuestionId &&
                    navigate(`${practiceHubPath}/${nextQuestionId}`, { state: { queueIds } })
                  }
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Coding / SQL IDE Workspace */}
      <main className="w-full flex-1 px-3 py-3 sm:px-5">
        {problem.question_type === "sql" ? (
          <SqlExamWorkspace
            question={problem}
            answer={answer}
            showAnswerEnabled={true}
            practiceMode={true}
            onAnswerChange={handleAnswerChange}
            onExecutionStateChange={setTimerPausedByEval}
            onSubmissionComplete={handleSubmissionComplete}
          />
        ) : (
          <CodingExamWorkspace
            question={problem}
            answer={answer}
            showAnswerEnabled={true}
            practiceMode={true}
            onAnswerChange={handleAnswerChange}
            onExecutionStateChange={setTimerPausedByEval}
            onSubmissionComplete={handleSubmissionComplete}
          />
        )}
      </main>

      {/* Non-blocking Time Finished Notice Modal */}
      <Modal
        open={timeUpModalOpen}
        onClose={() => setTimeUpModalOpen(false)}
        title="Time Finished to Solve"
        subtitle={`Your ${targetMinutes}-minute target timer for this ${problem.difficulty} problem is up.`}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex flex-col items-center rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/90 to-sky-50/70 p-5 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
              <Clock className="h-6 w-6" />
            </div>
            <p className="text-base font-bold text-slate-900">
              Time finished to solve — please improve yourself!
            </p>
            <p className="mt-1.5 text-xs text-slate-600">
              Recommended target for <strong>{problem.difficulty}</strong> is{" "}
              <strong>{targetMinutes} minutes</strong>. Keep coding below to finish and verify your solution.
            </p>
          </div>
          <div className="flex justify-end">
            <Button onClick={() => setTimeUpModalOpen(false)}>
              Continue Solving
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
