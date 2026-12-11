import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  GripVertical,
  Layers,
  LayoutGrid,
  Lock,
  Maximize2,
  PauseCircle,
  Send,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { studentApi } from "../../services/api";
import { useToast } from "../../components/ui/ToastContext";
import { Badge, Button, Card, Modal, Spinner } from "../../components/ui/Common";
import {
  formatCorrectAnswerText,
  formatCountdown,
  questionTypeLabel,
} from "../../utils/formatters";
import CodingExamWorkspace from "../../components/student/CodingExamWorkspace";
import SqlExamWorkspace from "../../components/student/SqlExamWorkspace";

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
  if (question.question_type === "coding" || question.question_type === "sql") {
    const starter = (
      question.payload?.starter_code ||
      question.payload?.method_definition?.starter_code ||
      ""
    ).trim();
    const code = typeof answer.code === "string" ? answer.code.trim() : "";
    return Boolean(code) && (Boolean(answer.evaluated_code) || code !== starter);
  }
  return false;
}

function evaluateInstantAnswer(question, answerValue) {
  const key = question?.instant_key;
  if (!question || !key) return null;
  const maxMarks = Number(question.marks || 0);
  const qType = question.question_type;
  const explanation = String(key.explanation || "").trim() || null;

  if (qType === "mcq") {
    const correctIdx = key.correct_option_index;
    const selectedIdx = answerValue?.selected_index;
    const isCorrect = typeof selectedIdx === "number" && selectedIdx === correctIdx;
    return {
      question_id: question.id,
      is_correct: isCorrect,
      earned_marks: isCorrect ? maxMarks : 0,
      max_marks: maxMarks,
      student_answer: question.payload?.options?.[selectedIdx] ?? null,
      correct_answer: question.payload?.options?.[correctIdx] ?? null,
      correct_option_index: correctIdx,
      explanation,
      locked: true,
      already_locked: false,
      partial: false,
    };
  }

  if (qType === "true_false") {
    const expected = Boolean(key.correct_answer);
    const ans = answerValue?.answer;
    const isCorrect = typeof ans === "boolean" && ans === expected;
    return {
      question_id: question.id,
      is_correct: isCorrect,
      earned_marks: isCorrect ? maxMarks : 0,
      max_marks: maxMarks,
      student_answer: typeof ans === "boolean" ? ans : null,
      correct_answer: expected,
      correct_option_index: null,
      explanation,
      locked: true,
      already_locked: false,
      partial: false,
    };
  }

  if (qType === "fillup") {
    const accepted = Array.isArray(key.accepted_answers) ? key.accepted_answers : [];
    const caseSensitive = Boolean(key.case_sensitive);
    const normalize = (s) => {
      const cleaned = String(s || "").trim().replace(/\s+/g, " ");
      return caseSensitive ? cleaned : cleaned.toLowerCase();
    };
    const rawText = String(answerValue?.text || "");
    const isCorrect =
      Boolean(rawText.trim()) && accepted.some((acc) => normalize(acc) === normalize(rawText));
    return {
      question_id: question.id,
      is_correct: isCorrect,
      earned_marks: isCorrect ? maxMarks : 0,
      max_marks: maxMarks,
      student_answer: rawText.trim() || null,
      correct_answer: accepted,
      correct_option_index: null,
      explanation,
      locked: true,
      already_locked: false,
      partial: false,
    };
  }

  if (qType === "match") {
    const pairsMap = key.pairs || {};
    const leftItems = question.payload?.left_items || [];
    const matches = answerValue?.matches || {};
    let correctPairs = 0;
    const rows = leftItems.map((item) => {
      const chosen = matches[String(item.index)] || "";
      const expected = pairsMap[String(item.index)] ?? "";
      const rowCorrect = Boolean(chosen) && chosen === expected;
      if (rowCorrect) correctPairs += 1;
      return {
        left: item.text,
        chosen_right: chosen || null,
        expected_right: expected,
        correct: rowCorrect,
      };
    });
    const allFilled =
      leftItems.length > 0 && leftItems.every((item) => Boolean(matches[String(item.index)]));
    const earned =
      leftItems.length > 0
        ? Math.round((correctPairs / leftItems.length) * maxMarks * 100) / 100
        : 0;
    return {
      question_id: question.id,
      is_correct: allFilled && correctPairs === leftItems.length,
      earned_marks: earned,
      max_marks: maxMarks,
      student_answer: rows,
      correct_answer: leftItems.map((item) => ({
        left: item.text,
        right: pairsMap[String(item.index)] ?? "",
      })),
      correct_option_index: null,
      explanation,
      locked: allFilled,
      already_locked: false,
      partial: !allFilled,
    };
  }

  return null;
}

export default function StudentExamPage() {
  const { assignmentId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const rawReturnTo = searchParams.get("returnTo") || "";
  const returnTo = rawReturnTo.startsWith("/student/") ? rawReturnTo : "";
  const resultSearch = returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : "";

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
  const [isTimerPaused, setIsTimerPaused] = useState(false);
  const [violationCount, setViolationCount] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(true);
  const [enforceFullscreen, setEnforceFullscreen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [proctorBanner, setProctorBanner] = useState("");
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [isDesktopViewport, setIsDesktopViewport] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 1024px)").matches : true
  );
  const [navWidth, setNavWidth] = useState(248);
  const [codingNavOpen, setCodingNavOpen] = useState(false);
  const [codingNavWidth, setCodingNavWidth] = useState(142);
  const [isDraggingNav, setIsDraggingNav] = useState(false);

  // Refs for stable event listeners & autosave
  const mainWorkspaceRef = useRef(null);
  const attemptRef = useRef(null);
  const answersRef = useRef({});
  const revealedRef = useRef({});
  const checkSeqRef = useRef({});
  const submittingRef = useRef(false);
  const examActiveRef = useRef(false);
  const enforceFullscreenRef = useRef(false);
  const graceUntilRef = useRef(0);
  const lastViolationAtRef = useRef(0);
  const saveTimerRef = useRef(null);
  const deadlineMsRef = useRef(0);
  const timerPausedRef = useRef(false);
  const pauseStartedAtRef = useRef(0);

  useEffect(() => {
    attemptRef.current = attempt;
  }, [attempt]);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    revealedRef.current = revealedAnswers;
  }, [revealedAnswers]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = (e) => setIsDesktopViewport(e.matches);
    setIsDesktopViewport(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const getClampedNavWidth = useCallback((candidate, minWidth = 156) => {
    const containerWidth = mainWorkspaceRef.current?.getBoundingClientRect().width || 1200;
    const maxAllowed = Math.max(260, Math.min(460, Math.round(containerWidth * 0.45)));
    return Math.min(maxAllowed, Math.max(minWidth, Math.round(candidate)));
  }, []);

  const createNavDragStarter = (currentWidth, setWidth, minWidth) => (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = currentWidth;
    setIsDraggingNav(true);
    const onMove = (moveEvt) => {
      const delta = startX - moveEvt.clientX;
      setWidth(getClampedNavWidth(startWidth + delta, minWidth));
    };
    const onUp = () => {
      setIsDraggingNav(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const createNavKeyHandler = (setWidth, minWidth, defaultWidth) => (e) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setWidth((w) => getClampedNavWidth(w + 16, minWidth));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setWidth((w) => getClampedNavWidth(w - 16, minWidth));
    } else if (e.key === "Home") {
      e.preventDefault();
      setWidth(defaultWidth);
    }
  };

  // Load assignment summary for preflight screen
  useEffect(() => {
    setPreflightLoading(true);
    studentApi
      .getAssignment(assignmentId)
      .then((found) => {
        if (!found) {
          setInitError("Allotted quiz not found.");
          setPhase("error");
          return;
        }
        if (!found.can_start_new_attempt && found.attempt_id) {
          navigate(`/student/result/${found.attempt_id}${resultSearch}`, { replace: true });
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
  }, [assignmentId, navigate, resultSearch]);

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
        navigate(`/student/result/${result.attempt_id}${resultSearch}`, { replace: true });
      } catch (err) {
        submittingRef.current = false;
        examActiveRef.current = true;
        setSubmitting(false);
        addToast(err.message || "Failed to submit quiz. Please try again.", "error");
      }
    },
    [addToast, exitFullscreenSafely, navigate, resultSearch]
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
          navigate(`/student/result/${currentAttempt.attempt_id}${resultSearch}`, { replace: true });
        } else {
          addToast(res.message, "warning", 5000);
        }
      } catch {
        // Network error during violation logging; keep local warning visible
        setProctorBanner("Warning: Suspicious activity detected. Stay in fullscreen mode.");
      }
    },
    [addToast, exitFullscreenSafely, navigate, resultSearch]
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
      deadlineMsRef.current = Date.now() + Number(data.remaining_seconds || 0) * 1000;
      timerPausedRef.current = false;
      pauseStartedAtRef.current = 0;
      setIsTimerPaused(false);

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

  // Countdown timer synced to server expires_at and paused during testcase evaluation
  useEffect(() => {
    if (phase !== "exam" || !attempt?.expires_at) return undefined;
    if (!deadlineMsRef.current) {
      deadlineMsRef.current = new Date(attempt.expires_at).getTime();
    }
    if (isTimerPaused) return undefined;

    const tick = () => {
      const secs = Math.max(0, Math.floor((deadlineMsRef.current - Date.now()) / 1000));
      setRemainingSeconds(secs);
      if (secs <= 0 && examActiveRef.current && !submittingRef.current) {
        finishExam("timeout");
      }
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [phase, attempt, isTimerPaused, finishExam]);

  const handleCodingExecutionChange = useCallback((isRunning) => {
    const activeAttempt = attemptRef.current;
    if (!activeAttempt || !examActiveRef.current || submittingRef.current) return;

    if (isRunning && !timerPausedRef.current) {
      timerPausedRef.current = true;
      pauseStartedAtRef.current = Date.now();
      setIsTimerPaused(true);
      studentApi.setTimerPaused(activeAttempt.attempt_id, true).catch(() => {});
    } else if (!isRunning && timerPausedRef.current) {
      const pausedMs = pauseStartedAtRef.current
        ? Math.max(0, Date.now() - pauseStartedAtRef.current)
        : 0;
      timerPausedRef.current = false;
      pauseStartedAtRef.current = 0;
      deadlineMsRef.current += pausedMs;
      const localRem = Math.max(0, Math.floor((deadlineMsRef.current - Date.now()) / 1000));
      setRemainingSeconds(localRem);
      setIsTimerPaused(false);
      studentApi
        .setTimerPaused(activeAttempt.attempt_id, false)
        .then((res) => {
          if (
            typeof res?.remaining_seconds === "number" &&
            !timerPausedRef.current &&
            Math.abs(res.remaining_seconds - localRem) > 2
          ) {
            deadlineMsRef.current = Date.now() + res.remaining_seconds * 1000;
            setRemainingSeconds(res.remaining_seconds);
          }
        })
        .catch(() => {});
    }
  }, []);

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

    const isInsideCodingEditor = (target) => {
      const el =
        target instanceof Element
          ? target
          : document.activeElement instanceof Element
          ? document.activeElement
          : null;
      return Boolean(el?.closest('[data-coding-editor-area="true"], .monaco-editor'));
    };

    const blockClipboard = (event) => {
      if (
        ["copy", "cut", "paste", "contextmenu"].includes(event.type) &&
        isInsideCodingEditor(event.target)
      ) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      setProctorBanner("Copy, cut, paste, and right-click are disabled outside the code editor.");
      addToast("Clipboard actions are allowed only inside the code editor.", "warning", 2500);
    };

    const handleKeyDown = (event) => {
      const key = event.key.toLowerCase();
      const ctrlOrMeta = event.ctrlKey || event.metaKey;
      const inEditor = isInsideCodingEditor(event.target);

      const alwaysBlockedCombo =
        key === "f12" ||
        key === "printscreen" ||
        (ctrlOrMeta && ["u", "s", "p"].includes(key)) ||
        (ctrlOrMeta && event.shiftKey && ["i", "j", "c", "k"].includes(key));

      const clipboardShortcut =
        !inEditor && ctrlOrMeta && !event.shiftKey && ["c", "v", "x", "a"].includes(key);

      if (alwaysBlockedCombo || clipboardShortcut) {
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

  // Debounced autosave when answers change (skipped if question is already fully locked)
  const updateAnswer = useCallback(
    (questionId, value) => {
      const rev = revealedRef.current[String(questionId)];
      if (rev && !rev.partial) return;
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
    []
  );

  const lockAndCheckAnswer = useCallback(
    async (questionId, answerValue, { partial = false, questionObj = null } = {}) => {
      const qKey = String(questionId);
      const existingRev = revealedRef.current[qKey];
      if (!attemptRef.current) return;
      if (existingRev && !existingRev.partial) return;
      if (!partial && checkingQid === questionId && questionObj?.question_type !== "match") return;

      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }

      const resolvedQuestion =
        questionObj || (attemptRef.current.questions || []).find((q) => q.id === questionId);

      // Update answer state immediately
      setAnswers((prev) => {
        const next = { ...prev, [qKey]: answerValue };
        answersRef.current = next;
        return next;
      });

      // Reveal immediately in 0ms using instant_key when show_answer is enabled
      const optimisticReveal = evaluateInstantAnswer(resolvedQuestion, answerValue);
      if (optimisticReveal) {
        revealedRef.current = { ...revealedRef.current, [qKey]: optimisticReveal };
        setRevealedAnswers((prev) => ({ ...prev, [qKey]: optimisticReveal }));
      } else {
        setCheckingQid(questionId);
      }

      const seq = (checkSeqRef.current[qKey] || 0) + 1;
      checkSeqRef.current[qKey] = seq;

      try {
        const res = await studentApi.checkAnswer(
          attemptRef.current.attempt_id,
          questionId,
          answerValue,
          partial
        );
        if (checkSeqRef.current[qKey] === seq) {
          revealedRef.current = { ...revealedRef.current, [qKey]: res };
          setRevealedAnswers((prev) => ({ ...prev, [qKey]: res }));
        }
      } catch (err) {
        if (!optimisticReveal) {
          addToast(err.message || "Could not verify answer.", "error");
        }
      } finally {
        setCheckingQid((curr) => (curr === questionId ? null : curr));
      }
    },
    [checkingQid, addToast]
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
          <Link to={returnTo || "/student"} className="mt-5 inline-block">
            <Button variant="secondary">
              <ArrowLeft className="h-4 w-4" />
              {returnTo ? "Back to Course" : "Return to Dashboard"}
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
              <Badge variant="info">
                {assignmentMeta.is_course_quiz ? "Course Quiz • Fullscreen Exam" : "Proctored Exam Mode"}
              </Badge>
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
            <Link to={returnTo || "/student"}>
              <Button variant="secondary">
                <ArrowLeft className="h-4 w-4" />
                {returnTo ? "Back to Course" : "Back"}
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
  const sections = attempt?.sections || [];
  const activeSection = sections.find((s) => s.id === activeQuestion?.section_id) || null;
  const isCodingQuestion =
    activeQuestion?.question_type === "coding" || activeQuestion?.question_type === "sql";
  const unevaluatedCodingCount = questions.filter((q) => {
    if (q.question_type !== "coding" && q.question_type !== "sql") return false;
    const ans = answers[String(q.id)];
    const starter = (
      q.payload?.starter_code ||
      q.payload?.method_definition?.starter_code ||
      ""
    ).trim();
    return ans?.code && ans.code.trim() !== starter && ans.evaluated_code !== ans.code;
  }).length;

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
      <header className="border-b border-sky-100 bg-gradient-to-r from-white/95 via-white/95 to-sky-50/90 px-2.5 py-2 shadow-sm backdrop-blur-md sm:px-5 sm:py-2.5 lg:sticky lg:top-0 lg:z-30">
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-2.5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <h1 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                {attempt?.quiz_title}
              </h1>
              <Badge variant="info">
                Attempt #{attempt?.attempt_number || 1}/{attempt?.max_attempts || 1}
              </Badge>
              {attempt?.show_answer && <Badge variant="sky">Single-Select Instant Feedback</Badge>}
            </div>
            <p className="text-[11px] text-slate-500 sm:text-xs">
              Answered {answeredCount} of {questions.length} questions
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1.5 sm:justify-end sm:gap-3">
            <Badge variant={violationCount > 0 ? "danger" : "success"}>
              <ShieldAlert className="h-3.5 w-3.5" />
              Warnings: {violationCount} / {maxV}
            </Badge>

            <div
              title={
                isTimerPaused
                  ? "Quiz timer is paused while evaluating your Java testcases"
                  : "Remaining quiz time"
              }
              className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1 font-mono text-xs font-bold sm:px-3 sm:py-1.5 sm:text-sm ${
                isTimerPaused
                  ? "border-sky-300 bg-sky-50 text-sky-800"
                  : lowTime
                  ? "animate-pulse border-rose-300 bg-rose-50 text-rose-700"
                  : "border-slate-200 bg-slate-100 text-slate-900"
              }`}
            >
              {isTimerPaused ? (
                <PauseCircle className="h-4 w-4 text-sky-600" />
              ) : (
                <Clock className="h-4 w-4" />
              )}
              <span>{formatCountdown(remainingSeconds)}</span>
              {isTimerPaused && (
                <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-700">
                  Paused
                </span>
              )}
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => setMobileNavOpen(true)}
              className="hidden"
            >
              <LayoutGrid className="h-3.5 w-3.5 text-sky-600" />
              Questions ({currentIdx + 1}/{questions.length})
            </Button>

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

      {/* Section Switcher Bar when Quiz has Sections */}
      {sections.length > 0 && (
        <div className="border-b border-sky-100 bg-white/90 px-3 py-2 backdrop-blur sm:px-5">
          <div className="flex w-full items-center gap-2 overflow-x-auto">
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold uppercase tracking-wider text-slate-500">
              <Layers className="h-3.5 w-3.5 text-sky-600" />
              Sections:
            </span>
            {sections.map((sec) => {
              const firstIdx = questions.findIndex((q) => q.section_id === sec.id);
              if (firstIdx === -1) return null;
              const secQuestions = questions.filter((q) => q.section_id === sec.id);
              const secAnswered = secQuestions.filter((q) =>
                isQuestionAnswered(q, answers[String(q.id)])
              ).length;
              const isActiveSec = activeQuestion?.section_id === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => goToQuestion(firstIdx)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                    isActiveSec
                      ? "border-sky-500 bg-sky-50 text-sky-900 shadow-xs"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <span>{sec.title}</span>
                  <span className="rounded-md bg-white/90 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 border border-slate-200">
                    {secAnswered}/{secQuestions.length}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Question Workspace with Resizable Right Question Navigator */}
      <main
        ref={mainWorkspaceRef}
        className={`flex w-full flex-1 flex-col gap-3 px-2.5 py-2.5 pb-16 sm:gap-4 sm:px-5 sm:py-4 lg:flex-row lg:items-stretch lg:gap-0 lg:pb-6 ${
          isDraggingNav ? "select-none cursor-col-resize" : ""
        }`}
      >
        {/* Mobile & Tablet Question Navigator Bar + Safe Scrollable Strip */}
        <div className="min-w-0 w-full space-y-2 lg:hidden">
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-sky-100 bg-white px-3 py-2 shadow-sm sm:px-3.5 sm:py-2.5">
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
          <Card
            className={`animate-fade-in min-w-0 w-full lg:w-auto lg:flex-1 flex flex-col justify-between ${
              isCodingQuestion ? "p-2 sm:p-4" : "p-3.5 sm:p-6"
            }`}
          >
            <div>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-brand-50 px-2.5 py-1 font-mono text-xs font-bold text-brand-800">
                    Question {currentIdx + 1} / {questions.length}
                  </span>
                  {activeSection && <Badge variant="info">{activeSection.title}</Badge>}
                  <Badge variant="neutral">
                    {questionTypeLabel(activeQuestion.question_type)}
                  </Badge>
                </div>
                <span className="font-mono text-xs font-semibold text-slate-600">
                  {activeQuestion.marks} mark{activeQuestion.marks === 1 ? "" : "s"}
                </span>
              </div>

              {activeQuestion.question_type !== "coding" &&
                activeQuestion.question_type !== "sql" && (
                <p className="mb-6 whitespace-pre-wrap text-base font-semibold leading-relaxed text-slate-900">
                  {activeQuestion.prompt}
                </p>
              )}

              {/* Coding Renderer (LeetCode Java 17 IDE — never locks code) */}
              {activeQuestion.question_type === "coding" && (() => {
                const qKey = String(activeQuestion.id);
                return (
                  <CodingExamWorkspace
                    question={activeQuestion}
                    answer={answers[qKey]}
                    showAnswerEnabled={Boolean(attempt?.show_answer)}
                    onAnswerChange={(nextAns) => updateAnswer(activeQuestion.id, nextAns)}
                    onExecutionStateChange={handleCodingExecutionChange}
                  />
                );
              })()}

              {/* SQL Renderer (Client-Side PostgreSQL PGlite IDE — never locks query) */}
              {activeQuestion.question_type === "sql" && (() => {
                const qKey = String(activeQuestion.id);
                return (
                  <SqlExamWorkspace
                    question={activeQuestion}
                    answer={answers[qKey]}
                    showAnswerEnabled={Boolean(attempt?.show_answer)}
                    onAnswerChange={(nextAns) => updateAnswer(activeQuestion.id, nextAns)}
                    onExecutionStateChange={handleCodingExecutionChange}
                  />
                );
              })()}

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
                                  lockAndCheckAnswer(
                                    activeQuestion.id,
                                    { selected_index: optIdx },
                                    { questionObj: activeQuestion }
                                  );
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
                            <span className="whitespace-pre-wrap break-words text-sm font-medium">{option}</span>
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
                        onKeyDown={(e) => {
                          if (
                            e.key === "Enter" &&
                            attempt?.show_answer &&
                            !isLocked &&
                            textVal.trim()
                          ) {
                            e.preventDefault();
                            lockAndCheckAnswer(
                              activeQuestion.id,
                              { text: textVal },
                              { questionObj: activeQuestion }
                            );
                          }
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
                            lockAndCheckAnswer(
                              activeQuestion.id,
                              { text: textVal },
                              { questionObj: activeQuestion }
                            )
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
                const isFullyLocked = Boolean(revealed) && !revealed.partial;
                const currentMatches = answers[qKey]?.matches || {};
                const revealedPairs = Array.isArray(revealed?.student_answer)
                  ? revealed.student_answer
                  : [];
                const leftItems = activeQuestion.payload?.left_items || [];
                return (
                  <div className="space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Pair each left item with its matching right option
                      {attempt?.show_answer ? " (each choice locks and reveals immediately)" : ""}
                    </p>
                    {leftItems.map((leftItem) => {
                      const selectedRight = currentMatches[String(leftItem.index)] || "";
                      const pairReview = revealedPairs[leftItem.index];
                      const isRowRevealed = Boolean(pairReview && pairReview.chosen_right);
                      const isRowLocked = isFullyLocked || isRowRevealed;
                      return (
                        <div
                          key={leftItem.index}
                          className={`grid items-center gap-3 rounded-xl border p-3 transition-colors sm:grid-cols-[1fr_auto_1fr] ${
                            isRowRevealed && pairReview
                              ? pairReview.correct
                                ? "border-emerald-400 bg-emerald-50/80"
                                : "border-rose-400 bg-rose-50/80"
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
                              disabled={isRowLocked}
                              value={selectedRight}
                              onChange={(e) => {
                                const chosenVal = e.target.value;
                                if (attempt?.show_answer && !chosenVal) return;
                                const nextMatches = {
                                  ...currentMatches,
                                  [String(leftItem.index)]: chosenVal,
                                };
                                if (attempt?.show_answer) {
                                  const allFilled =
                                    leftItems.length > 0 &&
                                    leftItems.every((item) => Boolean(nextMatches[String(item.index)]));
                                  lockAndCheckAnswer(
                                    activeQuestion.id,
                                    { matches: nextMatches },
                                    { partial: !allFilled, questionObj: activeQuestion }
                                  );
                                } else {
                                  updateAnswer(activeQuestion.id, { matches: nextMatches });
                                }
                              }}
                              className={`w-full rounded-lg border px-3 py-2 text-sm font-medium focus:outline-none ${
                                isRowRevealed && pairReview
                                  ? pairReview.correct
                                    ? "border-emerald-400 bg-emerald-50 text-emerald-950"
                                    : "border-rose-400 bg-rose-50 text-rose-950"
                                  : "border-slate-300 bg-white text-slate-900 focus:border-sky-500 disabled:bg-slate-100"
                              }`}
                            >
                              <option value="" disabled={Boolean(attempt?.show_answer)}>
                                Select matching answer...
                              </option>
                              {(activeQuestion.payload?.right_options || []).map((rightOpt, rIdx) => (
                                <option key={rIdx} value={rightOpt}>
                                  {rightOpt}
                                </option>
                              ))}
                            </select>
                            {isRowRevealed && pairReview && (
                              <p
                                className={`text-xs font-semibold ${
                                  pairReview.correct ? "text-emerald-700" : "text-rose-700"
                                }`}
                              >
                                {pairReview.correct
                                  ? "Correct match"
                                  : `Wrong • Correct: ${pairReview.expected_right}`}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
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
                              lockAndCheckAnswer(
                                activeQuestion.id,
                                { answer: val },
                                { questionObj: activeQuestion }
                              );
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

              {/* Instant Answer Lock Feedback Banner + Paired Correct Answer & Explanation */}
              {attempt?.show_answer &&
                activeQuestion.question_type !== "coding" &&
                activeQuestion.question_type !== "sql" &&
                revealedAnswers[String(activeQuestion.id)] &&
                !revealedAnswers[String(activeQuestion.id)].partial && (() => {
                const rev = revealedAnswers[String(activeQuestion.id)];
                const correctText = formatCorrectAnswerText(activeQuestion.question_type, rev);
                return (
                  <div className="mt-5 space-y-2.5">
                    <div
                      className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-semibold ${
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

                    {(correctText || rev.explanation) && (
                      <div className="space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50/55 px-4 py-3 text-xs leading-relaxed">
                        {correctText && (
                          <p className="text-emerald-950">
                            <span className="font-bold uppercase tracking-wider text-emerald-800">
                              Correct Answer:{" "}
                            </span>
                            <span className="font-semibold">{correctText}</span>
                          </p>
                        )}
                        {rev.explanation && (
                          <p className="whitespace-pre-wrap text-slate-700">
                            <span className="font-bold uppercase tracking-wider text-sky-900">
                              Explanation:{" "}
                            </span>
                            {rev.explanation}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Prev / Next Navigation (Desktop/Inline) */}
            <div
              className={`hidden items-center justify-between border-t border-slate-100 lg:flex ${
                isCodingQuestion ? "mt-3 pt-3" : "mt-8 pt-4"
              }`}
            >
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

        {isCodingQuestion && !codingNavOpen ? (
          /* Compact Right-Side Openable Toggle Rail for Coding Section */
          <aside className="hidden shrink-0 pl-2 lg:block">
            <div className="sticky top-20 flex flex-col items-center gap-2 rounded-2xl border border-sky-200/80 bg-white/95 p-1.5 shadow-sm">
              <button
                type="button"
                onClick={() => setCodingNavOpen(true)}
                aria-expanded={false}
                aria-label="Open question navigator sidebar"
                title={`Open Question Navigator (${answeredCount}/${questions.length} answered)`}
                className="flex flex-col items-center gap-1.5 rounded-xl px-1.5 py-2.5 text-sky-700 transition-colors hover:bg-sky-50 hover:text-sky-900"
              >
                <ChevronLeft className="h-4 w-4" />
                <LayoutGrid className="h-4 w-4" />
                <span className="font-mono text-[10px] font-bold text-slate-700">
                  {currentIdx + 1}/{questions.length}
                </span>
              </button>
            </div>
          </aside>
        ) : (() => {
          const activeNavWidth = isCodingQuestion ? codingNavWidth : navWidth;
          const setActiveNavWidth = isCodingQuestion ? setCodingNavWidth : setNavWidth;
          const minWidth = isCodingQuestion ? 118 : 156;
          const defaultWidth = isCodingQuestion ? 142 : 248;
          const gridStyle =
            isCodingQuestion && activeNavWidth <= 190
              ? { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }
              : { gridTemplateColumns: "repeat(auto-fill, minmax(36px, 1fr))" };

          return (
            <>
              {/* Horizontal Resizer Handle for Right Question Navigator */}
              <div
                role="separator"
                tabIndex={0}
                aria-orientation="vertical"
                aria-label="Resize question navigator panel"
                aria-valuenow={activeNavWidth}
                aria-valuemin={minWidth}
                aria-valuemax={460}
                title="Drag horizontally to resize Question Navigator (double-click to reset)"
                onPointerDown={createNavDragStarter(activeNavWidth, setActiveNavWidth, minWidth)}
                onDoubleClick={() => setActiveNavWidth(defaultWidth)}
                onKeyDown={createNavKeyHandler(setActiveNavWidth, minWidth, defaultWidth)}
                className="group hidden w-3 shrink-0 cursor-col-resize items-center justify-center focus:outline-none lg:flex"
              >
                <div
                  className={`flex h-16 w-2 items-center justify-center rounded-full transition-all ${
                    isDraggingNav
                      ? "h-24 bg-sky-500 text-white shadow-sm"
                      : "bg-sky-100 text-sky-500 group-hover:h-24 group-hover:bg-sky-300 group-hover:text-sky-900 group-focus-visible:ring-2 group-focus-visible:ring-sky-500"
                  }`}
                >
                  <GripVertical className="h-4 w-3.5" />
                </div>
              </div>

              {/* Desktop Right Question Navigator Sidebar (2-column compact on coding by default, horizontally resizable) */}
              <aside
                style={isDesktopViewport ? { width: `${activeNavWidth}px` } : undefined}
                className="hidden min-w-0 shrink-0 lg:block"
              >
                <Card
                  className={`sticky top-20 flex max-h-[calc(100vh-6.5rem)] flex-col ${
                    isCodingQuestion && activeNavWidth < 180 ? "p-2.5" : "p-3.5"
                  }`}
                >
                  <div className="mb-2.5 flex items-center justify-between gap-1.5">
                    <h2 className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      {isCodingQuestion && activeNavWidth < 185
                        ? `${answeredCount}/${questions.length}`
                        : `Navigator (${answeredCount}/${questions.length})`}
                    </h2>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setMobileNavOpen(true)}
                        title="Open full question grid view"
                        aria-label="Open full question grid view"
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700"
                      >
                        <LayoutGrid className="h-3.5 w-3.5" />
                      </button>
                      {isCodingQuestion && (
                        <button
                          type="button"
                          onClick={() => setCodingNavOpen(false)}
                          aria-expanded={true}
                          aria-label="Collapse question navigator sidebar"
                          title="Collapse Question Navigator"
                          className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700"
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div
                    className="grid gap-1.5 overflow-y-auto pr-1"
                    style={gridStyle}
                  >
                    {questions.map((q, idx) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => goToQuestion(idx)}
                        aria-label={`Go to question ${idx + 1}`}
                        title={`Q${idx + 1}: ${questionTypeLabel(q.question_type)}`}
                        className={`flex h-8 w-full items-center justify-center rounded-lg font-mono text-xs font-bold transition-colors ${getNavigatorPillClass(
                          q,
                          idx,
                          false
                        )}`}
                      >
                        {idx + 1}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-x-2.5 gap-y-1 border-t border-slate-100 pt-2 text-[10px] text-slate-500">
                    <span className="flex items-center gap-1">
                      <span className="h-2 w-2 rounded-sm bg-sky-600" /> Cur
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="h-2 w-2 rounded-sm bg-emerald-200" /> Ans
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="h-2 w-2 rounded-sm bg-slate-200" /> Left
                    </span>
                  </div>
                </Card>
              </aside>
            </>
          );
        })()}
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
            {unevaluatedCodingCount > 0 && (
              <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
                {unevaluatedCodingCount} coding question{unevaluatedCodingCount === 1 ? " has" : "s have"}{" "}
                modified Java code that has not been evaluated yet. Click "Submit Code"
                before submitting your quiz to score testcases.
              </p>
            )}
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
