import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code2,
  Database,
  Download,
  ExternalLink,
  FolderOpen,
  GripVertical,
  Layers,
  Lightbulb,
  Pencil,
  Plus,
  Search,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import PortalLayout from "../../components/layout/PortalLayout";
import { Badge, Button, Card, EmptyState, Modal, Spinner } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";
import { adminApi } from "../../services/api";
import { questionTypeLabel } from "../../utils/formatters";
import BulkUploadModal from "../../components/admin/BulkUploadModal";
import QuestionEditorFields, {
  createDefaultQuestion,
  sanitizeQuestionForApi,
  validateQuestionInput,
} from "../../components/admin/QuestionEditorFields";
import {
  DIFFICULTY_LEVELS,
  DIFFICULTY_STYLES,
  DifficultyPill,
  normalizeDifficulty,
} from "../../components/roadmap/RoadmapDifficultyStats";

function typeBadgeVariant(type) {
  if (type === "mcq") return "info";
  if (type === "fillup") return "violet";
  if (type === "match") return "sky";
  if (type === "true_false") return "warning";
  return "neutral";
}

function QuestionAnswerAccordion({ item, isOpen, onToggle }) {
  const p = item.payload || {};
  const hasExplanation = Boolean(p.explanation && String(p.explanation).trim());
  const isCoding = item.question_type === "coding" || item.question_type === "sql";
  const imageCount = isCoding
    ? (p.example_testcases || []).filter((ex) => Boolean(ex?.image)).length
    : 0;

  return (
    <div className="mt-2.5">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
          isOpen
            ? "border-sky-300 bg-sky-50 text-sky-900"
            : "border-slate-200 bg-slate-50/80 text-slate-600 hover:border-sky-200 hover:bg-sky-50/50 hover:text-sky-800"
        }`}
      >
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform duration-150 ${isOpen ? "rotate-180" : ""}`}
        />
        <span>
          {isCoding
            ? "Problem Specs, Examples & Testcases"
            : hasExplanation
            ? "Answer & Explanation"
            : "Show Answer"}
        </span>
        {hasExplanation && !isOpen && (
          <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-700">
            + Explanation
          </span>
        )}
        {imageCount > 0 && !isOpen && (
          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
            {imageCount} Image{imageCount === 1 ? "" : "s"}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="mt-2.5 space-y-3 rounded-xl border border-sky-100 bg-gradient-to-br from-sky-50/50 via-white to-slate-50/60 p-3.5 text-xs">
          {/* MCQ Options */}
          {item.question_type === "mcq" && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Options & Correct Key
              </p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {(p.options || []).map((opt, idx) => {
                  const isCorrect = idx === p.correct_option_index;
                  return (
                    <div
                      key={idx}
                      className={`flex items-start justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                        isCorrect
                          ? "border-emerald-300 bg-emerald-50 font-semibold text-emerald-950"
                          : "border-slate-200 bg-white text-slate-700"
                      }`}
                    >
                      <span className="whitespace-pre-wrap break-words">
                        <span className="mr-1.5 font-mono text-[11px] font-bold text-slate-400">
                          {String.fromCharCode(65 + idx)}.
                        </span>
                        {opt}
                      </span>
                      {isCorrect && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Fillup Accepted Answers */}
          {item.question_type === "fillup" && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Accepted Answers ({p.case_sensitive ? "Case-Sensitive" : "Case-Insensitive"})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(p.accepted_answers || []).map((ans, idx) => (
                  <span
                    key={idx}
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono font-semibold text-emerald-900"
                  >
                    {ans}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Match Pairs */}
          {item.question_type === "match" && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Matching Pairs
              </p>
              <div className="space-y-1.5">
                {(p.pairs || []).map((pair, idx) => (
                  <div
                    key={idx}
                    className="grid items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 sm:grid-cols-[1fr_auto_1fr]"
                  >
                    <span className="font-medium text-slate-800">{pair.left}</span>
                    <span className="hidden text-slate-400 sm:inline">→</span>
                    <span className="font-semibold text-emerald-800">{pair.right}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* True / False */}
          {item.question_type === "true_false" && (
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Correct Answer:
              </span>
              <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-bold text-emerald-900">
                {p.correct_answer ? "True" : "False"}
              </span>
            </div>
          )}

          {/* Coding Specs */}
          {item.question_type === "coding" && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info">{p.difficulty || "Medium"}</Badge>
                <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                  {p.method_definition?.className || "Solution"}.
                  {p.method_definition?.methodName || "solve"}() → {p.method_definition?.returnType || "int"}
                </span>
                <span className="font-mono text-[11px] text-slate-600">
                  {(p.input_testcases || []).length} input testcases
                </span>
                <span className="font-mono text-[11px] text-slate-600">
                  {(p.example_testcases || []).length} examples
                </span>
              </div>
              {p.description && (
                <p className="max-h-32 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-2.5 text-slate-700">
                  {p.description}
                </p>
              )}
              {(p.example_testcases || []).some((ex) => ex?.image) && (
                <div className="flex flex-wrap gap-2">
                  {(p.example_testcases || []).map((ex, eIdx) =>
                    ex?.image ? (
                      <div key={eIdx} className="rounded-lg border border-sky-200 bg-white p-1.5">
                        <p className="mb-1 text-[10px] font-bold text-slate-500">
                          Example {eIdx + 1} Visual
                        </p>
                        <img
                          src={ex.image}
                          alt={`Example ${eIdx + 1}`}
                          className="max-h-24 max-w-[180px] rounded object-contain"
                        />
                      </div>
                    ) : null
                  )}
                </div>
              )}
              {p.hint && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-amber-900">
                  <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span className="whitespace-pre-wrap">{p.hint}</span>
                </div>
              )}
            </div>
          )}

          {/* SQL Specs */}
          {item.question_type === "sql" && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info">{p.difficulty || "Medium"}</Badge>
                <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-800">
                  PostgreSQL ({p.order_sensitive ? "Order Sensitive" : "Unordered"})
                </span>
                <span className="font-mono text-[11px] text-slate-600">
                  {(p.input_testcases || []).length} datasets
                </span>
                <span className="font-mono text-[11px] text-slate-600">
                  {(p.example_testcases || []).length} examples
                </span>
              </div>
              {p.description && (
                <p className="max-h-28 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-2.5 text-slate-700">
                  {p.description}
                </p>
              )}
              {p.schema_sql && (
                <pre className="max-h-36 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 font-mono text-[11px] text-slate-700">
                  {p.schema_sql}
                </pre>
              )}
              {p.solution && (
                <pre className="max-h-32 overflow-auto rounded-lg border border-emerald-200 bg-emerald-50/40 p-2.5 font-mono text-[11px] text-emerald-900">
                  {p.solution}
                </pre>
              )}
              {p.hint && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-amber-900">
                  <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span className="whitespace-pre-wrap">{p.hint}</span>
                </div>
              )}
            </div>
          )}

          {/* Explanation Block (for objective questions) */}
          {!isCoding && (
            <div className="rounded-lg border border-sky-200/80 bg-white p-2.5 leading-relaxed text-slate-700">
              <span className="font-bold uppercase tracking-wider text-sky-900">
                Explanation:{" "}
              </span>
              {hasExplanation ? (
                <span className="whitespace-pre-wrap">{p.explanation}</span>
              ) : (
                <span className="italic text-slate-400">No explanation provided.</span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function BankQuestionCard({
  item,
  isSelected,
  isDetailsOpen,
  onToggleSelect,
  onToggleDetails,
  onEdit,
  onTogglePractice,
  onDelete,
  orderPosition = null,
  canMoveUp = false,
  canMoveDown = false,
  onMoveUp = null,
  onMoveDown = null,
  draggable = false,
  isDragOver = false,
  onDragStart = null,
  onDragOver = null,
  onDrop = null,
  onDragEnd = null,
}) {
  const isCodingOrSql = item.question_type === "coding" || item.question_type === "sql";
  const diff = isCodingOrSql ? normalizeDifficulty(item.payload?.difficulty) : null;

  return (
    <div
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      className={`rounded-2xl border p-4 shadow-xs transition-all ${
        isDragOver
          ? "border-indigo-400 bg-indigo-50/50 ring-2 ring-indigo-300"
          : isSelected
          ? "border-sky-400 bg-sky-50/40 shadow-sky-500/10"
          : "border-slate-200/90 bg-white hover:border-sky-200"
      }`}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          {orderPosition !== null && (
            <div className="mt-0.5 flex shrink-0 flex-col items-center gap-1 rounded-xl border border-slate-200 bg-slate-50/90 p-1">
              <div className="flex items-center gap-0.5 px-1 text-slate-400" title="Drag to reorder">
                <GripVertical className="h-3.5 w-3.5 cursor-grab active:cursor-grabbing" />
                <span className="font-mono text-[10px] font-extrabold text-slate-700">
                  #{orderPosition}
                </span>
              </div>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  disabled={!canMoveUp}
                  onClick={onMoveUp}
                  title="Move up in practice order"
                  aria-label="Move question up"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition-colors hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={!canMoveDown}
                  onClick={onMoveDown}
                  title="Move down in practice order"
                  aria-label="Move question down"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition-colors hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
              </div>
            </div>
          )}
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => onToggleSelect(item.id)}
            aria-label={`Select question ${item.id}`}
            className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={typeBadgeVariant(item.question_type)}>
                {questionTypeLabel(item.question_type)}
              </Badge>
              {diff && <DifficultyPill difficulty={diff} compact />}
              {item.is_practice !== false ? (
                <Badge variant="success">Practice + Quiz</Badge>
              ) : (
                <Badge variant="violet">Quiz Only</Badge>
              )}
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                {item.marks} mark{item.marks === 1 ? "" : "s"}
              </span>
            </div>

            <p className="mt-2 max-h-52 overflow-y-auto whitespace-pre-wrap break-words text-[13px] font-semibold leading-relaxed text-slate-900 sm:text-sm">
              {item.prompt}
            </p>

            <QuestionAnswerAccordion
              item={item}
              isOpen={isDetailsOpen}
              onToggle={() => onToggleDetails(item.id)}
            />
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-7 lg:pl-0">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onEdit(item)}
            aria-label="Edit bank question"
          >
            <Pencil className="h-3.5 w-3.5" />
            {isCodingOrSql ? "Edit Problem" : "Edit"}
            <ExternalLink className="h-3 w-3 text-slate-400" />
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onTogglePractice(item)}
            title={
              item.is_practice !== false
                ? "Click to restrict strictly to Quizzes"
                : "Click to allow in Student Practice"
            }
          >
            {item.is_practice !== false ? "Set Quiz-Only" : "Enable Practice"}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onDelete(item)}
            aria-label="Delete bank question"
            className="text-rose-600 hover:bg-rose-50"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function AdminQuestionBankPage() {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  const [subjectFilter, setSubjectFilter] = useState("");
  const [topicFilter, setTopicFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState("");
  const [practiceFilter, setPracticeFilter] = useState("");
  const [groupMode, setGroupMode] = useState("subject"); // "subject" | "difficulty"
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [collapsedSubjects, setCollapsedSubjects] = useState(new Set());
  const [collapsedDifficulties, setCollapsedDifficulties] = useState(new Set());
  const [expandedDetails, setExpandedDetails] = useState(() => new Set());

  // Modals & Bulk Selection
  const [uploadOpen, setUploadOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [savingSingle, setSavingSingle] = useState(false);
  const [newSubject, setNewSubject] = useState("");
  const [newTopic, setNewTopic] = useState("");
  const [newQuestion, setNewQuestion] = useState(() => createDefaultQuestion("mcq"));
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [dragState, setDragState] = useState(null);
  const [dragOverId, setDragOverId] = useState(null);
  const [savingOrderGroup, setSavingOrderGroup] = useState(null);
  const [topicOrderOpen, setTopicOrderOpen] = useState(false);
  const [topicOrderLoading, setTopicOrderLoading] = useState(false);
  const [topicOrderTrack, setTopicOrderTrack] = useState("coding");
  const [topicOrderData, setTopicOrderData] = useState({ coding: [], sql: [] });
  const [savingTopicOrder, setSavingTopicOrder] = useState(false);
  const [topicDragIdx, setTopicDragIdx] = useState(null);
  const [topicDragOverIdx, setTopicDragOverIdx] = useState(null);

  const loadBank = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.listQuestionBank({
        subject: subjectFilter,
        topic: topicFilter,
        questionType: typeFilter,
        difficulty: difficultyFilter,
        sortBy: groupMode === "difficulty" ? "difficulty" : undefined,
        isPractice: practiceFilter,
        search,
        page,
        pageSize: groupMode === "difficulty" ? 500 : 50,
      });
      setData(res);
    } catch (err) {
      addToast(err.message || "Failed to load Question Bank", "error");
    } finally {
      setLoading(false);
    }
  }, [
    subjectFilter,
    topicFilter,
    typeFilter,
    difficultyFilter,
    groupMode,
    practiceFilter,
    search,
    page,
    addToast,
  ]);

  useEffect(() => {
    const t = setTimeout(loadBank, 250);
    return () => clearTimeout(t);
  }, [loadBank]);

  const toggleSubject = (subj) => {
    setCollapsedSubjects((prev) => {
      const next = new Set(prev);
      if (next.has(subj)) next.delete(subj);
      else next.add(subj);
      return next;
    });
  };

  const toggleDifficultyGroup = (diffKey) => {
    setCollapsedDifficulties((prev) => {
      const next = new Set(prev);
      if (next.has(diffKey)) next.delete(diffKey);
      else next.add(diffKey);
      return next;
    });
  };

  const toggleDetailAccordion = (itemId) => {
    setExpandedDetails((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };

  const handleDownloadTemplate = async (format) => {
    try {
      await adminApi.downloadTemplate(format);
      addToast(`Downloaded sample ${format.toUpperCase()} template.`, "success");
    } catch (err) {
      addToast(err.message || "Template download failed", "error");
    }
  };

  const openCreateModal = () => {
    setNewSubject("");
    setNewTopic("");
    setNewQuestion(createDefaultQuestion("mcq"));
    setAddOpen(true);
  };

  const groups = useMemo(() => data?.groups || [], [data]);
  const pageItems = useMemo(() => data?.items || [], [data]);

  const difficultySections = useMemo(() => {
    const buckets = {
      Easy: new Map(),
      Medium: new Map(),
      Hard: new Map(),
      Standard: new Map(),
    };

    pageItems.forEach((item) => {
      const isCodeOrSql = item.question_type === "coding" || item.question_type === "sql";
      const bucketKey = isCodeOrSql
        ? normalizeDifficulty(item.payload?.difficulty)
        : "Standard";
      const subTopicKey = `${item.subject || "General"}|||${item.topic || "General"}`;
      if (!buckets[bucketKey].has(subTopicKey)) {
        buckets[bucketKey].set(subTopicKey, {
          key: subTopicKey,
          subject: item.subject || "General",
          topic: item.topic || "General",
          items: [],
        });
      }
      buckets[bucketKey].get(subTopicKey).items.push(item);
    });

    const topicOrderMaps = {
      coding: new Map(
        (data?.practice_topic_orders?.coding || []).map((name, idx) => [
          String(name).trim().toLowerCase(),
          idx,
        ])
      ),
      sql: new Map(
        (data?.practice_topic_orders?.sql || []).map((name, idx) => [
          String(name).trim().toLowerCase(),
          idx,
        ])
      ),
    };

    const getTopicRank = (tg) => {
      const sampleType = tg.items[0]?.question_type === "sql" ? "sql" : "coding";
      const map = topicOrderMaps[sampleType];
      const idx = map?.get(String(tg.topic || "").trim().toLowerCase());
      return idx !== undefined ? idx : Number.MAX_SAFE_INTEGER;
    };

    const orderedKeys = [...DIFFICULTY_LEVELS, "Standard"];
    return orderedKeys
      .map((key) => {
        const topicList = Array.from(buckets[key].values()).sort((a, b) => {
          const ra = getTopicRank(a);
          const rb = getTopicRank(b);
          if (ra !== rb) return ra - rb;
          return a.topic.localeCompare(b.topic);
        });
        topicList.forEach((tg) => {
          tg.items.sort((a, b) => {
            const oa = Number(a.practice_order || 0);
            const ob = Number(b.practice_order || 0);
            if (oa > 0 && ob > 0 && oa !== ob) return oa - ob;
            if (oa > 0 && ob <= 0) return -1;
            if (ob > 0 && oa <= 0) return 1;
            return a.id - b.id;
          });
        });
        const allItems = topicList.flatMap((t) => t.items);
        return {
          key,
          label: key === "Standard" ? "Objective (MCQ / Fillup / Match / T-F)" : key,
          totalCount: allItems.length,
          allItems,
          topics: topicList,
        };
      })
      .filter((sec) => sec.totalCount > 0);
  }, [pageItems, data?.practice_topic_orders]);

  const openEditQuestion = (item) => {
    const orderedIds =
      groupMode === "difficulty"
        ? difficultySections.flatMap((sec) => sec.allItems.map((entry) => entry.id))
        : groups.flatMap((g) => g.topics.flatMap((t) => t.items.map((entry) => entry.id)));
    navigate(`/admin/question-bank/${item.id}/edit`, {
      state: { queueIds: orderedIds },
    });
  };

  const handleCreateSingle = async (e) => {
    e.preventDefault();
    if (!newSubject.trim() || !newTopic.trim()) {
      addToast("Subject and Topic are required.", "warning");
      return;
    }
    const errMsg = validateQuestionInput(newQuestion, "Question");
    if (errMsg) {
      addToast(errMsg, "warning");
      return;
    }

    setSavingSingle(true);
    try {
      const sanitized = sanitizeQuestionForApi(newQuestion);
      const body = {
        subject: newSubject.trim(),
        topic: newTopic.trim(),
        is_practice: newQuestion.is_practice !== false,
        ...sanitized,
      };
      await adminApi.createBankItem(body);
      addToast("Added question to Question Bank.", "success");
      setAddOpen(false);
      setNewQuestion(createDefaultQuestion("mcq"));
      loadBank();
    } catch (err) {
      addToast(err.message || "Failed to save question", "error");
    } finally {
      setSavingSingle(false);
    }
  };

  const toggleSelectItem = (itemId) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };

  const toggleSelectTopic = (topicItems) => {
    const allSelected = topicItems.length > 0 && topicItems.every((i) => selectedIds.has(i.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        topicItems.forEach((i) => next.delete(i.id));
      } else {
        topicItems.forEach((i) => next.add(i.id));
      }
      return next;
    });
  };

  const toggleSelectAllPage = () => {
    const pageItems = data?.items || [];
    const allSelected = pageItems.length > 0 && pageItems.every((i) => selectedIds.has(i.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        pageItems.forEach((i) => next.delete(i.id));
      } else {
        pageItems.forEach((i) => next.add(i.id));
      }
      return next;
    });
  };

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    if (
      !window.confirm(
        `Delete ${ids.length} selected question(s) from the Question Bank? Existing quizzes will keep their copies.`
      )
    ) {
      return;
    }
    setBulkDeleting(true);
    try {
      const res = await adminApi.bulkDeleteBankItems(ids);
      setSelectedIds(new Set());
      addToast(`Deleted ${res.deleted_count} question(s) from Question Bank.`, "info");
      loadBank();
    } catch (err) {
      addToast(err.message || "Bulk delete failed.", "error");
    } finally {
      setBulkDeleting(false);
    }
  };

  const handleReorderGroup = async (groupKey, groupItems, fromIdx, toIdx, groupLabel) => {
    if (
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= groupItems.length ||
      toIdx >= groupItems.length ||
      fromIdx === toIdx
    ) {
      return;
    }

    const reordered = [...groupItems];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);
    const orderedIds = reordered.map((q) => q.id);

    const rankById = new Map(orderedIds.map((qid, idx) => [qid, idx + 1]));
    setData((prev) => {
      if (!prev?.items) return prev;
      return {
        ...prev,
        items: prev.items.map((row) =>
          rankById.has(row.id)
            ? { ...row, practice_order: rankById.get(row.id) }
            : row
        ),
      };
    });

    setSavingOrderGroup(groupKey);
    try {
      await adminApi.updatePracticeOrder(orderedIds);
      addToast(`Saved student practice order for ${groupLabel}.`, "success", 2000);
    } catch (err) {
      addToast(err.message || "Failed to update practice order.", "error");
      loadBank();
    } finally {
      setSavingOrderGroup(null);
    }
  };

  const openTopicOrderModal = async () => {
    setTopicOrderTrack(typeFilter === "sql" ? "sql" : "coding");
    setTopicOrderOpen(true);
    setTopicOrderLoading(true);
    try {
      const res = await adminApi.getPracticeTopicOrders();
      setTopicOrderData({
        coding: Array.isArray(res?.coding) ? res.coding : [],
        sql: Array.isArray(res?.sql) ? res.sql : [],
      });
    } catch (err) {
      addToast(err.message || "Failed to load practice topics.", "error");
    } finally {
      setTopicOrderLoading(false);
    }
  };

  const handleReorderTopics = async (track, fromIdx, toIdx) => {
    const current = topicOrderData[track] || [];
    if (
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= current.length ||
      toIdx >= current.length ||
      fromIdx === toIdx
    ) {
      return;
    }

    const nextList = [...current];
    const [moved] = nextList.splice(fromIdx, 1);
    nextList.splice(toIdx, 0, moved);
    const orderedNames = nextList.map((entry) => entry.topic);

    setTopicOrderData((prev) => ({ ...prev, [track]: nextList }));
    setData((prev) =>
      prev
        ? {
            ...prev,
            practice_topic_orders: {
              ...(prev.practice_topic_orders || {}),
              [track]: orderedNames,
            },
          }
        : prev
    );

    setSavingTopicOrder(true);
    try {
      await adminApi.updatePracticeTopicOrder(track, orderedNames);
      addToast(
        `Saved ${track === "sql" ? "SQL" : "Java Coding"} topic order for students.`,
        "success",
        2000
      );
    } catch (err) {
      addToast(err.message || "Failed to save topic order.", "error");
      openTopicOrderModal();
    } finally {
      setSavingTopicOrder(false);
    }
  };

  const handleTogglePractice = async (item) => {
    const nextVal = !(item.is_practice !== false);
    try {
      await adminApi.updateBankItem(item.id, { is_practice: nextVal });
      addToast(
        nextVal
          ? "Question enabled for Student Practice & Quizzes."
          : "Question set to Quiz Only (hidden from Student Practice).",
        "info"
      );
      loadBank();
    } catch (err) {
      addToast(err.message || "Failed to update visibility", "error");
    }
  };

  const handleDeleteItem = async (item) => {
    if (!window.confirm("Remove this question from the Question Bank?")) return;
    try {
      await adminApi.deleteBankItem(item.id);
      setSelectedIds((prev) => {
        if (!prev.has(item.id)) return prev;
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
      addToast("Question removed from Question Bank.", "info");
      loadBank();
    } catch (err) {
      addToast(err.message || "Failed to delete question", "error");
    }
  };

  const allOnPageSelected =
    pageItems.length > 0 && pageItems.every((item) => selectedIds.has(item.id));

  const switchToDifficultyGrouping = (targetType = null) => {
    if (targetType !== null) {
      setTypeFilter(targetType);
    } else if (!["coding", "sql", "coding,sql"].includes(typeFilter)) {
      setTypeFilter("coding,sql");
    }
    setGroupMode("difficulty");
    setPage(1);
  };

  return (
    <PortalLayout
      title="Question Bank"
      subtitle="Organize objective and coding questions grouped by Subject and Topic with expandable answer keys and bulk management."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => handleDownloadTemplate("xlsx")}
          >
            <Download className="h-4 w-4" />
            Sample .xlsx
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => handleDownloadTemplate("docx")}
          >
            <Download className="h-4 w-4" />
            Sample .docx
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setUploadOpen(true)}
          >
            <Upload className="h-4 w-4" />
            Bulk Upload
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate("/admin/question-bank/new?type=coding")}
          >
            <Code2 className="h-4 w-4 text-sky-600" />
            New Coding Problem
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate("/admin/question-bank/new?type=sql")}
          >
            <Database className="h-4 w-4 text-indigo-600" />
            New SQL Problem
          </Button>
          <Button size="sm" onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            Add Question
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Clean Filter & Bulk Action Toolbar */}
        <Card className="space-y-3 p-4 sm:p-5">
          {/* Track Quick Tabs & Group-By Switch */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { label: "All Questions", value: "" },
                { label: "Java Coding", value: "coding", icon: Code2 },
                { label: "SQL Coding", value: "sql", icon: Database },
                { label: "Java + SQL", value: "coding,sql", icon: Layers },
              ].map((pill) => {
                const Icon = pill.icon;
                const active = typeFilter === pill.value;
                return (
                  <button
                    key={pill.label}
                    type="button"
                    onClick={() => {
                      setTypeFilter(pill.value);
                      setPage(1);
                      if (
                        pill.value === "" &&
                        groupMode === "difficulty" &&
                        !difficultyFilter
                      ) {
                        setGroupMode("subject");
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all ${
                      active
                        ? "border-sky-500 bg-sky-600 text-white shadow-2xs"
                        : "border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:text-slate-900"
                    }`}
                  >
                    {Icon && <Icon className="h-3.5 w-3.5" />}
                    {pill.label}
                  </button>
                );
              })}
            </div>

            {/* Grouping Mode Switch (Subject & Topic vs Group by Difficulty + Order Topics) */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-sky-200 bg-sky-50/60 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setGroupMode("subject");
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition-all ${
                    groupMode === "subject"
                      ? "bg-white text-sky-900 shadow-2xs ring-1 ring-sky-200"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <FolderOpen className="h-3.5 w-3.5 text-sky-600" />
                  By Subject
                </button>
                <button
                  type="button"
                  onClick={() => switchToDifficultyGrouping(null)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition-all ${
                    groupMode === "difficulty"
                      ? "bg-white text-sky-900 shadow-2xs ring-1 ring-sky-200"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Layers className="h-3.5 w-3.5 text-indigo-600" />
                  Group by Difficulty (Java / SQL)
                </button>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={openTopicOrderModal}
              >
                <ArrowUpDown className="h-3.5 w-3.5 text-indigo-600" />
                Order Topics
              </Button>
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search questions, subjects, topics..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by subject"
              value={subjectFilter}
              onChange={(e) => {
                setSubjectFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-sky-500 focus:outline-none"
            >
              <option value="">All Subjects</option>
              {(data?.subjects || []).map((s) => (
                <option key={s} value={s}>
                  Subject: {s}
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
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-sky-500 focus:outline-none"
            >
              <option value="">All Topics</option>
              {(data?.topics || []).map((t) => (
                <option key={t} value={t}>
                  Topic: {t}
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
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-sky-500 focus:outline-none"
            >
              <option value="">All Types</option>
              <option value="coding,sql">Java &amp; SQL</option>
              <option value="coding">Java Coding</option>
              <option value="sql">SQL Coding</option>
              <option value="mcq">Multiple Choice (MCQ)</option>
              <option value="fillup">Fill in the Blank</option>
              <option value="match">Match the Following</option>
              <option value="true_false">True / False</option>
            </select>

            <select
              aria-label="Filter by difficulty"
              value={difficultyFilter}
              onChange={(e) => {
                setDifficultyFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-sky-500 focus:outline-none"
            >
              <option value="">All Difficulties</option>
              <option value="Easy">Difficulty: Easy</option>
              <option value="Medium">Difficulty: Medium</option>
              <option value="Hard">Difficulty: Hard</option>
            </select>

            <select
              aria-label="Filter by visibility"
              value={practiceFilter}
              onChange={(e) => {
                setPracticeFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-sky-500 focus:outline-none"
            >
              <option value="">All Visibility</option>
              <option value="true">Practice + Quizzes</option>
              <option value="false">Quiz Only</option>
            </select>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
            <div className="flex flex-wrap items-center gap-2.5">
              <span>
                Showing <strong className="text-slate-800">{pageItems.length}</strong> of{" "}
                <strong className="text-slate-800">{data?.total_count ?? 0}</strong> questions
                {" • "}Page {data?.page || page} of {data?.total_pages || 1}
              </span>
              {pageItems.length > 0 && (
                <Button variant="secondary" size="sm" onClick={toggleSelectAllPage}>
                  {allOnPageSelected ? (
                    <CheckSquare className="h-3.5 w-3.5 text-sky-600" />
                  ) : (
                    <Square className="h-3.5 w-3.5 text-slate-400" />
                  )}
                  {allOnPageSelected ? "Deselect Page" : `Select Page (${pageItems.length})`}
                </Button>
              )}
              {selectedIds.size > 0 && (
                <>
                  <Badge variant="info">{selectedIds.size} selected</Badge>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="font-semibold text-slate-500 hover:text-slate-800 hover:underline"
                  >
                    Clear
                  </button>
                  <Button
                    variant="danger"
                    size="sm"
                    loading={bulkDeleting}
                    onClick={handleBulkDelete}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Selected ({selectedIds.size})
                  </Button>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => handleDownloadTemplate("csv")}
                className="font-semibold text-sky-700 hover:underline"
              >
                Download .csv template
              </button>
            </div>
          </div>
        </Card>

        {/* Grouped Question Bank View */}
        {loading ? (
          <Spinner label="Loading Question Bank..." />
        ) : groups.length === 0 ? (
          <EmptyState
            icon={Database}
            title="Question Bank is empty"
            description="Upload an Excel/CSV/Word file or add questions manually. Questions are grouped cleanly by Subject and Topic."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="secondary" onClick={() => setUploadOpen(true)}>
                  <Upload className="h-4 w-4" />
                  Bulk Upload
                </Button>
                <Button onClick={openCreateModal}>
                  <Plus className="h-4 w-4" />
                  Add Question
                </Button>
              </div>
            }
          />
        ) : groupMode === "difficulty" ? (
          <div className="space-y-4">
            {difficultySections.map((sec) => {
              const collapsed = collapsedDifficulties.has(sec.key);
              const style = DIFFICULTY_STYLES[sec.key];
              const Icon = style?.icon || Layers;
              const secSelected =
                sec.allItems.length > 0 &&
                sec.allItems.every((i) => selectedIds.has(i.id));

              return (
                <Card
                  key={sec.key}
                  className={`overflow-hidden ${style?.border || "border-slate-200"}`}
                >
                  <div
                    className={`flex w-full flex-wrap items-center justify-between gap-2 border-b px-4 py-3.5 sm:px-5 ${
                      style?.headerBg || "bg-slate-50"
                    } ${style?.border || "border-slate-200"}`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleDifficultyGroup(sec.key)}
                      className="flex min-w-[140px] flex-1 items-center gap-2.5 text-left"
                    >
                      {collapsed ? (
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                      )}
                      <div
                        className={`rounded-lg border bg-white/90 p-1.5 ${
                          style?.border || "border-slate-200"
                        } ${style?.text || "text-slate-700"}`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <span
                        className={`truncate text-sm font-extrabold sm:text-base ${
                          style?.text || "text-slate-900"
                        }`}
                      >
                        {sec.label}
                      </span>
                    </button>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleSelectTopic(sec.allItems)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-sky-50"
                      >
                        {secSelected ? (
                          <CheckSquare className="h-3.5 w-3.5 text-sky-600" />
                        ) : (
                          <Square className="h-3.5 w-3.5 text-slate-400" />
                        )}
                        <span>{secSelected ? "Deselect" : "Select"} All</span>
                      </button>
                      <Badge variant="violet">{sec.topics.length} Topic(s)</Badge>
                      <Badge variant="info">{sec.totalCount} Qs</Badge>
                      {sec.key !== "Standard" && (
                        <span className="hidden rounded-lg border border-sky-200/80 bg-white/90 px-2 py-0.5 text-[10px] font-bold text-slate-600 sm:inline-flex">
                          Drag or ↑↓ to reorder practice sequence
                        </span>
                      )}
                    </div>
                  </div>

                  {!collapsed && (
                    <div className="divide-y divide-slate-200/80 bg-slate-50/30">
                      {sec.topics.map((topicGroup) => {
                        const topicSelected =
                          topicGroup.items.length > 0 &&
                          topicGroup.items.every((i) => selectedIds.has(i.id));
                        return (
                          <div key={topicGroup.key} className="p-4 sm:p-5">
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => toggleSelectTopic(topicGroup.items)}
                                className="inline-flex items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-sky-50"
                              >
                                {topicSelected ? (
                                  <CheckSquare className="h-3.5 w-3.5 text-sky-600" />
                                ) : (
                                  <Square className="h-3.5 w-3.5 text-slate-400" />
                                )}
                                <h3 className="text-xs font-bold uppercase tracking-wider text-sky-900">
                                  {topicGroup.subject} • Topic: {topicGroup.topic}
                                </h3>
                              </button>
                              <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                                {topicGroup.items.length} item
                                {topicGroup.items.length === 1 ? "" : "s"}
                              </span>
                            </div>

                            <div className="space-y-3">
                              {topicGroup.items.map((item, qIdx) => {
                                const groupKey = `${sec.key}|||${topicGroup.key}`;
                                const canReorder =
                                  sec.key !== "Standard" && topicGroup.items.length > 1;
                                const groupLabel = `${topicGroup.topic} (${sec.key})`;
                                return (
                                  <BankQuestionCard
                                    key={item.id}
                                    item={item}
                                    isSelected={selectedIds.has(item.id)}
                                    isDetailsOpen={expandedDetails.has(item.id)}
                                    onToggleSelect={toggleSelectItem}
                                    onToggleDetails={toggleDetailAccordion}
                                    onEdit={openEditQuestion}
                                    onTogglePractice={handleTogglePractice}
                                    onDelete={handleDeleteItem}
                                    orderPosition={sec.key !== "Standard" ? qIdx + 1 : null}
                                    canMoveUp={canReorder && qIdx > 0 && savingOrderGroup !== groupKey}
                                    canMoveDown={
                                      canReorder &&
                                      qIdx < topicGroup.items.length - 1 &&
                                      savingOrderGroup !== groupKey
                                    }
                                    onMoveUp={() =>
                                      handleReorderGroup(
                                        groupKey,
                                        topicGroup.items,
                                        qIdx,
                                        qIdx - 1,
                                        groupLabel
                                      )
                                    }
                                    onMoveDown={() =>
                                      handleReorderGroup(
                                        groupKey,
                                        topicGroup.items,
                                        qIdx,
                                        qIdx + 1,
                                        groupLabel
                                      )
                                    }
                                    draggable={canReorder}
                                    isDragOver={
                                      dragOverId === item.id && dragState?.groupKey === groupKey
                                    }
                                    onDragStart={() => {
                                      if (!canReorder) return;
                                      setDragState({ itemId: item.id, groupKey, fromIdx: qIdx });
                                    }}
                                    onDragOver={(e) => {
                                      if (!canReorder || dragState?.groupKey !== groupKey) return;
                                      e.preventDefault();
                                      if (dragOverId !== item.id) setDragOverId(item.id);
                                    }}
                                    onDrop={(e) => {
                                      if (!canReorder || dragState?.groupKey !== groupKey) return;
                                      e.preventDefault();
                                      const fromIdx = dragState.fromIdx;
                                      setDragState(null);
                                      setDragOverId(null);
                                      handleReorderGroup(
                                        groupKey,
                                        topicGroup.items,
                                        fromIdx,
                                        qIdx,
                                        groupLabel
                                      );
                                    }}
                                    onDragEnd={() => {
                                      setDragState(null);
                                      setDragOverId(null);
                                    }}
                                  />
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>
              );
            })}

            {(data?.total_pages || 1) > 1 && (
              <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                <span className="font-medium text-slate-600">
                  Page {data?.page || page} of {data?.total_pages || 1} ({data?.total_count ?? 0} total questions)
                </span>
                <div className="flex items-center justify-between gap-2 sm:justify-end">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={(data?.page || page) <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={(data?.page || page) >= (data?.total_pages || 1)}
                    onClick={() => setPage((p) => Math.min(data?.total_pages || 1, p + 1))}
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {groups.map((subj) => {
              const collapsed = collapsedSubjects.has(subj.subject);
              return (
                <Card key={subj.subject} className="overflow-hidden border-sky-100">
                  <button
                    type="button"
                    onClick={() => toggleSubject(subj.subject)}
                    className="flex w-full flex-wrap items-center justify-between gap-2 border-b border-sky-100 bg-gradient-to-r from-white via-sky-50/80 to-blue-50/60 px-4 py-3.5 text-left transition-colors hover:from-sky-50 sm:px-5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {collapsed ? (
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                      )}
                      <div className="rounded-lg bg-sky-100 p-1.5 text-sky-700">
                        <FolderOpen className="h-4 w-4" />
                      </div>
                      <span className="truncate text-sm font-bold text-slate-900 sm:text-base">
                        {subj.subject}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant="violet">{subj.topics.length} Topic(s)</Badge>
                      <Badge variant="info">{subj.total_count} Qs</Badge>
                    </div>
                  </button>

                  {!collapsed && (
                    <div className="divide-y divide-slate-200/80 bg-slate-50/30">
                      {subj.topics.map((topicGroup) => {
                        const topicSelected =
                          topicGroup.items.length > 0 &&
                          topicGroup.items.every((i) => selectedIds.has(i.id));
                        return (
                          <div key={topicGroup.topic} className="p-4 sm:p-5">
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => toggleSelectTopic(topicGroup.items)}
                                className="inline-flex items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-sky-50"
                              >
                                {topicSelected ? (
                                  <CheckSquare className="h-3.5 w-3.5 text-sky-600" />
                                ) : (
                                  <Square className="h-3.5 w-3.5 text-slate-400" />
                                )}
                                <h3 className="text-xs font-bold uppercase tracking-wider text-sky-900">
                                  Topic: {topicGroup.topic}
                                </h3>
                              </button>
                              <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                                {topicGroup.count} item{topicGroup.count === 1 ? "" : "s"}
                              </span>
                            </div>

                            <div className="space-y-3">
                              {topicGroup.items.map((item) => (
                                <BankQuestionCard
                                  key={item.id}
                                  item={item}
                                  isSelected={selectedIds.has(item.id)}
                                  isDetailsOpen={expandedDetails.has(item.id)}
                                  onToggleSelect={toggleSelectItem}
                                  onToggleDetails={toggleDetailAccordion}
                                  onEdit={openEditQuestion}
                                  onTogglePractice={handleTogglePractice}
                                  onDelete={handleDeleteItem}
                                />
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>
              );
            })}

            {(data?.total_pages || 1) > 1 && (
              <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                <span className="font-medium text-slate-600">
                  Page {data?.page || page} of {data?.total_pages || 1} ({data?.total_count ?? 0} total questions)
                </span>
                <div className="flex items-center justify-between gap-2 sm:justify-end">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={(data?.page || page) <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={(data?.page || page) >= (data?.total_pages || 1)}
                    onClick={() => setPage((p) => Math.min(data?.total_pages || 1, p + 1))}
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

      {/* Bulk Upload Modal */}
      <BulkUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        mode="bank"
        onSuccess={loadBank}
      />

      {/* Quick Add Question Modal (full-page studio also available; all edits open full-page studio) */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Question to Bank"
        subtitle="Store a reusable question under a Subject and Topic."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleCreateSingle} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Subject *
              </label>
              <input
                type="text"
                required
                list="subject-suggestions"
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                placeholder="e.g. Computer Science"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              />
              <datalist id="subject-suggestions">
                {(data?.subjects || []).map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Topic *
              </label>
              <input
                type="text"
                required
                list="topic-suggestions"
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                placeholder="e.g. Networking"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              />
              <datalist id="topic-suggestions">
                {(data?.topics || []).map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Question Type
              </label>
              <select
                value={newQuestion.question_type}
                onChange={(e) => {
                  const chosenType = e.target.value;
                  if (chosenType === "coding" || chosenType === "sql") {
                    setAddOpen(false);
                    navigate(`/admin/question-bank/new?type=${chosenType}`);
                    return;
                  }
                  const fresh = createDefaultQuestion(chosenType);
                  setNewQuestion({ ...fresh, prompt: newQuestion.prompt, marks: newQuestion.marks });
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              >
                <option value="mcq">Multiple Choice (MCQ)</option>
                <option value="fillup">Fill in the Blank</option>
                <option value="match">Match the Following</option>
                <option value="true_false">True / False</option>
                <option value="coding">Java Coding (opens full-page editor)</option>
                <option value="sql">SQL Coding (opens full-page editor)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Marks
              </label>
              <input
                type="number"
                min={0.5}
                max={100}
                step={0.5}
                value={newQuestion.marks}
                onChange={(e) => setNewQuestion((q) => ({ ...q, marks: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              />
            </div>
          </div>

          <QuestionEditorFields
            question={newQuestion}
            indexKey="bank-single"
            showPracticeToggle={true}
            onChange={(patch) => setNewQuestion((q) => ({ ...q, ...patch }))}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setAddOpen(false);
                navigate(`/admin/question-bank/new?type=${newQuestion.question_type || "mcq"}`);
              }}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Full-Page Studio
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={savingSingle}>
                Save to Question Bank
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Order Student Practice Topics Modal */}
      <Modal
        open={topicOrderOpen}
        onClose={() => setTopicOrderOpen(false)}
        title="Order Student Practice Topics"
        subtitle="Drag topics or use arrows to set the topic display and Next/Prev progression order for Java Coding & SQL Practice."
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-100 pb-3">
            <div className="inline-flex rounded-xl border border-sky-200 bg-sky-50/70 p-1">
              <button
                type="button"
                onClick={() => setTopicOrderTrack("coding")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                  topicOrderTrack === "coding"
                    ? "bg-white text-sky-900 shadow-2xs ring-1 ring-sky-200"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Code2 className="h-3.5 w-3.5 text-sky-600" />
                Java Coding ({(topicOrderData.coding || []).length})
              </button>
              <button
                type="button"
                onClick={() => setTopicOrderTrack("sql")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                  topicOrderTrack === "sql"
                    ? "bg-white text-sky-900 shadow-2xs ring-1 ring-sky-200"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Database className="h-3.5 w-3.5 text-indigo-600" />
                SQL Coding ({(topicOrderData.sql || []).length})
              </button>
            </div>

            {savingTopicOrder && (
              <span className="text-xs font-semibold text-sky-700">Saving order...</span>
            )}
          </div>

          {topicOrderLoading ? (
            <Spinner label="Loading practice topics..." />
          ) : (topicOrderData[topicOrderTrack] || []).length === 0 ? (
            <EmptyState
              icon={Layers}
              title={`No ${topicOrderTrack === "sql" ? "SQL" : "Java Coding"} topics found`}
              description="Add coding or SQL problems to the Question Bank to order their topics."
            />
          ) : (
            <div className="space-y-2.5">
              {(topicOrderData[topicOrderTrack] || []).map((entry, idx, arr) => (
                <div
                  key={entry.topic}
                  draggable={arr.length > 1}
                  onDragStart={() => setTopicDragIdx(idx)}
                  onDragOver={(e) => {
                    if (topicDragIdx === null) return;
                    e.preventDefault();
                    if (topicDragOverIdx !== idx) setTopicDragOverIdx(idx);
                  }}
                  onDrop={(e) => {
                    if (topicDragIdx === null) return;
                    e.preventDefault();
                    const from = topicDragIdx;
                    setTopicDragIdx(null);
                    setTopicDragOverIdx(null);
                    handleReorderTopics(topicOrderTrack, from, idx);
                  }}
                  onDragEnd={() => {
                    setTopicDragIdx(null);
                    setTopicDragOverIdx(null);
                  }}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 transition-all ${
                    topicDragOverIdx === idx
                      ? "border-indigo-400 bg-indigo-50/50 ring-2 ring-indigo-300"
                      : "border-slate-200 bg-white hover:border-sky-200"
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div
                      className="flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs font-extrabold text-slate-700"
                      title="Drag to reorder"
                    >
                      <GripVertical className="h-3.5 w-3.5 cursor-grab text-slate-400 active:cursor-grabbing" />
                      #{idx + 1}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">{entry.topic}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-semibold">
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700 border border-emerald-200/70">
                          E: {entry.easy}
                        </span>
                        <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-800 border border-amber-200/70">
                          M: {entry.medium}
                        </span>
                        <span className="rounded bg-rose-50 px-1.5 py-0.5 text-rose-700 border border-rose-200/70">
                          H: {entry.hard}
                        </span>
                        <span className="text-slate-400">({entry.total} total)</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={idx === 0 || savingTopicOrder}
                      onClick={() => handleReorderTopics(topicOrderTrack, idx, idx - 1)}
                      aria-label={`Move topic ${entry.topic} up`}
                      title="Move topic up"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-900 disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === arr.length - 1 || savingTopicOrder}
                      onClick={() => handleReorderTopics(topicOrderTrack, idx, idx + 1)}
                      aria-label={`Move topic ${entry.topic} down`}
                      title="Move topic down"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-900 disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end border-t border-slate-100 pt-3">
            <Button variant="secondary" onClick={() => setTopicOrderOpen(false)}>
              Done
            </Button>
          </div>
        </div>
      </Modal>
    </PortalLayout>
  );
}
