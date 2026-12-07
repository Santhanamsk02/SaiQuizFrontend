import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Database, Search } from "lucide-react";
import { adminApi } from "../../services/api";
import { useToast } from "../ui/ToastContext";
import { Badge, Button, Modal, Spinner } from "../ui/Common";
import { questionTypeLabel } from "../../utils/formatters";

export default function QuestionBankPickerModal({ open, onClose, onAddQuestions }) {
  const { addToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [subjectFilter, setSubjectFilter] = useState("");
  const [topicFilter, setTopicFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState(new Set());

  const loadBank = useCallback(() => {
    setLoading(true);
    adminApi
      .listQuestionBank({
        subject: subjectFilter,
        topic: topicFilter,
        questionType: typeFilter,
        search,
      })
      .then(setData)
      .catch((err) => addToast(err.message || "Failed to load Question Bank", "error"))
      .finally(() => setLoading(false));
  }, [subjectFilter, topicFilter, typeFilter, search, addToast]);

  useEffect(() => {
    if (!open) return;
    setSelectedIds(new Set());
    loadBank();
  }, [open, loadBank]);

  const allItems = data?.items || [];
  const groups = data?.groups || [];

  const itemsById = useMemo(() => {
    const map = new Map();
    allItems.forEach((item) => map.set(item.id, item));
    return map;
  }, [allItems]);

  const toggleItem = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleTopicSelection = (topicItems) => {
    const ids = topicItems.map((i) => i.id);
    const allSelected = ids.length > 0 && ids.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        ids.forEach((id) => next.delete(id));
      } else {
        ids.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const selectAllFiltered = () => {
    const allSelected = allItems.length > 0 && allItems.every((i) => selectedIds.has(i.id));
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(allItems.map((i) => i.id)));
    }
  };

  const handleConfirm = () => {
    const chosen = Array.from(selectedIds)
      .map((id) => itemsById.get(id))
      .filter(Boolean)
      .map((item) => ({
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

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add Questions from Question Bank"
      subtitle="Browse questions grouped by Subject and Topic, then select items to add to this quiz."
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
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search question text..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter by subject"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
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
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-brand-600 focus:outline-none"
          >
            <option value="">All Types</option>
            <option value="mcq">MCQ</option>
            <option value="fillup">Fillup</option>
            <option value="match">Match</option>
            <option value="true_false">True / False</option>
          </select>
        </div>

        {(data?.topics || []).length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-medium text-slate-500">Topic:</span>
              <select
                aria-label="Filter by topic"
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs focus:border-brand-600 focus:outline-none"
              >
                <option value="">All Topics</option>
                {(data?.topics || []).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            {allItems.length > 0 && (
              <button
                type="button"
                onClick={selectAllFiltered}
                className="font-semibold text-brand-700 hover:underline"
              >
                {allItems.every((i) => selectedIds.has(i.id))
                  ? "Deselect all shown"
                  : `Select all ${allItems.length} shown`}
              </button>
            )}
          </div>
        )}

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
                  <Badge variant="info">{subj.total_count} Qs</Badge>
                </div>
                <div className="divide-y divide-slate-100">
                  {subj.topics.map((topicGroup) => {
                    const allTopicSelected = topicGroup.items.every((i) =>
                      selectedIds.has(i.id)
                    );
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
                            const checked = selectedIds.has(item.id);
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
                                    onChange={() => toggleItem(item.id)}
                                    className="mt-1 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-600"
                                  />
                                  <div className="min-w-0">
                                    <p className="text-sm font-medium text-slate-900">
                                      {item.prompt}
                                    </p>
                                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                      <Badge variant="neutral">
                                        {questionTypeLabel(item.question_type)}
                                      </Badge>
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

        <div className="flex items-center justify-between border-t border-slate-200 pt-3">
          <span className="text-xs font-semibold text-slate-600">
            {selectedIds.size} question{selectedIds.size === 1 ? "" : "s"} selected
          </span>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={handleConfirm} disabled={selectedIds.size === 0}>
              <Check className="h-4 w-4" />
              Add Selected to Quiz
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
