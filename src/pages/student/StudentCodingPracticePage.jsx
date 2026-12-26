import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Circle,
  Clock,
  Code2,
  Database,
  Filter,
  FolderTree,
  GripHorizontal,
  LayoutList,
  Play,
  RotateCcw,
  Search,
  Timer,
} from "lucide-react";
import { studentApi } from "../../services/api";
import { cheerpjRuntime } from "../../engine/cheerpjRuntime";
import PortalLayout from "../../components/layout/PortalLayout";
import TopicProgressSidebar from "../../components/student/TopicProgressSidebar";
import { Badge, Button, Card, Spinner } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";

function difficultyVariant(diff) {
  if (diff === "Easy") return "success";
  if (diff === "Hard") return "danger";
  return "warning";
}

function formatBestTime(seconds) {
  if (seconds === null || seconds === undefined) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

function StatusIndicator({ status }) {
  if (status === "solved") {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700"
        title="All testcases passed"
      >
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
        Solved
      </span>
    );
  }
  if (status === "revisit") {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full border border-purple-200 bg-purple-50 px-2.5 py-0.5 text-xs font-semibold text-purple-700"
        title="Flagged to revisit and practice again"
      >
        <Bookmark className="h-3.5 w-3.5 text-purple-600" />
        Revisit
      </span>
    );
  }
  if (status === "attempted") {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800"
        title="Code edited or partially passed"
      >
        <Clock className="h-3.5 w-3.5 text-amber-600" />
        Attempted
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-500">
      <Circle className="h-3.5 w-3.5 text-slate-400" />
      Unanswered
    </span>
  );
}

function ProblemActionButton({ status, onClick }) {
  if (status === "solved") {
    return (
      <Button size="sm" variant="emerald" onClick={onClick}>
        Solved
      </Button>
    );
  }
  if (status === "revisit") {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-xl border border-purple-500/30 bg-gradient-to-r from-purple-500 to-violet-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition-all duration-150 hover:from-purple-600 hover:to-violet-700 active:scale-[0.98]"
      >
        Revisit
      </button>
    );
  }
  if (status === "attempted") {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-400 px-3 py-1.5 text-xs font-bold text-amber-950 shadow-sm transition-all duration-150 hover:bg-amber-500 active:scale-[0.98]"
      >
        Attempted
      </button>
    );
  }
  return (
    <Button size="sm" variant="primary" onClick={onClick}>
      Solve
    </Button>
  );
}

function RowStatusActions({ question, isUpdating, onStatusChange }) {
  const isRevisit = question.status === "revisit";
  const canReset = question.status !== "unanswered";
  const nextOffRevisit =
    question.total_count > 0 && question.best_passed_count >= question.total_count
      ? "solved"
      : question.attempts_count > 0
      ? "attempted"
      : "unanswered";

  return (
    <div className="inline-flex items-center gap-1">
      <button
        type="button"
        disabled={isUpdating}
        onClick={() => onStatusChange(question, isRevisit ? nextOffRevisit : "revisit")}
        title={isRevisit ? "Remove Revisit status" : "Mark for Revisit"}
        aria-label={isRevisit ? "Remove Revisit status" : "Mark for Revisit"}
        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors disabled:opacity-50 ${
          isRevisit
            ? "border-purple-300 bg-purple-100 text-purple-700 hover:bg-purple-200"
            : "border-slate-200 bg-white text-slate-400 hover:border-purple-200 hover:bg-purple-50 hover:text-purple-700"
        }`}
      >
        <Bookmark className="h-3.5 w-3.5" />
      </button>
      {canReset && (
        <button
          type="button"
          disabled={isUpdating}
          onClick={() => onStatusChange(question, "unanswered")}
          title="Reset to Unsolved (clear saved code)"
          aria-label="Reset to Unsolved"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

const DB_DISPLAY_NAMES = {
  student_management: "Student Management DB",
  employee_management: "Employee Management DB",
  ecommerce: "E-commerce DB",
  hospital: "Hospital Management DB",
  banking: "Banking DB",
  custom: "Custom Schema DDL",
};

function formatDbLabel(dbKey, dbName) {
  if (dbName) return dbName;
  const k = String(dbKey || "").trim().toLowerCase();
  if (!k) return "Custom Schema";
  return DB_DISPLAY_NAMES[k] || k;
}

export default function StudentCodingPracticePage({ mode = "coding" }) {
  const isSqlMode = mode === "sql";
  const navigate = useNavigate();
  const { addToast } = useToast();

  // Gently pre-warm the Java 17 CheerpJ runtime while the student browses problems
  // so the editor feels ready immediately upon opening a coding challenge.
  useEffect(() => {
    if (isSqlMode || cheerpjRuntime.isReady()) return undefined;
    let cancelled = false;
    const startWarm = () => {
      if (!cancelled) {
        cheerpjRuntime.initRuntime().catch(() => {});
      }
    };
    if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(startWarm, { timeout: 1200 });
      return () => {
        cancelled = true;
        window.cancelIdleCallback(id);
      };
    }
    const timer = window.setTimeout(startWarm, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isSqlMode]);

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    summary: {
      total: 0,
      solved: 0,
      attempted: 0,
      revisit: 0,
      unanswered: 0,
      easy_total: 0,
      easy_solved: 0,
      medium_total: 0,
      medium_solved: 0,
      hard_total: 0,
      hard_solved: 0,
    },
    topics: [],
    available_filters: { topics: [], difficulties: ["Easy", "Medium", "Hard"], databases: [] },
    questions: [],
  });
  const [updatingStatusId, setUpdatingStatusId] = useState(null);

  // Filters & view mode ("topics" default!)
  const [selectedTopic, setSelectedTopic] = useState("all");
  const [selectedDifficulty, setSelectedDifficulty] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [selectedDatabase, setSelectedDatabase] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [viewMode, setViewMode] = useState("topics");
  const [expandedTopics, setExpandedTopics] = useState({});
  const [expandedDiffs, setExpandedDiffs] = useState({});

  // Open/Closeable & Vertically Resizable Topics Bar
  const [topicsBarOpen, setTopicsBarOpen] = useState(false);
  const [topicsBarHeight, setTopicsBarHeight] = useState(104);
  const [isDraggingTopicsBar, setIsDraggingTopicsBar] = useState(false);
  const topicsBarStartRef = useRef({ y: 0, height: 104 });

  const startTopicsResize = (e) => {
    e.preventDefault();
    topicsBarStartRef.current = { y: e.clientY, height: topicsBarHeight };
    setIsDraggingTopicsBar(true);
    const onMove = (moveEvt) => {
      const deltaY = moveEvt.clientY - topicsBarStartRef.current.y;
      const next = Math.min(340, Math.max(58, topicsBarStartRef.current.height + deltaY));
      setTopicsBarHeight(next);
    };
    const onUp = () => {
      setIsDraggingTopicsBar(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const fetchPractice = useCallback(async () => {
    setLoading(true);
    try {
      const res = await studentApi.listPracticeQuestions({
        question_type: isSqlMode ? "sql" : "coding",
        database_key: isSqlMode ? selectedDatabase : undefined,
        topic: selectedTopic,
        difficulty: selectedDifficulty,
        status_filter: selectedStatus,
        search: searchTerm,
      });
      setData(res);
    } catch (err) {
      addToast(
        err.message ||
          (isSqlMode ? "Failed to load SQL practice bank." : "Failed to load coding practice bank."),
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [isSqlMode, selectedDatabase, selectedTopic, selectedDifficulty, selectedStatus, searchTerm, addToast]);

  useEffect(() => {
    setSelectedTopic("all");
    setSelectedDifficulty("all");
    setSelectedStatus("all");
    setSelectedDatabase("all");
    setSearchTerm("");
    setExpandedTopics({});
    setExpandedDiffs({});
  }, [mode]);

  useEffect(() => {
    const t = setTimeout(() => {
      fetchPractice();
    }, 150);
    return () => clearTimeout(t);
  }, [fetchPractice]);

  const activeTopicStats = useMemo(() => {
    if (selectedTopic === "all") return data.summary;
    const found = (data.topics || []).find((t) => t.topic === selectedTopic);
    return found || data.summary;
  }, [selectedTopic, data]);

  const hasActiveFilters =
    selectedTopic !== "all" ||
    selectedDifficulty !== "all" ||
    selectedStatus !== "all" ||
    (isSqlMode && selectedDatabase !== "all") ||
    searchTerm.trim().length > 0;

  const resetFilters = () => {
    setSelectedTopic("all");
    setSelectedDifficulty("all");
    setSelectedStatus("all");
    setSelectedDatabase("all");
    setSearchTerm("");
  };

  const handleSelectTopic = (topicName) => {
    setSelectedTopic(topicName);
    if (topicName !== "all") {
      setExpandedTopics((prev) => ({ ...prev, [topicName]: true }));
    }
  };

  const visibleQuestions = useMemo(() => data.questions || [], [data.questions]);

  const groupedByTopic = useMemo(() => {
    const map = new Map();
    for (const q of visibleQuestions) {
      if (!map.has(q.topic)) {
        map.set(q.topic, []);
      }
      map.get(q.topic).push(q);
    }
    return Array.from(map.entries());
  }, [visibleQuestions]);

  // Exact queue order matching visual layout:
  // By Topic -> each Topic ordered Easy -> Medium -> Hard -> Admin practice_order
  // All Problems -> displayed table order (also canonical Topic -> Easy/Medium/Hard -> practice_order)
  const orderedQuestions = useMemo(() => {
    if (viewMode === "list") return visibleQuestions;
    const list = [];
    for (const [, items] of groupedByTopic) {
      for (const diff of ["Easy", "Medium", "Hard"]) {
        for (const q of items) {
          if (q.difficulty === diff) list.push(q);
        }
      }
    }
    return list;
  }, [viewMode, visibleQuestions, groupedByTopic]);

  const queueIds = useMemo(() => orderedQuestions.map((q) => q.id), [orderedQuestions]);

  const nextUnsolvedQuestion = useMemo(() => {
    return (
      orderedQuestions.find((q) => q.status !== "solved") ||
      orderedQuestions[0] ||
      null
    );
  }, [orderedQuestions]);

  const baseSolveRoute = isSqlMode ? "/student/sql-practice" : "/student/practice";

  const openProblem = (questionId) => {
    navigate(`${baseSolveRoute}/${questionId}`, {
      state: { queueIds },
    });
  };

  const handleStatusChange = async (question, nextStatus) => {
    setUpdatingStatusId(question.id);
    try {
      await studentApi.updatePracticeStatus(question.id, nextStatus);
      await fetchPractice();
      if (nextStatus === "revisit") {
        addToast(`"${question.title}" marked for Revisit.`, "info");
      } else if (nextStatus === "unanswered") {
        addToast(`"${question.title}" reset to Unsolved.`, "success");
      } else {
        addToast(`Status updated to ${nextStatus}.`, "success");
      }
    } catch (err) {
      addToast(err.message || "Failed to update problem status.", "error");
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const ArenaIcon = isSqlMode ? Database : Code2;

  return (
    <PortalLayout
      title={isSqlMode ? "SQL Practice Arena" : "Coding Practice Arena"}
      subtitle={
        isSqlMode
          ? "Practice PostgreSQL queries grouped by Topic and Difficulty with predefined multi-table DBs and auto-timed challenges."
          : "Browse problems grouped by Topic and Difficulty with progress rings and auto-timed challenges."
      }
      actions={
        nextUnsolvedQuestion && (
          <Button onClick={() => openProblem(nextUnsolvedQuestion.id)}>
            <Play className="h-4 w-4" />
            {isSqlMode ? "Solve Next SQL Query" : "Solve Next Challenge"}
          </Button>
        )
      }
    >
      <div className="space-y-4">
        {/* Open / Closeable & Vertically Resizable Topic Explorer Bar */}
        {data.topics.length > 0 && (
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-white via-sky-50/60 to-blue-50/50 px-4 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <ArenaIcon className="h-4 w-4 shrink-0 text-sky-600" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Topic Filter Bar ({data.topics.length} Topics)
                </span>
                {selectedTopic !== "all" && (
                  <Badge variant="info">Active: {selectedTopic}</Badge>
                )}
              </div>

              <div className="flex items-center gap-2">
                {selectedTopic !== "all" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleSelectTopic("all")}
                  >
                    Clear Topic
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setTopicsBarOpen((o) => !o)}
                  aria-expanded={topicsBarOpen}
                >
                  {topicsBarOpen ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5 text-sky-600" />
                      Close Topics
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5 text-sky-600" />
                      Open Topics
                    </>
                  )}
                </Button>
              </div>
            </div>

            {topicsBarOpen && (
              <>
                <div
                  style={{ height: `${topicsBarHeight}px` }}
                  className={`overflow-y-auto border-t border-sky-100 bg-white/90 px-4 py-3 ${
                    isDraggingTopicsBar ? "select-none" : ""
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectTopic("all")}
                      className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all ${
                        selectedTopic === "all"
                          ? "border-sky-500 bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-sm"
                          : "border-sky-100 bg-sky-50/50 text-slate-700 hover:border-sky-300 hover:bg-sky-50"
                      }`}
                    >
                      <span>All Topics</span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                          selectedTopic === "all"
                            ? "bg-white/20 text-white"
                            : "border border-sky-200/80 bg-white text-sky-800"
                        }`}
                      >
                        {data.summary.solved}/{data.summary.total}
                      </span>
                    </button>

                    {data.topics.map((tStat) => {
                      const isActive = selectedTopic === tStat.topic;
                      return (
                        <button
                          key={tStat.topic}
                          type="button"
                          onClick={() => handleSelectTopic(tStat.topic)}
                          className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                            isActive
                              ? "border-sky-500 bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-sm"
                              : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50/60"
                          }`}
                        >
                          <span>{tStat.topic}</span>
                          <span
                            className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                              isActive
                                ? "bg-white/20 text-white"
                                : "border border-sky-100 bg-sky-50 text-sky-800"
                            }`}
                          >
                            {tStat.solved}/{tStat.total}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Bottom Vertical Resize Handle */}
                <div
                  role="separator"
                  tabIndex={0}
                  aria-orientation="horizontal"
                  aria-label="Resize topic bar height vertically"
                  title="Drag vertically to resize topic bar height (double-click to reset)"
                  onPointerDown={startTopicsResize}
                  onDoubleClick={() => setTopicsBarHeight(104)}
                  style={{ touchAction: "none" }}
                  className={`flex h-3.5 w-full cursor-row-resize items-center justify-center border-t border-sky-100 transition-colors ${
                    isDraggingTopicsBar
                      ? "bg-sky-100 text-sky-700"
                      : "bg-sky-50/50 text-sky-400 hover:bg-sky-100 hover:text-sky-700"
                  }`}
                >
                  <GripHorizontal className="h-3.5 w-4" />
                </div>
              </>
            )}
          </Card>
        )}

        {/* Main 2-Column Hybrid Layout (Topic Progress Ring + Topic/Difficulty Explorer) */}
        <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
          {/* Left Panel (below problem list on mobile so problems appear immediately): Focused Topic Progress & Difficulty Breakdown */}
          <div className="order-2 lg:order-1">
            <TopicProgressSidebar
              title={
                selectedTopic === "all"
                  ? isSqlMode
                    ? "All SQL Problems"
                    : "All DSA Problems"
                  : selectedTopic
              }
              stats={activeTopicStats}
              itemLabel={isSqlMode ? "SQL problem" : "coding problem"}
              hasNextUnsolved={Boolean(nextUnsolvedQuestion)}
              onStartNext={() => nextUnsolvedQuestion && openProblem(nextUnsolvedQuestion.id)}
            />
          </div>

          {/* Right Panel: Filter Bar + Default By Topic / Problems Workspace (shown FIRST on mobile) */}
          <div className="order-1 min-w-0 space-y-3 sm:space-y-4 lg:order-2">
            {/* Compact Mobile Mastery Bar (full ring sidebar sits below problem list on <lg) */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-sky-200/80 bg-white/95 px-3.5 py-2.5 shadow-xs lg:hidden">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-xs font-bold text-slate-900">
                    {selectedTopic === "all"
                      ? isSqlMode
                        ? "All SQL Problems"
                        : "All DSA Problems"
                      : selectedTopic}
                  </span>
                  <span className="rounded-full bg-sky-100 px-2 py-0.5 font-mono text-[11px] font-bold text-sky-800">
                    {activeTopicStats?.solved ?? 0}/{activeTopicStats?.total ?? 0} solved
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[10px] font-semibold">
                  <span className="text-emerald-700">
                    E {activeTopicStats?.easy_solved ?? 0}/{activeTopicStats?.easy_total ?? 0}
                  </span>
                  <span className="text-amber-700">
                    M {activeTopicStats?.medium_solved ?? 0}/{activeTopicStats?.medium_total ?? 0}
                  </span>
                  <span className="text-rose-700">
                    H {activeTopicStats?.hard_solved ?? 0}/{activeTopicStats?.hard_total ?? 0}
                  </span>
                </div>
              </div>
              {nextUnsolvedQuestion && (
                <Button
                  size="sm"
                  onClick={() => openProblem(nextUnsolvedQuestion.id)}
                  className="shrink-0"
                >
                  <Play className="h-3.5 w-3.5" />
                  Next
                </Button>
              )}
            </div>

            {/* Search, Filters & View Toggle */}
            <Card className="p-3 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-100 pb-3">
                <div className="flex items-center gap-2">
                  <Filter className="h-4 w-4 text-sky-600" />
                  <h3 className="text-sm font-bold text-slate-900">Filter Problems</h3>
                  <Badge variant="info">{visibleQuestions.length} shown</Badge>
                </div>

                <div className="flex items-center gap-2">
                  {hasActiveFilters && (
                    <Button variant="ghost" size="sm" onClick={resetFilters}>
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset
                    </Button>
                  )}
                  <div className="inline-flex rounded-xl border border-sky-200 bg-sky-50/70 p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode("topics")}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all ${
                        viewMode === "topics"
                          ? "bg-white text-sky-800 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <FolderTree className="h-3.5 w-3.5" />
                      By Topic
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("list")}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all ${
                        viewMode === "list"
                          ? "bg-white text-sky-800 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <LayoutList className="h-3.5 w-3.5" />
                      All Problems
                    </button>
                  </div>
                </div>
              </div>

              <div
                className={`mt-3 grid grid-cols-2 gap-2 sm:gap-2.5 ${
                  isSqlMode ? "xl:grid-cols-6" : "xl:grid-cols-5"
                }`}
              >
                {/* Search */}
                <div className="relative col-span-2 xl:col-span-2">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder={isSqlMode ? "Search SQL query title or topic..." : "Search problem title or topic..."}
                    className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs font-medium text-slate-900 placeholder-slate-400 focus:border-sky-500 focus:outline-none"
                  />
                </div>

                {/* SQL Database Filter (SQL mode only) */}
                {isSqlMode && (
                  <select
                    aria-label="Filter by database"
                    value={selectedDatabase}
                    onChange={(e) => setSelectedDatabase(e.target.value)}
                    className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 focus:border-sky-500 focus:outline-none sm:px-3"
                  >
                    <option value="all">All Databases</option>
                    {(data.available_filters?.databases || []).map((dbKey) => (
                      <option key={dbKey} value={dbKey}>
                        {formatDbLabel(dbKey)}
                      </option>
                    ))}
                  </select>
                )}

                {/* Topic Filter */}
                <select
                  aria-label="Filter by topic"
                  value={selectedTopic}
                  onChange={(e) => handleSelectTopic(e.target.value)}
                  className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 focus:border-sky-500 focus:outline-none sm:px-3"
                >
                  <option value="all">All Topics</option>
                  {(data.available_filters?.topics || []).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>

                {/* Difficulty Filter */}
                <select
                  aria-label="Filter by difficulty"
                  value={selectedDifficulty}
                  onChange={(e) => setSelectedDifficulty(e.target.value)}
                  className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 focus:border-sky-500 focus:outline-none sm:px-3"
                >
                  <option value="all">All Levels</option>
                  <option value="Easy">Easy (10 min)</option>
                  <option value="Medium">Medium (20 min)</option>
                  <option value="Hard">Hard (50 min)</option>
                </select>

                {/* Status Filter */}
                <select
                  aria-label="Filter by solve status"
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className={`w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 focus:border-sky-500 focus:outline-none sm:px-3 ${
                    isSqlMode ? "col-span-2 xl:col-span-1" : "col-span-2 sm:col-span-1 xl:col-span-1"
                  }`}
                >
                  <option value="all">All Status</option>
                  <option value="solved">Solved</option>
                  <option value="revisit">Revisit</option>
                  <option value="attempted">Attempted</option>
                  <option value="unanswered">Unanswered</option>
                </select>
              </div>
            </Card>

            {/* Content Area */}
            {loading ? (
              <Card className="p-12">
                <Spinner label={isSqlMode ? "Loading SQL practice bank..." : "Loading coding practice bank..."} />
              </Card>
            ) : visibleQuestions.length === 0 ? (
              <Card className="p-10 text-center">
                <ArenaIcon className="mx-auto mb-3 h-10 w-10 text-sky-300" />
                <p className="text-base font-bold text-slate-800">
                  {data.summary.total === 0
                    ? isSqlMode
                      ? "No SQL questions in the Question Bank yet"
                      : "No coding questions in the Question Bank yet"
                    : isSqlMode
                    ? "No SQL questions match your filters"
                    : "No coding questions match your filters"}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {data.summary.total === 0
                    ? isSqlMode
                      ? "Ask your admin to add PostgreSQL SQL questions to the Question Bank to begin practicing."
                      : "Ask your admin to add Java coding questions to the Question Bank to begin practicing."
                    : "Try clearing or adjusting your difficulty, topic, or status filter."}
                </p>
                {hasActiveFilters && (
                  <Button variant="secondary" size="sm" onClick={resetFilters} className="mt-4">
                    Clear All Filters
                  </Button>
                )}
              </Card>
            ) : viewMode === "topics" ? (
              /* Nested Topic -> Easy / Medium / Hard Accordions */
              <div className="space-y-3">
                {groupedByTopic.map(([topicName, items]) => {
                  const topicMeta = data.topics.find((t) => t.topic === topicName);
                  const isTopicOpen = Boolean(expandedTopics[topicName]);
                  const solvedInGroup = items.filter((q) => q.status === "solved").length;
                  const pct = items.length > 0 ? Math.round((solvedInGroup / items.length) * 100) : 0;

                  return (
                    <Card key={topicName} className="overflow-hidden">
                      <button
                        type="button"
                        aria-expanded={isTopicOpen}
                        onClick={() =>
                          setExpandedTopics((prev) => ({
                            ...prev,
                            [topicName]: !isTopicOpen,
                          }))
                        }
                        className="flex w-full flex-col gap-2 bg-gradient-to-r from-white via-sky-50/40 to-blue-50/40 px-3 py-3 text-left transition-colors hover:from-sky-50/70 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-4 sm:py-3.5"
                      >
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                          {isTopicOpen ? (
                            <ChevronDown className="h-4 w-4 shrink-0 text-sky-600" />
                          ) : (
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                          )}
                          <span className="truncate text-sm font-bold text-slate-900">
                            {topicName}
                          </span>
                          {topicMeta && (
                            <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
                              <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700">
                                <span className="sm:hidden">E:</span>
                                <span className="hidden sm:inline">Easy: </span>
                                {topicMeta.easy_solved}/{topicMeta.easy_total}
                              </span>
                              <span className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-800">
                                <span className="sm:hidden">M:</span>
                                <span className="hidden sm:inline">Medium: </span>
                                {topicMeta.medium_solved}/{topicMeta.medium_total}
                              </span>
                              <span className="rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-700">
                                <span className="sm:hidden">H:</span>
                                <span className="hidden sm:inline">Hard: </span>
                                {topicMeta.hard_solved}/{topicMeta.hard_total}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="hidden h-2 w-24 overflow-hidden rounded-full bg-sky-100 sm:block">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="font-mono text-xs font-bold text-sky-800">
                            {solvedInGroup} of {items.length} solved
                          </span>
                        </div>
                      </button>

                      {isTopicOpen && (
                        <div className="divide-y divide-sky-100 border-t border-sky-100 bg-slate-50/40">
                          {["Easy", "Medium", "Hard"].map((diffGroup) => {
                            const diffItems = items.filter((q) => q.difficulty === diffGroup);
                            if (diffItems.length === 0) return null;
                            const diffKey = `${topicName}::${diffGroup}`;
                            const isDiffOpen =
                              expandedDiffs[diffKey] ??
                              (selectedDifficulty === diffGroup || searchTerm.trim().length > 0);
                            const diffSolved = diffItems.filter((q) => q.status === "solved").length;

                            return (
                              <div key={diffGroup} className="bg-white">
                                <button
                                  type="button"
                                  aria-expanded={isDiffOpen}
                                  onClick={() =>
                                    setExpandedDiffs((prev) => ({
                                      ...prev,
                                      [diffKey]: !isDiffOpen,
                                    }))
                                  }
                                  className="flex w-full items-center justify-between bg-sky-50/40 px-3.5 py-2.5 text-left transition-colors hover:bg-sky-50/80 sm:px-5"
                                >
                                  <span className="flex items-center gap-2">
                                    {isDiffOpen ? (
                                      <ChevronDown className="h-3.5 w-3.5 text-sky-600" />
                                    ) : (
                                      <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                                    )}
                                    <Badge variant={difficultyVariant(diffGroup)}>
                                      {diffGroup}
                                    </Badge>
                                    <span className="text-[11px] font-medium text-slate-500">
                                      Target: {diffItems[0].recommended_minutes}m
                                    </span>
                                  </span>
                                  <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                                    {diffSolved} of {diffItems.length} solved
                                  </span>
                                </button>

                                {isDiffOpen && (
                                  <div className="divide-y divide-slate-100 border-t border-slate-100">
                                    {diffItems.map((q) => (
                                      <div
                                        key={q.id}
                                        className="flex flex-col gap-2.5 px-3.5 py-3 transition-colors hover:bg-sky-50/40 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:px-6"
                                      >
                                        <div className="flex min-w-0 items-center gap-3">
                                          <StatusIndicator status={q.status} />
                                          <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                              <Link
                                                to={`${baseSolveRoute}/${q.id}`}
                                                state={{ queueIds }}
                                                className="block truncate text-sm font-semibold text-slate-900 hover:text-sky-700"
                                              >
                                                {q.title}
                                              </Link>
                                              {q.question_type === "sql" && (q.database_name || q.database_key) && (
                                                <Badge variant="violet">
                                                  {formatDbLabel(q.database_key, q.database_name)}
                                                </Badge>
                                              )}
                                            </div>
                                            <span className="text-[11px] text-slate-500">
                                              {q.testcase_count} {q.question_type === "sql" ? "datasets" : "testcases"}
                                            </span>
                                          </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2">
                                          {q.attempts_count > 0 && (
                                            <span className="hidden font-mono text-xs text-slate-500 sm:inline">
                                              Best: {q.best_passed_count}/{q.total_count}
                                              {q.best_elapsed_seconds !== null
                                                ? ` • ${formatBestTime(q.best_elapsed_seconds)}`
                                                : ""}
                                            </span>
                                          )}
                                          <RowStatusActions
                                            question={q}
                                            isUpdating={updatingStatusId === q.id}
                                            onStatusChange={handleStatusChange}
                                          />
                                          <ProblemActionButton
                                            status={q.status}
                                            onClick={() => openProblem(q.id)}
                                          />
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            ) : (
              /* All Problems Table (Desktop) + Cards (Mobile) */
              <Card className="overflow-hidden">
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-sky-100 bg-sky-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Problem</th>
                        <th className="px-4 py-3">Topic</th>
                        <th className="px-4 py-3">Difficulty</th>
                        <th className="px-4 py-3">Best Score</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleQuestions.map((q, idx) => (
                        <tr key={q.id} className="transition-colors hover:bg-sky-50/50">
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <StatusIndicator status={q.status} />
                          </td>
                          <td className="max-w-xs px-4 py-3.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                to={`${baseSolveRoute}/${q.id}`}
                                state={{ queueIds }}
                                className="font-semibold text-slate-900 hover:text-sky-700"
                              >
                                {idx + 1}. {q.title}
                              </Link>
                              {q.question_type === "sql" && (q.database_name || q.database_key) && (
                                <Badge variant="violet">
                                  {formatDbLabel(q.database_key, q.database_name)}
                                </Badge>
                              )}
                            </div>
                            <p className="mt-0.5 truncate text-xs text-slate-500">
                              {q.sample_count} sample • {q.testcase_count} total {q.question_type === "sql" ? "datasets" : "testcases"}
                            </p>
                          </td>
                          <td className="px-4 py-3.5">
                            <button
                              type="button"
                              onClick={() => handleSelectTopic(q.topic)}
                              className="rounded-md border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                            >
                              {q.topic}
                            </button>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <div className="flex items-center gap-1.5">
                              <Badge variant={difficultyVariant(q.difficulty)}>
                                {q.difficulty}
                              </Badge>
                              <span className="inline-flex items-center gap-0.5 font-mono text-[11px] text-slate-500">
                                <Timer className="h-3 w-3" />
                                {q.recommended_minutes}m
                              </span>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-slate-700">
                            {q.attempts_count > 0 ? (
                              <div>
                                <span className="font-bold">
                                  {q.best_passed_count}/{q.total_count}
                                </span>
                                {q.best_elapsed_seconds !== null && (
                                  <span className="ml-1.5 text-slate-400">
                                    ({formatBestTime(q.best_elapsed_seconds)})
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">Not attempted</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-right">
                            <div className="inline-flex items-center justify-end gap-2">
                              <RowStatusActions
                                question={q}
                                isUpdating={updatingStatusId === q.id}
                                onStatusChange={handleStatusChange}
                              />
                              <ProblemActionButton
                                status={q.status}
                                onClick={() => openProblem(q.id)}
                              />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Card Layout */}
                <div className="divide-y divide-slate-100 md:hidden">
                  {visibleQuestions.map((q, idx) => (
                    <div key={q.id} className="space-y-2.5 p-3.5 sm:p-4">
                      <div className="flex flex-col gap-2.5">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              to={`${baseSolveRoute}/${q.id}`}
                              state={{ queueIds }}
                              className="block break-words text-sm font-bold text-slate-900 hover:text-sky-700"
                            >
                              {idx + 1}. {q.title}
                            </Link>
                            {q.question_type === "sql" && (q.database_name || q.database_key) && (
                              <Badge variant="violet">
                                {formatDbLabel(q.database_key, q.database_name)}
                              </Badge>
                            )}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <StatusIndicator status={q.status} />
                            <Badge variant={difficultyVariant(q.difficulty)}>
                              {q.difficulty} • {q.recommended_minutes}m
                            </Badge>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                            <span className="font-medium text-slate-600">{q.topic}</span>
                            <span>•</span>
                            <span className="font-mono">
                              {q.attempts_count > 0
                                ? `${q.best_passed_count}/${q.total_count} passed`
                                : `${q.testcase_count} ${q.question_type === "sql" ? "datasets" : "testcases"}`}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <RowStatusActions
                              question={q}
                              isUpdating={updatingStatusId === q.id}
                              onStatusChange={handleStatusChange}
                            />
                            <ProblemActionButton
                              status={q.status}
                              onClick={() => openProblem(q.id)}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </div>
        </div>
      </div>
    </PortalLayout>
  );
}
