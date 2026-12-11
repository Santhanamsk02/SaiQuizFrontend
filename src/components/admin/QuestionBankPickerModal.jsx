import { useCallback, useEffect, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Database, Layers, Search } from "lucide-react";
import { adminApi } from "../../services/api";
import { useToast } from "../ui/ToastContext";
import { Badge, Button, Modal, Spinner } from "../ui/Common";
import { questionTypeLabel } from "../../utils/formatters";

const PICKER_PAGE_SIZE = 50;

export default function QuestionBankPickerModal({ open, onClose, onAddQuestions }) {
  const { addToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [addingAll, setAddingAll] = useState(false);
  const [data, setData] = useState(null);
  const [subjectFilter, setSubjectFilter] = useState("");
  const [topicFilter, setTopicFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedMap, setSelectedMap] = useState(() => new Map());

  const loadBank = useCallback(() => {
    setLoading(true);
    adminApi
      .listQuestionBank({
        subject: subjectFilter,
        topic: topicFilter,
        questionType: typeFilter,
        search,
        page,
        pageSize: PICKER_PAGE_SIZE,
      })
      .then(setData)
      .catch((err) => addToast(err.message || "Failed to load Question Bank", "error"))
      .finally(() => setLoading(false));
  }, [subjectFilter, topicFilter, typeFilter, search, page, addToast]);

  useEffect(() => {
    if (!open) return;
    setPage(1);
    setSelectedMap(new Map());
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(loadBank, 250);
    return () => clearTimeout(t);
  }, [open, loadBank]);

  const pageItems = data?.items || [];
  const groups = data?.groups || [];
  const totalCount = data?.total_count ?? pageItems.length;
  const totalPages = data?.total_pages || 1;
  const currentPage = data?.page || page;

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
        topic: topicFilter,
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
      subtitle="Paginated browser (50 per page) for fast loading across 1,000+ questions."
      maxWidth="max-w-3xl"
    >
      <div className="space-y-4">
        {/* Filters */}
        <div className="grid gap-2.5 sm:grid-cols-4">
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
            onChange={(e) => {
              setSubjectFilter(e.target.value);
              setTopicFilter("");
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-brand-600 focus:outline-none"
          >
            <option value="">All Subjects</option>
            {(data?.subjects || []).map((s) => (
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
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-brand-600 focus:outline-none"
          >
            <option value="">All Types</option>
            <option value="mcq">MCQ</option>
            <option value="fillup">Fillup</option>
            <option value="match">Match</option>
            <option value="true_false">True / False</option>
            <option value="coding">Java Coding</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            {(data?.topics || []).length > 0 && (
              <>
                <span className="font-medium text-slate-500">Topic:</span>
                <select
                  aria-label="Filter by topic"
                  value={topicFilter}
                  onChange={(e) => {
                    setTopicFilter(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs focus:border-brand-600 focus:outline-none"
                >
                  <option value="">All Topics</option>
                  {(data?.topics || []).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </>
            )}
            <span className="text-slate-500 font-mono">
              Showing {pageItems.length} of {totalCount} matching
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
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

        {loading ? (
          <Spinner label="Loading Question Bank..." />
        ) : groups.length === 0 ? (
          <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-300 py-10 text-center text-sm text-slate-500">
            <Database className="mb-2 h-6 w-6 text-slate-400" />
            No questions match your filters in the Question Bank.
          </div>
        ) : (
          <div className="max-h-96 space-y-4 overflow-y-auto pr-1">
            {groups.map((subj) => (
              <div key={subj.subject} className="rounded-xl border border-slate-200 bg-white">
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
                  <span className="text-sm font-bold text-slate-900">{subj.subject}</span>
                  <Badge variant="info">{subj.total_count} Qs on page</Badge>
                </div>
                <div className="divide-y divide-slate-100">
                  {subj.topics.map((topicGroup) => {
                    const allTopicSelected = topicGroup.items.every((i) => selectedMap.has(i.id));
                    return (
                      <div key={topicGroup.topic} className="p-3">
                        <div className="mb-2 flex items-center justify-between">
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
                                <div className="flex items-start gap-2.5 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleItem(item)}
                                    className="mt-1 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-600"
                                  />
                                  <div className="min-w-0">
                                    <p className="whitespace-pre-wrap text-sm font-medium text-slate-900 line-clamp-3">
                                      {item.prompt}
                                    </p>
                                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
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

        {totalPages > 1 && (
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs">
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

        <div className="flex items-center justify-between border-t border-slate-200 pt-3">
          <span className="text-xs font-semibold text-slate-600">
            {selectedMap.size} question{selectedMap.size === 1 ? "" : "s"} selected
          </span>
          <div className="flex gap-2">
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
