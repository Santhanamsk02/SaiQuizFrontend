import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  LayoutGrid,
  Lock,
  Maximize2,
  Send,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { studentApi } from "../../services/api";
import { useToast } from "../../components/ui/ToastContext";
import { Badge, Button, Card, Modal, Spinner } from "../../components/ui/Common";
import { formatCountdown, questionTypeLabel } from "../../utils/formatters";

function getFullscreenElement() {
  return (
    document.fullscreenElement ||
    document.webkitFullscreenElement ||
    document.mozFullScreenElement ||
    document.msFullscreenElement ||
    null
  );
}

function isTouchMobileDevice() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(pointer: coarse)")?.matches ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "")
  );
}

function supportsDesktopFullscreen() {
  if (typeof document === "undefined") return false;
  const el = document.documentElement;
  const hasApi = Boolean(
    el.requestFullscreen ||
      el.webkitRequestFullscreen ||
      el.mozRequestFullScreen ||
      el.msRequestFullscreen
  );
  const enabled =
    document.fullscreenEnabled !== false && document.webkitFullscreenEnabled !== false;
  return hasApi && enabled && !isTouchMobileDevice();
}
function isQuestionAnswered(question, answer) {
  if (!answer) return false;
  if (question.question_type === "mcq") {
    return typeof answer.selected_index === "number";
  }
  if (question.question_type === "fillup") {
    return typeof answer.text === "string" && answer.text.trim().length > 0;
  }
  if (question.question_type === "true_false") {
    return typeof answer.answer === "boolean";
  }
  if (question.question_type === "match") {
    const count = question.payload?.left_items?.length || 0;
    const matches = answer.matches || {};
    return count > 0 && Object.keys(matches).filter((k) => Boolean(matches[k])).length === count;
  }
  return false;
}

export default function StudentExamPage() {
  const { assignmentId } = useParams();
  const navigate = useNavigate();
  const { addToast } = useToast();

  // Phase: "preflight" | "exam" | "error"
  const [phase, setPhase] = useState("preflight");
  const [preflightLoading, setPreflightLoading] = useState(true);
  const [assignmentMeta, setAssignmentMeta] = useState(null);
  const [initError, setInitError] = useState("");
  const [starting, setStarting] = useState(false);

  // Active exam state
  const [attempt, setAttempt] = useState(null);
  const [answers, setAnswers] = useState({});
  const [revealedAnswers, setRevealedAnswers] = useState({});
  const [checkingQid, setCheckingQid] = useState(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [violationCount, setViolationCount] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(true);
  const [enforceFullscreen, setEnforceFullscreen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [proctorBanner, setProctorBanner] = useState("");
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Refs for stable event listeners & autosave
  const attemptRef = useRef(null);
  const answersRef = useRef({});
  const submittingRef = useRef(false);
  const examActiveRef = useRef(false);
  const enforceFullscreenRef = useRef(false);
  const graceUntilRef = useRef(0);
  const lastViolationAtRef = useRef(0);
  const saveTimerRef = useRef(null);

  useEffect(() => {
    attemptRef.current = attempt;
  }, [attempt]);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  // Load assignment summary for preflight screen
  useEffect(() => {
    setPreflightLoading(true);
    studentApi
      .listAssignments()
      .then((list) => {
        const found = list.find((a) => String(a.assignment_id) === String(assignmentId));
        if (!found) {
          setInitError("Allotted quiz not found.");
          setPhase("error");
          return;
        }
        if (!found.can_start_new_attempt && found.attempt_id) {
          navigate(`/student/result/${found.attempt_id}`, { replace: true });
          return;
        }
        if (!found.can_start_new_attempt) {
          setInitError("No remaining attempts or the due date has passed.");
          setPhase("error");
          return;
        }
        setAssignmentMeta(found);
      })
      .catch((err) => {
        setInitError(err.message || "Unable to load quiz details.");
        setPhase("error");
      })
      .finally(() => setPreflightLoading(false));
  }, [assignmentId, navigate]);

  const exitFullscreenSafely = useCallback(async () => {
    if (getFullscreenElement()) {
      try {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (document.webkitExitFullscreen) {
          await document.webkitExitFullscreen();
        }
      } catch {
        // Ignore if browser rejects exit
      }
    }
  }, []);

  const requestFullscreenSafely = useCallback(async () => {
    const el = document.documentElement;
    if (el.requestFullscreen) {
      await el.requestFullscreen();
    } else if (el.webkitRequestFullscreen) {
      await el.webkitRequestFullscreen();
    } else if (el.mozRequestFullScreen) {
      await el.mozRequestFullScreen();
    } else if (el.msRequestFullscreen) {
      await el.msRequestFullscreen();
    }
  }, []);

  const finishExam = useCallback(
    async (reason = "manual") => {
      if (submittingRef.current || !attemptRef.current) return;
      submittingRef.current = true;
      examActiveRef.current = false;
      setSubmitting(true);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);

      try {
        const result = await studentApi.submitAttempt(
          attemptRef.current.attempt_id,
          answersRef.current
        );
        await exitFullscreenSafely();
        if (reason === "timeout") {
          addToast("Time expired. Your quiz has been automatically submitted.", "warning");
        } else {
          addToast("Quiz submitted successfully.", "success");
        }
        navigate(`/student/result/${result.attempt_id}`, { replace: true });
      } catch (err) {
        submittingRef.current = false;
        examActiveRef.current = true;
        setSubmitting(false);
        addToast(err.message || "Failed to submit quiz. Please try again.", "error");
      }
    },
    [addToast, exitFullscreenSafely, navigate]
  );

  const reportViolation = useCallback(
    async (type, details) => {
      const currentAttempt = attemptRef.current;
      if (!currentAttempt || !examActiveRef.current || submittingRef.current) return;

      const now = Date.now();
      if (now < graceUntilRef.current) return;
      if (now - lastViolationAtRef.current < 1200) return;
      lastViolationAtRef.current = now;

      try {
        // Flush draft answers before recording violation in case it triggers auto-submit
        await studentApi.saveDraftAnswers(currentAttempt.attempt_id, answersRef.current);
      } catch {
        // Proceed to record violation regardless
      }

      try {
        const res = await studentApi.recordViolation(currentAttempt.attempt_id, type, details);
        setViolationCount(res.violation_count);
        setProctorBanner(res.message);

        if (res.auto_submitted) {
          examActiveRef.current = false;
          submittingRef.current = true;
          await exitFullscreenSafely();
          addToast(res.message, "error", 6000);
          navigate(`/student/result/${currentAttempt.attempt_id}`, { replace: true });
        } else {
          addToast(res.message, "warning", 5000);
        }
      } catch {
        // Network error during violation logging; keep local warning visible
        setProctorBanner("Warning: Suspicious activity detected. Stay in fullscreen mode.");
      }
    },
    [addToast, exitFullscreenSafely, navigate]
  );

  const handleStartExam = async () => {
    setStarting(true);
    const desktopFsSupported = supportsDesktopFullscreen();
    try {
      try {
        await requestFullscreenSafely();
      } catch {
        if (desktopFsSupported) {
          addToast(
            "Please allow fullscreen mode in your browser to take this proctored quiz.",
            "error"
          );
          setStarting(false);
          return;
        }
        // On mobile/touch devices where fullscreen is unavailable or blocked, continue in immersive mobile viewport mode
      }

      const data = await studentApi.startAttempt(assignmentId);
      setAttempt(data);
      attemptRef.current = data;
      setAnswers(data.draft_answers || {});
      answersRef.current = data.draft_answers || {};
      setRevealedAnswers(data.revealed_answers || {});
      setViolationCount(data.violation_count || 0);
      setRemainingSeconds(data.remaining_seconds);

      const fsActive = Boolean(getFullscreenElement());
      const shouldEnforceFs = desktopFsSupported && fsActive;
      enforceFullscreenRef.current = shouldEnforceFs;
      setEnforceFullscreen(shouldEnforceFs);
      setIsFullscreen(shouldEnforceFs ? fsActive : true);

      graceUntilRef.current = Date.now() + 1200;
      examActiveRef.current = true;
      setPhase("exam");
    } catch (err) {
      await exitFullscreenSafely();
      addToast(err.message || "Could not start quiz.", "error");
    } finally {
      setStarting(false);
    }
  };

  // Countdown timer synced to server expires_at
  useEffect(() => {
    if (phase !== "exam" || !attempt?.expires_at) return undefined;
    const expiresMs = new Date(attempt.expires_at).getTime();

    const tick = () => {
      const secs = Math.max(0, Math.floor((expiresMs - Date.now()) / 1000));
      setRemainingSeconds(secs);
      if (secs <= 0 && examActiveRef.current && !submittingRef.current) {
        finishExam("timeout");
      }
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [phase, attempt, finishExam]);

  // Anti-Malpractice Listeners (fullscreen on desktop, tab switch on all devices, blur on desktop, copy/paste/shortcuts)
  useEffect(() => {
    if (phase !== "exam") return undefined;

    const isMobile = isTouchMobileDevice();

    const handleFullscreenChange = () => {
      if (!enforceFullscreenRef.current) return;
      const active = Boolean(getFullscreenElement());
      setIsFullscreen(active);
      if (!active && examActiveRef.current && !submittingRef.current) {
        reportViolation("fullscreen_exit", "Student exited fullscreen mode during exam");
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden && examActiveRef.current && !submittingRef.current) {
        reportViolation("tab_switch", "Switched browser tab or minimized window");
      }
    };

    const handleWindowBlur = () => {
      // On mobile/touch devices, opening the keyboard or native <select> picker triggers blur while staying visible
      if (isMobile) return;
      if (examActiveRef.current && !submittingRef.current) {
        reportViolation("window_blur", "Browser window lost focus");
      }
    };

    const blockClipboard = (event) => {
      event.preventDefault();
      event.stopPropagation();
      setProctorBanner("Copy, cut, paste, and right-click are disabled during the exam.");
      addToast("Clipboard and context menu actions are disabled.", "warning", 2500);
    };

    const handleKeyDown = (event) => {
      const key = event.key.toLowerCase();
      const ctrlOrMeta = event.ctrlKey || event.metaKey;

      const blockedCombo =
        key === "f12" ||
        key === "printscreen" ||
        (ctrlOrMeta && ["c", "v", "x", "a", "u", "s", "p"].includes(key)) ||
        (ctrlOrMeta && event.shiftKey && ["i", "j", "c", "k"].includes(key));

      if (blockedCombo) {
        event.preventDefault();
        event.stopPropagation();
        setProctorBanner("Keyboard shortcuts and developer tools are blocked during the exam.");
        addToast("Shortcut blocked during proctored exam.", "warning", 2500);
      }
    };

    const handleBeforeUnload = (event) => {
      if (examActiveRef.current && !submittingRef.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);
    document.addEventListener("copy", blockClipboard, true);
    document.addEventListener("cut", blockClipboard, true);
    document.addEventListener("paste", blockClipboard, true);
    document.addEventListener("contextmenu", blockClipboard, true);
    document.addEventListener("dragstart", blockClipboard, true);
    document.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", handleFullscreenChange);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleWindowBlur);
      document.removeEventListener("copy", blockClipboard, true);
      document.removeEventListener("cut", blockClipboard, true);
      document.removeEventListener("paste", blockClipboard, true);
      document.removeEventListener("contextmenu", blockClipboard, true);
      document.removeEventListener("dragstart", blockClipboard, true);
      document.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [phase, reportViolation, addToast]);

  // Debounced autosave when answers change (skipped if question is already locked)
  const updateAnswer = useCallback(
    (questionId, value) => {
      if (revealedAnswers[String(questionId)]) return;
      setAnswers((prev) => {
        const next = { ...prev, [String(questionId)]: value };
        answersRef.current = next;

        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = setTimeout(() => {
          if (attemptRef.current && examActiveRef.current) {
            studentApi
              .saveDraftAnswers(attemptRef.current.attempt_id, next)
              .catch(() => {});
          }
        }, 800);

        return next;
      });
    },
    [revealedAnswers]
  );

  const lockAndCheckAnswer = useCallback(
    async (questionId, answerValue) => {
      const qKey = String(questionId);
      if (!attemptRef.current || revealedAnswers[qKey] || checkingQid === questionId) return;

      setCheckingQid(questionId);
      setAnswers((prev) => {
        const next = { ...prev, [qKey]: answerValue };
        answersRef.current = next;
        return next;
      });

      try {
        const res = await studentApi.checkAnswer(
          attemptRef.current.attempt_id,
          questionId,
          answerValue
        );
        setRevealedAnswers((prev) => ({ ...prev, [qKey]: res }));
      } catch (err) {
        addToast(err.message || "Could not verify answer.", "error");
      } finally {
        setCheckingQid(null);
      }
    },
    [revealedAnswers, checkingQid, addToast]
  );

  const questions = attempt?.questions || [];
  const activeQuestion = questions[currentIdx];

  const answeredCount = useMemo(
    () => questions.filter((q) => isQuestionAnswered(q, answers[String(q.id)])).length,
    [questions, answers]
  );

  const goToQuestion = useCallback((idx) => {
    setCurrentIdx(idx);
    setMobileNavOpen(false);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, []);

  const getNavigatorPillClass = (q, idx, compact = false) => {
    const answered = isQuestionAnswered(q, answers[String(q.id)]);
    const rev = revealedAnswers[String(q.id)];
    const isCurrent = idx === currentIdx;
    if (isCurrent) {
      return compact
        ? "bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm"
        : "bg-gradient-to-br from-sky-500 to-blue-600 text-white ring-2 ring-sky-200";
    }
    if (rev) {
      return rev.is_correct
        ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
        : "bg-rose-100 text-rose-800 border border-rose-300";
    }
    if (answered) {
      return "bg-emerald-100 text-emerald-800 hover:bg-emerald-200";
    }
    return "bg-slate-100 text-slate-700 hover:bg-slate-200";
  };

  // ---------------- Render Phases ----------------
  if (preflightLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Spinner label="Preparing exam environment..." />
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <Card className="max-w-md p-6 text-center">
          <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-rose-600" />
          <h1 className="text-lg font-bold text-slate-900">Unable to Open Quiz</h1>
          <p className="mt-1 text-sm text-slate-600">{initError}</p>
          <Link to="/student" className="mt-5 inline-block">
            <Button variant="secondary">
              <ArrowLeft className="h-4 w-4" />
              Return to Dashboard
            </Button>
          </Link>
        </Card>
      </div>
    );
  }

  if (phase === "preflight" && assignmentMeta) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <Card className="w-full max-w-2xl p-6 sm:p-8">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <Badge variant="info">Proctored Exam Mode</Badge>
              <h1 className="mt-2 text-2xl font-bold text-slate-900">
                {assignmentMeta.quiz_title}
              </h1>
              {assignmentMeta.quiz_description && (
                <p className="mt-1.5 text-sm text-slate-600">
                  {assignmentMeta.quiz_description}
                </p>
              )}
            </div>
            <ShieldCheck className="h-9 w-9 shrink-0 text-brand-700" />
          </div>

          <div className="my-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-center">
              <p className="text-xs text-slate-500">Duration</p>
              <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                {assignmentMeta.duration_minutes}m
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-center">
              <p className="text-xs text-slate-500">Questions</p>
              <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                {assignmentMeta.effective_question_count} Qs
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-center">
              <p className="text-xs text-slate-500">Attempt</p>
              <p className="mt-1 font-mono text-lg font-bold text-brand-800">
                #{assignmentMeta.has_in_progress_attempt
                  ? assignmentMeta.attempt_number
                  : assignmentMeta.attempts_used + 1} / {assignmentMeta.max_attempts}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-center">
              <p className="text-xs text-slate-500">Max Warnings</p>
              <p className="mt-1 font-mono text-lg font-bold text-amber-700">
                {assignmentMeta.max_violations}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-sm text-amber-950">
            <p className="font-semibold">Examination Rules & Anti-Malpractice Policy</p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs text-amber-900">
              <li>
                The exam runs in <strong>Proctored Exam Mode</strong> (Fullscreen on desktop,
                immersive viewport on mobile). Leaving or switching tabs triggers a violation warning.
              </li>
              <li><strong>No Tab Switching / Window Blur:</strong> Switching tabs, minimizing, or clicking outside the exam window is recorded immediately.</li>
              <li><strong>No Copy / Paste / Shortcuts:</strong> Right-click, text selection, copy, cut, paste, and DevTools shortcuts are disabled.</li>
              <li>
                Reaching <strong>{assignmentMeta.max_violations} violations</strong> will
                automatically terminate and submit your quiz immediately.
              </li>
              {assignmentMeta.show_answer && (
                <li>
                  <strong>Instant Answer Lock Mode:</strong> You can select/submit an answer{" "}
                  <strong>only once</strong> per question. Selecting an answer locks your choice
                  and immediately reveals the correct answer.
                </li>
              )}
            </ul>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <Link to="/student">
              <Button variant="secondary">
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>
            </Link>
            <Button size="lg" onClick={handleStartExam} loading={starting}>
              <Maximize2 className="h-4 w-4" />
              {assignmentMeta.has_in_progress_attempt
                ? "Re-enter Fullscreen & Resume"
                : "Enter Fullscreen & Begin Exam"}
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  // ---------------- Active Fullscreen Exam View ----------------
  const maxV = attempt?.max_violations || 3;
  const lowTime = remainingSeconds <= 60;

  return (
    <div className="exam-protected portal-canvas flex min-h-screen flex-col">
      {/* Blocking Fullscreen Recovery Overlay (only on desktop browsers enforcing native fullscreen) */}
      {enforceFullscreen && !isFullscreen && (
        <div
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-[90] flex items-center justify-center bg-sky-950/35 p-4 backdrop-blur-sm"
        >
          <Card className="max-w-md border-rose-300 p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-700">
              <Lock className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">Fullscreen Mode Required</h2>
            <p className="mt-2 text-sm text-slate-600">
              You exited fullscreen mode. A malpractice violation has been recorded (
              <strong>
                {violationCount} / {maxV}
              </strong>
              ). Re-enter fullscreen to continue your exam.
            </p>
            <Button
              size="lg"
              className="mt-5 w-full"
              onClick={async () => {
                try {
                  graceUntilRef.current = Date.now() + 800;
                  await requestFullscreenSafely();
                  setIsFullscreen(true);
                } catch {
                  addToast("Browser blocked fullscreen request. Click again.", "error");
                }
              }}
            >
              <Maximize2 className="h-4 w-4" />
              Re-enter Fullscreen
            </Button>
          </Card>
        </div>
      )}

      {/* Top Exam Bar */}
      <header className="sticky top-0 z-30 border-b border-sky-100 bg-gradient-to-r from-white/95 via-white/95 to-sky-50/90 px-3 py-3 shadow-sm backdrop-blur-md sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                {attempt?.quiz_title}
              </h1>
              <Badge variant="info">
                Attempt #{attempt?.attempt_number || 1}/{attempt?.max_attempts || 1}
              </Badge>
              {attempt?.show_answer && <Badge variant="sky">Single-Select Instant Feedback</Badge>}
            </div>
            <p className="text-xs text-slate-500">
              Answered {answeredCount} of {questions.length} questions
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end sm:gap-3">
            <Badge variant={violationCount > 0 ? "danger" : "success"}>
              <ShieldAlert className="h-3.5 w-3.5" />
              Warnings: {violationCount} / {maxV}
            </Badge>

            <div
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-xs font-bold sm:text-sm ${
                lowTime
                  ? "animate-pulse border-rose-300 bg-rose-50 text-rose-700"
                  : "border-slate-200 bg-slate-100 text-slate-900"
              }`}
            >
              <Clock className="h-4 w-4" />
              {formatCountdown(remainingSeconds)}
            </div>

            <Button
              variant="emerald"
              size="sm"
              onClick={() => setConfirmSubmitOpen(true)}
              loading={submitting}
            >
              <Send className="h-3.5 w-3.5" />
              Submit
            </Button>
          </div>
        </div>
      </header>

      {/* Proctor Warning Banner */}
      {proctorBanner && (
        <div className="animate-fade-in border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-semibold text-amber-900">
          {proctorBanner}
        </div>
      )}

      {/* Main Question Workspace */}
      <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 gap-4 px-3 py-4 pb-24 sm:px-6 sm:py-6 lg:grid-cols-[minmax(0,1fr)_280px] lg:pb-8">
        {/* Mobile & Tablet Question Navigator Bar + Safe Scrollable Strip */}
        <div className="min-w-0 w-full space-y-2.5 lg:hidden">
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-sky-100 bg-white px-3.5 py-2.5 shadow-sm">
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900">
                Question {currentIdx + 1} of {questions.length}
              </p>
              <p className="text-[11px] text-slate-500">
                {answeredCount} answered • {questions.length - answeredCount} remaining
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setMobileNavOpen(true)}
            >
              <LayoutGrid className="h-3.5 w-3.5 text-sky-600" />
              All {questions.length} Qs
            </Button>
          </div>

          <div className="w-full max-w-full overflow-x-auto rounded-2xl border border-sky-100 bg-white p-2 shadow-sm">
            <div className="flex w-max items-center gap-1.5">
              {questions.map((q, idx) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => goToQuestion(idx)}
                  aria-label={`Go to question ${idx + 1}`}
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-bold transition-all ${getNavigatorPillClass(
                    q,
                    idx,
                    true
                  )}`}
                >
                  {idx + 1}
                </button>
              ))}
            </div>
          </div>
        </div>

        {activeQuestion && (
          <Card className="animate-fade-in min-w-0 w-full flex flex-col justify-between p-4 sm:p-6">
            <div>
              <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-brand-50 px-2.5 py-1 font-mono text-xs font-bold text-brand-800">
                    Question {currentIdx + 1} / {questions.length}
                  </span>
                  <Badge variant="neutral">
                    {questionTypeLabel(activeQuestion.question_type)}
                  </Badge>
                </div>
                <span className="font-mono text-xs font-semibold text-slate-600">
                  {activeQuestion.marks} mark{activeQuestion.marks === 1 ? "" : "s"}
                </span>
              </div>

              <p className="mb-6 whitespace-pre-wrap text-base font-semibold leading-relaxed text-slate-900">
                {activeQuestion.prompt}
              </p>

              {/* MCQ Renderer */}
              {activeQuestion.question_type === "mcq" && (() => {
                const qKey = String(activeQuestion.id);
                const revealed = revealedAnswers[qKey];
                const isLocked = Boolean(revealed);
                return (
                  <div className="space-y-2.5">
                    {(activeQuestion.payload?.options || []).map((option, optIdx) => {
                      const selected = answers[qKey]?.selected_index === optIdx;
                      const isCorrectOption =
                        isLocked && revealed.correct_option_index === optIdx;
                      const isWrongSelection =
                        isLocked && selected && !revealed.is_correct;

                      let cardClass =
                        "border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/40";
                      if (isLocked) {
                        if (isCorrectOption) {
                          cardClass =
                            "border-emerald-500 bg-emerald-50 text-emerald-950 shadow-sm";
                        } else if (isWrongSelection) {
                          cardClass =
                            "border-rose-500 bg-rose-50 text-rose-950 shadow-sm";
                        } else {
                          cardClass = "border-slate-200 bg-slate-50/70 opacity-75";
                        }
                      } else if (selected) {
                        cardClass = "border-sky-500 bg-sky-50/80 text-slate-950 shadow-sm";
                      }

                      return (
                        <label
                          key={optIdx}
                          className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 transition-all duration-150 ${
                            isLocked
                              ? "cursor-not-allowed"
                              : "cursor-pointer active:scale-[0.99]"
                          } ${cardClass}`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <input
                              type="radio"
                              name={`q-${activeQuestion.id}`}
                              disabled={isLocked || checkingQid === activeQuestion.id}
                              checked={selected}
                              onChange={() => {
                                if (attempt?.show_answer) {
                                  lockAndCheckAnswer(activeQuestion.id, {
                                    selected_index: optIdx,
                                  });
                                } else {
                                  updateAnswer(activeQuestion.id, {
                                    selected_index: optIdx,
                                  });
                                }
                              }}
                              className="h-4 w-4 text-sky-600 focus:ring-sky-500"
                            />
                            <span className="font-mono text-xs font-semibold text-slate-500">
                              {String.fromCharCode(65 + optIdx)}.
                            </span>
                            <span className="text-sm font-medium">{option}</span>
                          </div>
                          {isCorrectOption && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                              <Check className="h-3.5 w-3.5" />
                              Correct
                            </span>
                          )}
                          {isWrongSelection && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800">
                              <XCircle className="h-3.5 w-3.5" />
                              Your Choice
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                );
              })()}

              {/* Fillup Renderer */}
              {activeQuestion.question_type === "fillup" && (() => {
                const qKey = String(activeQuestion.id);
                const revealed = revealedAnswers[qKey];
                const isLocked = Boolean(revealed);
                const textVal = answers[qKey]?.text || "";
                return (
                  <div className="space-y-3">
                    <label
                      htmlFor={`fillup-${activeQuestion.id}`}
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
                    >
                      Your Answer (paste disabled)
                    </label>
                    <div className="flex flex-col gap-2.5 sm:flex-row">
                      <input
                        id={`fillup-${activeQuestion.id}`}
                        type="text"
                        autoComplete="off"
                        spellCheck="false"
                        disabled={isLocked}
                        value={textVal}
                        onPaste={(e) => {
                          e.preventDefault();
                          addToast("Pasting is disabled during the exam.", "warning", 2000);
                        }}
                        onChange={(e) =>
                          updateAnswer(activeQuestion.id, { text: e.target.value })
                        }
                        placeholder="Type your answer here..."
                        className={`flex-1 rounded-xl border px-4 py-3 text-sm font-medium focus:outline-none ${
                          isLocked
                            ? revealed.is_correct
                              ? "border-emerald-500 bg-emerald-50 text-emerald-950"
                              : "border-rose-500 bg-rose-50 text-rose-950"
                            : "border-slate-300 bg-white text-slate-900 focus:border-sky-500"
                        }`}
                      />
                      {attempt?.show_answer && !isLocked && (
                        <Button
                          onClick={() =>
                            lockAndCheckAnswer(activeQuestion.id, { text: textVal })
                          }
                          loading={checkingQid === activeQuestion.id}
                          disabled={!textVal.trim()}
                        >
                          <Lock className="h-4 w-4" />
                          Lock & Check
                        </Button>
                      )}
                    </div>
                    {isLocked && !revealed.is_correct && Array.isArray(revealed.correct_answer) && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
                        Correct Answer(s): {revealed.correct_answer.join(" / ")}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Match Renderer */}
              {activeQuestion.question_type === "match" && (() => {
                const qKey = String(activeQuestion.id);
                const revealed = revealedAnswers[qKey];
                const isLocked = Boolean(revealed);
                const currentMatches = answers[qKey]?.matches || {};
                const revealedPairs = Array.isArray(revealed?.student_answer)
                  ? revealed.student_answer
                  : [];
                return (
                  <div className="space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Pair each left item with its matching right option
                    </p>
                    {(activeQuestion.payload?.left_items || []).map((leftItem) => {
                      const selectedRight = currentMatches[String(leftItem.index)] || "";
                      const pairReview = revealedPairs[leftItem.index];
                      return (
                        <div
                          key={leftItem.index}
                          className={`grid items-center gap-3 rounded-xl border p-3 sm:grid-cols-[1fr_auto_1fr] ${
                            isLocked && pairReview
                              ? pairReview.correct
                                ? "border-emerald-300 bg-emerald-50/70"
                                : "border-rose-300 bg-rose-50/70"
                              : "border-slate-200 bg-slate-50/60"
                          }`}
                        >
                          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900">
                            {leftItem.text}
                          </div>
                          <span className="hidden text-center text-slate-400 sm:block">→</span>
                          <div className="space-y-1">
                            <select
                              aria-label={`Match for ${leftItem.text}`}
                              disabled={isLocked}
                              value={selectedRight}
                              onChange={(e) => {
                                const nextMatches = {
                                  ...currentMatches,
                                  [String(leftItem.index)]: e.target.value,
                                };
                                updateAnswer(activeQuestion.id, { matches: nextMatches });
                              }}
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-sky-500 focus:outline-none disabled:bg-slate-100"
                            >
                              <option value="">Select matching answer...</option>
                              {(activeQuestion.payload?.right_options || []).map((rightOpt, rIdx) => (
                                <option key={rIdx} value={rightOpt}>
                                  {rightOpt}
                                </option>
                              ))}
                            </select>
                            {isLocked && pairReview && !pairReview.correct && (
                              <p className="text-xs font-semibold text-emerald-700">
                                Correct: {pairReview.expected_right}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {attempt?.show_answer && !isLocked && (
                      <div className="pt-1">
                        <Button
                          onClick={() =>
                            lockAndCheckAnswer(activeQuestion.id, { matches: currentMatches })
                          }
                          loading={checkingQid === activeQuestion.id}
                          disabled={!isQuestionAnswered(activeQuestion, answers[qKey])}
                        >
                          <Lock className="h-4 w-4" />
                          Lock & Check Matches
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* True / False Renderer */}
              {activeQuestion.question_type === "true_false" && (() => {
                const qKey = String(activeQuestion.id);
                const revealed = revealedAnswers[qKey];
                const isLocked = Boolean(revealed);
                return (
                  <div className="grid max-w-md grid-cols-2 gap-3">
                    {[true, false].map((val) => {
                      const selected = answers[qKey]?.answer === val;
                      const isCorrectChoice = isLocked && revealed.correct_answer === val;
                      const isWrongSelection = isLocked && selected && !revealed.is_correct;

                      let btnClass =
                        "border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50/40";
                      if (isLocked) {
                        if (isCorrectChoice) {
                          btnClass = "border-emerald-500 bg-emerald-50 text-emerald-800 shadow-sm";
                        } else if (isWrongSelection) {
                          btnClass = "border-rose-500 bg-rose-50 text-rose-800 shadow-sm";
                        } else {
                          btnClass = "border-slate-200 bg-slate-50 text-slate-400";
                        }
                      } else if (selected) {
                        btnClass = "border-sky-500 bg-sky-50 text-sky-900 shadow-sm";
                      }

                      return (
                        <button
                          key={String(val)}
                          type="button"
                          disabled={isLocked || checkingQid === activeQuestion.id}
                          onClick={() => {
                            if (attempt?.show_answer) {
                              lockAndCheckAnswer(activeQuestion.id, { answer: val });
                            } else {
                              updateAnswer(activeQuestion.id, { answer: val });
                            }
                          }}
                          className={`rounded-xl border py-4 text-center text-base font-bold transition-all duration-150 ${
                            isLocked ? "cursor-not-allowed" : "active:scale-[0.98]"
                          } ${btnClass}`}
                        >
                          <div>{val ? "True" : "False"}</div>
                          {isCorrectChoice && (
                            <div className="mt-1 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                              Correct Answer
                            </div>
                          )}
                          {isWrongSelection && (
                            <div className="mt-1 text-[11px] font-bold uppercase tracking-wider text-rose-700">
                              Wrong Selection
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })()}

              {/* Instant Answer Lock Feedback Banner */}
              {attempt?.show_answer && revealedAnswers[String(activeQuestion.id)] && (() => {
                const rev = revealedAnswers[String(activeQuestion.id)];
                return (
                  <div
                    className={`mt-5 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-semibold ${
                      rev.is_correct
                        ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                        : "border-rose-200 bg-rose-50 text-rose-900"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {rev.is_correct ? (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                      ) : (
                        <XCircle className="h-5 w-5 shrink-0 text-rose-600" />
                      )}
                      <span>
                        {rev.is_correct
                          ? "Correct answer! Your selection is locked."
                          : "Wrong answer. The correct answer is highlighted above and your selection is locked."}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-bold">
                      +{rev.earned_marks} / {rev.max_marks} pts
                    </span>
                  </div>
                );
              })()}
            </div>

            {/* Prev / Next Navigation (Desktop/Inline) */}
            <div className="mt-8 hidden items-center justify-between border-t border-slate-100 pt-4 lg:flex">
              <Button
                variant="secondary"
                disabled={currentIdx === 0}
                onClick={() => goToQuestion(Math.max(0, currentIdx - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              {currentIdx < questions.length - 1 ? (
                <Button
                  onClick={() => goToQuestion(Math.min(questions.length - 1, currentIdx + 1))}
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button variant="emerald" onClick={() => setConfirmSubmitOpen(true)}>
                  <CheckCircle2 className="h-4 w-4" />
                  Review & Submit
                </Button>
              )}
            </div>
          </Card>
        )}

        {/* Desktop Question Navigator Sidebar */}
        <aside className="hidden min-w-0 space-y-4 lg:block">
          <Card className="sticky top-20 p-4">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Question Navigator ({answeredCount}/{questions.length})
            </h2>
            <div className="grid max-h-[calc(100vh-14rem)] grid-cols-5 gap-2 overflow-y-auto pr-1">
              {questions.map((q, idx) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => goToQuestion(idx)}
                  aria-label={`Go to question ${idx + 1}`}
                  className={`flex h-9 items-center justify-center rounded-lg font-mono text-xs font-bold transition-colors ${getNavigatorPillClass(
                    q,
                    idx,
                    false
                  )}`}
                >
                  {idx + 1}
                </button>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-sky-600" /> Current
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-200" /> Answered
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-slate-200" /> Pending
              </span>
            </div>
          </Card>
        </aside>
      </main>

      {/* Sticky Bottom Mobile Navigation Bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-sky-100 bg-white/95 px-3 py-2.5 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={currentIdx === 0}
            onClick={() => goToQuestion(Math.max(0, currentIdx - 1))}
          >
            <ChevronLeft className="h-4 w-4" />
            Prev
          </Button>

          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-1.5 font-mono text-xs font-bold text-sky-900"
          >
            <LayoutGrid className="h-3.5 w-3.5 text-sky-600" />
            {currentIdx + 1} / {questions.length}
          </button>

          {currentIdx < questions.length - 1 ? (
            <Button
              size="sm"
              onClick={() => goToQuestion(Math.min(questions.length - 1, currentIdx + 1))}
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button variant="emerald" size="sm" onClick={() => setConfirmSubmitOpen(true)}>
              <CheckCircle2 className="h-4 w-4" />
              Submit
            </Button>
          )}
        </div>
      </div>

      {/* Mobile All Questions Jump Grid Modal */}
      <Modal
        open={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        title={`Jump to Question (${answeredCount}/${questions.length} answered)`}
        subtitle="Tap any question number to navigate immediately."
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-8">
            {questions.map((q, idx) => (
              <button
                key={q.id}
                type="button"
                onClick={() => goToQuestion(idx)}
                className={`flex h-10 items-center justify-center rounded-xl font-mono text-xs font-bold transition-all ${getNavigatorPillClass(
                  q,
                  idx,
                  true
                )}`}
              >
                {idx + 1}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm bg-sky-600" /> Current
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm bg-emerald-200" /> Answered
            </span>
            {attempt?.show_answer && (
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm bg-rose-200" /> Wrong
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm bg-slate-200" /> Pending
            </span>
          </div>
        </div>
      </Modal>

      {/* Confirm Submit Modal */}
      <Modal
        open={confirmSubmitOpen}
        onClose={() => setConfirmSubmitOpen(false)}
        title="Submit Quiz?"
        subtitle="Once submitted, you cannot change your answers."
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <p className="flex justify-between py-1">
              <span className="text-slate-600">Questions Answered:</span>
              <span className="font-mono font-bold text-slate-900">
                {answeredCount} / {questions.length}
              </span>
            </p>
            <p className="flex justify-between py-1">
              <span className="text-slate-600">Unanswered Questions:</span>
              <span className="font-mono font-bold text-amber-700">
                {questions.length - answeredCount}
              </span>
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmSubmitOpen(false)}>
              Continue Exam
            </Button>
            <Button
              variant="emerald"
              loading={submitting}
              onClick={() => finishExam("manual")}
            >
              Confirm & Submit
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
