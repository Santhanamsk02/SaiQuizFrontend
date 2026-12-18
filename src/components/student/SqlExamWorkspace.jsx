import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Editor from "@monaco-editor/react";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Database,
  FileText,
  GitBranch,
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
  Table2,
  Terminal,
  Type,
  Wand2,
  XCircle,
} from "lucide-react";
import { usePGlite } from "../../hooks/usePGlite";
import { sqlEngine } from "../../engine/sqlEngine";
import { sqlApi, singaariApi } from "../../services/api";
import { formatSql } from "../../utils/sqlFormatter";
import { Badge, Button, Modal } from "../ui/Common";
import ConfettiBurst from "../ui/ConfettiBurst";
import { DatabaseTableViewer } from "./DatabaseTableViewer";
import InteractiveSchemaVisualizer from "./InteractiveSchemaVisualizer";
import { SqlDataGrid } from "./SqlDataGrid";
import HintLadderPanel from "../../singaari/HintLadderPanel";
import { sanitizeSingaariText } from "../../singaari/sanitizer";
import { getLocalDateKey } from "../../singaari/storage";
import { useSingaari } from "../../singaari/SingaariContext";

function defineLightSqlTheme(monaco) {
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

export default function SqlExamWorkspace({
  question,
  answer,
  showAnswerEnabled,
  onAnswerChange,
  onExecutionStateChange,
  onSubmissionComplete,
  practiceMode = false,
}) {
  const payload = question.payload || {};
  const starterCode =
    payload.starter_code || "-- Write your PostgreSQL query below\n";
  const allTestCases = Array.isArray(payload.test_cases) ? payload.test_cases : [];
  const sampleTestCases = useMemo(() => {
    const samples = allTestCases.filter((tc) => tc.is_sample !== false);
    return samples.length > 0 ? samples : allTestCases.slice(0, 2);
  }, [allTestCases]);

  const code = typeof answer?.code === "string" ? answer.code : starterCode;
  const { runtime, isReady, isBusy, retryInit, stopExecution } = usePGlite(true);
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
  const [splitPct, setSplitPct] = useState(44);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [editorPct, setEditorPct] = useState(56);
  const [isDraggingVertical, setIsDraggingVertical] = useState(false);

  const [mobilePane, setMobilePane] = useState("editor");
  const [leftTab, setLeftTab] = useState("problem"); // "problem" | "diagram" | "schema"
  const [inlineErOpen, setInlineErOpen] = useState(true);
  const [fontSizePx, setFontSizePx] = useState(() => {
    try {
      const saved = Number.parseInt(window.localStorage.getItem("sai_coding_font_size"), 10);
      return Number.isFinite(saved) && saved >= 11 && saved <= 24 ? saved : 14;
    } catch {
      return 14;
    }
  });
  const [hintOpen, setHintOpen] = useState(false);
  const [consoleTab, setConsoleTab] = useState("cases"); // "cases" | "scratch" | "output"
  const [selectedCaseIdx, setSelectedCaseIdx] = useState(0);
  const [localRunState, setLocalRunState] = useState(null);
  const [scratchState, setScratchState] = useState(null);
  const [runningMode, setRunningMode] = useState(null); // "sample" | "all" | "scratch" | null
  const [execProgress, setExecProgress] = useState(null);
  const [verdictModal, setVerdictModal] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);
  const [confettiActive, setConfettiActive] = useState(false);
  const [consoleExpanded, setConsoleExpanded] = useState(false);

  const [inspection, setInspection] = useState(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [inspectError, setInspectError] = useState("");
  const [sessionDatasetIdx, setSessionDatasetIdx] = useState(0);

  const dbKey = String(payload.database_key || "").trim().toLowerCase();
  const [predefinedDb, setPredefinedDb] = useState(null);
  const effectiveSchemaTitle =
    predefinedDb?.name || payload.database_name || payload.title || "Database Schema";

  useEffect(() => {
    setErrorHelp({ loading: false, text: "", error: "" });
    setCodeReviewTip({ loading: false, text: "" });
    singaariAttemptsRef.current = 0;
  }, [question.id]);

  const handleExplainSqlError = async (errMsg) => {
    if (!errMsg) return;
    setErrorHelp({ loading: true, text: "", error: "" });
    try {
      const res = await singaariApi.explainError({
        code,
        error_message: String(errMsg),
        language: "sql",
        reply_language: singaariReplyLang,
        problem_title: payload.title || question.prompt?.slice(0, 80) || "SQL problem",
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
  };

  useEffect(() => {
    if (!dbKey) {
      setPredefinedDb(null);
      return;
    }
    let active = true;
    setInspectLoading(true);
    setInspectError("");
    sqlApi
      .getDatabase(dbKey)
      .then((res) => {
        if (active) setPredefinedDb(res || null);
      })
      .catch((err) => {
        if (active) {
          setPredefinedDb(null);
          setInspectError(err?.message || "Failed to load predefined PostgreSQL database.");
        }
      });
    return () => {
      active = false;
    };
  }, [dbKey]);

  const effectiveBaseSchemaSql = payload.schema_sql || predefinedDb?.schema_sql || "";

  const isEvaluating = isBusy || Boolean(runningMode);

  useEffect(() => {
    onExecutionStateChange?.(isEvaluating);
  }, [isEvaluating, onExecutionStateChange]);

  useEffect(() => {
    return () => {
      onExecutionStateChange?.(false);
    };
  }, [onExecutionStateChange]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = (e) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!isDraggingSplit) return undefined;
    const onMove = (e) => {
      if (!splitContainerRef.current) return;
      const rect = splitContainerRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const next = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitPct(Math.min(68, Math.max(26, next)));
    };
    const onUp = () => setIsDraggingSplit(false);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    };
  }, [isDraggingSplit]);

  useEffect(() => {
    if (!isDraggingVertical) return undefined;
    const onMove = (e) => {
      if (!rightPaneRef.current) return;
      const rect = rightPaneRef.current.getBoundingClientRect();
      if (rect.height <= 0) return;
      const next = ((e.clientY - rect.top) / rect.height) * 100;
      setEditorPct(Math.min(80, Math.max(30, next)));
    };
    const onUp = () => setIsDraggingVertical(false);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    document.body.style.userSelect = "none";
    document.body.style.cursor = "row-resize";
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    };
  }, [isDraggingVertical]);

  useEffect(() => {
    setLocalRunState(null);
    setScratchState(null);
    setSelectedCaseIdx(0);
    setSessionDatasetIdx(0);
    setHintOpen(false);
    setConsoleTab("cases");
    setVerdictModal(null);
    setPreviewImage(null);
    setConfettiActive(false);
    if (monacoRef.current && editorRef.current) {
      const model = editorRef.current.getModel();
      if (model) {
        monacoRef.current.editor.setModelMarkers(model, "sql-pg", []);
      }
    }
  }, [question.id]);

  // Seed interactive session DB whenever PGlite is ready, problem changes, or active sample dataset changes
  const initSessionTables = useCallback(
    async (dsIdx = sessionDatasetIdx) => {
      if (!isReady || isBusy) return;
      if (dbKey && !predefinedDb) return;
      const ds = sampleTestCases[dsIdx] || sampleTestCases[0] || allTestCases[0] || {};
      const dsSchema = ds.schema_sql || effectiveBaseSchemaSql || "";
      if (!dsSchema.trim()) return;
      const dsSeed =
        ds.seed_sql ||
        ds.seedSql ||
        (dbKey && (ds.use_predefined_seed || !String(ds.seed_sql || "").trim())
          ? predefinedDb?.seed_sql || ""
          : "");
      setInspectLoading(true);
      setInspectError("");
      try {
        const res = await sqlEngine.initProblemSession({
          schemaSql: dsSchema,
          seedSql: dsSeed,
          maxRowsPerTable: 100,
        });
        setInspection(res.inspection);
      } catch (err) {
        setInspectError(err?.message || "Failed to initialize PostgreSQL tables.");
      } finally {
        setInspectLoading(false);
      }
    },
    [
      isReady,
      isBusy,
      dbKey,
      predefinedDb,
      sessionDatasetIdx,
      sampleTestCases,
      allTestCases,
      effectiveBaseSchemaSql,
    ]
  );

  useEffect(() => {
    if (isReady && !runningMode && !isBusy && (!dbKey || predefinedDb)) {
      initSessionTables(sessionDatasetIdx);
    }
    // Only re-seed automatically when runtime/DB becomes ready or question/dataset switches
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, question.id, sessionDatasetIdx, dbKey, Boolean(predefinedDb)]);

  const applySqlErrorMarker = useCallback((errObj) => {
    const monaco = monacoRef.current;
    const editor = editorRef.current;
    if (!monaco || !editor) return;
    const model = editor.getModel();
    if (!model) return;
    if (!errObj || !errObj.line) {
      monaco.editor.setModelMarkers(model, "sql-pg", []);
      return;
    }
    const lineNum = Math.max(1, Math.min(Number(errObj.line) || 1, model.getLineCount()));
    const colNum = Math.max(1, Number(errObj.column) || 1);
    monaco.editor.setModelMarkers(model, "sql-pg", [
      {
        startLineNumber: lineNum,
        startColumn: colNum,
        endLineNumber: lineNum,
        endColumn: Math.min(colNum + 12, model.getLineMaxColumn(lineNum)),
        message: errObj.message || "PostgreSQL error",
        severity: monaco.MarkerSeverity.Error,
      },
    ]);
  }, []);

  const handleCodeEdit = (nextVal) => {
    const updatedCode = nextVal ?? "";
    setEditorTyping(true);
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
    const schemaSummary = Array.isArray(inspection?.tables) && inspection.tables.length > 0
      ? inspection.tables
          .map((t) => {
            const cols = (t.columns || []).map((c) => `${c.name}${c.type ? ` ${c.type}` : ""}`).join(", ");
            return `${t.name}(${cols})`;
          })
          .join("\n")
      : String(effectiveBaseSchemaSql || "").slice(0, 1400);
    setEditorSnapshot({
      code,
      language: "sql",
      lastError: localRunState?.error?.message || "",
      problemTitle: payload.title || question.prompt || "SQL Problem",
      problemStatement: payload.description || question.prompt || "",
      problemTopic: question.topic || payload.topic || "",
      problemType: "sql",
      schemaSummary,
    });
    return () => setEditorSnapshot(null);
  }, [
    code,
    localRunState,
    inspection,
    effectiveBaseSchemaSql,
    payload.title,
    payload.description,
    payload.topic,
    question.prompt,
    question.topic,
    setEditorSnapshot,
  ]);

  const handleReset = () => {
    setLocalRunState(null);
    setScratchState(null);
    applySqlErrorMarker(null);
    onAnswerChange({
      code: starterCode,
      passed_count: 0,
      total_count: allTestCases.length,
      overall_status: "NOT_EVALUATED",
      test_results: [],
      evaluated_code: null,
    });
  };

  const handleFormatSql = () => {
    if (!String(code || "").trim()) return;
    handleCodeEdit(formatSql(code));
  };

  const handleRunScratch = async () => {
    if (!isReady || isBusy) return;
    setRunningMode("scratch");
    setExecProgress({
      phase: "running",
      current: 0,
      total: 1,
      message: "Running PostgreSQL query on active session DB...",
    });
    setConsoleTab("scratch");
    if (window.innerWidth < 1024) {
      setMobilePane("results");
    }

    try {
      const resolvedDb = dbKey ? predefinedDb || (await sqlApi.getDatabase(dbKey)) : null;
      const ds = sampleTestCases[sessionDatasetIdx] || sampleTestCases[0] || allTestCases[0] || {};
      const dsSchema = ds.schema_sql || payload.schema_sql || resolvedDb?.schema_sql || "";
      const dsSeed =
        ds.seed_sql ||
        ds.seedSql ||
        (dbKey && (ds.use_predefined_seed || !String(ds.seed_sql || "").trim())
          ? resolvedDb?.seed_sql || ""
          : "");
      const res = await sqlEngine.executeQuery({
        sql: code,
        schemaSql: dsSchema,
        seedSql: dsSeed,
        onSessionDb: false,
        timeoutMs: 12000,
      });
      applySqlErrorMarker(res.error);
      setScratchState(res);
    } catch (err) {
      setScratchState({
        success: false,
        overallStatus: "Runtime Error",
        error: { message: err?.message || "Failed to execute SQL query." },
        rows: [],
        fields: [],
      });
    } finally {
      setRunningMode(null);
      setExecProgress(null);
    }
  };

  const executeTests = async (mode) => {
    if (!isReady || isBusy) return;
    const targetCases = mode === "sample" ? sampleTestCases : allTestCases;
    if (targetCases.length === 0) return;

    setRunningMode(mode);
    setExecProgress({
      phase: "running",
      current: 0,
      total: targetCases.length,
      message:
        mode === "all"
          ? `Matching your SQL vs Reference Query across ${targetCases.length} dataset(s)...`
          : "Running & matching against Reference SQL on sample dataset(s)...",
    });
    setConsoleTab("cases");
    if (window.innerWidth < 1024) {
      setMobilePane("results");
    }

    try {
      const resolvedDb = dbKey ? predefinedDb || (await sqlApi.getDatabase(dbKey)) : null;
      const baseSchema = payload.schema_sql || resolvedDb?.schema_sql || "";
      const baseSeed = resolvedDb?.seed_sql || "";

      const normalizedCases = targetCases.map((tc, idx) => {
        const rawSeed = tc.seed_sql ?? tc.seedSql ?? "";
        const usePredefined = Boolean(
          dbKey && (tc.use_predefined_seed || !String(rawSeed).trim())
        );
        return {
          id: tc.id || `sql-tc-${idx + 1}`,
          label: tc.label || `Dataset ${idx + 1}`,
          schemaSql: tc.schema_sql || tc.schemaSql || baseSchema,
          seedSql: usePredefined ? baseSeed : rawSeed,
          verificationQuery: payload.verification_query || null,
          orderSensitive: tc.order_sensitive ?? payload.order_sensitive ?? false,
          expected: tc.expected || null,
          is_sample: tc.is_sample !== false,
        };
      });

      const result = await sqlEngine.runTestCases({
        sql: code,
        referenceSql: payload.reference_solution || "",
        schemaSql: baseSchema,
        verificationQuery: payload.verification_query || null,
        testCases: normalizedCases,
        defaultOrderSensitive: Boolean(payload.order_sensitive),
        timeoutMs: 25000,
        onProgress: (prog) => setExecProgress(prog),
      });

      applySqlErrorMarker(result.error);
      const displayStatus =
        result.passedCount === result.totalCount && result.totalCount > 0
          ? "Accepted"
          : result.overallStatus;

      setLocalRunState({
        mode,
        ...result,
        overallStatus: displayStatus,
      });
      const visibleAfterRun = (result.testResults || []).filter(
        (r) => r.is_sample !== false || (Boolean(showAnswerEnabled) && !r.passed)
      );
      const firstFailIdx = visibleAfterRun.findIndex((r) => !r.passed);
      setSelectedCaseIdx(firstFailIdx >= 0 ? firstFailIdx : 0);

      if (result.error) {
        singaariAttemptsRef.current += 1;
        emitEvent("sql_run_error", { attemptsCount: singaariAttemptsRef.current });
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
          reason: r.reason,
          inputDisplay: r.seedSql || "",
          expectedDisplay: r.expected
            ? `${(r.expected.columns || []).join(", ")} (${(r.expected.rows || []).length} rows)`
            : null,
          actualDisplay: r.actual
            ? `${(r.actual.fields || []).map((f) => f.name).join(", ")} (${(r.actual.rows || []).length} rows)`
            : r.error?.message || null,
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
        const marksEarned =
          total > 0 ? Math.round((passed / total) * Number(question.marks || 0) * 100) / 100 : 0;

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
          firstFailingCase: (result.testResults || []).find((r) => !r.passed) || null,
        });
        if (allPassed) {
          setConfettiActive(true);
          singaariAttemptsRef.current += 1;
          emitEvent("sql_solved", { attemptsCount: singaariAttemptsRef.current });
          setCodeReviewTip({ loading: true, text: "" });
          singaariApi
            .codeReview({
              code,
              language: "sql",
              reply_language: singaariReplyLang,
              problem_title: payload.title || question.prompt?.slice(0, 80) || "SQL problem",
            })
            .then((res) =>
              setCodeReviewTip({ loading: false, text: sanitizeSingaariText(res?.tip || "") })
            )
            .catch(() => setCodeReviewTip({ loading: false, text: "" }));
          if (practiceMode) {
            singaariApi
              .generateRevisionCards({
                bank_item_id: question.id,
                source_type: "sql",
                topic: question.topic || payload.topic || "SQL",
                title: payload.title || question.prompt?.slice(0, 120) || "SQL problem",
                outcome: "solved",
                due_date: getLocalDateKey(),
                reply_language: singaariReplyLang,
              })
              .catch(() => {});
          }
        } else {
          if (!result.error) {
            singaariAttemptsRef.current += 1;
            emitEvent("tests_failed", { attemptsCount: singaariAttemptsRef.current });
          }
          if (practiceMode) {
            singaariApi
              .generateRevisionCards({
                bank_item_id: question.id,
                source_type: "sql",
                topic: question.topic || payload.topic || "SQL",
                title: payload.title || question.prompt?.slice(0, 120) || "SQL problem",
                outcome: "failed",
                due_date: getLocalDateKey(),
                reply_language: singaariReplyLang,
              })
              .catch(() => {});
          }
        }
      }
    } catch (err) {
      setLocalRunState({
        mode,
        overallStatus: "Runtime Error",
        error: { message: err?.message || "Unexpected PGlite execution error." },
        testResults: [],
        passedCount: 0,
        totalCount: targetCases.length,
      });
      setConsoleTab("output");
    } finally {
      setRunningMode(null);
      setExecProgress(null);
    }
  };

  latestExecuteTestsRef.current = executeTests;

  useEffect(() => {
    const handleSqlShortcut = (event) => {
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

    window.addEventListener("keydown", handleSqlShortcut, true);
    return () => window.removeEventListener("keydown", handleSqlShortcut, true);
  }, [verdictModal, previewImage]);

  const sampleResults = useMemo(() => {
    const raw = localRunState?.testResults || [];
    return raw.filter(
      (r) => r.is_sample !== false || (Boolean(showAnswerEnabled) && !r.passed)
    );
  }, [localRunState, showAnswerEnabled]);

  const evaluatedMatchesCode =
    Boolean(answer?.evaluated_code) && answer.evaluated_code === code && allTestCases.length > 0;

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
          status:
            answer.overall_status ||
            (answer.passed_count === allTestCases.length ? "Accepted" : "Wrong Answer"),
          passed: answer.passed_count || 0,
          failed: Math.max(0, allTestCases.length - (answer.passed_count || 0)),
          total: allTestCases.length,
          durationMs: null,
        }
      : null;

  const displayedSampleList = sampleResults.length > 0 ? sampleResults : sampleTestCases;
  const displayedCase = displayedSampleList[selectedCaseIdx] || displayedSampleList[0];

  const firstFailingCase = useMemo(() => {
    if (!showAnswerEnabled) return null;
    if (localRunState?.testResults?.length) {
      return localRunState.testResults.find((r) => !r.passed) || null;
    }
    if (evaluatedMatchesCode && Array.isArray(answer?.test_results)) {
      return answer.test_results.find((r) => r.passed === false) || null;
    }
    return null;
  }, [showAnswerEnabled, localRunState, evaluatedMatchesCode, answer]);

  const changeFontSize = useCallback((nextVal) => {
    const clamped = Math.min(24, Math.max(11, nextVal));
    setFontSizePx(clamped);
    try {
      window.localStorage.setItem("sai_coding_font_size", String(clamped));
    } catch {
      // ignore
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
    <div className="min-w-0 space-y-2.5 sm:space-y-3">
      {/* Unified Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200/80 bg-white/95 px-2.5 py-1.5 shadow-2xs backdrop-blur-sm sm:gap-3 sm:rounded-2xl sm:px-4 sm:py-2.5">
        <div
          className={`${
            practiceMode ? "hidden lg:flex" : "flex"
          } min-w-0 flex-wrap items-center gap-3`}
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm shadow-sky-500/20">
            <Database className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex w-full flex-wrap items-center justify-between gap-2 lg:w-auto lg:justify-end">
              <span className="max-w-full break-words text-sm font-bold tracking-tight text-slate-900 sm:truncate sm:text-[15px]">
                {payload.title || question.prompt}
              </span>
              <Badge variant={difficultyVariant(payload.difficulty)}>
                {payload.difficulty || "Medium"}
              </Badge>
              {payload.topic && <Badge variant="info">{payload.topic}</Badge>}
              {(dbKey || payload.database_name) && (
                <Badge variant="neutral">
                  {predefinedDb?.name || payload.database_name || dbKey}
                </Badge>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    runtime.status === "ready"
                      ? "bg-emerald-500"
                      : runtime.status === "error"
                      ? "bg-rose-500"
                      : "animate-pulse bg-amber-500"
                  }`}
                />
                {runtime.status === "ready"
                  ? "PostgreSQL 17 Ready"
                  : runtime.status === "loading"
                  ? `Loading SQL Engine (${runtime.progress || 0}%)`
                  : runtime.status === "error"
                  ? "Engine Init Error"
                  : "Starting SQL Engine..."}
              </span>
              {runtime.status === "error" && (
                <button
                  type="button"
                  onClick={retryInit}
                  className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <RefreshCw className="h-2.5 w-2.5" /> Retry
                </button>
              )}
              <span className="text-slate-300">•</span>
              <span>
                {payload.order_sensitive ? "Row order checked (ORDER BY)" : "Unordered row matching"}
              </span>
              {!practiceMode && (
                <>
                  <span className="text-slate-300">•</span>
                  <span>Marks: {question.marks}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center justify-between gap-2 lg:w-auto lg:justify-end">
          {/* Font Size Sync Control */}
          <div
            className="inline-flex items-center gap-1 rounded-xl border border-sky-200/80 bg-sky-50/70 px-1.5 py-1"
            title="Adjust font size across problem, interactive schema, tables, editor, and outputs"
          >
            <Type className="ml-1 h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
            <button
              type="button"
              onClick={() => changeFontSize(fontSizePx - 1)}
              disabled={fontSizePx <= 11}
              aria-label="Decrease font size"
              className="flex h-6 w-6 items-center justify-center rounded-lg bg-white text-slate-700 shadow-2xs transition-colors hover:bg-sky-100 hover:text-sky-900 disabled:opacity-40"
            >
              <Minus className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => changeFontSize(14)}
              title="Reset font size to 14px"
              aria-label={`Current font size ${fontSizePx}px, click to reset`}
              className="min-w-[38px] rounded-md px-1 text-center font-mono text-[11px] font-bold text-sky-900 hover:bg-white/80"
            >
              {fontSizePx}px
            </button>
            <button
              type="button"
              onClick={() => changeFontSize(fontSizePx + 1)}
              disabled={fontSizePx >= 24}
              aria-label="Increase font size"
              className="flex h-6 w-6 items-center justify-center rounded-lg bg-white text-slate-700 shadow-2xs transition-colors hover:bg-sky-100 hover:text-sky-900 disabled:opacity-40"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

          {submissionSummary ? (
            <Badge variant={submissionSummary.passed === submissionSummary.total ? "success" : "warning"}>
              {submissionSummary.passed}/{submissionSummary.total} Passed
            </Badge>
          ) : (
            <Badge variant="neutral">
              {sampleTestCases.length} Sample • {allTestCases.length} <span className="hidden sm:inline">Total</span><span className="sm:hidden">{allTestCases.length === 1 ? "Case" : "Cases"}</span>
            </Badge>
          )}
        </div>
      </div>

      {/* Show-Answer Check Banner (keeps SQL unlocked) */}
      {showAnswerEnabled && firstFailingCase && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-3.5 py-2.5 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span className="font-semibold text-rose-900">
              {firstFailingCase.label || `Dataset ${firstFailingCase.index}`}:{" "}
              <span className="font-normal text-rose-800">
                {firstFailingCase.reason || firstFailingCase.status}
              </span>
            </span>
          </div>
          <Badge variant="danger">Fix query &amp; resubmit</Badge>
        </div>
      )}

      {/* Sticky Mobile / Tablet Segmented Pane Switcher */}
      <div className="sticky top-0 z-20 grid grid-cols-3 gap-1 rounded-2xl border border-sky-200/80 bg-gradient-to-r from-sky-50/95 via-blue-50/90 to-sky-50/95 p-1 shadow-xs backdrop-blur-md lg:hidden">
        {[
          { id: "problem", label: "Problem & Schema", shortLabel: "Schema", Icon: Database },
          { id: "editor", label: "SQL Editor", shortLabel: "Editor", Icon: Code2 },
          {
            id: "results",
            label: submissionSummary
              ? `Result ${submissionSummary.passed}/${submissionSummary.total}`
              : `Cases (${sampleTestCases.length})`,
            shortLabel: submissionSummary
              ? `Result ${submissionSummary.passed}/${submissionSummary.total}`
              : `Cases (${sampleTestCases.length})`,
            Icon: Table2,
          },
        ].map((tab) => {
          const TabIcon = tab.Icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobilePane(tab.id)}
              className={`inline-flex items-center justify-center gap-1.5 truncate rounded-xl px-2 py-2 text-[11px] font-bold leading-tight transition-all sm:text-xs ${
                mobilePane === tab.id
                  ? "bg-white text-sky-700 shadow-sm ring-1 ring-sky-200/80"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <TabIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate sm:hidden">{tab.shortLabel}</span>
              <span className="hidden truncate sm:inline">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Resizable Full-Height SQL Studio */}
      <div
        ref={splitContainerRef}
        className={`flex flex-col gap-3 ${
          practiceMode
            ? "lg:h-[calc(100vh-152px)] lg:min-h-[600px]"
            : "lg:h-[calc(100vh-202px)] lg:min-h-[600px]"
        } lg:flex-row lg:items-stretch lg:gap-0 ${
          isDraggingSplit ? "cursor-col-resize select-none" : isDraggingVertical ? "cursor-row-resize select-none" : ""
        }`}
      >
        {/* LEFT PANE: Problem / Interactive ER / Tables & Data */}
        <div
          style={isDesktop ? { width: `calc(${splitPct}% - 6px)` } : undefined}
          className={`${
            mobilePane === "problem" ? "flex" : "hidden lg:flex"
          } min-h-0 flex-col overflow-hidden rounded-2xl border border-sky-200/80 bg-white shadow-sm`}
        >
          {/* Left Studio Tab Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-100 bg-gradient-to-r from-sky-50/90 via-white to-blue-50/40 px-2.5 py-2 sm:px-3">
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-sky-200/70 bg-sky-50/60 p-0.5">
              {[
                { id: "problem", label: "Problem", icon: FileText },
                { id: "diagram", label: "ER Diagram", icon: GitBranch },
                {
                  id: "schema",
                  label: "Tables & Data",
                  icon: Table2,
                  count: inspection?.tables?.length,
                },
              ].map((t) => {
                const Icon = t.icon;
                const active = leftTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setLeftTab(t.id)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-all sm:gap-1.5 sm:px-2.5 sm:text-xs ${
                      active
                        ? "bg-white text-sky-700 shadow-xs ring-1 ring-sky-200/80"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{t.label}</span>
                    {t.count ? (
                      <span
                        className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] font-bold ${
                          active ? "bg-sky-100 text-sky-800" : "bg-white text-slate-600"
                        }`}
                      >
                        {t.count}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className={`flex-1 ${
              leftTab === "diagram" ? "flex min-h-[340px] flex-col overflow-hidden p-2.5 sm:p-3 lg:min-h-0" : "overflow-y-auto p-3.5 sm:p-4"
            }`}
          >
            {leftTab === "diagram" ? (
              <div className="flex h-full min-h-[320px] flex-col lg:min-h-0">
                {inspection?.tables?.length > 0 || effectiveBaseSchemaSql ? (
                  <InteractiveSchemaVisualizer
                    inspection={inspection}
                    schemaSql={effectiveBaseSchemaSql}
                    rowCountsByTable={predefinedDb?.table_row_counts}
                    title={effectiveSchemaTitle}
                    fillHeight={isDesktop}
                    initialHeight={isDesktop ? undefined : 320}
                    fontSize={fontSizePx}
                  />
                ) : (
                  <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-sky-200 bg-sky-50/30 p-6 text-xs text-slate-500">
                    No database tables loaded yet.
                  </div>
                )}
              </div>
            ) : leftTab === "schema" ? (
              <div className="space-y-3">
                {sampleTestCases.length > 1 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-100 bg-sky-50/40 px-3 py-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Active Seed Dataset
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {sampleTestCases.map((tc, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setSessionDatasetIdx(i)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            sessionDatasetIdx === i
                              ? "border-sky-500 bg-white text-sky-800 shadow-2xs"
                              : "border-slate-200 bg-white/80 text-slate-600 hover:bg-white"
                          }`}
                        >
                          {tc.label || `Sample ${i + 1}`}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <DatabaseTableViewer
                  inspection={inspection}
                  loading={inspectLoading}
                  error={inspectError}
                  onResetDatabase={() => initSessionTables(sessionDatasetIdx)}
                  isSandbox
                  fontSize={fontSizePx}
                />
              </div>
            ) : (
              <div className="space-y-4">
                <div
                  style={bodyTextStyle}
                  className="whitespace-pre-wrap break-words font-normal text-slate-800"
                >
                  {renderFormattedText(payload.description || question.prompt)}
                </div>

                {/* Collapsible Interactive Schema Visualizer */}
                {(inspection?.tables?.length > 0 || effectiveBaseSchemaSql) && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setInlineErOpen((o) => !o)}
                        className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 transition-colors hover:text-sky-700"
                      >
                        <GitBranch className="h-3.5 w-3.5 text-sky-600" />
                        <span>Database ER Diagram</span>
                        {inlineErOpen ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setLeftTab("schema")}
                        className="text-[11px] font-semibold text-sky-700 hover:text-sky-900"
                      >
                        Browse Tables &amp; Rows →
                      </button>
                    </div>
                    {inlineErOpen && (
                      <InteractiveSchemaVisualizer
                        inspection={inspection}
                        schemaSql={effectiveBaseSchemaSql}
                        rowCountsByTable={predefinedDb?.table_row_counts}
                        title={effectiveSchemaTitle}
                        initialHeight={isDesktop ? 380 : 300}
                        fontSize={fontSizePx}
                      />
                    )}
                  </div>
                )}

                {/* Examples */}
                {(payload.example_testcases || []).length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Examples
                    </div>
                    {(payload.example_testcases || []).map((ex, idx) => (
                      <div
                        key={idx}
                        style={codeTextStyle}
                        className="rounded-xl border border-sky-100 bg-gradient-to-br from-sky-50/40 to-white p-3.5"
                      >
                        <div className="mb-1.5 font-sans text-[11px] font-bold text-sky-800">
                          Example {idx + 1}
                        </div>
                        <div className="space-y-1.5 font-mono text-slate-800">
                          <div className="break-words">
                            <span className="font-semibold text-slate-500">Input: </span>
                            {ex.input}
                          </div>
                          <div className="break-words">
                            <span className="font-semibold text-slate-500">Output: </span>
                            <span className="font-bold text-emerald-700">{ex.output}</span>
                          </div>
                          {ex.explanation && (
                            <div className="pt-1 font-sans text-slate-600">
                              <span className="font-semibold text-slate-500">Explanation: </span>
                              {ex.explanation}
                            </div>
                          )}
                          {ex.image && (
                            <div className="pt-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewImage({
                                    src: ex.image,
                                    caption: `Example ${idx + 1} ER / Table Diagram`,
                                  })
                                }
                                className="group block w-full overflow-hidden rounded-xl border border-sky-200 bg-white p-2 text-left hover:border-sky-400"
                              >
                                <img
                                  src={ex.image}
                                  alt={`Example ${idx + 1}`}
                                  className="max-h-56 w-full object-contain"
                                />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Constraints */}
                {(payload.constraints || []).length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Constraints &amp; Foreign Keys
                    </div>
                    <ul
                      style={codeTextStyle}
                      className="space-y-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 font-mono text-slate-700"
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

                {/* Hint */}
                {payload.hint && (
                  <div className="rounded-xl border border-amber-200/90 bg-amber-50/60">
                    <button
                      type="button"
                      onClick={() => setHintOpen((o) => !o)}
                      className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-bold text-amber-900"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Lightbulb className="h-3.5 w-3.5 text-amber-600" />
                        Hint
                      </span>
                      {hintOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                    {hintOpen && (
                      <div
                        style={bodyTextStyle}
                        className="border-t border-amber-200/70 px-3.5 py-2.5 text-amber-950"
                      >
                        {payload.hint}
                      </div>
                    )}
                  </div>
                )}

                {/* Singaari Progressive Hint Ladder (practice mode) */}
                {practiceMode && <HintLadderPanel bankItemId={question.id} />}
              </div>
            )}
          </div>
        </div>

        {/* Horizontal Resizer */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize SQL problem pane and query editor"
          title="Drag horizontally to resize (double-click to reset)"
          onPointerDown={(e) => {
            e.preventDefault();
            setIsDraggingSplit(true);
          }}
          onDoubleClick={() => setSplitPct(44)}
          className="group hidden w-3 shrink-0 cursor-col-resize items-center justify-center lg:flex"
        >
          <div
            className={`flex h-16 w-2 items-center justify-center rounded-full transition-all ${
              isDraggingSplit
                ? "h-24 bg-sky-500 text-white"
                : "bg-sky-100 text-sky-500 group-hover:h-24 group-hover:bg-sky-300 group-hover:text-sky-900"
            }`}
          >
            <GripVertical className="h-3.5 w-3.5" />
          </div>
        </div>

        {/* RIGHT PANE: SQL Editor + Side-by-Side Query Console */}
        <div
          ref={rightPaneRef}
          style={isDesktop ? { width: `calc(${100 - splitPct}% - 6px)` } : undefined}
          className={`${
            mobilePane === "editor" || mobilePane === "results" ? "flex" : "hidden lg:flex"
          } min-h-0 flex-col gap-3 lg:gap-0`}
        >
          {/* SQL Editor Card */}
          <div
            style={
              isDesktop && !consoleExpanded
                ? { height: `calc(${editorPct}% - 6px)` }
                : undefined
            }
            className={`${mobilePane === "results" ? "hidden lg:flex" : "flex"} ${
              consoleExpanded ? "lg:hidden" : "lg:min-h-[200px]"
            } flex-col overflow-hidden rounded-2xl border border-sky-200/80 bg-white shadow-sm`}
          >
            {/* Streamlined Single-Row Editor Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-sky-100 bg-gradient-to-r from-sky-50/80 via-white to-blue-50/60 px-2.5 py-2 sm:gap-2 sm:px-3">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-2 py-1 font-mono text-[11px] font-bold text-sky-900 shadow-2xs sm:px-2.5 sm:text-xs">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isReady ? "bg-emerald-500" : "animate-pulse bg-amber-500"
                    }`}
                  />
                  query.sql
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
                <button
                  type="button"
                  onClick={handleFormatSql}
                  disabled={isBusy}
                  title="Format SQL"
                  aria-label="Format SQL"
                  className="inline-flex h-8 items-center gap-1 rounded-xl border border-slate-200/90 bg-white px-2 text-xs font-semibold text-slate-600 transition-colors hover:border-sky-200 hover:bg-sky-50 hover:text-sky-800 disabled:opacity-40"
                >
                  <Wand2 className="h-3.5 w-3.5 text-sky-600" />
                  <span className="hidden xl:inline">Format</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={isBusy}
                  title="Reset query to starter template"
                  aria-label="Reset SQL query"
                  className="inline-flex h-8 items-center gap-1 rounded-xl border border-slate-200/90 bg-white px-2 text-xs font-semibold text-slate-600 transition-colors hover:border-sky-200 hover:bg-sky-50 hover:text-sky-800 disabled:opacity-40"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden xl:inline">Reset</span>
                </button>

                <span className="mx-0.5 hidden h-4 w-px bg-slate-200 sm:inline-block" />

                {isBusy ? (
                  <Button variant="danger" size="sm" onClick={stopExecution}>
                    <Square className="h-3.5 w-3.5" />
                    Stop
                  </Button>
                ) : (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={!isReady}
                      onClick={handleRunScratch}
                      aria-label="Preview query output"
                      title="Preview your SQL output on the active sample database"
                      className="px-2 sm:px-3"
                    >
                      <Terminal className="h-3.5 w-3.5 text-sky-700" />
                      <span className="hidden sm:inline">Preview</span>
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!isReady}
                      loading={runningMode === "sample"}
                      onClick={() => executeTests("sample")}
                      title="Run Sample Datasets (Ctrl + ')"
                      className="px-2.5 sm:px-3"
                    >
                      <Play className="h-3.5 w-3.5 text-sky-600" />
                      <span>Run<span className="hidden sm:inline"> Sample</span></span>
                      <kbd className="hidden rounded border border-sky-200 bg-sky-50 px-1 py-0.5 font-mono text-[10px] font-semibold text-sky-700 2xl:inline-flex">
                        Ctrl+'
                      </kbd>
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={!isReady}
                      loading={runningMode === "all"}
                      onClick={() => executeTests("all")}
                      title="Submit & Match All Datasets (Ctrl + Enter)"
                      className="px-2.5 sm:px-3"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Submit</span>
                      <kbd className="hidden rounded border border-white/30 bg-white/15 px-1 py-0.5 font-mono text-[10px] font-semibold text-white 2xl:inline-flex">
                        Ctrl+Enter
                      </kbd>
                    </Button>
                  </>
                )}
              </div>
            </div>

            <div
              data-coding-editor-area="true"
              className="h-[min(54dvh,380px)] min-h-[240px] w-full min-w-0 max-w-full overflow-hidden sm:h-[380px] lg:h-auto lg:flex-1 lg:min-h-0"
            >
              <Editor
                height="100%"
                defaultLanguage="sql"
                language="sql"
                theme="sai-light"
                value={code}
                beforeMount={defineLightSqlTheme}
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
                  minimap: { enabled: false },
                  glyphMargin: false,
                  folding: isDesktop,
                  lineNumbersMinChars: isDesktop ? 4 : 2,
                  lineDecorationsWidth: isDesktop ? 10 : 4,
                  overviewRulerLanes: isDesktop ? 2 : 0,
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  tabSize: 2,
                  padding: { top: 10, bottom: 10 },
                  smoothScrolling: true,
                  fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
                }}
              />
            </div>
          </div>

          {/* Vertical Resizer */}
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize SQL editor and result console vertically"
            title="Drag vertically to resize (double-click to reset)"
            onPointerDown={(e) => {
              e.preventDefault();
              setIsDraggingVertical(true);
            }}
            onDoubleClick={() => setEditorPct(56)}
            className="group hidden h-3 shrink-0 cursor-row-resize items-center justify-center lg:flex"
          >
            <div
              className={`flex h-2 w-16 items-center justify-center rounded-full transition-all ${
                isDraggingVertical
                  ? "w-24 bg-sky-500 text-white"
                  : "bg-sky-100 text-sky-500 group-hover:w-24 group-hover:bg-sky-300 group-hover:text-sky-900"
              }`}
            >
              <GripHorizontal className="h-3.5 w-3.5" />
            </div>
          </div>

          {/* Results & Console Card */}
          <div
            style={
              isDesktop && !consoleExpanded
                ? { height: `calc(${100 - editorPct}% - 6px)` }
                : undefined
            }
            className={`${mobilePane === "editor" ? "hidden lg:flex" : "flex"} ${
              consoleExpanded ? "lg:flex-1" : "lg:min-h-[160px]"
            } relative flex-col overflow-hidden rounded-2xl border border-sky-200/80 bg-white shadow-sm`}
          >
            {isBusy && execProgress && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-white/95 p-6 text-center backdrop-blur-xs">
                <Loader2 className="h-7 w-7 animate-spin text-sky-600" />
                <p className="mt-3 text-sm font-bold text-slate-900">
                  {runningMode === "all"
                    ? "Evaluating Against Reference Solution..."
                    : runningMode === "scratch"
                    ? "Running Preview Query..."
                    : "Evaluating Sample Datasets..."}
                </p>
                <p className="mt-1 font-mono text-xs text-slate-600">{execProgress.message}</p>
                {execProgress.total > 0 && (
                  <div className="mt-3 w-full max-w-xs space-y-1">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-sky-100">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-500 to-blue-600 transition-all duration-200"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-100 bg-gradient-to-r from-sky-50/70 via-white to-white px-3 py-2">
              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-sky-200/70 bg-sky-50/50 p-0.5">
                {[
                  { id: "cases", label: `Testcases (${sampleTestCases.length})` },
                  { id: "scratch", label: "Query Output" },
                  { id: "output", label: "Messages" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setConsoleTab(tab.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                      consoleTab === tab.id
                        ? "bg-white text-sky-700 shadow-xs ring-1 ring-sky-200/80"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                {submissionSummary && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      submissionSummary.passed === submissionSummary.total
                        ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border border-amber-200 bg-amber-50 text-amber-800"
                    }`}
                  >
                    Matched: {submissionSummary.passed}/{submissionSummary.total}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setConsoleExpanded((e) => !e)}
                  title={consoleExpanded ? "Restore split console" : "Expand console"}
                  aria-label={consoleExpanded ? "Restore split console" : "Expand console"}
                  className="hidden rounded-lg border border-transparent p-1 text-slate-400 transition-colors hover:border-sky-200 hover:bg-sky-50 hover:text-sky-700 lg:inline-flex"
                >
                  {consoleExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 text-xs">
              {consoleTab === "cases" && (
                <div className="space-y-3">
                  {submissionSummary && localRunState?.mode === "all" && (
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 ${
                        submissionSummary.passed === submissionSummary.total
                          ? "border-emerald-200 bg-emerald-50/90"
                          : "border-rose-200 bg-rose-50/90"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 font-bold text-slate-900">
                        {submissionSummary.passed === submissionSummary.total ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <XCircle className="h-4 w-4 text-rose-600" />
                        )}
                        {submissionSummary.status} — {submissionSummary.passed} /{" "}
                        {submissionSummary.total} dataset(s) matched
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-slate-600">
                        Failed: {submissionSummary.failed}
                      </span>
                    </div>
                  )}

                  {submissionSummary && localRunState?.mode === "all" && submissionSummary.passed === submissionSummary.total && (codeReviewTip.loading || codeReviewTip.text) && (
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/80 px-3.5 py-2.5 text-xs text-indigo-950">
                      <div className="flex items-center gap-1.5 font-extrabold text-indigo-800">
                        <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                        Singaari Code Review Tip
                      </div>
                      <p className="mt-1 leading-relaxed">
                        {codeReviewTip.loading
                          ? "Singaari is looking over your query for one small polish tip..."
                          : codeReviewTip.text}
                      </p>
                    </div>
                  )}

                  {localRunState?.error?.message && (
                    <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-3 font-mono text-rose-800">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold">PostgreSQL Error</div>
                        <button
                          type="button"
                          disabled={errorHelp.loading}
                          onClick={() => handleExplainSqlError(localRunState.error.message)}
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
                      <div className="mt-1 whitespace-pre-wrap">{localRunState.error.message}</div>
                      {(errorHelp.text || errorHelp.error) && (
                        <div className="rounded-lg border border-indigo-200 bg-white px-3 py-2 font-sans text-xs text-slate-800">
                          <div className="font-extrabold text-indigo-800">Singaari says</div>
                          <p className="mt-1 whitespace-pre-wrap leading-relaxed">
                            {errorHelp.error || errorHelp.text}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {displayedSampleList.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {displayedSampleList.map((tc, idx) => {
                        const hasRes = sampleResults.length > 0 && tc.passed !== undefined;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setSelectedCaseIdx(idx)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                              selectedCaseIdx === idx
                                ? "border-sky-400 bg-sky-50 text-sky-900 shadow-2xs"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                            }`}
                          >
                            {hasRes ? (
                              tc.passed ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5 text-rose-600" />
                              )
                            ) : (
                              <span className="h-2 w-2 rounded-full bg-slate-300" />
                            )}
                            <span>{tc.label || `Sample ${idx + 1}`}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {displayedCase && (
                    <div className="space-y-3">
                      {displayedCase.reason && (
                        <div
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 font-medium ${
                            displayedCase.passed
                              ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
                              : "border-rose-200 bg-rose-50/70 text-rose-900"
                          }`}
                        >
                          <span>{displayedCase.reason}</span>
                          {!displayedCase.passed &&
                            displayedCase.diff &&
                            ((displayedCase.diff.mismatchedActualColumns?.length || 0) > 0 ||
                              (displayedCase.diff.mismatchedExpectedColumns?.length || 0) > 0 ||
                              (displayedCase.diff.mismatchedActualRows?.length || 0) > 0 ||
                              (displayedCase.diff.mismatchedExpectedRows?.length || 0) > 0) && (
                              <span className="inline-flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide">
                                {(displayedCase.diff.mismatchedActualColumns?.length || 0) > 0 ||
                                (displayedCase.diff.mismatchedExpectedColumns?.length || 0) > 0 ? (
                                  <span className="rounded bg-rose-200/80 px-1.5 py-0.5 text-rose-900">
                                    Highlighted columns differ
                                  </span>
                                ) : null}
                                {(displayedCase.diff.mismatchedActualRows?.length || 0) > 0 ||
                                (displayedCase.diff.mismatchedExpectedRows?.length || 0) > 0 ? (
                                  <span className="rounded bg-amber-200/80 px-1.5 py-0.5 text-amber-950">
                                    Highlighted rows differ
                                  </span>
                                ) : null}
                              </span>
                            )}
                        </div>
                      )}

                      {(displayedCase.actual || displayedCase.expected) ? (
                        <div
                          className={`grid gap-3 ${
                            displayedCase.actual && displayedCase.expected
                              ? "grid-cols-1 xl:grid-cols-2"
                              : "grid-cols-1"
                          }`}
                        >
                          {displayedCase.actual && (
                            <div className="min-w-0 space-y-1.5 rounded-xl border border-sky-200/80 bg-sky-50/25 p-2.5">
                              <div className="flex items-center justify-between px-0.5 text-[11px] font-bold uppercase tracking-wider text-sky-900">
                                <span>Your Query Output</span>
                                <span className="font-mono text-[10px] font-semibold text-slate-500">
                                  {(displayedCase.actual.rows || []).length} rows
                                  {(displayedCase.diff?.mismatchedActualRows?.length || 0) > 0 &&
                                    ` • ${displayedCase.diff.mismatchedActualRows.length} mismatched`}
                                </span>
                              </div>
                              <SqlDataGrid
                                fields={displayedCase.actual.fields}
                                rows={displayedCase.actual.rows}
                                compact
                                fontSize={fontSizePx}
                                emptyMessage="Your query returned 0 rows."
                                mismatchColumns={displayedCase.diff?.mismatchedActualColumns || []}
                                mismatchRows={displayedCase.diff?.mismatchedActualRows || []}
                                mismatchCells={displayedCase.diff?.mismatchedActualCells || null}
                                mismatchTone="actual"
                              />
                            </div>
                          )}

                          {displayedCase.expected && (
                            <div className="min-w-0 space-y-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50/25 p-2.5">
                              <div className="flex items-center justify-between px-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                                <span>Expected Output</span>
                                <span className="font-mono text-[10px] font-semibold text-emerald-700">
                                  {(displayedCase.expected.rows || []).length} rows
                                  {(displayedCase.diff?.mismatchedExpectedRows?.length || 0) > 0 &&
                                    ` • ${displayedCase.diff.mismatchedExpectedRows.length} mismatched`}
                                </span>
                              </div>
                              <SqlDataGrid
                                fields={
                                  displayedCase.expected.fields ||
                                  displayedCase.expected.columns ||
                                  []
                                }
                                rows={displayedCase.expected.rows || []}
                                compact
                                fontSize={fontSizePx}
                                emptyMessage="Expected 0 rows."
                                mismatchColumns={displayedCase.diff?.mismatchedExpectedColumns || []}
                                mismatchRows={displayedCase.diff?.mismatchedExpectedRows || []}
                                mismatchCells={displayedCase.diff?.mismatchedExpectedCells || null}
                                mismatchTone="expected"
                              />
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-sky-200 bg-sky-50/30 px-3.5 py-3 text-slate-600">
                          <span>Run a sample check or preview your SQL query to compare output tables.</span>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={!isReady}
                            onClick={() => executeTests("sample")}
                          >
                            <Play className="h-3.5 w-3.5 text-sky-600" />
                            Run Sample
                          </Button>
                        </div>
                      )}

                      {(displayedCase.seedSql || displayedCase.seed_sql) &&
                        (displayedCase.seedSql || displayedCase.seed_sql).length <= 6000 && (
                          <details className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                            <summary className="cursor-pointer font-semibold text-slate-600">
                              View Dataset Seed SQL
                            </summary>
                            <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-slate-700">
                              {displayedCase.seedSql || displayedCase.seed_sql}
                            </pre>
                          </details>
                        )}
                    </div>
                  )}
                </div>
              )}

              {consoleTab === "scratch" && (
                <div className="space-y-3">
                  {!scratchState ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-sky-200 bg-sky-50/30 px-4 py-5">
                      <div>
                        <p className="font-semibold text-slate-800">No preview output yet</p>
                        <p className="mt-0.5 text-slate-500">
                          Run your current SQL query on the active sample database without submitting.
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={!isReady}
                        onClick={handleRunScratch}
                      >
                        <Terminal className="h-3.5 w-3.5 text-sky-600" />
                        Preview Query
                      </Button>
                    </div>
                  ) : scratchState.error ? (
                    <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-3 font-mono text-rose-800">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold">PostgreSQL Error</div>
                        <button
                          type="button"
                          disabled={errorHelp.loading}
                          onClick={() => handleExplainSqlError(scratchState.error.message)}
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
                      <div className="mt-1 whitespace-pre-wrap">{scratchState.error.message}</div>
                      {(errorHelp.text || errorHelp.error) && (
                        <div className="rounded-lg border border-indigo-200 bg-white px-3 py-2 font-sans text-xs text-slate-800">
                          <div className="font-extrabold text-indigo-800">Singaari says</div>
                          <p className="mt-1 whitespace-pre-wrap leading-relaxed">
                            {errorHelp.error || errorHelp.text}
                          </p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-slate-600">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Executed cleanly ({scratchState.rows?.length || 0} rows)
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold">
                          {scratchState.totalDurationMs || 0} ms
                        </span>
                      </div>
                      <SqlDataGrid
                        fields={scratchState.fields}
                        rows={scratchState.rows}
                        compact
                        fontSize={fontSizePx}
                        emptyMessage="Statement executed successfully (0 rows returned)."
                      />
                    </div>
                  )}
                </div>
              )}

              {consoleTab === "output" && (
                <div className="space-y-2 font-mono">
                  {(localRunState?.messages || scratchState?.messages || []).length === 0 &&
                  !localRunState?.error &&
                  !scratchState?.error ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-5 font-sans text-slate-500">
                      No PostgreSQL notices or runtime errors yet.
                    </div>
                  ) : (
                    <>
                      {(localRunState?.error || scratchState?.error) && (
                        <div className="space-y-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-800">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-sans text-[11px] font-bold">PostgreSQL Error</span>
                            <button
                              type="button"
                              disabled={errorHelp.loading}
                              onClick={() =>
                                handleExplainSqlError((localRunState?.error || scratchState?.error).message)
                              }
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
                          <div className="whitespace-pre-wrap">
                            {(localRunState?.error || scratchState?.error).message}
                          </div>
                          {(errorHelp.text || errorHelp.error) && (
                            <div className="rounded-lg border border-indigo-200 bg-white px-3 py-2 font-sans text-xs text-slate-800">
                              <div className="font-extrabold text-indigo-800">Singaari says</div>
                              <p className="mt-1 whitespace-pre-wrap leading-relaxed">
                                {errorHelp.error || errorHelp.text}
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                      {(localRunState?.messages || scratchState?.messages || []).map((m, i) => (
                        <div
                          key={i}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-slate-700"
                        >
                          {m}
                        </div>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Verdict Modal */}
      <Modal
        open={Boolean(verdictModal)}
        onClose={() => {
          setConfettiActive(false);
          setVerdictModal(null);
        }}
        title={verdictModal?.isAccepted ? "All Datasets Matched" : "SQL Submission Result"}
        subtitle={
          verdictModal?.isAccepted
            ? "Your query output matched the reference SQL query on every dataset."
            : "Review mismatch details below, refine your query, and resubmit."
        }
        maxWidth="max-w-lg"
      >
        {verdictModal && (
          <div className="space-y-4">
            <div
              className={`flex flex-col items-center rounded-2xl border p-5 text-center ${
                verdictModal.isAccepted
                  ? "border-emerald-200 bg-gradient-to-br from-emerald-50 to-sky-50"
                  : "border-amber-200 bg-gradient-to-br from-amber-50 to-white"
              }`}
            >
              <div
                className={`mb-2 flex h-12 w-12 items-center justify-center rounded-2xl ${
                  verdictModal.isAccepted
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-amber-100 text-amber-700"
                }`}
              >
                {verdictModal.isAccepted ? (
                  <Award className="h-6 w-6" />
                ) : (
                  <AlertTriangle className="h-6 w-6" />
                )}
              </div>
              <p className="text-lg font-bold text-slate-900">
                {verdictModal.passed} / {verdictModal.total} Datasets Passed
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {verdictModal.status}
                {!practiceMode &&
                  ` • Marks: ${verdictModal.marksEarned} / ${verdictModal.maxMarks}`}
              </p>
            </div>

            {verdictModal.firstFailingCase && (
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-900">
                <div className="font-bold">
                  First Mismatch: {verdictModal.firstFailingCase.label}
                </div>
                <p className="mt-1">{verdictModal.firstFailingCase.reason}</p>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              {!verdictModal.isAccepted && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setConfettiActive(false);
                    setVerdictModal(null);
                    setConsoleTab("cases");
                    if (!isDesktop) setMobilePane("results");
                  }}
                >
                  Inspect Output
                </Button>
              )}
              <Button
                onClick={() => {
                  setConfettiActive(false);
                  setVerdictModal(null);
                }}
              >
                {verdictModal.isAccepted ? "Awesome" : "Keep Editing"}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Diagram Zoom Modal */}
      <Modal
        open={Boolean(previewImage)}
        onClose={() => setPreviewImage(null)}
        title={previewImage?.caption || "Schema / Example Diagram"}
        maxWidth="max-w-5xl"
      >
        {previewImage && (
          <div className="flex justify-center rounded-xl border border-sky-200 bg-sky-50/40 p-3">
            <img
              src={previewImage.src}
              alt={previewImage.caption || "Diagram"}
              className="max-h-[78vh] w-auto object-contain"
            />
          </div>
        )}
      </Modal>

      <ConfettiBurst active={confettiActive} />
    </div>
  );
}
