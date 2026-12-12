import { useEffect, useMemo, useState } from "react";
import { Check, CheckSquare, Plus, Search, Square } from "lucide-react";
import { adminApi } from "../../services/api";
import { Badge, Button, Modal, Spinner } from "../ui/Common";

function difficultyVariant(diff) {
  if (diff === "Easy") return "success";
  if (diff === "Hard") return "danger";
  return "warning";
}

export default function RoadmapQuestionPickerModal({
  open,
  onClose,
  track, // "coding" | "sql"
  topicTitle = "",
  existingQuestionIds = [],
  onAddQuestions,
}) {
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState("");
  const [topicFilter, setTopicFilter] = useState("all");
  const [diffFilter, setDiffFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState([]);

  const existingSet = useMemo(
    () => new Set((existingQuestionIds || []).map((id) => Number(id))),
    [existingQuestionIds]
  );

  useEffect(() => {
    if (!open) return;
    setSelectedIds([]);
    setSearch("");
    setDiffFilter("all");
    setLoading(true);

    adminApi
      .listQuestionBank({
        question_type: track,
        page: 1,
        page_size: 1000,
      })
      .then((res) => {
        const list = res?.items || res || [];
        setItems(Array.isArray(list) ? list : []);
        // Pre-select matching QB topic if one matches node title
        const normalizedTitle = String(topicTitle || "").trim().toLowerCase();
        const topicsInList = Array.from(new Set(list.map((q) => q.topic).filter(Boolean)));
        const matchingTopic = topicsInList.find(
          (t) => t.toLowerCase() === normalizedTitle
        );
        setTopicFilter(matchingTopic || "all");
      })
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, [open, track, topicTitle]);

  const availableTopics = useMemo(
    () => Array.from(new Set(items.map((q) => q.topic).filter(Boolean))).sort(),
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (topicFilter !== "all" && item.topic !== topicFilter) return false;
      const diff = item.payload?.difficulty || "Medium";
      if (diffFilter !== "all" && diff !== diffFilter) return false;
      const title = String(item.payload?.title || item.prompt || "").toLowerCase();
      if (q && !title.includes(q) && !String(item.topic || "").toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [items, topicFilter, diffFilter, search]);

  const toggleId = (id) => {
    if (existingSet.has(id)) return;
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectAllFiltered = () => {
    const addable = filteredItems.map((i) => i.id).filter((id) => !existingSet.has(id));
    setSelectedIds((prev) => Array.from(new Set([...prev, ...addable])));
  };

  const selectedObjects = useMemo(() => {
    const map = new Map(items.map((i) => [i.id, i]));
    return selectedIds.map((id) => map.get(id)).filter(Boolean);
  }, [items, selectedIds]);

  const handleConfirm = () => {
    if (selectedObjects.length === 0) return;
    onAddQuestions(selectedObjects);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Add ${track === "sql" ? "SQL" : "Coding"} Questions`}
      subtitle={`Pick questions from the Question Bank for "${topicTitle || "Topic"}" (ordered as added).`}
      maxWidth="max-w-4xl"
    >
      <div className="space-y-4">
        {/* Filters */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search question title or topic..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs font-medium text-slate-900 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter Question Bank by topic"
            value={topicFilter}
            onChange={(e) => setTopicFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-sky-500 focus:outline-none"
          >
            <option value="all">All QB Topics ({availableTopics.length})</option>
            {availableTopics.map((t) => (
              <option key={t} value={t}>
                Topic: {t}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by difficulty"
            value={diffFilter}
            onChange={(e) => setDiffFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-sky-500 focus:outline-none"
          >
            <option value="all">All Difficulties</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>
        </div>

        {/* Selection Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-100 bg-sky-50/50 px-3.5 py-2 text-xs">
          <span className="font-semibold text-slate-700">
            Showing <strong className="font-mono">{filteredItems.length}</strong> {track.toUpperCase()} problems •{" "}
            <strong className="font-mono text-sky-700">{selectedIds.length}</strong> newly selected
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={selectAllFiltered}
              className="rounded-lg border border-sky-200 bg-white px-2.5 py-1 font-semibold text-sky-800 hover:bg-sky-50"
            >
              Select All Filtered
            </button>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="rounded-lg px-2 py-1 font-semibold text-slate-500 hover:text-slate-800"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Questions List */}
        {loading ? (
          <div className="py-10">
            <Spinner label={`Loading ${track.toUpperCase()} questions from bank...`} />
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
            No matching {track.toUpperCase()} questions found in the Question Bank.
          </div>
        ) : (
          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white">
            {filteredItems.map((item) => {
              const title = item.payload?.title || item.prompt;
              const diff = item.payload?.difficulty || "Medium";
              const dbName = item.payload?.database_name || item.payload?.database_key || "";
              const alreadyAdded = existingSet.has(item.id);
              const isPicked = selectedIds.includes(item.id);

              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={alreadyAdded}
                  onClick={() => toggleId(item.id)}
                  className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors ${
                    alreadyAdded
                      ? "cursor-default bg-emerald-50/40 opacity-75"
                      : isPicked
                      ? "bg-sky-50/80"
                      : "hover:bg-slate-50"
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    {alreadyAdded ? (
                      <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                    ) : isPicked ? (
                      <CheckSquare className="h-4 w-4 shrink-0 text-sky-600" />
                    ) : (
                      <Square className="h-4 w-4 shrink-0 text-slate-300" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-slate-900 sm:text-sm">
                        {title}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {item.topic}
                        {dbName ? ` • DB: ${dbName}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Badge variant={difficultyVariant(diff)}>{diff}</Badge>
                    {alreadyAdded && <Badge variant="success">Added</Badge>}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={selectedIds.length === 0}
            onClick={handleConfirm}
          >
            <Plus className="h-3.5 w-3.5" />
            Add {selectedIds.length || ""} Question{selectedIds.length === 1 ? "" : "s"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
