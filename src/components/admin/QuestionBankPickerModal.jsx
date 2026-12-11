import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Database,
  FolderOpen,
  GripHorizontal,
  Layers,
  Search,
} from "lucide-react";
import { adminApi } from "../../services/api";
import { useToast } from "../ui/ToastContext";
import { Badge, Button, Modal, Spinner } from "../ui/Common";
import { questionTypeLabel } from "../../utils/formatters";

const PICKER_PAGE_SIZE = 50;
const DEFAULT_TOPICS_HEIGHT = 132;
const DEFAULT_QUESTIONS_HEIGHT = 340;

export default function QuestionBankPickerModal({ open, onClose, onAddQuestions }) {
  const { addToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [addingAll, setAddingAll] = useState(false);
  const [data, setData] = useState(null);
  const [subjectFilter, setSubjectFilter] = useState("");
  const [selectedTopics, setSelectedTopics] = useState([]); // [] => All Topics
  const [topicQuery, setTopicQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedMap, setSelectedMap] = useState(() => new Map());

  // Resizeable split heights between Topics list (top) and Topic Questions (bottom)
  const [topicsHeight, setTopicsHeight] = useState(null);
  const [questionsHeight, setQuestionsHeight] = useState(null);
  const [draggingSplit, setDraggingSplit] = useState(false);
  const topicsBoxRef = useRef(null);
  const questionsBoxRef = useRef(null);

  const loadBank = useCallback(() => {
    setLoading(true);
    adminApi
      .listQuestionBank({
        subject: subjectFilter,
        topics: selectedTopics,
        questionType: typeFilter,
        search,
        page,
        pageSize: PICKER_PAGE_SIZE,
      })
      .then(setData)
      .catch((err) => addToast(err.message || "Failed to load Question Bank", "error"))
      .finally(() => setLoading(false));
  }, [subjectFilter, selectedTopics, typeFilter, search, page, addToast]);

  useEffect(() => {
    if (!open) return;
    setPage(1);
    setSelectedMap(new Map());
    setTopicQuery("");
    setTopicsHeight(null);
    setQuestionsHeight(null);
  }, [open]);

  const prevSearchRef = useRef(search);

  useEffect(() => {
    if (!open) return undefined;
    const isTypingSearch = prevSearchRef.current !== search;
    prevSearchRef.current = search;
    const t = setTimeout(loadBank, isTypingSearch ? 220 : 0);
    return () => clearTimeout(t);
  }, [open, loadBank, search]);

  const pageItems = data?.items || [];
  const groups = data?.groups || [];
  const subjects = data?.subjects || [];
  const topics = data?.topics || [];
  const totalCount = data?.total_count ?? pageItems.length;
  const totalPages = data?.total_pages || 1;
  const currentPage = data?.page || page;

  const visibleTopics = useMemo(() => {
    const q = topicQuery.trim().toLowerCase();
    if (!q) return topics;
    return topics.filter((t) => t.toLowerCase().includes(q));
  }, [topics, topicQuery]);

  const handleSelectSubject = (nextSubject) => {
    setSubjectFilter(nextSubject);
    setSelectedTopics([]);
    setTopicQuery("");
    setPage(1);
  };

  const handleToggleTopic = (topicName) => {
    const key = topicName.toLowerCase();
    setSelectedTopics((prev) =>
      prev.some((t) => t.toLowerCase() === key)
        ? prev.filter((t) => t.toLowerCase() !== key)
        : [...prev, topicName]
    );
    setPage(1);
  };

  const handleClearTopics = () => {
    setSelectedTopics([]);
    setPage(1);
  };

  const clampTopicsHeight = (candidate) => Math.min(280, Math.max(76, Math.round(candidate)));
  const clampQuestionsHeight = (candidate) => Math.min(560, Math.max(180, Math.round(candidate)));

  const startSplitDrag = (e) => {
    e.preventDefault();
    const startY = e.clientY;
    const startTopics =
      topicsHeight ?? Math.round(topicsBoxRef.current?.getBoundingClientRect().height || DEFAULT_TOPICS_HEIGHT);
    const startQuestions =
      questionsHeight ?? Math.round(questionsBoxRef.current?.getBoundingClientRect().height || DEFAULT_QUESTIONS_HEIGHT);
    setDraggingSplit(true);

    const onMove = (moveEvt) => {
      const delta = moveEvt.clientY - startY;
      setTopicsHeight(clampTopicsHeight(startTopics + delta));
      setQuestionsHeight(clampQuestionsHeight(startQuestions - delta));
    };
    const onUp = () => {
      setDraggingSplit(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const handleSplitKeyDown = (e) => {
    const curTopics =
      topicsHeight ?? Math.round(topicsBoxRef.current?.getBoundingClientRect().height || DEFAULT_TOPICS_HEIGHT);
    const curQuestions =
      questionsHeight ?? Math.round(questionsBoxRef.current?.getBoundingClientRect().height || DEFAULT_QUESTIONS_HEIGHT);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setTopicsHeight(clampTopicsHeight(curTopics + 16));
      setQuestionsHeight(clampQuestionsHeight(curQuestions - 16));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setTopicsHeight(clampTopicsHeight(curTopics - 16));
      setQuestionsHeight(clampQuestionsHeight(curQuestions + 16));
    } else if (e.key === "Home") {
      e.preventDefault();
      setTopicsHeight(null);
      setQuestionsHeight(null);
    }
  };

  const toggleItem = (item) => {
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (next.has(item.id)) next.delete(item.id);
      else next.set(item.id, item);
      return next;
    });
  };

  const toggleTopicSelection = (topicItems) => {
    const allSelected = topicItems.length > 0 && topicItems.every((i) => selectedMap.has(i.id));
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (allSelected) {
        topicItems.forEach((i) => next.delete(i.id));
      } else {
        topicItems.forEach((i) => next.set(i.id, i));
      }
      return next;
    });
  };

  const selectAllOnPage = () => {
    const allSelected = pageItems.length > 0 && pageItems.every((i) => selectedMap.has(i.id));
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (allSelected) {
        pageItems.forEach((i) => next.delete(i.id));
      } else {
        pageItems.forEach((i) => next.set(i.id, i));
      }
      return next;
    });
  };

  const handleConfirmSelected = () => {
    const chosen = Array.from(selectedMap.values()).map((item) => ({
      bank_item_id: item.id,
      question_type: item.question_type,
      prompt: item.prompt,
      marks: item.marks,
      payload: item.payload,
    }));
    if (chosen.length === 0) {
      addToast("Select at least one question from the bank.", "warning");
      return;
    }
    onAddQuestions(chosen);
    addToast(`Added ${chosen.length} question(s) from Question Bank.`, "success");
    onClose();
  };

  const handleAddAllMatching = async () => {
    if (totalCount === 0) return;
    setAddingAll(true);
    try {
      const res = await adminApi.listQuestionBank({
        subject: subjectFilter,
        topics: selectedTopics,
        questionType: typeFilter,
        search,
      });
      const items = (res?.items || []).map((item) => ({
        bank_item_id: item.id,
        question_type: item.question_type,
        prompt: item.prompt,
        marks: item.marks,
        payload: item.payload,
      }));
      if (items.length === 0) {
        addToast("No matching questions found.", "warning");
        return;
      }
      onAddQuestions(items);
      addToast(`Added all ${items.length} matching question(s) to quiz.`, "success");
      onClose();
    } catch (err) {
      addToast(err.message || "Failed to fetch matching questions.", "error");
    } finally {
      setAddingAll(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add Questions from Question Bank"
      subtitle="Select a subject to list its topics, pick a topic to view questions below, and drag to resize panels."
      maxWidth="max-w-5xl"
      resizable
    >
      <div className="space-y-3.5">
        {/* Top Filters: Search, Subject, Question Type */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search question text..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by subject"
            value={subjectFilter}
            onChange={(e) => handleSelectSubject(e.target.value)}
            className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm font-medium focus:border-brand-600 focus:outline-none"
          >
            <option value="">All Subjects</option>
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by question type"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm font-medium focus:border-brand-600 focus:outline-none"
          >
            <option value="">All Types</option>
            <option value="mcq">MCQ</option>
            <option value="fillup">Fillup</option>
            <option value="match">Match</option>
            <option value="true_false">True / False</option>
            <option value="coding">Java Coding</option>
            <option value="sql">SQL</option>
          </select>
        </div>

        {/* Clickable Topics List Box (replaces Topic dropdown) */}
        <div className="overflow-hidden rounded-xl border border-sky-200/80 bg-sky-50/40">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-200/70 bg-white/90 px-3.5 py-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <FolderOpen className="h-4 w-4 shrink-0 text-sky-600" />
              <span className="truncate text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Topics {subjectFilter ? `for ${subjectFilter}` : "(All Subjects)"}
              </span>
              <Badge variant="info">{topics.length}</Badge>
              {selectedTopics.length > 0 && (
                <>
                  <Badge variant="sky">{selectedTopics.length} selected</Badge>
                  <button
                    type="button"
                    onClick={handleClearTopics}
                    className="text-xs font-semibold text-sky-700 hover:underline"
                  >
                    Clear
                  </button>
                </>
              )}
            </div>

            {topics.length > 6 && (
              <div className="relative min-w-0 w-full sm:w-52">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={topicQuery}
                  onChange={(e) => setTopicQuery(e.target.value)}
                  placeholder="Filter listed topics..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-1 pl-7 pr-2.5 text-xs focus:border-sky-500 focus:bg-white focus:outline-none"
                />
              </div>
            )}
          </div>

          <div
            ref={topicsBoxRef}
            role="listbox"
            aria-multiselectable="true"
            aria-label="Topics for selected subject"
            style={{ height: topicsHeight != null ? `${topicsHeight}px` : "clamp(88px, 20dvh, 148px)" }}
            className="overflow-y-auto p-3"
          >
            {topics.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                {loading ? "Loading topics..." : "No topics found for the selected filters."}
              </p>
            ) : visibleTopics.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                No topics match &ldquo;{topicQuery}&rdquo;.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  role="option"
                  aria-selected={selectedTopics.length === 0}
                  onClick={handleClearTopics}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${
                    selectedTopics.length === 0
                      ? "border-sky-600 bg-sky-600 text-white shadow-xs"
                      : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50"
                  }`}
                >
                  All Topics
                </button>
                {visibleTopics.map((topicName) => {
                  const active = selectedTopics.some(
                    (t) => t.toLowerCase() === topicName.toLowerCase()
                  );
                  return (
                    <button
                      key={topicName}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => handleToggleTopic(topicName)}
                      className={`inline-flex max-w-full items-center gap-1.5 rounded-lg border px-3 py-1.5 text-left text-xs font-semibold transition-all ${
                        active
                          ? "border-sky-600 bg-sky-600 text-white shadow-xs"
                          : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50"
                      }`}
                    >
                      {active && <Check className="h-3 w-3 shrink-0" />}
                      <span className="truncate">{topicName}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Vertical Resize Divider between Topics List and Questions Below */}
        <div
          role="separator"
          tabIndex={0}
          aria-orientation="horizontal"
          aria-label="Resize topics list and questions panels"
          aria-valuenow={topicsHeight ?? DEFAULT_TOPICS_HEIGHT}
          aria-valuemin={76}
          aria-valuemax={280}
          title="Drag vertically to resize Topics & Questions panels (double-click to reset)"
          onPointerDown={startSplitDrag}
          onDoubleClick={() => {
            setTopicsHeight(null);
            setQuestionsHeight(null);
          }}
          onKeyDown={handleSplitKeyDown}
          className="group flex h-4 cursor-row-resize touch-none items-center justify-center focus:outline-none"
        >
          <div
            className={`flex h-2.5 w-20 items-center justify-center rounded-full transition-all ${
              draggingSplit
                ? "w-28 bg-sky-500 text-white shadow-xs"
                : "bg-sky-100 text-sky-600 group-hover:w-28 group-hover:bg-sky-200 group-focus-visible:ring-2 group-focus-visible:ring-sky-500"
            }`}
          >
            <GripHorizontal className="h-3.5 w-3.5" />
          </div>
        </div>

        {/* Action Strip for Topic Questions Below */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-slate-600">
              Showing {pageItems.length} of {totalCount} question{totalCount === 1 ? "" : "s"}
              {selectedTopics.length === 1
                ? ` in "${selectedTopics[0]}"`
                : selectedTopics.length > 1
                ? ` across ${selectedTopics.length} selected topics`
                : ""}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {pageItems.length > 0 && (
              <button
                type="button"
                onClick={selectAllOnPage}
                className="font-semibold text-brand-700 hover:underline"
              >
                {pageItems.every((i) => selectedMap.has(i.id))
                  ? "Deselect page"
                  : `Select page (${pageItems.length})`}
              </button>
            )}
            {totalCount > pageItems.length && (
              <Button
                variant="secondary"
                size="sm"
                loading={addingAll}
                onClick={handleAddAllMatching}
              >
                <Layers className="h-3.5 w-3.5 text-sky-600" />
                Add All {totalCount} Matching
              </Button>
            )}
          </div>
        </div>

        {/* Selected Topic Questions Panel (below topics list, resizeable) */}
        <div
          ref={questionsBoxRef}
          style={{ height: questionsHeight != null ? `${questionsHeight}px` : "clamp(200px, 38dvh, 360px)" }}
          className="overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/40 p-2.5 sm:p-3"
        >
          {loading ? (
            <Spinner label="Loading Topic Questions..." />
          ) : groups.length === 0 ? (
            <div className="flex h-full min-h-[160px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-500">
              <Database className="mb-2 h-6 w-6 text-slate-400" />
              No questions match your selected subject / topic filters.
            </div>
          ) : (
            <div className="space-y-3">
              {groups.map((subj) => (
                <div key={subj.subject} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3.5 py-2">
                    <span className="text-xs font-bold text-slate-900 sm:text-sm">{subj.subject}</span>
                    <Badge variant="info">{subj.total_count} Qs on page</Badge>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {subj.topics.map((topicGroup) => {
                      const allTopicSelected = topicGroup.items.every((i) => selectedMap.has(i.id));
                      return (
                        <div key={topicGroup.topic} className="p-2.5 sm:p-3">
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                              Topic: {topicGroup.topic} ({topicGroup.count})
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleTopicSelection(topicGroup.items)}
                              className="text-xs font-semibold text-brand-700 hover:underline"
                            >
                              {allTopicSelected ? "Deselect topic" : "Select topic"}
                            </button>
                          </div>
                          <div className="space-y-1.5">
                            {topicGroup.items.map((item) => {
                              const checked = selectedMap.has(item.id);
                              return (
                                <label
                                  key={item.id}
                                  className={`flex cursor-pointer items-start justify-between gap-3 rounded-lg border px-3 py-2 text-sm transition-colors ${
                                    checked
                                      ? "border-brand-500 bg-brand-50/60"
                                      : "border-slate-200 hover:bg-slate-50"
                                  }`}
                                >
                                  <div className="flex min-w-0 items-start gap-2.5">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => toggleItem(item)}
                                      className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-brand-700 focus:ring-brand-600"
                                    />
                                    <div className="min-w-0">
                                      <p className="whitespace-pre-wrap break-words text-xs font-medium text-slate-900 line-clamp-3 sm:text-sm">
                                        {item.prompt}
                                      </p>
                                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                        <Badge variant="neutral">
                                          {questionTypeLabel(item.question_type)}
                                        </Badge>
                                        {item.is_practice === false ? (
                                          <Badge variant="violet">Quiz Only</Badge>
                                        ) : (
                                          <Badge variant="success">Practice + Quiz</Badge>
                                        )}
                                        <span className="font-mono">{item.marks} marks</span>
                                      </div>
                                    </div>
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs">
            <Button
              variant="secondary"
              size="sm"
              disabled={currentPage <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </Button>
            <span className="font-mono font-semibold text-slate-700">
              Page {currentPage} / {totalPages}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={currentPage >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
          <span className="text-xs font-semibold text-slate-600">
            {selectedMap.size} question{selectedMap.size === 1 ? "" : "s"} selected
          </span>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={handleConfirmSelected} disabled={selectedMap.size === 0}>
              <Check className="h-4 w-4" />
              Add Selected to Quiz
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
