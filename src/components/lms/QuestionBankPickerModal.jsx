import { useEffect, useState } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { adminApi } from "../../services/api";
import { Badge, Button, Modal, Spinner } from "../ui/Common";
import { questionTypeLabel } from "../../utils/formatters";

const PICKER_PAGE_SIZE = 25;

export default function QuestionBankPickerModal({
  open,
  onClose,
  allowedTypes = null, // e.g. ["mcq", "true_false"] or null for all
  multiSelect = true,
  existingBankIds = [],
  onSelect,
  title = "Import Questions from Question Bank",
}) {
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [topicFilter, setTopicFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedMap, setSelectedMap] = useState(() => new Map());
  const [subjects, setSubjects] = useState([]);
  const [topics, setTopics] = useState([]);

  const allowedTypesKey = Array.isArray(allowedTypes) ? allowedTypes.join(",") : "";

  useEffect(() => {
    if (!open) return;
    setSelectedMap(new Map());
    setPage(1);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      const params = { page, pageSize: PICKER_PAGE_SIZE };
      if (search.trim()) params.search = search.trim();
      if (typeFilter !== "all") {
        params.questionType = typeFilter;
      } else if (allowedTypesKey) {
        params.questionType = allowedTypesKey;
      }
      if (subjectFilter !== "all") params.subject = subjectFilter;
      if (topicFilter !== "all") params.topic = topicFilter;

      adminApi
        .listQuestionBank(params)
        .then((res) => {
          if (!active) return;
          const rows = Array.isArray(res) ? res : res?.items || [];
          setItems(rows);
          setTotalCount(res?.total_count ?? rows.length);
          setTotalPages(Math.max(1, res?.total_pages || 1));
          if (Array.isArray(res?.subjects)) {
            setSubjects(res.subjects);
          } else {
            setSubjects(Array.from(new Set(rows.map((r) => r.subject).filter(Boolean))).sort());
          }
          if (Array.isArray(res?.topics)) {
            setTopics(res.topics);
          } else {
            setTopics(Array.from(new Set(rows.map((r) => r.topic).filter(Boolean))).sort());
          }
        })
        .catch(() => {
          if (active) {
            setItems([]);
            setTotalCount(0);
            setTotalPages(1);
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, search, typeFilter, subjectFilter, topicFilter, page, allowedTypesKey]);

  const existingSet = new Set(existingBankIds);

  const toggleItem = (item) => {
    if (!multiSelect) {
      onSelect([item]);
      onClose();
      return;
    }
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (next.has(item.id)) next.delete(item.id);
      else next.set(item.id, item);
      return next;
    });
  };

  const toggleAllOnPage = () => {
    const selectable = items.filter((i) => !existingSet.has(i.id));
    if (selectable.length === 0) return;
    const allSelected = selectable.every((i) => selectedMap.has(i.id));
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (allSelected) {
        selectable.forEach((i) => next.delete(i.id));
      } else {
        selectable.forEach((i) => next.set(i.id, i));
      }
      return next;
    });
  };

  const handleConfirm = () => {
    const picked = Array.from(selectedMap.values());
    onSelect(picked);
    onClose();
  };

  const startRow = totalCount === 0 ? 0 : (page - 1) * PICKER_PAGE_SIZE + 1;
  const endRow = Math.min(page * PICKER_PAGE_SIZE, totalCount);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      subtitle="Search by keyword, filter by subject, topic or type, with fast paginated browsing."
      maxWidth="max-w-4xl"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search prompt or title..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs focus:border-sky-500 focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter by question type"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold focus:border-sky-500 focus:outline-none"
          >
            <option value="all">All Question Types</option>
            {(allowedTypes || ["mcq", "true_false", "fillup", "match", "coding", "sql"]).map(
              (t) => (
                <option key={t} value={t}>
                  {questionTypeLabel(t)}
                </option>
              )
            )}
          </select>
          <select
            aria-label="Filter by subject"
            value={subjectFilter}
            onChange={(e) => {
              setSubjectFilter(e.target.value);
              setTopicFilter("all");
              setPage(1);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold focus:border-sky-500 focus:outline-none"
          >
            <option value="all">All Subjects</option>
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by topic"
            value={topicFilter}
            onChange={(e) => {
              setTopicFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold focus:border-sky-500 focus:outline-none"
          >
            <option value="all">All Topics</option>
            {topics.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-mono font-medium text-slate-500">
            Showing {startRow}–{endRow} of {totalCount} question{totalCount === 1 ? "" : "s"}
          </span>
          {multiSelect && items.some((i) => !existingSet.has(i.id)) && (
            <button
              type="button"
              onClick={toggleAllOnPage}
              className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100"
            >
              Toggle All on Page
            </button>
          )}
        </div>

        <div className="max-h-[42vh] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-sky-100 bg-white">
          {loading ? (
            <div className="p-8">
              <Spinner label="Loading Question Bank..." />
            </div>
          ) : items.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No matching questions found in the Question Bank.
            </div>
          ) : (
            items.map((item) => {
              const selected = selectedMap.has(item.id);
              const alreadyAdded = existingSet.has(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={alreadyAdded}
                  onClick={() => toggleItem(item)}
                  className={`flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors ${
                    alreadyAdded
                      ? "cursor-not-allowed bg-slate-50 opacity-60"
                      : selected
                      ? "bg-sky-50"
                      : "hover:bg-sky-50/50"
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="info">{questionTypeLabel(item.question_type)}</Badge>
                      {item.subject && <Badge variant="neutral">{item.subject}</Badge>}
                      {item.topic && <Badge variant="sky">{item.topic}</Badge>}
                      {alreadyAdded && <Badge variant="success">Already Attached</Badge>}
                    </div>
                    <p className="line-clamp-2 text-xs font-semibold text-slate-900">
                      {item.payload?.title || item.prompt}
                    </p>
                  </div>
                  <div className="shrink-0 pt-1">
                    {selected && <CheckCircle2 className="h-4.5 w-4.5 text-sky-600" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-100 bg-sky-50/40 px-3 py-2 text-xs">
            <span className="font-semibold text-slate-600">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-sky-100 pt-3">
          <span className="text-xs font-semibold text-slate-500">
            {multiSelect
              ? `${selectedMap.size} question${selectedMap.size === 1 ? "" : "s"} selected`
              : "Click a question to select"}
          </span>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            {multiSelect && (
              <Button
                variant="primary"
                size="sm"
                disabled={selectedMap.size === 0}
                onClick={handleConfirm}
              >
                Add Selected ({selectedMap.size})
              </Button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
