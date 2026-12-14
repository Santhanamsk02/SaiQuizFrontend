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

  const stateQueueIds = useMemo(() => {
    const raw = location.state?.queueIds;
    return Array.isArray(raw) && raw.length > 0 ? raw : null;
  }, [location.state]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [problem, setProblem] = useState(null);

  const queueIds = useMemo(() => {
    if (stateQueueIds) return stateQueueIds;
    return Array.isArray(problem?.queue_ids) ? problem.queue_ids : [];
  }, [stateQueueIds, problem?.queue_ids]);

  const currentQueueIdx = queueIds.findIndex((id) => String(id) === String(bankItemId));
  const prevQuestionId = currentQueueIdx > 0 ? queueIds[currentQueueIdx - 1] : null;
  const nextQuestionId =
    currentQueueIdx !== -1 && currentQueueIdx < queueIds.length - 1
      ? queueIds[currentQueueIdx + 1]
      : null;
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
      {/* Sleek Responsive Top IDE Bar */}
      <header className="border-b border-sky-200/70 bg-white/95 px-3 py-2.5 shadow-2xs backdrop-blur-md sm:px-5 lg:sticky lg:top-0 lg:z-30 lg:py-2.5">
        {/* Desktop 1-Row + Mobile Row 1 (Nav & Controls) */}
        <div className="flex items-center justify-between gap-2 lg:gap-3">
          {/* Left: Back Pill + Desktop Inline Title & Badges */}
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <Link
              to={practiceHubPath}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-sky-200/90 bg-sky-50/60 px-2.5 text-xs font-bold text-sky-900 shadow-2xs transition-all hover:border-sky-300 hover:bg-sky-100/80 sm:h-9 sm:px-3"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-sky-700" />
              <span className="sm:hidden">Arena</span>
              <span className="hidden sm:inline">{practiceHubLabel}</span>
            </Link>

            <span className="hidden h-5 w-px bg-sky-100 lg:inline-block" aria-hidden="true" />

            {/* Desktop Full Title & Status Pills */}
            <div className="hidden min-w-0 flex-1 items-center gap-2 lg:flex">
              <h1 className="max-w-md truncate text-sm font-extrabold tracking-tight text-slate-900 xl:max-w-lg xl:text-base">
                {problem.payload?.title || problem.prompt}
              </h1>
              <Badge variant={difficultyVariant(problem.difficulty)}>{problem.difficulty}</Badge>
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

          {/* Right Action Cluster (Always single crisp row) */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              disabled={statusUpdating}
              onClick={handleToggleRevisit}
              title={
                statusValue === "revisit"
                  ? "Remove Revisit status"
                  : "Mark problem to Revisit later"
              }
              className={`inline-flex h-8 items-center gap-1 rounded-xl border px-2.5 text-xs font-semibold transition-all disabled:opacity-50 sm:h-9 sm:px-3 ${
                statusValue === "revisit"
                  ? "border-purple-500/40 bg-gradient-to-r from-purple-500 to-violet-600 text-white shadow-sm hover:from-purple-600 hover:to-violet-700"
                  : "border-purple-200 bg-purple-50/70 text-purple-700 hover:bg-purple-100"
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span>{statusValue === "revisit" ? "Revisit On" : "Revisit"}</span>
            </button>

            {statusValue !== "unanswered" && (
              <button
                type="button"
                disabled={statusUpdating}
                onClick={handleResetToUnsolved}
                title="Reset back to Unsolved and clear saved code"
                aria-label="Reset back to Unsolved"
                className="inline-flex h-8 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50 sm:h-9"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">Reset to Unsolved</span>
              </button>
            )}

            {/* Desktop Difficulty Timer Pill */}
            <div
              className={`hidden h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors lg:flex ${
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
                <PauseCircle className="h-3.5 w-3.5 shrink-0 text-sky-600" />
              ) : (
                <AlarmClock className="h-3.5 w-3.5 shrink-0 text-sky-600" />
              )}

              {!timerStarted ? (
                <span>
                  Target {targetMinutes}m{" "}
                  <span className="hidden font-normal text-slate-500 xl:inline">
                    (starts when typing)
                  </span>
                </span>
              ) : isOvertime ? (
                <span className="font-mono">
                  +{formatCountdown(overtimeSeconds)}
                  <span className="hidden xl:inline"> ({formatCountdown(elapsedSeconds)} total)</span>
                </span>
              ) : (
                <span className="font-mono">
                  {formatCountdown(remainingSeconds)} left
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
                  className="ml-0.5 rounded p-0.5 text-slate-400 hover:bg-white hover:text-slate-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {queueIds.length > 1 && (
              <div className="inline-flex h-8 items-center divide-x divide-sky-200/80 overflow-hidden rounded-xl border border-sky-200 bg-white shadow-2xs sm:h-9">
                <button
                  type="button"
                  aria-label="Previous problem"
                  disabled={!prevQuestionId}
                  onClick={() =>
                    prevQuestionId &&
                    navigate(`${practiceHubPath}/${prevQuestionId}`, { state: { queueIds } })
                  }
                  className="inline-flex h-full items-center gap-1 px-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-sky-50 hover:text-sky-900 disabled:cursor-not-allowed disabled:opacity-40 sm:px-2.5"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span className="hidden md:inline">Prev</span>
                </button>
                {currentQueueIdx !== -1 && (
                  <span className="hidden bg-sky-50/70 px-2 font-mono text-[11px] font-bold text-sky-800 sm:inline-flex sm:h-full sm:items-center">
                    {currentQueueIdx + 1}/{queueIds.length}
                  </span>
                )}
                <button
                  type="button"
                  aria-label="Next problem"
                  disabled={!nextQuestionId}
                  onClick={() =>
                    nextQuestionId &&
                    navigate(`${practiceHubPath}/${nextQuestionId}`, { state: { queueIds } })
                  }
                  className="inline-flex h-full items-center gap-1 px-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-sky-50 hover:text-sky-900 disabled:cursor-not-allowed disabled:opacity-40 sm:px-2.5"
                >
                  <span className="hidden md:inline">Next</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile / Tablet Row 2: Uncluttered Full-Width Title + Badges + Compact Timer */}
        <div className="mt-2 border-t border-sky-100/80 pt-2 lg:hidden">
          <h1 className="line-clamp-2 text-[15px] font-extrabold leading-snug tracking-tight text-slate-900 sm:text-base">
            {problem.payload?.title || problem.prompt}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={difficultyVariant(problem.difficulty)}>{problem.difficulty}</Badge>
              {problem.topic && <Badge variant="info">{problem.topic}</Badge>}
              {statusValue === "solved" ? (
                <Badge variant="success">
                  <CheckCircle2 className="h-3 w-3" />
                  Solved
                </Badge>
              ) : statusValue === "revisit" ? (
                <Badge variant="purple">
                  <Bookmark className="h-3 w-3" />
                  Revisit
                </Badge>
              ) : statusValue === "attempted" ? (
                <Badge variant="warning">Attempted</Badge>
              ) : (
                <Badge variant="neutral">Unanswered</Badge>
              )}
            </div>

            <div
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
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
            >
              {timerPausedByEval ? (
                <PauseCircle className="h-3 w-3 shrink-0 text-sky-600" />
              ) : (
                <AlarmClock className="h-3 w-3 shrink-0 text-sky-600" />
              )}
              {!timerStarted ? (
                <span>{targetMinutes}m target</span>
              ) : isOvertime ? (
                <span className="font-mono">+{formatCountdown(overtimeSeconds)}</span>
              ) : (
                <span className="font-mono">{formatCountdown(remainingSeconds)}</span>
              )}
              {timerStarted && (
                <button
                  type="button"
                  onClick={handleResetTimer}
                  aria-label="Reset practice timer"
                  className="ml-0.5 rounded p-0.5 text-slate-400 hover:bg-white hover:text-slate-700"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Coding / SQL IDE Workspace */}
      <main className="w-full min-w-0 flex-1 px-2 py-2 sm:px-5 sm:py-3">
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
