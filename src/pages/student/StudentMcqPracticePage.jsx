import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Filter,
  Layers,
  ListChecks,
  Play,
  RotateCcw,
  Search,
  Sparkles,
} from "lucide-react";
import { studentApi, singaariApi } from "../../services/api";
import PortalLayout from "../../components/layout/PortalLayout";
import ObjectiveQuestionRenderer, {
  objectiveTypeLabel,
} from "../../components/student/ObjectiveQuestionRenderer";
import { Badge, Button, Card, Spinner } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";
import { getLocalDateKey } from "../../singaari/storage";
import { useSingaari } from "../../singaari/SingaariContext";

const PAGE_SIZE = 25;

const TYPE_OPTIONS = [
  { value: "all", label: "All Types" },
  { value: "mcq", label: "MCQ" },
  { value: "fillup", label: "Fill in the Blank" },
  { value: "match", label: "Match" },
  { value: "true_false", label: "True / False" },
];

function typeBadgeVariant(qType) {
  if (qType === "mcq") return "info";
  if (qType === "fillup") return "violet";
  if (qType === "match") return "sky";
  if (qType === "true_false") return "warning";
  return "neutral";
}

function StatusPill({ status }) {
  if (status === "solved") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
        Solved
      </span>
    );
  }
  if (status === "revisit") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-purple-200 bg-purple-50 px-2.5 py-0.5 text-xs font-semibold text-purple-700">
        <Bookmark className="h-3.5 w-3.5 text-purple-600" />
        Revisit
      </span>
    );
  }
  if (status === "attempted") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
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

function StatusControlButtons({ question, updating, onStatusChange }) {
  const isRevisit = question.status === "revisit";
  const canReset = question.status !== "unanswered";
  const nextOffRevisit =
    question.is_correct
      ? "solved"
      : question.attempts_count > 0
      ? "attempted"
      : "unanswered";

  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        type="button"
        disabled={updating}
        onClick={() => onStatusChange(question, isRevisit ? nextOffRevisit : "revisit")}
        title={isRevisit ? "Remove Revisit status" : "Mark for Revisit"}
        aria-label={isRevisit ? "Remove Revisit status" : "Mark for Revisit"}
        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
          isRevisit
            ? "border-purple-400 bg-purple-100 text-purple-800 hover:bg-purple-200"
            : "border-slate-200 bg-white text-slate-600 hover:border-purple-200 hover:bg-purple-50 hover:text-purple-700"
        }`}
      >
        <Bookmark className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{isRevisit ? "Revisit On" : "Revisit"}</span>
      </button>

      {canReset && (
        <button
          type="button"
          disabled={updating}
          onClick={() => onStatusChange(question, "unanswered")}
          title="Reset to Unsolved (clear saved answer)"
          aria-label="Reset to Unsolved"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Reset</span>
        </button>
      )}
    </div>
  );
}

export default function StudentMcqPracticePage() {
  const { addToast } = useToast();
  const { state: singaariState, emitEvent } = useSingaari();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    total_count: 0,
    page: 1,
    page_size: PAGE_SIZE,
    total_pages: 1,
    summary: {
      total: 0,
      solved: 0,
      revisit: 0,
      attempted: 0,
      unanswered: 0,
      by_type: {
        mcq: { total: 0, solved: 0, revisit: 0, attempted: 0, unanswered: 0 },
        fillup: { total: 0, solved: 0, revisit: 0, attempted: 0, unanswered: 0 },
        match: { total: 0, solved: 0, revisit: 0, attempted: 0, unanswered: 0 },
        true_false: { total: 0, solved: 0, revisit: 0, attempted: 0, unanswered: 0 },
      },
    },
    subjects: [],
    available_filters: {
      question_types: ["mcq", "fillup", "match", "true_false"],
      subjects: [],
      topics: [],
      topics_by_subject: {},
    },
    questions: [],
  });

  // Filters & Pagination
  const [selectedType, setSelectedType] = useState("all");
  const [selectedSubject, setSelectedSubject] = useState("all");
  const [selectedTopic, setSelectedTopic] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);

  // Attend Mode ("list" or "session")
  const [practiceMode, setPracticeMode] = useState("list");
  const [activeIndex, setActiveIndex] = useState(0);
  const [expandedIds, setExpandedIds] = useState({});

  // Interactive Question State
  const [answersById, setAnswersById] = useState({});
  const [checksById, setChecksById] = useState({});
  const [checkingId, setCheckingId] = useState(null);
  const [updatingStatusId, setUpdatingStatusId] = useState(null);

  const fetchQuestions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await studentApi.listMcqPracticeQuestions({
        question_type: selectedType,
        subject: selectedSubject,
        topic: selectedTopic,
        status_filter: selectedStatus,
        search: searchTerm,
        page,
        pageSize: PAGE_SIZE,
      });
      setData(res);

      // Hydrate saved answers/results for unanswered-less items without overwriting local unsaved edits
      setAnswersById((prev) => {
        const next = { ...prev };
        for (const q of res.questions || []) {
          if (!(q.id in next) && q.last_answer) {
            next[q.id] = q.last_answer;
          }
        }
        return next;
      });
      setChecksById((prev) => {
        const next = { ...prev };
        for (const q of res.questions || []) {
          if (!(q.id in next) && q.last_check) {
            next[q.id] = q.last_check;
          }
        }
        return next;
      });
    } catch (err) {
      addToast(err.message || "Failed to load practice questions.", "error");
    } finally {
      setLoading(false);
    }
  }, [selectedType, selectedSubject, selectedTopic, selectedStatus, searchTerm, page, addToast]);

  useEffect(() => {
    const t = setTimeout(() => {
      fetchQuestions();
    }, 150);
    return () => clearTimeout(t);
  }, [fetchQuestions]);

  // Keep activeIndex in bounds whenever filtered questions shrink
  useEffect(() => {
    if (data.questions.length === 0) {
      setActiveIndex(0);
    } else if (activeIndex >= data.questions.length) {
      setActiveIndex(0);
    }
  }, [data.questions.length, activeIndex]);

  const topicOptions = useMemo(() => {
    const bySubj = data.available_filters?.topics_by_subject || {};
    if (selectedSubject !== "all" && Array.isArray(bySubj[selectedSubject])) {
      return bySubj[selectedSubject];
    }
    return data.available_filters?.topics || [];
  }, [selectedSubject, data.available_filters]);

  const handleTypeChange = (nextType) => {
    setSelectedType(nextType);
    setPage(1);
    setActiveIndex(0);
  };

  const handleSubjectChange = (nextSubject) => {
    setSelectedSubject(nextSubject);
    if (nextSubject !== "all") {
      const validTopics = data.available_filters?.topics_by_subject?.[nextSubject] || [];
      if (selectedTopic !== "all" && !validTopics.includes(selectedTopic)) {
        setSelectedTopic("all");
      }
    }
    setPage(1);
    setActiveIndex(0);
  };

  const handleTopicChange = (nextTopic) => {
    setSelectedTopic(nextTopic);
    setPage(1);
    setActiveIndex(0);
  };

  const handleStatusChangeFilter = (nextStatus) => {
    setSelectedStatus(nextStatus);
    setPage(1);
    setActiveIndex(0);
  };

  const handleSearchChange = (nextSearch) => {
    setSearchTerm(nextSearch);
    setPage(1);
    setActiveIndex(0);
  };

  const hasActiveFilters =
    selectedType !== "all" ||
    selectedSubject !== "all" ||
    selectedTopic !== "all" ||
    selectedStatus !== "all" ||
    searchTerm.trim().length > 0;

  const resetFilters = () => {
    setSelectedType("all");
    setSelectedSubject("all");
    setSelectedTopic("all");
    setSelectedStatus("all");
    setSearchTerm("");
    setPage(1);
    setActiveIndex(0);
  };

  const handleCheckAnswer = async (question) => {
    const answerVal = answersById[question.id];
    setCheckingId(question.id);
    try {
      const res = await studentApi.checkMcqPracticeQuestion(question.id, answerVal);
      setChecksById((prev) => ({ ...prev, [question.id]: res }));
      setData((prev) => {
        const updatedQuestions = prev.questions.map((q) =>
          q.id === question.id
            ? {
                ...q,
                status: res.status,
                is_correct: res.is_correct,
                earned_marks: res.earned_marks,
                attempts_count: res.attempts_count,
                last_answer: res.last_answer,
                last_check: res,
              }
            : q
        );
        return { ...prev, questions: updatedQuestions };
      });
      // Refresh overall summary/topic aggregates silently
      studentApi
        .listMcqPracticeQuestions({
          question_type: selectedType,
          subject: selectedSubject,
          topic: selectedTopic,
          status_filter: selectedStatus,
          search: searchTerm,
          page,
          pageSize: PAGE_SIZE,
        })
        .then((fresh) => setData(fresh))
        .catch(() => {});

      if (res.is_correct) {
        emitEvent("mcq_completed", { isCorrect: true });
        addToast(
          res.status === "revisit"
            ? "Correct answer! Kept in Revisit list."
            : "Correct answer! Marked as Solved.",
          "success"
        );
      } else {
        emitEvent("mcq_completed", { isCorrect: false });
        singaariApi
          .generateRevisionCards({
            bank_item_id: question.id,
            source_type: "mcq",
            topic: question.topic || question.subject || "MCQ",
            title: String(question.prompt || "MCQ Question").slice(0, 120),
            outcome: "wrong_mcq",
            due_date: getLocalDateKey(),
            reply_language: singaariState?.settings?.tanglish_enabled ? "ta" : "en",
          })
          .catch(() => {});
        addToast("Incorrect answer — review the correct key shown below.", "warning");
      }
    } catch (err) {
      addToast(err.message || "Could not check answer.", "error");
    } finally {
      setCheckingId(null);
    }
  };

  const handleStatusChange = async (question, nextStatus) => {
    setUpdatingStatusId(question.id);
    try {
      const res = await studentApi.updateMcqPracticeStatus(question.id, nextStatus);
      if (nextStatus === "unanswered") {
        setAnswersById((prev) => {
          const next = { ...prev };
          delete next[question.id];
          return next;
        });
        setChecksById((prev) => {
          const next = { ...prev };
          delete next[question.id];
          return next;
        });
        addToast("Question reset to Unsolved.", "success");
      } else if (nextStatus === "revisit") {
        addToast("Marked for Revisit (purple).", "info");
      } else {
        addToast(`Status updated to ${res.status}.`, "success");
      }
      await fetchQuestions();
    } catch (err) {
      addToast(err.message || "Failed to update question status.", "error");
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const startFocusedSession = (startIdx = 0) => {
    if (data.questions.length === 0) return;
    setActiveIndex(startIdx);
    setPracticeMode("session");
  };

  const toggleExpand = (id) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const expandAllVisible = () => {
    const next = {};
    for (const q of data.questions) next[q.id] = true;
    setExpandedIds(next);
  };

  const collapseAllVisible = () => setExpandedIds({});

  const summary = data.summary || {};
  const totalQ = summary.total || 0;
  const solvedQ = summary.solved || 0;
  const revisitQ = summary.revisit || 0;
  const attemptedQ = summary.attempted || 0;
  const unansweredQ = summary.unanswered || 0;
  const masteryPct = totalQ > 0 ? Math.round((solvedQ / totalQ) * 100) : 0;

  const currentPage = data.page || page;
  const totalPages = data.total_pages || 1;
  const totalMatching = data.total_count ?? data.questions.length;
  const pageStartIdx = (currentPage - 1) * PAGE_SIZE;

  const activeSessionQuestion = data.questions[activeIndex] || null;

  return (
    <PortalLayout
      title="MCQ & Objective Practice"
      subtitle="Filter question bank items by Type, Subject, and Topic, then practice interactively with instant answer checking."
      actions={
        data.questions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {practiceMode === "session" ? (
              <Button variant="secondary" onClick={() => setPracticeMode("list")}>
                <Layers className="h-4 w-4" />
                Back to Question List
              </Button>
            ) : (
              <Button onClick={() => startFocusedSession(0)}>
                <Play className="h-4 w-4" />
                Attend Page ({data.questions.length} Qs)
              </Button>
            )}
          </div>
        )
      }
    >
      <div className="space-y-5">
        {/* Progress & Question Type Breakdown */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.1fr_1.4fr]">
          <Card className="hero-mesh border-sky-200/80 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-lg bg-sky-100/80 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-sky-800">
                  <Sparkles className="h-3 w-3 text-sky-600" />
                  Objective Mastery
                </div>
                <p className="mt-2 font-mono text-2xl font-extrabold text-slate-900">
                  {solvedQ}{" "}
                  <span className="text-sm font-semibold text-slate-400">/ {totalQ} Solved</span>
                </p>
              </div>
              <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 font-mono text-sm font-extrabold text-sky-800">
                {masteryPct}%
              </div>
            </div>

            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all duration-300"
                style={{ width: `${masteryPct}%` }}
              />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="min-w-0 rounded-xl border border-emerald-200 bg-emerald-50/60 px-2 py-2 text-center">
                <p className="truncate text-[9.5px] font-bold uppercase tracking-wide text-emerald-700">
                  Solved
                </p>
                <p className="font-mono text-base font-extrabold text-emerald-800">{solvedQ}</p>
              </div>
              <div className="min-w-0 rounded-xl border border-purple-200 bg-purple-50/70 px-2 py-2 text-center">
                <p className="truncate text-[9.5px] font-bold uppercase tracking-wide text-purple-700">
                  Revisit
                </p>
                <p className="font-mono text-base font-extrabold text-purple-800">{revisitQ}</p>
              </div>
              <div className="min-w-0 rounded-xl border border-amber-200 bg-amber-50/60 px-2 py-2 text-center">
                <p className="truncate text-[9.5px] font-bold uppercase tracking-wide text-amber-800">
                  Attempted
                </p>
                <p className="font-mono text-base font-extrabold text-amber-900">{attemptedQ}</p>
              </div>
              <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-center">
                <p className="truncate text-[9.5px] font-bold uppercase tracking-wide text-slate-500">
                  Unsolved
                </p>
                <p className="font-mono text-base font-extrabold text-slate-800">{unansweredQ}</p>
              </div>
            </div>
          </Card>

          {/* Clickable Type Filter Tiles */}
          <Card className="hero-mesh border-sky-200/80 p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Practice by Question Format
              </span>
              {selectedType !== "all" && (
                <button
                  type="button"
                  onClick={() => handleTypeChange("all")}
                  className="text-xs font-semibold text-sky-700 hover:underline"
                >
                  Show All Types
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                { key: "mcq", label: "MCQ" },
                { key: "fillup", label: "Fill-ups" },
                { key: "match", label: "Match" },
                { key: "true_false", label: "True / False" },
              ].map((t) => {
                const stat = summary.by_type?.[t.key] || { total: 0, solved: 0 };
                const active = selectedType === t.key;
                const pct = stat.total > 0 ? Math.round((stat.solved / stat.total) * 100) : 0;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => handleTypeChange(active ? "all" : t.key)}
                    className={`rounded-xl border p-3 text-left transition-all ${
                      active
                        ? "border-sky-500 bg-gradient-to-br from-sky-50 to-blue-50 shadow-sm ring-1 ring-sky-400"
                        : "border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/30"
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-900">{t.label}</p>
                    <p className="mt-1 font-mono text-sm font-extrabold text-sky-700">
                      {stat.solved}
                      <span className="text-xs font-semibold text-slate-400">/{stat.total}</span>
                    </p>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-sky-500 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Subject Quick Pills */}
            {data.subjects.length > 0 && (
              <div className="mt-3.5 flex items-center gap-1.5 overflow-x-auto pb-1">
                <span className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Subjects:
                </span>
                <button
                  type="button"
                  onClick={() => handleSubjectChange("all")}
                  className={`shrink-0 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    selectedSubject === "all"
                      ? "border-sky-500 bg-sky-600 text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:border-sky-300"
                  }`}
                >
                  All
                </button>
                {data.subjects.map((s) => {
                  const active = selectedSubject === s.subject;
                  return (
                    <button
                      key={s.subject}
                      type="button"
                      onClick={() => handleSubjectChange(active ? "all" : s.subject)}
                      className={`shrink-0 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? "border-sky-500 bg-sky-600 text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:border-sky-300"
                      }`}
                    >
                      {s.subject}{" "}
                      <span className={active ? "text-sky-100" : "text-slate-400"}>
                        ({s.solved}/{s.total})
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Filter Bar */}
        <Card className="p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-sky-600" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Filter Questions ({totalMatching} matching • 25 per page)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {practiceMode === "list" && data.questions.length > 0 && (
                <>
                  <Button variant="secondary" size="sm" onClick={expandAllVisible}>
                    Expand All
                  </Button>
                  <Button variant="secondary" size="sm" onClick={collapseAllVisible}>
                    Collapse All
                  </Button>
                </>
              )}
              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={resetFilters}>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Filters
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:gap-2.5 lg:grid-cols-6">
            {/* Search */}
            <div className="relative col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search question, subject, topic..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
              />
            </div>

            {/* Type Filter */}
            <select
              aria-label="Filter by question type"
              value={selectedType}
              onChange={(e) => handleTypeChange(e.target.value)}
              className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 focus:border-sky-500 focus:outline-none sm:px-3"
            >
              {TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {/* Subject Filter */}
            <select
              aria-label="Filter by subject"
              value={selectedSubject}
              onChange={(e) => handleSubjectChange(e.target.value)}
              className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 focus:border-sky-500 focus:outline-none sm:px-3"
            >
              <option value="all">All Subjects</option>
              {(data.available_filters?.subjects || []).map((subj) => (
                <option key={subj} value={subj}>
                  Subject: {subj}
                </option>
              ))}
            </select>

            {/* Topic Filter */}
            <select
              aria-label="Filter by topic"
              value={selectedTopic}
              onChange={(e) => handleTopicChange(e.target.value)}
              className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 focus:border-sky-500 focus:outline-none sm:px-3"
            >
              <option value="all">All Topics</option>
              {topicOptions.map((top) => (
                <option key={top} value={top}>
                  Topic: {top}
                </option>
              ))}
            </select>

            {/* Status Filter */}
            <select
              aria-label="Filter by status"
              value={selectedStatus}
              onChange={(e) => handleStatusChangeFilter(e.target.value)}
              className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 focus:border-sky-500 focus:outline-none sm:px-3"
            >
              <option value="all">All Status</option>
              <option value="unanswered">Unsolved / Unanswered</option>
              <option value="solved">Solved</option>
              <option value="revisit">Revisit</option>
              <option value="attempted">Attempted (Wrong)</option>
            </select>
          </div>
        </Card>

        {/* Main Content */}
        {loading ? (
          <Card className="p-12">
            <Spinner label="Loading MCQ & Objective Practice Bank..." />
          </Card>
        ) : data.questions.length === 0 ? (
          <Card className="p-10 text-center">
            <ListChecks className="mx-auto mb-3 h-10 w-10 text-sky-300" />
            <p className="text-base font-bold text-slate-800">
              {totalQ === 0
                ? "No objective questions in the Question Bank yet"
                : "No questions match your current filters"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {totalQ === 0
                ? "Ask your admin to add MCQ, Fill-up, Match, or True/False questions to the Question Bank."
                : "Try adjusting the Question Type, Subject, Topic, or Status filters."}
            </p>
            {hasActiveFilters && (
              <Button variant="secondary" size="sm" onClick={resetFilters} className="mt-4">
                Clear All Filters
              </Button>
            )}
          </Card>
        ) : practiceMode === "session" && activeSessionQuestion ? (
          /* FOCUSED SESSION RUNNER MODE */
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start">
            <Card className="p-3.5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-sky-600 px-2.5 py-1 font-mono text-xs font-bold text-white">
                    Q {pageStartIdx + activeIndex + 1} / {totalMatching}
                  </span>
                  <Badge variant={typeBadgeVariant(activeSessionQuestion.question_type)}>
                    {objectiveTypeLabel(activeSessionQuestion.question_type)}
                  </Badge>
                  <Badge variant="info">{activeSessionQuestion.subject}</Badge>
                  <Badge variant="neutral">{activeSessionQuestion.topic}</Badge>
                  <StatusPill status={activeSessionQuestion.status} />
                </div>

                <StatusControlButtons
                  question={activeSessionQuestion}
                  updating={updatingStatusId === activeSessionQuestion.id}
                  onStatusChange={handleStatusChange}
                />
              </div>

              <h2 className="mb-3 whitespace-pre-wrap break-words text-[13px] font-medium leading-relaxed text-slate-900 sm:text-sm">
                {activeSessionQuestion.prompt}
              </h2>

              <ObjectiveQuestionRenderer
                question={activeSessionQuestion}
                answer={answersById[activeSessionQuestion.id]}
                onAnswerChange={(nextAns) =>
                  setAnswersById((prev) => ({ ...prev, [activeSessionQuestion.id]: nextAns }))
                }
                checkResult={checksById[activeSessionQuestion.id]}
                checking={checkingId === activeSessionQuestion.id}
                onCheck={() => handleCheckAnswer(activeSessionQuestion)}
                onClearFeedback={() =>
                  setChecksById((prev) => {
                    const next = { ...prev };
                    delete next[activeSessionQuestion.id];
                    return next;
                  })
                }
              />

              <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={activeIndex === 0}
                  onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                </Button>
                <span className="font-mono text-xs font-semibold text-slate-500">
                  {activeSessionQuestion.marks} mark{activeSessionQuestion.marks === 1 ? "" : "s"}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={activeIndex >= data.questions.length - 1}
                  onClick={() =>
                    setActiveIndex((i) => Math.min(data.questions.length - 1, i + 1))
                  }
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </Card>

            {/* Session Navigator */}
            <Card className="p-4 lg:sticky lg:top-20">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Question Navigator
                </p>
                <span className="font-mono text-xs font-semibold text-sky-700">
                  {data.questions.filter((q) => q.status === "solved").length}/{data.questions.length} Solved
                </span>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {data.questions.map((q, idx) => {
                  const isActive = idx === activeIndex;
                  let pillCls = "border-slate-200 bg-white text-slate-700 hover:border-sky-300";
                  if (q.status === "solved") {
                    pillCls = "border-emerald-300 bg-emerald-50 text-emerald-800";
                  } else if (q.status === "revisit") {
                    pillCls = "border-purple-300 bg-purple-100 text-purple-800";
                  } else if (q.status === "attempted") {
                    pillCls = "border-amber-300 bg-amber-50 text-amber-900";
                  }
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      className={`h-9 rounded-lg border font-mono text-xs font-bold transition-all ${pillCls} ${
                        isActive ? "ring-2 ring-sky-500 ring-offset-1" : ""
                      }`}
                    >
                      {pageStartIdx + idx + 1}
                    </button>
                  );
                })}
              </div>
              {totalPages > 1 && (
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={currentPage <= 1}
                    onClick={() => {
                      setActiveIndex(0);
                      setPage((p) => Math.max(1, p - 1));
                    }}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev Pg
                  </Button>
                  <span className="font-mono font-semibold text-slate-600">
                    Pg {currentPage}/{totalPages}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={currentPage >= totalPages}
                    onClick={() => {
                      setActiveIndex(0);
                      setPage((p) => Math.min(totalPages, p + 1));
                    }}
                  >
                    Next Pg
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
              <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-[11px] font-medium text-slate-500">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  <span>Solved correctly</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-purple-500" />
                  <span>Flagged for Revisit</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                  <span>Attempted (needs review)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                  <span>Unanswered</span>
                </div>
              </div>
            </Card>
          </div>
        ) : (
          /* BROWSE & INLINE ATTEND QUESTION CARDS */
          <div className="space-y-3">
            {data.questions.map((q, idx) => {
              const isOpen = Boolean(expandedIds[q.id]);
              return (
                <Card key={q.id} className="overflow-hidden">
                  <div className="flex flex-col gap-3 px-3.5 py-3.5 sm:px-5 md:flex-row md:items-start md:justify-between">
                    <button
                      type="button"
                      onClick={() => toggleExpand(q.id)}
                      aria-expanded={isOpen}
                      className="flex min-w-0 flex-1 items-start gap-3 text-left"
                    >
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-50 font-mono text-xs font-extrabold text-sky-700">
                        {pageStartIdx + idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                          <StatusPill status={q.status} />
                          <Badge variant={typeBadgeVariant(q.question_type)}>
                            {objectiveTypeLabel(q.question_type)}
                          </Badge>
                          <Badge variant="info">
                            <BookOpen className="h-3 w-3" />
                            {q.subject}
                          </Badge>
                          <Badge variant="neutral">{q.topic}</Badge>
                          <span className="font-mono text-[11px] font-semibold text-slate-400">
                            {q.marks}m
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap break-words text-[13px] font-medium leading-relaxed text-slate-900 sm:text-sm">
                          {q.prompt}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <StatusControlButtons
                        question={q}
                        updating={updatingStatusId === q.id}
                        onStatusChange={handleStatusChange}
                      />
                      <Button
                        size="sm"
                        variant={isOpen ? "secondary" : "primary"}
                        onClick={() => toggleExpand(q.id)}
                      >
                        {isOpen ? "Hide" : "Attend"}
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform ${
                            isOpen ? "rotate-180" : ""
                          }`}
                        />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        title="Open in focused 1-by-1 runner starting here"
                        onClick={() => startFocusedSession(idx)}
                      >
                        <Play className="h-3.5 w-3.5 text-sky-600" />
                      </Button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="border-t border-slate-100 bg-slate-50/50 px-4 py-4 sm:px-6">
                      <ObjectiveQuestionRenderer
                        question={q}
                        answer={answersById[q.id]}
                        onAnswerChange={(nextAns) =>
                          setAnswersById((prev) => ({ ...prev, [q.id]: nextAns }))
                        }
                        checkResult={checksById[q.id]}
                        checking={checkingId === q.id}
                        onCheck={() => handleCheckAnswer(q)}
                        onClearFeedback={() =>
                          setChecksById((prev) => {
                            const next = { ...prev };
                            delete next[q.id];
                            return next;
                          })
                        }
                      />
                    </div>
                  )}
                </Card>
              );
            })}

            {totalPages > 1 && (
              <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-sm sm:flex-row sm:items-center sm:justify-between">
                <span className="font-medium text-slate-600">
                  Showing {pageStartIdx + 1}–{pageStartIdx + data.questions.length} of{" "}
                  {totalMatching} questions • Page {currentPage} of {totalPages}
                </span>
                <div className="flex items-center justify-between gap-2 sm:justify-end">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={currentPage <= 1}
                    onClick={() => {
                      setPage((p) => Math.max(1, p - 1));
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={currentPage >= totalPages}
                    onClick={() => {
                      setPage((p) => Math.min(totalPages, p + 1));
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </PortalLayout>
  );
}
