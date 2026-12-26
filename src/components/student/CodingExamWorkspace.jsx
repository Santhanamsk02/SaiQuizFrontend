import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Editor from "@monaco-editor/react";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Cpu,
  FileCode2,
  GripHorizontal,
  GripVertical,
  Lightbulb,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
  Terminal,
  Type,
  XCircle,
} from "lucide-react";
import { useCheerpJ } from "../../hooks/useCheerpJ";
import {
  precomputeReferenceOutputs,
  runLeetCodeAgainstReference,
} from "../../engine/testRunner";
import {
  formatTypedValueForInput,
  getPlaceholderForJavaType,
  parseTypedValueFromInput,
} from "../admin/CodingQuestionEditor";
import { Badge, Button, Modal } from "../ui/Common";
import ConfettiBurst from "../ui/ConfettiBurst";
import JvmMotivationLoader from "./JvmMotivationLoader";
import { singaariApi } from "../../services/api";
import HintLadderPanel from "../../singaari/HintLadderPanel";
import { sanitizeSingaariText } from "../../singaari/sanitizer";
import { useSingaari } from "../../singaari/SingaariContext";

function defineLightMonacoTheme(monaco) {
  if (!monaco?.editor) return;
  monaco.editor.defineTheme("sai-light", {
    base: "vs",
    inherit: true,
    rules: [
      { token: "keyword", foreground: "0284c7", fontStyle: "bold" },
      { token: "type", foreground: "2563eb" },
      { token: "string", foreground: "059669" },
      { token: "number", foreground: "d97706" },
      { token: "comment", foreground: "94a3b8", fontStyle: "italic" },
    ],
    colors: {
      "editor.background": "#ffffff",
      "editor.foreground": "#0f172a",
      "editorLineNumber.foreground": "#94a3b8",
      "editorLineNumber.activeForeground": "#0284c7",
      "editor.lineHighlightBackground": "#f0f9ff",
      "editor.selectionBackground": "#bae6fd",
      "editorCursor.foreground": "#0284c7",
      "editorIndentGuide.background": "#e2e8f0",
      "editorIndentGuide.activeBackground": "#7dd3fc",
    },
  });
}

function difficultyVariant(diff) {
  if (diff === "Easy") return "success";
  if (diff === "Hard") return "danger";
  return "warning";
}

function renderFormattedText(text) {
  if (!text) return null;
  const parts = String(text).split(/(`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      return (
        <code
          key={idx}
          className="rounded border border-sky-200/80 bg-sky-50 px-1.5 py-0.5 font-mono text-[12px] font-semibold text-sky-900"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function CodingExamWorkspace({
  question,
  answer,
  showAnswerEnabled,
  onAnswerChange,
  onExecutionStateChange,
  onSubmissionComplete,
  practiceMode = false,
}) {
  const payload = useMemo(() => question.payload || {}, [question.payload]);
  const methodDef = useMemo(() => payload.method_definition || {}, [payload.method_definition]);
  const starterCode = methodDef.starter_code || "class Solution {\n}\n";
  const allTestCases = useMemo(
    () => (Array.isArray(payload.test_cases) ? payload.test_cases : []),
    [payload.test_cases]
  );
  const sampleTestCases = useMemo(() => {
    const samples = allTestCases.filter((tc) => tc.is_sample);
    return samples.length > 0 ? samples : allTestCases.slice(0, 2);
  }, [allTestCases]);

  const code = typeof answer?.code === "string" ? answer.code : starterCode;
  const { runtime, isReady, isBusy, retryInit, stopExecution } = useCheerpJ();
  const { state: singaariState, setEditorTyping, setEditorSnapshot, emitEvent } = useSingaari();
  const singaariAttemptsRef = useRef(0);
  const singaariReplyLang = singaariState?.settings?.tanglish_enabled ? "ta" : "en";
  const [errorHelp, setErrorHelp] = useState({ loading: false, text: "", error: "" });
  const [codeReviewTip, setCodeReviewTip] = useState({ loading: false, text: "" });

  const editorRef = useRef(null);
  const monacoRef = useRef(null);
  const splitContainerRef = useRef(null);
  const rightPaneRef = useRef(null);
  const latestExecuteTestsRef = useRef(null);

  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 1024px)").matches : true
  );
  const [splitPct, setSplitPct] = useState(42);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [editorPct, setEditorPct] = useState(58);
  const [isDraggingVertical, setIsDraggingVertical] = useState(false);

  const [mobilePane, setMobilePane] = useState("editor"); // "problem" | "editor" | "results"
  const [fontSizePx, setFontSizePx] = useState(() => {
    try {
      const saved = Number.parseInt(window.localStorage.getItem("sai_coding_font_size"), 10);
      return Number.isFinite(saved) && saved >= 11 && saved <= 22 ? saved : 14;
    } catch {
      return 14;
    }
  });
  const [hintOpen, setHintOpen] = useState(false);
  const [consoleTab, setConsoleTab] = useState("cases"); // "cases" | "custom" | "output"
  const [selectedCaseIdx, setSelectedCaseIdx] = useState(0);
  const [localRunState, setLocalRunState] = useState(null);
  const [lastFailedState, setLastFailedState] = useState(null);
  const [customDraft, setCustomDraft] = useState({});
  const [customResult, setCustomResult] = useState(null);
  const [runningMode, setRunningMode] = useState(null); // "sample" | "all" | "custom" | null
  const [execProgress, setExecProgress] = useState(null); // { phase, current, total, passedCount, message }
  const [verdictModal, setVerdictModal] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);
  const [confettiActive, setConfettiActive] = useState(false);
  const isEvaluatingRef = useRef(false);

  const onExecStateRef = useRef(onExecutionStateChange);
  useEffect(() => {
    onExecStateRef.current = onExecutionStateChange;
  }, [onExecutionStateChange]);

  useEffect(() => {
    const isEvaluating = runningMode !== null;
    onExecStateRef.current?.(isEvaluating);
  }, [runningMode]);

  useEffect(() => () => onExecStateRef.current?.(false), []);

  useEffect(() => {
    setErrorHelp({ loading: false, text: "", error: "" });
    setCodeReviewTip({ loading: false, text: "" });
    singaariAttemptsRef.current = 0;
  }, [question.id]);

  // Pre-compute missing hidden testcase expected outputs shortly after JVM is ready
  // (debounced slightly so it never contends with an immediate student Run Sample click).
  useEffect(() => {
    if (!isReady || !payload.reference_solution?.trim()) return undefined;
    const timer = window.setTimeout(() => {
      precomputeReferenceOutputs({
        referenceSolution: payload.reference_solution,
        methodSignature: methodDef,
        testCases: allTestCases,
        timeoutMs: 45000,
      }).catch(() => {});
    }, 650);
    return () => window.clearTimeout(timer);
  }, [question.id, isReady, payload.reference_solution, methodDef, allTestCases]);

  const handleConfettiDone = useCallback(() => setConfettiActive(false), []);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = (e) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const startSplitDrag = (e) => {
    e.preventDefault();
    setIsDraggingSplit(true);
    const onMove = (moveEvt) => {
      if (!splitContainerRef.current) return;
      const rect = splitContainerRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const rawPct = ((moveEvt.clientX - rect.left) / rect.width) * 100;
      setSplitPct(Math.min(68, Math.max(24, rawPct)));
    };
    const onUp = () => {
      setIsDraggingSplit(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startVerticalDrag = (e) => {
    e.preventDefault();
    setIsDraggingVertical(true);
    const onMove = (moveEvt) => {
      if (!rightPaneRef.current) return;
      const rect = rightPaneRef.current.getBoundingClientRect();
      if (rect.height <= 0) return;
      const rawPct = ((moveEvt.clientY - rect.top) / rect.height) * 100;
      setEditorPct(Math.min(78, Math.max(28, rawPct)));
    };
    const onUp = () => {
      setIsDraggingVertical(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const methodParams = useMemo(
    () => (Array.isArray(methodDef.params) ? methodDef.params : []),
    [methodDef.params]
  );
  const methodParamsRef = useRef(methodParams);
  const sampleTestCasesRef = useRef(sampleTestCases);
  useEffect(() => {
    methodParamsRef.current = methodParams;
  }, [methodParams]);
  useEffect(() => {
    sampleTestCasesRef.current = sampleTestCases;
  }, [sampleTestCases]);

  // Reset UI state cleanly ONLY when switching to a different coding question
  // (never on parent re-renders/polling or while typing code).
  useEffect(() => {
    setHintOpen(false);
    setSelectedCaseIdx(0);
    setLocalRunState(null);
    setLastFailedState(null);
    setCustomResult(null);
    setExecProgress(null);
    setVerdictModal(null);
    setConfettiActive(false);
    const seedInput = sampleTestCasesRef.current[0]?.input || {};
    const initialDraft = {};
    methodParamsRef.current.forEach((p) => {
      initialDraft[p.name] = formatTypedValueForInput(seedInput[p.name], p.type);
    });
    setCustomDraft(initialDraft);
    if (monacoRef.current && editorRef.current?.getModel()) {
      monacoRef.current.editor.setModelMarkers(editorRef.current.getModel(), "javac", []);
    }
  }, [question.id]);

  // Apply javac diagnostics markers inside Monaco editor
  const applyDiagnosticsMarkers = (compileResult) => {
    const monaco = monacoRef.current;
    const model = editorRef.current?.getModel();
    if (!monaco || !model) return;
    const diags = compileResult?.diagnostics || [];
    const markers = diags
      .filter((d) => Number(d.line) > 0)
      .map((d) => ({
        startLineNumber: Number(d.line),
        startColumn: Number(d.column || 1),
        endLineNumber: Number(d.line),
        endColumn: 120,
        message: d.message || "Compilation error",
        severity:
          d.severity === "warning"
            ? monaco.MarkerSeverity.Warning
            : monaco.MarkerSeverity.Error,
      }));
    monaco.editor.setModelMarkers(model, "javac", markers);
  };

  const handleCodeEdit = (nextVal) => {
    const updatedCode = nextVal ?? "";
    setEditorTyping(true);
    const sigSummary = methodDef?.methodName
      ? `public ${methodDef.returnType || "void"} ${methodDef.methodName}(${(methodDef.params || [])
          .map((p) => `${p.type || ""} ${p.name || ""}`.trim())
          .join(", ")})`
      : "";
    setEditorSnapshot({
      code: updatedCode,
      language: "java",
      lastError: localRunState?.errorMessage || localRunState?.compileResult?.diagnostics?.[0]?.message || "",
      problemTitle: payload.title || question.prompt || "Java Problem",
      problemStatement: payload.description || question.prompt || "",
      problemTopic: question.topic || payload.topic || "",
      problemType: "java",
      schemaSummary: sigSummary,
    });
    const sameAsEvaluated = answer?.evaluated_code === updatedCode;
    onAnswerChange({
      code: updatedCode,
      passed_count: sameAsEvaluated ? answer?.passed_count || 0 : 0,
      total_count: allTestCases.length,
      overall_status: sameAsEvaluated ? answer?.overall_status || "EDITED" : "NOT_EVALUATED",
      test_results: sameAsEvaluated ? answer?.test_results || [] : [],
      evaluated_code: sameAsEvaluated ? answer?.evaluated_code : null,
    });
  };

  useEffect(() => {
    const sigSummary = methodDef?.methodName
      ? `public ${methodDef.returnType || "void"} ${methodDef.methodName}(${(methodDef.params || [])
          .map((p) => `${p.type || ""} ${p.name || ""}`.trim())
          .join(", ")})`
      : "";
    setEditorSnapshot({
      code,
      language: "java",
      lastError: localRunState?.errorMessage || localRunState?.compileResult?.diagnostics?.[0]?.message || "",
      problemTitle: payload.title || question.prompt || "Java Problem",
      problemStatement: payload.description || question.prompt || "",
      problemTopic: question.topic || payload.topic || "",
      problemType: "java",
      schemaSummary: sigSummary,
    });
    return () => setEditorSnapshot(null);
  }, [
    code,
    localRunState,
    methodDef,
    payload.title,
    payload.description,
    payload.topic,
    question.prompt,
    question.topic,
    setEditorSnapshot,
  ]);

  // Seed lastFailedState from a previously saved failed submission on mount/load
  // so typing after returning to a failed problem never hides the wrong testcase
  // (while handleCodeEdit still clears answer.test_results for grading integrity).
  useEffect(() => {
    if (localRunState || lastFailedState) return;
    if (!Array.isArray(answer?.test_results) || answer.test_results.length === 0) return;
    const savedFail = answer.test_results.find(
      (tc) => tc.passed === false && (Boolean(showAnswerEnabled) || tc.is_sample !== false)
    );
    if (!savedFail) return;
    setLastFailedState({
      mode: "all",
      evaluatedCode: answer.evaluated_code || code,
      status: answer.overall_status || "Wrong Answer",
      passedCount: answer.passed_count || 0,
      totalCount: allTestCases.length || answer.test_results.length,
      failingCase: savedFail,
      testResults: answer.test_results,
    });
  }, [
    question.id,
    localRunState,
    lastFailedState,
    answer?.test_results,
    answer?.evaluated_code,
    answer?.overall_status,
    answer?.passed_count,
    showAnswerEnabled,
    code,
    allTestCases.length,
  ]);

  const handleReset = () => {
    setLocalRunState(null);
    setLastFailedState(null);
    applyDiagnosticsMarkers({ diagnostics: [] });
    onAnswerChange({
      code: starterCode,
      passed_count: 0,
      total_count: allTestCases.length,
      overall_status: "NOT_EVALUATED",
      test_results: [],
      evaluated_code: null,
    });
  };

  const executeTests = async (mode) => {
    if (!isReady || isBusy || isEvaluatingRef.current || runningMode !== null) return;
    const targetCases = mode === "sample" ? sampleTestCases : allTestCases;
    if (targetCases.length === 0) return;

    isEvaluatingRef.current = true;
    setRunningMode(mode);
    setExecProgress({
      phase: "compiling",
      current: 0,
      total: targetCases.length,
      passedCount: 0,
      message: mode === "all" ? `Compiling & preparing ${targetCases.length} testcases...` : "Compiling & running sample cases...",
    });
    setConsoleTab("cases");
    if (window.innerWidth < 1024) {
      setMobilePane("results");
    }

    try {
      const result = await runLeetCodeAgainstReference({
        code,
        referenceSolution: payload.reference_solution || "",
        methodSignature: methodDef,
        testCases: targetCases,
        timeoutMs: 12000,
        onProgress: (prog) => setExecProgress(prog),
      });

      applyDiagnosticsMarkers(result.compileResult);
      const displayStatus =
        result.passedCount === result.totalCount && result.totalCount > 0
          ? "Accepted"
          : result.overallStatus;

      setLocalRunState({
        mode,
        ...result,
        overallStatus: displayStatus,
        evaluatedCode: code,
      });
      setSelectedCaseIdx(0);

      const isCompileFailure = result.compileResult && !result.compileResult.success;
      const runResults = result.testResults || [];
      if (mode === "all") {
        const nextFail = isCompileFailure
          ? null
          : runResults.find(
              (tc) => tc.passed === false && (Boolean(showAnswerEnabled) || tc.is_sample !== false)
            ) || null;
        setLastFailedState(
          nextFail
            ? {
                mode: "all",
                evaluatedCode: code,
                status: displayStatus,
                passedCount: result.passedCount,
                totalCount: result.totalCount,
                failingCase: nextFail,
                testResults: runResults,
              }
            : null
        );
      } else {
        const nextSampleFail = isCompileFailure
          ? null
          : runResults.find((tc) => tc.passed === false && tc.is_sample !== false) || null;
        if (nextSampleFail) {
          setLastFailedState({
            mode: "sample",
            evaluatedCode: code,
            status: displayStatus,
            passedCount: result.passedCount,
            totalCount: result.totalCount,
            failingCase: nextSampleFail,
            testResults: runResults,
          });
        } else {
          // Only clear a previous sample failure; keep a hidden Submit failure until re-submitted
          setLastFailedState((prev) => (prev?.mode === "sample" ? null : prev));
        }
      }

      if (result.compileResult && !result.compileResult.success) {
        setConsoleTab("output");
        singaariAttemptsRef.current += 1;
        emitEvent("java_run_error", { attemptsCount: singaariAttemptsRef.current });
      } else if (mode === "sample" && result.totalCount > 0 && result.passedCount < result.totalCount) {
        singaariAttemptsRef.current += 1;
        emitEvent("tests_failed", { attemptsCount: singaariAttemptsRef.current });
      }

      if (mode === "all") {
        const mappedResults = (result.testResults || []).map((r) => ({
          index: r.index,
          label: r.label,
          is_sample: r.is_sample,
          passed: r.passed,
          status: r.status,
          inputDisplay: r.inputDisplay,
          expectedDisplay: r.expectedDisplay,
          actualDisplay: r.actualDisplay,
        }));

        onAnswerChange({
          code,
          passed_count: result.passedCount,
          total_count: result.totalCount,
          overall_status: displayStatus,
          evaluated_code: code,
          test_results: mappedResults,
        });

        const total = result.totalCount || targetCases.length;
        const passed = result.passedCount || 0;
        const failed = Math.max(0, total - passed);
        const allPassed = total > 0 && passed === total;
        const marksEarned = total > 0 ? Math.round((passed / total) * Number(question.marks || 0) * 100) / 100 : 0;

        onSubmissionComplete?.({
          code,
          passed,
          total,
          isAccepted: allPassed,
          overallStatus: displayStatus,
        });

        setVerdictModal({
          isAccepted: allPassed,
          status: displayStatus,
          passed,
          failed,
          total,
          durationMs: result.totalDurationMs || 0,
          marksEarned,
          maxMarks: Number(question.marks || 0),
          failingHidden: mappedResults.filter((r) => r.is_sample === false && r.passed === false),
          firstFailingCase: mappedResults.find((r) => r.passed === false) || null,
        });
        if (allPassed) {
          setConfettiActive(true);
          singaariAttemptsRef.current += 1;
          emitEvent("java_solved", { attemptsCount: singaariAttemptsRef.current });
          setCodeReviewTip({ loading: true, text: "" });
          singaariApi
            .codeReview({
              code,
              language: "java",
              reply_language: singaariReplyLang,
              problem_title: payload.title || question.prompt?.slice(0, 80) || "Java problem",
            })
            .then((res) =>
              setCodeReviewTip({ loading: false, text: sanitizeSingaariText(res?.tip || "") })
            )
            .catch(() => setCodeReviewTip({ loading: false, text: "" }));
        } else {
          if (result.compileResult?.success !== false) {
            singaariAttemptsRef.current += 1;
            emitEvent("tests_failed", { attemptsCount: singaariAttemptsRef.current });
          }
        }
      }
    } catch (err) {
      setLocalRunState({
        mode,
        overallStatus: "Execution Error",
        errorMessage: err?.message || "Unexpected Java execution error",
        testResults: [],
        passedCount: 0,
        totalCount: targetCases.length,
        evaluatedCode: code,
      });
      setLastFailedState((prev) =>
        mode === "all" ? null : prev?.mode === "sample" ? null : prev
      );
      setConsoleTab("output");
      if (mode === "all") {
        setVerdictModal({
          isAccepted: false,
          status: "Execution Error",
          passed: 0,
          failed: targetCases.length,
          total: targetCases.length,
          durationMs: 0,
          marksEarned: 0,
          maxMarks: Number(question.marks || 0),
          failingHidden: [],
        });
      }
    } finally {
      isEvaluatingRef.current = false;
      setRunningMode(null);
      setExecProgress(null);
    }
  };

  latestExecuteTestsRef.current = executeTests;

  useEffect(() => {
    const handleCodingShortcut = (event) => {
      if (event.repeat) return;
      if (verdictModal || previewImage) return;
      const ctrlOrMeta = event.ctrlKey || event.metaKey;
      if (!ctrlOrMeta || event.shiftKey || event.altKey) return;

      if (event.key === "'" || event.code === "Quote") {
        event.preventDefault();
        event.stopPropagation();
        latestExecuteTestsRef.current?.("sample");
      } else if (
        event.key === "Enter" ||
        event.code === "Enter" ||
        event.code === "NumpadEnter"
      ) {
        event.preventDefault();
        event.stopPropagation();
        latestExecuteTestsRef.current?.("all");
      }
    };

    window.addEventListener("keydown", handleCodingShortcut, true);
    return () => window.removeEventListener("keydown", handleCodingShortcut, true);
  }, [verdictModal, previewImage]);

  const executeCustomInput = async () => {
    if (!isReady || isBusy || isEvaluatingRef.current || runningMode !== null) return;
    isEvaluatingRef.current = true;
    setRunningMode("custom");
    setExecProgress({
      phase: "compiling",
      current: 0,
      total: 1,
      passedCount: 0,
      message: "Compiling & evaluating custom input...",
    });
    setConsoleTab("custom");
    if (window.innerWidth < 1024) {
      setMobilePane("results");
    }

    try {
      const typedInput = {};
      methodParams.forEach((p) => {
        typedInput[p.name] = parseTypedValueFromInput(customDraft[p.name] ?? "", p.type);
      });
      const result = await runLeetCodeAgainstReference({
        code,
        referenceSolution: payload.reference_solution || "",
        methodSignature: methodDef,
        testCases: [
          {
            label: "Custom Input",
            input: typedInput,
            expected: null,
            is_sample: true,
          },
        ],
        timeoutMs: 12000,
        onProgress: (prog) => setExecProgress(prog),
      });
      applyDiagnosticsMarkers(result.compileResult);
      setCustomResult({
        input: typedInput,
        compileResult: result.compileResult,
        caseResult: result.testResults?.[0] || null,
        errorMessage: result.errorMessage,
        overallStatus: result.overallStatus,
        durationMs: result.totalDurationMs,
      });
    } catch (err) {
      setCustomResult({
        errorMessage: err?.message || "Failed to execute custom input",
        overallStatus: "Execution Error",
      });
    } finally {
      isEvaluatingRef.current = false;
      setRunningMode(null);
      setExecProgress(null);
    }
  };

  const sampleResults = useMemo(() => {
    const raw =
      localRunState?.testResults ||
      (Array.isArray(answer?.test_results) && answer.test_results.length > 0
        ? answer.test_results
        : lastFailedState?.testResults || []);
    return raw.filter((r) => r.is_sample !== false);
  }, [localRunState, answer, lastFailedState]);

  const evaluatedMatchesCode =
    Boolean(answer?.evaluated_code) && answer.evaluated_code === code && allTestCases.length > 0;

  const passedCount =
    localRunState?.mode === "all"
      ? localRunState.passedCount
      : evaluatedMatchesCode
      ? answer?.passed_count || 0
      : localRunState?.passedCount ?? 0;
  const totalCount =
    localRunState?.mode === "all"
      ? localRunState.totalCount
      : evaluatedMatchesCode
      ? allTestCases.length
      : localRunState?.totalCount ?? sampleTestCases.length;

  const displayedSampleList = sampleResults.length > 0 ? sampleResults : sampleTestCases;
  const displayedCase = displayedSampleList[selectedCaseIdx] || displayedSampleList[0];

  const submissionSummary =
    localRunState?.mode === "all"
      ? {
          status: localRunState.overallStatus,
          passed: localRunState.passedCount,
          failed: Math.max(0, localRunState.totalCount - localRunState.passedCount),
          total: localRunState.totalCount,
          durationMs: localRunState.totalDurationMs,
        }
      : evaluatedMatchesCode
      ? {
          status: answer.overall_status || (answer.passed_count === allTestCases.length ? "Accepted" : "Wrong Answer"),
          passed: answer.passed_count || 0,
          failed: Math.max(0, allTestCases.length - (answer.passed_count || 0)),
          total: allTestCases.length,
          durationMs: null,
        }
      : null;

  const showAnswerFailingCases = useMemo(() => {
    if (!showAnswerEnabled) return [];
    const rawList =
      localRunState?.mode === "all"
        ? localRunState.testResults || []
        : evaluatedMatchesCode && Array.isArray(answer?.test_results)
        ? answer.test_results
        : [];
    return rawList.filter((tc) => tc.passed === false);
  }, [showAnswerEnabled, localRunState, evaluatedMatchesCode, answer]);

  const firstFailingCase = useMemo(() => {
    if (showAnswerFailingCases.length > 0) return showAnswerFailingCases[0];
    if (localRunState) {
      if (localRunState.mode === "all") {
        return (
          (localRunState.testResults || []).find(
            (tc) => tc.passed === false && (Boolean(showAnswerEnabled) || tc.is_sample !== false)
          ) || null
        );
      }
      const sampleFail = (localRunState.testResults || []).find(
        (tc) => tc.passed === false && tc.is_sample !== false
      );
      if (sampleFail) return sampleFail;
      return lastFailedState?.mode === "all" ? lastFailedState.failingCase : null;
    }
    return lastFailedState?.failingCase || null;
  }, [showAnswerFailingCases, localRunState, showAnswerEnabled, lastFailedState]);

  const failedRunMeta = useMemo(() => {
    if (!firstFailingCase) return null;
    if (lastFailedState?.failingCase === firstFailingCase) return lastFailedState;
    if (localRunState) {
      return {
        mode: localRunState.mode,
        evaluatedCode: localRunState.evaluatedCode,
        status: localRunState.overallStatus,
        passedCount: localRunState.passedCount,
        totalCount: localRunState.totalCount,
      };
    }
    return lastFailedState;
  }, [firstFailingCase, lastFailedState, localRunState]);

  const failedRunIsEdited = Boolean(
    failedRunMeta?.evaluatedCode && failedRunMeta.evaluatedCode !== code
  );

  const changeFontSize = useCallback((nextVal) => {
    const clamped = Math.min(22, Math.max(11, nextVal));
    setFontSizePx(clamped);
    try {
      window.localStorage.setItem("sai_coding_font_size", String(clamped));
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  const bodyTextStyle = useMemo(
    () => ({ fontSize: `${fontSizePx}px`, lineHeight: `${Math.round(fontSizePx * 1.55)}px` }),
    [fontSizePx]
  );
  const codeTextStyle = useMemo(
    () => ({
      fontSize: `${Math.max(11, fontSizePx - 1)}px`,
      lineHeight: `${Math.round(Math.max(11, fontSizePx - 1) * 1.5)}px`,
    }),
    [fontSizePx]
  );

  const progressPct =
    execProgress && execProgress.total > 0
      ? Math.min(100, Math.round((execProgress.current / execProgress.total) * 100))
      : 15;

  return (
    <div className="space-y-2.5 sm:space-y-3">
      {/* Motivational JVM Loading Screen (auto-dismisses when ready; minimizable anytime) */}
      <JvmMotivationLoader runtime={runtime} onRetry={retryInit} />

      {/* Sleek Glassmorphic Workspace Bar + Universal Font Control */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200/80 bg-white/95 px-2.5 py-1.5 shadow-2xs backdrop-blur-sm sm:gap-3 sm:rounded-2xl sm:px-4 sm:py-2.5">
        <div
          className={`${
            practiceMode ? "hidden lg:flex" : "flex"
          } min-w-0 flex-wrap items-center gap-2.5`}
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm shadow-sky-500/20 sm:h-9 sm:w-9">
            <Code2 className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="max-w-full truncate text-xs font-bold tracking-tight text-slate-900 sm:text-sm">
                {payload.title || question.prompt}
              </span>
              <Badge variant={difficultyVariant(payload.difficulty)}>
                {payload.difficulty || "Medium"}
              </Badge>
              {payload.topic && <Badge variant="info">{payload.topic}</Badge>}
            </div>
            <p className="text-[11px] font-medium text-slate-500">
              {practiceMode
                ? `Java 17 Sandbox${runtime.readyWorkers > 1 ? ` (${runtime.readyWorkers}x Parallel)` : ""} • Pass all testcases to mark this problem Solved`
                : `Java 17 Sandbox${runtime.readyWorkers > 1 ? ` (${runtime.readyWorkers}x Parallel)` : ""} • Marks: ${question.marks} (scaled by passed testcases)`}
            </p>
          </div>
        </div>

        <div
          className={`flex flex-wrap items-center justify-between gap-2 ${
            practiceMode ? "w-full lg:w-auto lg:justify-end" : "w-full sm:w-auto"
          }`}
        >
          {/* Global Coding Environment Font Size Control */}
          <div
            className="inline-flex items-center gap-1 rounded-xl border border-sky-200/80 bg-sky-50/70 px-1.5 py-1"
            title="Adjust font size across problem statement, code editor, testcases, and console"
          >
            <Type className="ml-1 h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
            <button
              type="button"
              onClick={() => changeFontSize(fontSizePx - 1)}
              disabled={fontSizePx <= 11}
              aria-label="Decrease coding environment font size"
              className="flex h-6 w-6 items-center justify-center rounded-lg bg-white text-slate-700 shadow-2xs transition-colors hover:bg-sky-100 hover:text-sky-900 disabled:opacity-40"
            >
              <Minus className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => changeFontSize(14)}
              title="Reset font size to 14px"
              aria-label={`Current font size ${fontSizePx}px, click to reset`}
              className="min-w-[40px] rounded-md px-1.5 py-0.5 text-center font-mono text-[11px] font-bold text-sky-900 hover:bg-white/80"
            >
              {fontSizePx}px
            </button>
            <button
              type="button"
              onClick={() => changeFontSize(fontSizePx + 1)}
              disabled={fontSizePx >= 22}
              aria-label="Increase coding environment font size"
              className="flex h-6 w-6 items-center justify-center rounded-lg bg-white text-slate-700 shadow-2xs transition-colors hover:bg-sky-100 hover:text-sky-900 disabled:opacity-40"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

          {evaluatedMatchesCode ? (
            <Badge variant={answer.passed_count === allTestCases.length ? "success" : "warning"}>
              {answer.passed_count}/{allTestCases.length} Passed
            </Badge>
          ) : firstFailingCase && failedRunMeta ? (
            <Badge variant="warning">
              {failedRunMeta.passedCount ?? 0}/{failedRunMeta.totalCount ?? allTestCases.length} Passed
              {failedRunIsEdited ? " (Edited)" : ""}
            </Badge>
          ) : (
            <Badge variant="neutral">
              <span className="sm:hidden">{sampleTestCases.length} Sample • {allTestCases.length} Cases</span>
              <span className="hidden sm:inline">
                {code.trim() !== starterCode.trim()
                  ? "Click Submit Code to evaluate"
                  : `${sampleTestCases.length} Sample • ${allTestCases.length} Total`}
              </span>
            </Badge>
          )}
        </div>
      </div>

      {/* Persistent Last Failed Testcase Banner (stays visible while typing until user runs again) */}
      {firstFailingCase && (
        <div
          role="status"
          aria-live="polite"
          className="space-y-1.5 rounded-xl border border-rose-200 bg-rose-50/90 px-3.5 py-2.5 text-xs text-rose-950 shadow-2xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span className="font-bold text-rose-900">
                Last Failed Testcase: {firstFailingCase.label || `Test Case #${firstFailingCase.index}`}
              </span>
              <Badge variant="danger">{firstFailingCase.status || "Wrong Answer"}</Badge>
              {failedRunIsEdited && (
                <Badge variant="warning">Last run (code edited)</Badge>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="hidden text-[11px] font-medium text-rose-800 sm:inline">
                Fix your code &amp; run again to verify
              </span>
              <button
                type="button"
                onClick={() => {
                  setConsoleTab("cases");
                  if (!isDesktop) setMobilePane("results");
                }}
                className="rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-800 transition-colors hover:bg-rose-100"
              >
                Inspect
              </button>
            </div>
          </div>
          <div className="flex flex-col gap-1 rounded-lg border border-rose-200/80 bg-white/90 px-2.5 py-2 font-mono text-[11px] sm:flex-row sm:flex-wrap sm:gap-x-4 sm:gap-y-1">
            {firstFailingCase.inputDisplay && (
              <div className="min-w-0 break-words">
                <span className="font-sans font-semibold text-slate-500">Input: </span>
                <span className="text-slate-800">{firstFailingCase.inputDisplay}</span>
              </div>
            )}
            {firstFailingCase.expectedDisplay !== undefined && methodDef.returnType !== "void" && (
              <div className="min-w-0 break-words">
                <span className="font-sans font-semibold text-slate-500">Expected: </span>
                <span className="font-semibold text-emerald-700">{firstFailingCase.expectedDisplay}</span>
              </div>
            )}
            {firstFailingCase.actualDisplay !== undefined && (
              <div className="min-w-0 break-words">
                <span className="font-sans font-semibold text-slate-500">Your Output: </span>
                <span className="font-semibold text-rose-700">{firstFailingCase.actualDisplay}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mobile / Tablet Segmented View Switcher */}
      <div className="sticky top-0 z-20 grid grid-cols-3 gap-1 rounded-2xl border border-sky-200/80 bg-gradient-to-r from-sky-50/95 via-blue-50/90 to-sky-50/95 p-1 shadow-xs backdrop-blur-md lg:hidden">
        {[
          { id: "problem", label: "Problem", Icon: FileCode2 },
          { id: "editor", label: "Editor", Icon: Code2 },
          {
            id: "results",
            label: submissionSummary
              ? `Result ${submissionSummary.passed}/${submissionSummary.total}`
              : `Cases (${sampleTestCases.length})`,
            Icon: Terminal,
          },
        ].map((tab) => {
          const TabIcon = tab.Icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobilePane(tab.id)}
              className={`inline-flex items-center justify-center gap-1.5 truncate rounded-xl px-2 py-2 text-[11px] font-bold transition-all sm:text-xs ${
                mobilePane === tab.id
                  ? "bg-white text-sky-700 shadow-sm ring-1 ring-sky-200/80"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <TabIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Resizable Split Workspace (Spacious, Full-Height Modern IDE) */}
      <div
        ref={splitContainerRef}
        className={`flex flex-col gap-3 ${
          practiceMode
            ? "lg:h-[calc(100vh-156px)] lg:min-h-[580px]"
            : "lg:h-[calc(100vh-205px)] lg:min-h-[580px]"
        } lg:flex-row lg:items-stretch lg:gap-0 ${
          isDraggingSplit ? "select-none cursor-col-resize" : isDraggingVertical ? "select-none cursor-row-resize" : ""
        }`}
      >
        {/* LEFT PANE: Problem Statement */}
        <div
          style={isDesktop ? { width: `calc(${splitPct}% - 6px)` } : undefined}
          className={`min-w-0 shrink-0 ${
            mobilePane === "problem" ? "block" : "hidden lg:block"
          }`}
        >
          <div className="flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-sky-200/80 bg-white/95 shadow-sm shadow-sky-900/[0.03]">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-sky-100 bg-gradient-to-r from-sky-50/70 via-white to-white px-4 py-3 sm:px-5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-800">
                <FileCode2 className="h-3.5 w-3.5 text-sky-600" />
                Problem Description
              </span>
              <span className="max-w-full truncate rounded-lg border border-sky-200/80 bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-sky-800">
                {methodDef.className || "Solution"}.{methodDef.methodName || "solve"}()
              </span>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-3.5 sm:space-y-5 sm:p-5">
              <div
                style={bodyTextStyle}
                className="space-y-2.5 whitespace-pre-wrap text-slate-700"
              >
                {renderFormattedText(payload.description || question.prompt)}
              </div>

              {/* Example Testcases */}
              {(payload.example_testcases || []).length > 0 && (
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Examples
                  </h4>
                  {(payload.example_testcases || []).map((ex, idx) => (
                    <div
                      key={idx}
                      style={codeTextStyle}
                      className="space-y-2 rounded-xl border border-sky-100 border-l-4 border-l-sky-500 bg-gradient-to-br from-sky-50/50 to-white p-3.5"
                    >
                      <div className="text-xs font-bold uppercase tracking-wider text-sky-800">
                        Example {idx + 1}
                      </div>
                      <div className="break-words font-mono text-slate-800">
                        <span className="font-sans font-bold text-slate-500">Input: </span>
                        {ex.input}
                      </div>
                      <div className="break-words font-mono text-emerald-700">
                        <span className="font-sans font-bold text-slate-500">Output: </span>
                        {ex.output}
                      </div>
                      {ex.explanation && (
                        <div style={bodyTextStyle} className="pt-0.5 text-slate-600">
                          <span className="font-semibold text-slate-500">Explanation: </span>
                          {ex.explanation}
                        </div>
                      )}
                      {ex.image && (
                        <div className="mt-2 w-full min-w-0 overflow-hidden rounded-lg border border-sky-200/80 bg-white p-2">
                          <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-400">
                            <span>Example Diagram</span>
                            <button
                              type="button"
                              onClick={() => setPreviewImage({ src: ex.image, title: `Example ${idx + 1}` })}
                              className="inline-flex items-center gap-1 text-sky-700 hover:underline"
                            >
                              <Maximize2 className="h-3 w-3" />
                              Expand
                            </button>
                          </div>
                          <img
                            src={ex.image}
                            alt={`Example ${idx + 1} visual`}
                            onClick={() => setPreviewImage({ src: ex.image, title: `Example ${idx + 1}` })}
                            className="block h-auto w-full max-w-full cursor-zoom-in rounded object-contain transition-all duration-150"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Constraints */}
              {(payload.constraints || []).length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Constraints
                  </h4>
                  <ul
                    style={codeTextStyle}
                    className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 font-mono text-slate-700"
                  >
                    {(payload.constraints || []).map((c, idx) => (
                      <li key={idx} className="flex items-start gap-2 break-words">
                        <span className="text-sky-500">•</span>
                        <span>{c}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Built-in DSA Node Definition Reference */}
              {(() => {
                const sigText = [methodDef.returnType, ...methodParams.map((p) => p.type)].join(" ");
                const usedDsa = ["ListNode", "TreeNode", "Node"].filter((cls) =>
                  new RegExp(`\\b${cls}\\b`).test(sigText)
                );
                if (usedDsa.length === 0) return null;
                return (
                  <div
                    style={codeTextStyle}
                    className="space-y-1.5 rounded-xl border border-sky-200/80 bg-sky-50/60 p-3.5"
                  >
                    <div className="text-[11px] font-bold uppercase tracking-wider text-sky-800">
                      Provided Data Structure Class{usedDsa.length > 1 ? "es" : ""}
                    </div>
                    {usedDsa.includes("ListNode") && (
                      <div className="break-words font-mono text-slate-700">
                        class ListNode {"{ public int val; public ListNode next; }"}
                      </div>
                    )}
                    {usedDsa.includes("TreeNode") && (
                      <div className="break-words font-mono text-slate-700">
                        class TreeNode {"{ public int val; public TreeNode left; public TreeNode right; }"}
                      </div>
                    )}
                    {usedDsa.includes("Node") && (
                      <div className="break-words font-mono text-slate-700">
                        class Node {"{ public int val; public List<Node> neighbors; }"}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Optional Hint */}
              {payload.hint && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70">
                  <button
                    type="button"
                    onClick={() => setHintOpen((o) => !o)}
                    className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-bold text-amber-900"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Lightbulb className="h-3.5 w-3.5 text-amber-600" />
                      Algorithmic Hint
                    </span>
                    {hintOpen ? (
                      <ChevronUp className="h-4 w-4 text-amber-600" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-amber-600" />
                    )}
                  </button>
                  {hintOpen && (
                    <div
                      style={bodyTextStyle}
                      className="border-t border-amber-200/70 px-4 py-3 text-amber-950"
                    >
                      {payload.hint}
                    </div>
                  )}
                </div>
              )}

              {/* Singaari Progressive Hint Ladder (practice mode) */}
              {practiceMode && <HintLadderPanel bankItemId={question.id} />}
            </div>

            <div className="flex shrink-0 items-center justify-between rounded-b-2xl border-t border-sky-100 bg-sky-50/50 px-4 py-2 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5 font-semibold text-sky-800">
                <Cpu className="h-3.5 w-3.5 text-sky-600" />
                CheerpJ 5.0 WebAssembly JVM
              </span>
              <span className="font-semibold">
                {runtime.status === "ready"
                  ? "JVM Ready"
                  : runtime.status === "error"
                  ? "Engine Offline"
                  : `Booting ${runtime.progress || 0}%`}
              </span>
            </div>
          </div>
        </div>

        {/* Interactive Horizontal Resizer Handle */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize problem description and code editor panels"
          title="Drag to resize panels (double-click to reset)"
          onPointerDown={startSplitDrag}
          onDoubleClick={() => setSplitPct(42)}
          className="group hidden w-3 shrink-0 cursor-col-resize items-center justify-center lg:flex"
        >
          <div
            className={`flex h-16 w-2 items-center justify-center rounded-full transition-all ${
              isDraggingSplit
                ? "h-24 bg-sky-500 text-white shadow-sm"
                : "bg-sky-100 text-sky-500 group-hover:h-24 group-hover:bg-sky-300 group-hover:text-sky-900"
            }`}
          >
            <GripVertical className="h-4 w-3.5" />
          </div>
        </div>

        {/* RIGHT PANE: Vertically Resizable Code Editor + Sample/Console Area */}
        <div
          ref={rightPaneRef}
          style={isDesktop ? { width: `calc(${100 - splitPct}% - 6px)` } : undefined}
          className={`relative min-h-[300px] min-w-0 flex-1 flex-col gap-2.5 lg:h-full lg:min-h-0 lg:gap-0 ${
            mobilePane === "editor" || mobilePane === "results" ? "flex" : "hidden lg:flex"
          }`}
        >
          {/* LeetCode-style Live Execution Progress Overlay */}
          {runningMode !== null && (
            <div
              role="status"
              aria-live="polite"
              className="absolute inset-0 z-20 flex items-center justify-center rounded-2xl border border-sky-200 bg-white/85 p-6 backdrop-blur-md"
            >
              <div className="w-full max-w-md space-y-4 rounded-2xl border border-sky-200 bg-gradient-to-br from-white via-sky-50/70 to-blue-50/80 p-6 text-center shadow-xl">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md">
                  <Loader2 className="h-6 w-6 animate-spin" />
                </div>

                <div className="space-y-1">
                  <h3 className="text-base font-bold text-slate-900">
                    {runningMode === "all"
                      ? "Evaluating Code Against All Testcases"
                      : runningMode === "custom"
                      ? "Evaluating Custom Input"
                      : "Running Sample Testcases"}
                  </h3>
                  <p className="text-xs font-medium text-slate-600">
                    {execProgress?.message || "Executing in browser Java 17 WebAssembly sandbox..."}
                  </p>
                </div>

                {execProgress && execProgress.total > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between font-mono text-xs font-bold">
                      <span className="text-sky-700">
                        Testcase {execProgress.current} / {execProgress.total}
                      </span>
                      <span className="text-slate-600">{progressPct}%</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-sky-100">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-500 to-blue-600 transition-all duration-200"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    {execProgress.phase === "running" && (
                      <p className="font-mono text-[11px] text-emerald-700 font-semibold">
                        Passed so far: {execProgress.passedCount || 0} / {Math.max(0, (execProgress.current || 1) - 1)}
                      </p>
                    )}
                  </div>
                )}

                <div className="pt-1">
                  <Button variant="danger" size="sm" onClick={stopExecution}>
                    <Square className="h-3.5 w-3.5" />
                    Stop Execution
                  </Button>
                </div>
              </div>
            </div>
          )}
          {/* Code Editor Panel */}
          <div
            style={isDesktop ? { height: `calc(${editorPct}% - 5px)` } : undefined}
            className={`flex-col overflow-hidden rounded-2xl border border-sky-200/80 bg-white shadow-sm lg:flex lg:shrink-0 lg:min-h-[160px] ${
              mobilePane === "editor" ? "flex" : "hidden lg:flex"
            }`}
          >
            {/* Editor Header Toolbar */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-sky-100 bg-gradient-to-r from-sky-50/90 via-white to-blue-50/80 px-2.5 py-2 sm:gap-2 sm:px-3.5">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-2 py-1 font-mono text-[11px] font-bold text-sky-800 shadow-2xs sm:px-2.5 sm:text-xs">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      runtime.status === "ready"
                        ? "bg-emerald-500"
                        : runtime.status === "error"
                        ? "bg-rose-500"
                        : "animate-pulse bg-sky-500"
                    }`}
                  />
                  {methodDef.className || "Solution"}.java
                </span>
                <span className="hidden rounded-md bg-sky-100/80 px-2 py-0.5 text-[11px] font-semibold text-sky-800 sm:inline">
                  Java 17
                </span>
                {runtime.status === "ready" && (
                  <span className="hidden items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 sm:inline-flex">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Ready
                  </span>
                )}
                {runtime.status === "loading" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-700 sm:text-[11px]">
                    JVM {runtime.progress || 0}%
                  </span>
                )}
                {runtime.status === "error" && (
                  <button
                    type="button"
                    onClick={retryInit}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleReset}
                  disabled={isBusy || runningMode !== null}
                  aria-label="Reset Java code to starter"
                  className="px-2 sm:px-3"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Reset</span>
                </Button>
                {isBusy ? (
                  <Button variant="danger" size="sm" onClick={stopExecution}>
                    <Square className="h-3.5 w-3.5" />
                    Stop
                  </Button>
                ) : (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!isReady || runningMode !== null}
                      loading={runningMode === "sample"}
                      onClick={() => executeTests("sample")}
                      title="Run Sample (Ctrl + ')"
                      className="px-2.5 sm:px-3"
                    >
                      <Play className="h-3.5 w-3.5 text-sky-600" />
                      <span>Run<span className="hidden sm:inline"> Sample</span></span>
                      <kbd className="hidden rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-700 xl:inline-flex">
                        Ctrl+'
                      </kbd>
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={!isReady || runningMode !== null}
                      loading={runningMode === "all"}
                      onClick={() => executeTests("all")}
                      title="Submit Code (Ctrl + Enter)"
                      className="px-2.5 sm:px-3"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Submit<span className="hidden sm:inline"> Code</span></span>
                      <kbd className="hidden rounded border border-white/30 bg-white/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white xl:inline-flex">
                        Ctrl+Enter
                      </kbd>
                    </Button>
                  </>
                )}
              </div>
            </div>

            {runtime.status === "loading" && (
              <div className="h-1 w-full bg-sky-100">
                <div
                  className="h-full bg-gradient-to-r from-sky-500 to-blue-600 transition-all duration-300"
                  style={{ width: `${runtime.progress || 15}%` }}
                />
              </div>
            )}

            <div
              data-coding-editor-area="true"
              className="h-[min(60dvh,420px)] min-h-[280px] w-full max-w-full min-w-0 overflow-hidden sm:h-[420px] lg:h-auto lg:flex-1 lg:min-h-0"
            >
              <Editor
                height="100%"
                defaultLanguage="java"
                language="java"
                theme="sai-light"
                value={code}
                beforeMount={defineLightMonacoTheme}
                onMount={(editor, monaco) => {
                  editorRef.current = editor;
                  monacoRef.current = monaco;
                }}
                onChange={handleCodeEdit}
                options={{
                  readOnly: false,
                  fontSize: fontSizePx,
                  lineHeight: Math.round(fontSizePx * 1.5),
                  wordWrap: isDesktop ? "off" : "on",
                  wrappingIndent: "same",
                  glyphMargin: false,
                  folding: isDesktop,
                  lineNumbersMinChars: isDesktop ? 4 : 2,
                  lineDecorationsWidth: isDesktop ? 10 : 4,
                  overviewRulerLanes: isDesktop ? 2 : 0,
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  tabSize: 4,
                  padding: { top: isDesktop ? 12 : 8, bottom: isDesktop ? 12 : 8 },
                  smoothScrolling: true,
                  roundedSelection: true,
                  fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
                }}
              />
            </div>
          </div>

          {/* Interactive Vertical Resizer Handle between Code Editor and Console */}
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize code editor and testcase console vertically"
            title="Drag vertically to resize code editor and sample console (double-click to reset)"
            onPointerDown={startVerticalDrag}
            onDoubleClick={() => setEditorPct(58)}
            className="group hidden h-2.5 shrink-0 cursor-row-resize items-center justify-center lg:flex"
          >
            <div
              className={`flex h-2 w-16 items-center justify-center rounded-full transition-all ${
                isDraggingVertical
                  ? "w-24 bg-sky-500 text-white shadow-sm"
                  : "bg-sky-100 text-sky-500 group-hover:w-24 group-hover:bg-sky-300 group-hover:text-sky-900"
              }`}
            >
              <GripHorizontal className="h-3.5 w-4" />
            </div>
          </div>

          {/* Testcase & Execution Console */}
          <div
            style={isDesktop ? { height: `calc(${100 - editorPct}% - 5px)` } : undefined}
            className={`flex-col overflow-hidden rounded-2xl border border-sky-200/80 bg-white shadow-sm lg:flex lg:min-h-[140px] ${
              mobilePane === "results" ? "flex" : "hidden lg:flex"
            }`}
          >
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-3 py-2 sm:px-3.5">
              <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
                <button
                  type="button"
                  onClick={() => setConsoleTab("cases")}
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors sm:px-2.5 sm:text-xs ${
                    consoleTab === "cases"
                      ? "bg-white text-sky-700 shadow-xs border border-sky-200"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Sample Cases ({sampleTestCases.length})
                </button>
                <button
                  type="button"
                  onClick={() => setConsoleTab("custom")}
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors sm:px-2.5 sm:text-xs ${
                    consoleTab === "custom"
                      ? "bg-white text-sky-700 shadow-xs border border-sky-200"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Custom Input
                </button>
                <button
                  type="button"
                  onClick={() => setConsoleTab("output")}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors sm:px-2.5 sm:text-xs ${
                    consoleTab === "output"
                      ? "bg-white text-sky-700 shadow-xs border border-sky-200"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Terminal className="h-3 w-3" />
                  Console & Diagnostics
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs">
                {localRunState && (
                  <>
                    <Badge
                      variant={
                        localRunState.passedCount === localRunState.totalCount
                          ? "success"
                          : localRunState.passedCount > 0
                          ? "warning"
                          : "danger"
                      }
                    >
                      {localRunState.overallStatus}: {localRunState.passedCount}/{localRunState.totalCount}
                    </Badge>
                    {localRunState.totalDurationMs != null && (
                      <span className="font-mono text-[11px] text-slate-400">
                        {localRunState.totalDurationMs}ms
                      </span>
                    )}
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setEditorPct((p) => (p <= 44 ? 58 : 40))}
                  aria-label={editorPct <= 44 ? "Compact console panel" : "Expand console panel"}
                  title={editorPct <= 44 ? "Compact console" : "Expand console"}
                  className="hidden rounded-lg border border-slate-200 bg-white p-1 text-slate-500 hover:bg-sky-50 hover:text-sky-700 lg:inline-flex"
                >
                  {editorPct <= 44 ? (
                    <Minimize2 className="h-3.5 w-3.5" />
                  ) : (
                    <Maximize2 className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4" style={bodyTextStyle}>
              {/* Overall Submission Verdict Card (only shown when Submit Code has been run, without listing individual Hidden 1..N tabs) */}
              {submissionSummary && (
                <div
                  style={codeTextStyle}
                  className={`space-y-2 rounded-xl border px-4 py-3 ${
                    submissionSummary.failed === 0
                      ? "border-emerald-200 bg-emerald-50/80 text-emerald-900"
                      : "border-rose-200 bg-rose-50/80 text-rose-900"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold">
                      {submissionSummary.failed === 0 ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <XCircle className="h-4 w-4 text-rose-600" />
                      )}
                      <span>{submissionSummary.status}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 font-mono font-semibold">
                      <span className="rounded-md bg-white/90 px-2 py-0.5 text-emerald-700 border border-emerald-200">
                        Passed: {submissionSummary.passed} / {submissionSummary.total}
                      </span>
                      <span className="rounded-md bg-white/90 px-2 py-0.5 text-rose-700 border border-rose-200">
                        Failed: {submissionSummary.failed}
                      </span>
                      {submissionSummary.durationMs != null && (
                        <span className="text-[11px] text-slate-500">{submissionSummary.durationMs}ms</span>
                      )}
                    </div>
                  </div>

                  {/* Code Review Buddy Tip on Accepted submission */}
                  {submissionSummary.failed === 0 && (codeReviewTip.loading || codeReviewTip.text) && (
                    <div className="rounded-lg border border-indigo-200 bg-indigo-50/80 px-3 py-2 font-sans text-xs text-indigo-950">
                      <div className="flex items-center gap-1.5 font-extrabold text-indigo-800">
                        <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                        Singaari Code Review Tip
                      </div>
                      <p className="mt-1 leading-relaxed">
                        {codeReviewTip.loading
                          ? "Singaari is looking over your solution for one small polish tip..."
                          : codeReviewTip.text}
                      </p>
                    </div>
                  )}

                  {/* Reveal the FIRST failed testcase (sample always, hidden when Show Answer is enabled) */}
                  {(showAnswerEnabled || firstFailingCase?.is_sample !== false) && firstFailingCase && (
                    <div style={codeTextStyle} className="space-y-1.5 rounded-lg border border-rose-200 bg-white/95 p-3 text-rose-900">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex flex-wrap items-center gap-1.5 font-bold">
                          <XCircle className="h-3.5 w-3.5 text-rose-600" />
                          First Failed Testcase: {firstFailingCase.label || `Test Case #${firstFailingCase.index}`}
                          {failedRunIsEdited && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-amber-800">
                              Last run (code edited)
                            </span>
                          )}
                        </span>
                        <Badge variant="danger">{firstFailingCase.status || "Failed"}</Badge>
                      </div>
                      {firstFailingCase.inputDisplay && (
                        <div className="break-words">
                          <span className="font-semibold text-slate-500">Input: </span>
                          <code className="font-mono text-slate-800">{firstFailingCase.inputDisplay}</code>
                        </div>
                      )}
                      {firstFailingCase.expectedDisplay !== undefined && methodDef.returnType !== "void" && (
                        <div className="break-words">
                          <span className="font-semibold text-slate-500">Expected Output: </span>
                          <code className="font-mono font-semibold text-emerald-700">{firstFailingCase.expectedDisplay}</code>
                        </div>
                      )}
                      {firstFailingCase.actualDisplay !== undefined && (
                        <div className="break-words">
                          <span className="font-semibold text-slate-500">Your Output: </span>
                          <code className="font-mono font-semibold text-rose-700">{firstFailingCase.actualDisplay}</code>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {consoleTab === "cases" && (
                <div className="space-y-3">
                  {/* Only Sample Testcase Pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {displayedSampleList.map((tc, idx) => {
                      const hasResult = tc.passed !== undefined;
                      const selected = selectedCaseIdx === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setSelectedCaseIdx(idx)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all ${
                            selected
                              ? "border-sky-500 bg-sky-50 text-sky-800 shadow-xs"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {hasResult &&
                            (tc.passed ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5 text-rose-600" />
                            ))}
                          <span>{tc.label || `Sample ${idx + 1}`}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Active Sample Testcase Inspector */}
                  {displayedCase ? (
                    <div
                      style={codeTextStyle}
                      className="space-y-2 rounded-xl border border-sky-100 bg-sky-50/40 p-3.5"
                    >
                      <div className="break-words">
                        <span className="font-semibold text-slate-500">Input: </span>
                        <code className="font-mono text-slate-800">
                          {displayedCase.inputDisplay || JSON.stringify(displayedCase.input)}
                        </code>
                      </div>
                      {methodDef.returnType !== "void" && (
                        <div className="break-words">
                          <span className="font-semibold text-slate-500">Expected Output: </span>
                          <code className="font-mono text-emerald-700">
                            {displayedCase.expectedDisplay ??
                              (displayedCase.expected === null || displayedCase.expected === undefined
                                ? "Auto-computed on Run"
                                : JSON.stringify(displayedCase.expected))}
                          </code>
                        </div>
                      )}
                      {displayedCase.actualDisplay !== undefined && (
                        <div className="break-words">
                          <span className="font-semibold text-slate-500">Your Output: </span>
                          <code
                            className={`font-mono font-semibold ${
                              displayedCase.passed ? "text-emerald-700" : "text-rose-700"
                            }`}
                          >
                            {displayedCase.actualDisplay}
                          </code>
                        </div>
                      )}
                      {displayedCase.errorMessage && (
                        <div className="break-words rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
                          {displayedCase.errorMessage}
                        </div>
                      )}
                      {displayedCase.stdout && (
                        <div>
                          <span className="font-semibold text-slate-500">Stdout:</span>
                          <pre
                            style={codeTextStyle}
                            className="mt-1 overflow-x-auto rounded border border-slate-200 bg-white p-2.5 font-mono text-slate-700"
                          >
                            {displayedCase.stdout}
                          </pre>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-slate-500">No sample testcases configured.</p>
                  )}
                </div>
              )}

              {consoleTab === "custom" && (
                <div style={bodyTextStyle} className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-slate-600">
                      Test your code with custom parameter values — expected output is computed automatically from the reference solution.
                    </p>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={!isReady || isBusy || runningMode !== null}
                      loading={runningMode === "custom"}
                      onClick={executeCustomInput}
                    >
                      <Play className="h-3.5 w-3.5" />
                      Run Custom Input
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {methodParams.map((prm) => (
                      <div key={prm.name}>
                        <label className="mb-1 block font-mono text-[11px] font-semibold text-slate-600">
                          {prm.name} ({prm.type})
                        </label>
                        <input
                          type="text"
                          style={codeTextStyle}
                          value={customDraft[prm.name] ?? ""}
                          onChange={(e) =>
                            setCustomDraft((prev) => ({ ...prev, [prm.name]: e.target.value }))
                          }
                          placeholder={getPlaceholderForJavaType(prm.type)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono focus:border-sky-500 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>

                  {customResult && (
                    <div
                      style={codeTextStyle}
                      className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/50 p-3.5"
                    >
                      {customResult.compileResult && !customResult.compileResult.success ? (
                        <pre
                          style={codeTextStyle}
                          className="max-h-40 overflow-auto whitespace-pre-wrap font-mono text-rose-800"
                        >
                          {customResult.compileResult.rawOutput}
                        </pre>
                      ) : customResult.caseResult ? (
                        <>
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-700">Custom Execution Result</span>
                            <Badge variant={customResult.caseResult.passed ? "success" : "danger"}>
                              {customResult.caseResult.passed ? "Matches Expected" : "Output Differs"}
                            </Badge>
                          </div>
                          <div className="break-words">
                            <span className="font-semibold text-slate-500">Your Output: </span>
                            <code
                              className={`font-mono font-semibold ${
                                customResult.caseResult.passed ? "text-emerald-700" : "text-rose-700"
                              }`}
                            >
                              {customResult.caseResult.actualDisplay}
                            </code>
                          </div>
                          {methodDef.returnType !== "void" && (
                            <div className="break-words">
                              <span className="font-semibold text-slate-500">Expected Output: </span>
                              <code className="font-mono font-semibold text-emerald-700">
                                {customResult.caseResult.expectedDisplay}
                              </code>
                            </div>
                          )}
                          {customResult.caseResult.stdout && (
                            <div>
                              <span className="font-semibold text-slate-500">Stdout:</span>
                              <pre
                                style={codeTextStyle}
                                className="mt-1 overflow-x-auto rounded border border-slate-200 bg-white p-2 font-mono text-slate-700"
                              >
                                {customResult.caseResult.stdout}
                              </pre>
                            </div>
                          )}
                          {customResult.caseResult.errorMessage && !customResult.caseResult.passed && (
                            <p className="text-rose-700">{customResult.caseResult.errorMessage}</p>
                          )}
                        </>
                      ) : (
                        <p className="text-rose-700">
                          {customResult.errorMessage || "Unable to evaluate custom input."}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {consoleTab === "output" && (
                <div style={codeTextStyle} className="space-y-2">
                  {localRunState?.compileResult && !localRunState.compileResult.success ? (
                    <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-semibold text-rose-800">
                          <AlertTriangle className="h-4 w-4" />
                          Java Compilation Failed
                        </div>
                        <button
                          type="button"
                          disabled={errorHelp.loading}
                          onClick={async () => {
                            setErrorHelp({ loading: true, text: "", error: "" });
                            try {
                              const res = await singaariApi.explainError({
                                code,
                                error_message: String(localRunState.compileResult.rawOutput || ""),
                                language: "java",
                                reply_language: singaariReplyLang,
                                problem_title: payload.title || question.prompt?.slice(0, 80) || "Java problem",
                              });
                              setErrorHelp({
                                loading: false,
                                text: sanitizeSingaariText(res?.explanation || ""),
                                error: "",
                              });
                            } catch (e) {
                              setErrorHelp({
                                loading: false,
                                text: "",
                                error: e?.message || "Could not load explanation right now.",
                              });
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 font-sans text-[11px] font-bold text-indigo-700 shadow-2xs transition-colors hover:bg-indigo-50 disabled:opacity-60"
                        >
                          {errorHelp.loading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          Explain my error
                        </button>
                      </div>
                      <pre
                        style={codeTextStyle}
                        className="max-h-48 overflow-auto whitespace-pre-wrap font-mono text-rose-900"
                      >
                        {localRunState.compileResult.rawOutput}
                      </pre>
                      {(errorHelp.text || errorHelp.error) && (
                        <div className="rounded-lg border border-indigo-200 bg-white px-3 py-2 font-sans text-xs text-slate-800">
                          <div className="font-extrabold text-indigo-800">Singaari says</div>
                          <p className="mt-1 whitespace-pre-wrap leading-relaxed">
                            {errorHelp.error || errorHelp.text}
                          </p>
                        </div>
                      )}
                    </div>
                  ) : localRunState?.errorMessage ? (
                    <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-semibold text-amber-900">Runtime Output</div>
                        <button
                          type="button"
                          disabled={errorHelp.loading}
                          onClick={async () => {
                            setErrorHelp({ loading: true, text: "", error: "" });
                            try {
                              const errStr = `${localRunState.errorMessage || ""}${localRunState.stackTrace ? `\n${localRunState.stackTrace}` : ""}`;
                              const res = await singaariApi.explainError({
                                code,
                                error_message: errStr,
                                language: "java",
                                reply_language: singaariReplyLang,
                                problem_title: payload.title || question.prompt?.slice(0, 80) || "Java problem",
                              });
                              setErrorHelp({
                                loading: false,
                                text: sanitizeSingaariText(res?.explanation || ""),
                                error: "",
                              });
                            } catch (e) {
                              setErrorHelp({
                                loading: false,
                                text: "",
                                error: e?.message || "Could not load explanation right now.",
                              });
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 font-sans text-[11px] font-bold text-indigo-700 shadow-2xs transition-colors hover:bg-indigo-50 disabled:opacity-60"
                        >
                          {errorHelp.loading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          Explain my error
                        </button>
                      </div>
                      <pre
                        style={codeTextStyle}
                        className="max-h-48 overflow-auto whitespace-pre-wrap font-mono text-amber-900"
                      >
                        {localRunState.errorMessage}
                        {localRunState.stackTrace ? `\n${localRunState.stackTrace}` : ""}
                      </pre>
                      {(errorHelp.text || errorHelp.error) && (
                        <div className="rounded-lg border border-indigo-200 bg-white px-3 py-2 font-sans text-xs text-slate-800">
                          <div className="font-extrabold text-indigo-800">Singaari says</div>
                          <p className="mt-1 whitespace-pre-wrap leading-relaxed">
                            {errorHelp.error || errorHelp.text}
                          </p>
                        </div>
                      )}
                    </div>
                  ) : localRunState?.stdout || localRunState?.stderr ? (
                    <pre
                      style={codeTextStyle}
                      className="max-h-48 overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-slate-800"
                    >
                      {[localRunState.stdout, localRunState.stderr].filter(Boolean).join("\n")}
                    </pre>
                  ) : (
                    <p className="text-slate-500">
                      Run your Java code to inspect javac diagnostics and program stdout.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Confetti Celebration on 100% Testcase Pass */}
      <ConfettiBurst active={confettiActive} onDone={handleConfettiDone} />

      {/* Submission Verdict Popup */}
      <Modal
        open={Boolean(verdictModal)}
        onClose={() => setVerdictModal(null)}
        title={
          verdictModal?.isAccepted
            ? "All Testcases Passed"
            : `Submission Result: ${verdictModal?.status || "Incomplete"}`
        }
        subtitle={
          verdictModal?.isAccepted
            ? "Your Java solution passed every sample and hidden testcase."
            : "Review the passed and failed testcase summary below."
        }
        maxWidth="max-w-md"
      >
        {verdictModal && (
          <div className="space-y-4">
            <div
              className={`flex flex-col items-center rounded-2xl border p-5 text-center ${
                verdictModal.isAccepted
                  ? "border-emerald-200 bg-gradient-to-br from-emerald-50 to-sky-50"
                  : "border-rose-200 bg-gradient-to-br from-rose-50/70 to-white"
              }`}
            >
              <div
                className={`mb-3 flex h-14 w-14 items-center justify-center rounded-2xl shadow-md ${
                  verdictModal.isAccepted
                    ? "bg-gradient-to-br from-emerald-500 to-teal-600 text-white"
                    : "bg-gradient-to-br from-rose-500 to-amber-600 text-white"
                }`}
              >
                {verdictModal.isAccepted ? (
                  <Award className="h-7 w-7" />
                ) : (
                  <XCircle className="h-7 w-7" />
                )}
              </div>

              <p
                className={`text-xl font-extrabold tracking-tight ${
                  verdictModal.isAccepted ? "text-emerald-800" : "text-rose-800"
                }`}
              >
                {verdictModal.isAccepted
                  ? `${verdictModal.passed} / ${verdictModal.total} Passed`
                  : `${verdictModal.passed} Passed, ${verdictModal.failed} Failed`}
              </p>
              <p className="mt-1 text-xs font-medium text-slate-600">
                {practiceMode ? (
                  <>
                    Status:{" "}
                    <strong className="font-semibold text-slate-900">
                      {verdictModal.isAccepted ? "Solved" : "Attempted"}
                    </strong>
                  </>
                ) : (
                  <>
                    Score Recorded:{" "}
                    <strong className="font-mono text-slate-900">
                      {verdictModal.marksEarned} / {verdictModal.maxMarks} marks
                    </strong>
                  </>
                )}
                {verdictModal.durationMs > 0 ? ` • ${verdictModal.durationMs}ms` : ""}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                  Passed
                </p>
                <p className="mt-0.5 font-mono text-lg font-bold text-emerald-800">
                  {verdictModal.passed}
                </p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-700">
                  Failed
                </p>
                <p className="mt-0.5 font-mono text-lg font-bold text-rose-800">
                  {verdictModal.failed}
                </p>
              </div>
              <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-700">
                  Total
                </p>
                <p className="mt-0.5 font-mono text-lg font-bold text-sky-900">
                  {verdictModal.total}
                </p>
              </div>
            </div>

            {showAnswerEnabled && !verdictModal.isAccepted && verdictModal.firstFailingCase && (
              <div className="space-y-1.5 rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-900">
                <p className="font-bold">
                  First Failed Testcase: {verdictModal.firstFailingCase.label || `Test Case #${verdictModal.firstFailingCase.index}`}
                </p>
                {verdictModal.firstFailingCase.inputDisplay && (
                  <div className="break-all">
                    <span className="font-semibold text-slate-600">Input: </span>
                    <code className="font-mono text-slate-900">{verdictModal.firstFailingCase.inputDisplay}</code>
                  </div>
                )}
                {verdictModal.firstFailingCase.expectedDisplay !== undefined && methodDef.returnType !== "void" && (
                  <div>
                    <span className="font-semibold text-slate-600">Expected: </span>
                    <code className="font-mono font-semibold text-emerald-700">{verdictModal.firstFailingCase.expectedDisplay}</code>
                  </div>
                )}
                {verdictModal.firstFailingCase.actualDisplay !== undefined && (
                  <div>
                    <span className="font-semibold text-slate-600">Your Output: </span>
                    <code className="font-mono font-semibold text-rose-700">{verdictModal.firstFailingCase.actualDisplay}</code>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              {!verdictModal.isAccepted && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setConsoleTab("cases");
                    if (!isDesktop) setMobilePane("results");
                    setVerdictModal(null);
                  }}
                >
                  Inspect Output
                </Button>
              )}
              <Button
                variant={verdictModal.isAccepted ? "emerald" : "primary"}
                onClick={() => setVerdictModal(null)}
              >
                {verdictModal.isAccepted ? "Continue" : "Keep Coding"}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Enlarged Example Image Lightbox */}
      <Modal
        open={Boolean(previewImage)}
        onClose={() => setPreviewImage(null)}
        title={previewImage?.title || "Example Image"}
        subtitle="Full-resolution preview of the sample testcase diagram."
        maxWidth="max-w-4xl"
      >
        {previewImage && (
          <div className="flex flex-col items-center gap-3">
            <img
              src={previewImage.src}
              alt={previewImage.title}
              className="max-h-[75vh] w-auto max-w-full rounded-xl border border-slate-200 object-contain"
            />
            <div className="flex w-full justify-end">
              <Button variant="secondary" size="sm" onClick={() => setPreviewImage(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
