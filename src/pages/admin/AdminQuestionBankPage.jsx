import { useCallback, useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  FolderOpen,
  Plus,
  Search,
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

function renderPayloadSummary(item) {
  const p = item.payload || {};
  if (item.question_type === "mcq") {
    const correct = p.options?.[p.correct_option_index];
    return `Answer: ${correct || "—"} (${p.options?.length || 0} options)`;
  }
  if (item.question_type === "fillup") {
    return `Accepted: ${(p.accepted_answers || []).join(" / ")}`;
  }
  if (item.question_type === "match") {
    return (p.pairs || []).map((pair) => `${pair.left}→${pair.right}`).join(" | ");
  }
  if (item.question_type === "coding") {
    const tcCount = (p.input_testcases || []).length;
    const sig = p.method_definition?.methodName || "solve";
    return `Method: ${sig}() • ${p.difficulty || "Medium"} • ${tcCount} testcases`;
  }
  return `Answer: ${p.correct_answer ? "True" : "False"}`;
}

export default function AdminQuestionBankPage() {
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  const [subjectFilter, setSubjectFilter] = useState("");
  const [topicFilter, setTopicFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [collapsedSubjects, setCollapsedSubjects] = useState(new Set());

  // Modals
  const [uploadOpen, setUploadOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [savingSingle, setSavingSingle] = useState(false);
  const [newSubject, setNewSubject] = useState("");
  const [newTopic, setNewTopic] = useState("");
  const [newQuestion, setNewQuestion] = useState(() => createDefaultQuestion("mcq"));

  const loadBank = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.listQuestionBank({
        subject: subjectFilter,
        topic: topicFilter,
        questionType: typeFilter,
        search,
        page,
        pageSize: 50,
      });
      setData(res);
    } catch (err) {
      addToast(err.message || "Failed to load Question Bank", "error");
    } finally {
      setLoading(false);
    }
  }, [subjectFilter, topicFilter, typeFilter, search, page, addToast]);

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

  const handleDownloadTemplate = async (format) => {
    try {
      await adminApi.downloadTemplate(format);
      addToast(`Downloaded sample ${format.toUpperCase()} template.`, "success");
    } catch (err) {
      addToast(err.message || "Template download failed", "error");
    }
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
      await adminApi.createBankItem({
        subject: newSubject.trim(),
        topic: newTopic.trim(),
        ...sanitized,
      });
      addToast("Added question to Question Bank.", "success");
      setAddOpen(false);
      setNewQuestion(createDefaultQuestion("mcq"));
      loadBank();
    } catch (err) {
      addToast(err.message || "Failed to add question", "error");
    } finally {
      setSavingSingle(false);
    }
  };

  const handleDeleteItem = async (item) => {
    if (!window.confirm("Remove this question from the Question Bank?")) return;
    try {
      await adminApi.deleteBankItem(item.id);
      addToast("Question removed from Question Bank.", "info");
      loadBank();
    } catch (err) {
      addToast(err.message || "Failed to delete question", "error");
    }
  };

  const groups = data?.groups || [];

  return (
    <PortalLayout
      title="Question Bank"
      subtitle="Upload & organize MCQ, Fillup, Match, True/False, and Java Coding questions grouped by Subject and Topic"
      actions={
        <>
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
            Upload Excel / CSV / Word
          </Button>
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Question
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Filters */}
        <Card className="p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-600 focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by subject"
              value={subjectFilter}
              onChange={(e) => {
                setSubjectFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            >
              <option value="">All Subjects</option>
              {(data?.subjects || []).map((s) => (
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
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            >
              <option value="">All Topics</option>
              {(data?.topics || []).map((t) => (
                <option key={t} value={t}>
                  {t}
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
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            >
              <option value="">All Question Types</option>
              <option value="mcq">Multiple Choice (MCQ)</option>
              <option value="fillup">Fill in the Blank</option>
              <option value="match">Match the Following</option>
              <option value="true_false">True / False</option>
              <option value="coding">Java Coding</option>
            </select>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              Showing {data?.items?.length ?? 0} of {data?.total_count ?? 0} total question
              {(data?.total_count ?? 0) === 1 ? "" : "s"} (Page {data?.page || page} of {data?.total_pages || 1})
            </span>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => handleDownloadTemplate("docx")}
                className="font-semibold text-sky-700 hover:underline"
              >
                Download .docx template
              </button>
              <button
                type="button"
                onClick={() => handleDownloadTemplate("csv")}
                className="font-semibold text-brand-700 hover:underline"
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
            description="Upload an Excel/CSV file or add questions manually. Questions are grouped by Subject and Topic so you can reuse them in any quiz."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="secondary" onClick={() => setUploadOpen(true)}>
                  <Upload className="h-4 w-4" />
                  Upload Excel / CSV
                </Button>
                <Button onClick={() => setAddOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Add Question
                </Button>
              </div>
            }
          />
        ) : (
          <div className="space-y-4">
            {groups.map((subj) => {
              const collapsed = collapsedSubjects.has(subj.subject);
              return (
                <Card key={subj.subject} className="overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleSubject(subj.subject)}
                    className="flex w-full flex-wrap items-center justify-between gap-2 border-b border-sky-100 bg-gradient-to-r from-white via-sky-50/80 to-blue-50/70 px-4 py-3.5 text-left transition-colors hover:from-sky-50 sm:px-5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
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
                    <div className="divide-y divide-slate-200">
                      {subj.topics.map((topicGroup) => (
                        <div key={topicGroup.topic} className="p-4 sm:p-5">
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-brand-800">
                              Topic: {topicGroup.topic}
                            </h3>
                            <span className="font-mono text-xs text-slate-500">
                              {topicGroup.count} item{topicGroup.count === 1 ? "" : "s"}
                            </span>
                          </div>

                          <div className="space-y-2.5">
                            {topicGroup.items.map((item) => (
                              <div
                                key={item.id}
                                className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <Badge variant="neutral">
                                      {questionTypeLabel(item.question_type)}
                                    </Badge>
                                    <span className="font-mono text-xs font-semibold text-slate-600">
                                      {item.marks} mark{item.marks === 1 ? "" : "s"}
                                    </span>
                                  </div>
                                  <p className="mt-1.5 break-words text-sm font-semibold text-slate-900">
                                    {item.prompt}
                                  </p>
                                  <p className="mt-1 break-words text-xs text-slate-500">
                                    {renderPayloadSummary(item)}
                                  </p>
                                </div>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleDeleteItem(item)}
                                  aria-label="Delete bank question"
                                  className="text-rose-600 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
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

      {/* Single Question Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Question to Bank"
        subtitle="Store a reusable question under a Subject and Topic."
        maxWidth={newQuestion.question_type === "coding" ? "max-w-4xl" : "max-w-2xl"}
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
                  const fresh = createDefaultQuestion(e.target.value);
                  setNewQuestion({ ...fresh, prompt: newQuestion.prompt, marks: newQuestion.marks });
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              >
                <option value="mcq">Multiple Choice (MCQ)</option>
                <option value="fillup">Fill in the Blank</option>
                <option value="match">Match the Following</option>
                <option value="true_false">True / False</option>
                <option value="coding">Java Coding</option>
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
            onChange={(patch) => setNewQuestion((q) => ({ ...q, ...patch }))}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingSingle}>
              Save to Question Bank
            </Button>
          </div>
        </form>
      </Modal>
    </PortalLayout>
  );
}
