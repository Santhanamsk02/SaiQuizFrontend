import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  Database,
  Eye,
  GitCompareArrows,
  HelpCircle,
  ListChecks,
  Save,
  Sparkles,
  Tag,
  ToggleLeft,
} from "lucide-react";
import PortalLayout from "../../components/layout/PortalLayout";
import { Badge, Button, Card, Spinner } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";
import { adminApi } from "../../services/api";
import { questionTypeLabel } from "../../utils/formatters";
import QuestionEditorFields, {
  bankItemToEditorQuestion,
  createDefaultQuestion,
  sanitizeQuestionForApi,
  validateQuestionInput,
} from "../../components/admin/QuestionEditorFields";

const QUESTION_FORMAT_TABS = [
  { value: "mcq", label: "MCQ", icon: ListChecks },
  { value: "fillup", label: "Fill in the Blank", icon: HelpCircle },
  { value: "match", label: "Match", icon: GitCompareArrows },
  { value: "true_false", label: "True / False", icon: ToggleLeft },
  { value: "coding", label: "Java Coding", icon: Code2 },
  { value: "sql", label: "SQL Coding", icon: Database },
];

function StudentLivePreview({ question, subject, topic }) {
  const qType = question.question_type;
  const p = question.payload || {};
  const promptText = question.prompt?.trim();
  const explanationText = String(p.explanation || "").trim();

  return (
    <Card className="overflow-hidden border-sky-100">
      <div className="flex items-center justify-between border-b border-sky-100 bg-gradient-to-r from-sky-50/80 via-white to-white px-4 py-3">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-800">
          <Eye className="h-3.5 w-3.5 text-sky-600" />
          Live Student Preview
        </span>
        <span className="font-mono text-[11px] font-semibold text-slate-500">
          {question.marks || 1} mark{Number(question.marks) === 1 ? "" : "s"}
        </span>
      </div>

      <div className="space-y-3 p-4 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="info">{questionTypeLabel(qType)}</Badge>
          {subject?.trim() && <Badge variant="neutral">{subject.trim()}</Badge>}
          {topic?.trim() && <Badge variant="violet">{topic.trim()}</Badge>}
        </div>

        <p className="max-h-44 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-[13px] font-medium leading-relaxed text-slate-900">
          {promptText || "Question prompt preview appears here..."}
        </p>

        {qType === "mcq" && (
          <div className="space-y-1.5">
            {(p.options || []).map((opt, idx) => {
              const isCorrect = idx === p.correct_option_index;
              return (
                <div
                  key={idx}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 ${
                    isCorrect
                      ? "border-emerald-300 bg-emerald-50 font-semibold text-emerald-950"
                      : "border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  <span className="whitespace-pre-wrap break-words">
                    <span className="mr-1.5 font-mono text-[11px] text-slate-400">
                      {String.fromCharCode(65 + idx)}.
                    </span>
                    {opt || `Option ${String.fromCharCode(65 + idx)}`}
                  </span>
                  {isCorrect && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
                </div>
              );
            })}
          </div>
        )}

        {qType === "fillup" && (
          <div className="space-y-1.5">
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-400">
              Student answer input ({p.case_sensitive ? "case-sensitive" : "case-insensitive"})
            </div>
            {(p.accepted_answers || []).filter(Boolean).length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {p.accepted_answers.filter(Boolean).map((ans, idx) => (
                  <span
                    key={idx}
                    className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800"
                  >
                    {ans}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {qType === "match" && (
          <div className="space-y-1.5">
            {(p.pairs || []).map((pair, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
              >
                <span className="truncate font-medium text-slate-700">
                  {pair.left || `Left ${idx + 1}`}
                </span>
                <span className="text-slate-400">→</span>
                <span className="truncate font-semibold text-emerald-700">
                  {pair.right || `Right ${idx + 1}`}
                </span>
              </div>
            ))}
          </div>
        )}

        {qType === "true_false" && (
          <div className="grid grid-cols-2 gap-2">
            {[true, false].map((val) => {
              const active = Boolean(p.correct_answer) === val;
              return (
                <div
                  key={String(val)}
                  className={`rounded-lg border py-2 text-center font-bold ${
                    active
                      ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                      : "border-slate-200 bg-white text-slate-400"
                  }`}
                >
                  {val ? "True" : "False"}
                </div>
              );
            })}
          </div>
        )}

        {explanationText && (
          <div className="whitespace-pre-wrap rounded-xl border border-sky-200 bg-sky-50/75 p-3 leading-relaxed text-slate-700">
            <span className="font-bold uppercase tracking-wider text-sky-900">
              Explanation:{" "}
            </span>
            {explanationText}
          </div>
        )}
      </div>
    </Card>
  );
}

export default function AdminQuestionBankEditPage() {
  const { itemId } = useParams();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const isEditing = Boolean(itemId);
  const initialType = searchParams.get("type") || "mcq";

  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [subject, setSubject] = useState(
    initialType === "sql" ? "SQL Coding" : initialType === "coding" ? "Java Coding" : ""
  );
  const [topic, setTopic] = useState(
    initialType === "sql" ? "Multi-Table JOIN & Foreign Keys" : initialType === "coding" ? "Arrays" : ""
  );
  const [question, setQuestion] = useState(() => createDefaultQuestion(initialType));
  const [metaOptions, setMetaOptions] = useState({ subjects: [], topics: [] });
  const [fallbackQueueIds, setFallbackQueueIds] = useState([]);

  const queueIds = useMemo(() => {
    const fromState = location.state?.queueIds;
    if (Array.isArray(fromState) && fromState.length > 0) {
      return fromState;
    }
    return fallbackQueueIds;
  }, [location.state, fallbackQueueIds]);

  const currentIdx = isEditing
    ? queueIds.findIndex((id) => String(id) === String(itemId))
    : -1;
  const prevItemId = currentIdx > 0 ? queueIds[currentIdx - 1] : null;
  const nextItemId =
    currentIdx !== -1 && currentIdx < queueIds.length - 1 ? queueIds[currentIdx + 1] : null;

  const goToBankItem = (targetId) => {
    if (!targetId) return;
    navigate(`/admin/question-bank/${targetId}/edit`, {
      state: { queueIds },
    });
  };

  useEffect(() => {
    const needQueueFallback = !Array.isArray(location.state?.queueIds) || location.state.queueIds.length === 0;
    adminApi
      .listQuestionBank({ page: 1, pageSize: needQueueFallback ? 500 : 10 })
      .then((res) => {
        setMetaOptions({
          subjects: res?.subjects || [],
          topics: res?.topics || [],
        });
        if (needQueueFallback) {
          const ordered = (res?.groups || []).flatMap((g) =>
            (g.topics || []).flatMap((t) => (t.items || []).map((entry) => entry.id))
          );
          setFallbackQueueIds(ordered);
        }
      })
      .catch(() => {});
  }, [location.state]);

  useEffect(() => {
    if (!isEditing) return undefined;
    let active = true;
    setLoading(true);
    adminApi
      .getBankItem(itemId)
      .then((item) => {
        if (!active) return;
        setSubject(item.subject || "");
        setTopic(item.topic || "");
        setQuestion(bankItemToEditorQuestion(item));
      })
      .catch((err) => {
        if (!active) return;
        addToast(err.message || "Failed to load Question Bank item.", "error");
        navigate("/admin/question-bank");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [itemId, isEditing, addToast, navigate]);

  const handleTypeSwitch = (nextType) => {
    if (nextType === question.question_type) return;
    const fresh = createDefaultQuestion(nextType);
    setQuestion({
      ...fresh,
      prompt: question.prompt,
      marks: nextType === "coding" || nextType === "sql" ? 10 : question.marks || 1,
      is_practice: question.is_practice !== false,
    });
  };

  const handleSubmit = async (e, { advanceNext = false } = {}) => {
    e?.preventDefault?.();
    if (!subject.trim() || !topic.trim()) {
      addToast("Subject and Topic are required.", "warning");
      return;
    }
    const errMsg = validateQuestionInput(question, "Question");
    if (errMsg) {
      addToast(errMsg, "warning");
      return;
    }

    setSaving(true);
    try {
      const sanitized = sanitizeQuestionForApi(question);
      const body = {
        subject: subject.trim(),
        topic: topic.trim(),
        is_practice: question.is_practice !== false,
        ...sanitized,
      };
      if (isEditing) {
        await adminApi.updateBankItem(itemId, body);
        addToast("Question Bank item updated.", "success");
      } else {
        await adminApi.createBankItem(body);
        addToast("Question added to Question Bank.", "success");
      }
      if (advanceNext && nextItemId) {
        goToBankItem(nextItemId);
      } else {
        navigate("/admin/question-bank");
      }
    } catch (err) {
      addToast(err.message || "Failed to save Question Bank item.", "error");
    } finally {
      setSaving(false);
    }
  };

  const isCoding = question.question_type === "coding" || question.question_type === "sql";

  return (
    <PortalLayout
      title={isEditing ? "Edit Question Studio" : "Create Question Studio"}
      subtitle="Modern full-page editor for MCQ, Fill-up, Match, True/False, Java Coding, and SQL questions."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {isEditing && queueIds.length > 1 && (
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-sky-200 bg-white/90 px-1.5 py-1 shadow-xs sm:gap-1.5 sm:px-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!prevItemId || loading || saving}
                onClick={() => goToBankItem(prevItemId)}
                aria-label="Previous question"
                title="Previous question"
              >
                <ChevronLeft className="h-4 w-4" />
                Prev
              </Button>
              <span className="px-1 font-mono text-xs font-bold text-slate-700">
                {currentIdx >= 0 ? `${currentIdx + 1} / ${queueIds.length}` : `${queueIds.length} items`}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!nextItemId || loading || saving}
                onClick={() => goToBankItem(nextItemId)}
                aria-label="Next question"
                title="Next question"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
          <Link to="/admin/question-bank">
            <Button variant="secondary" size="sm">
              <ArrowLeft className="h-4 w-4" />
              Back to Question Bank
            </Button>
          </Link>
        </div>
      }
    >
      {loading ? (
        <Spinner label="Loading question editor..." />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Context & Format Bar */}
          <Card className="overflow-hidden border-sky-100">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-white via-sky-50/80 to-blue-50/60 px-5 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 rounded-lg bg-sky-100/80 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-sky-800">
                  <Sparkles className="h-3 w-3 text-sky-600" />
                  {isEditing ? `Item #${itemId}` : "New Bank Item"}
                </div>
                <Badge variant="info">{questionTypeLabel(question.question_type)}</Badge>
                {question.is_practice !== false ? (
                  <Badge variant="success">Practice + Quiz</Badge>
                ) : (
                  <Badge variant="violet">Quiz Only</Badge>
                )}
              </div>

              {/* Format Pill Switcher */}
              <div className="flex flex-wrap items-center gap-1.5">
                {QUESTION_FORMAT_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = question.question_type === tab.value;
                  return (
                    <button
                      key={tab.value}
                      type="button"
                      onClick={() => handleTypeSwitch(tab.value)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                        active
                          ? "border-sky-500 bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-sm shadow-sky-500/20"
                          : "border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:text-sky-800"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </Card>

          {/* Main Studio Layout */}
          <div
            className={
              isCoding
                ? "space-y-5"
                : "grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start"
            }
          >
            {/* Primary Editor Surface */}
            <div className="space-y-5">
              {isCoding && (
                <Card className="p-5 sm:p-6">
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                        Subject *
                      </label>
                      <input
                        type="text"
                        required
                        list="qb-edit-subjects"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="e.g. Java Coding"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                        Topic *
                      </label>
                      <input
                        type="text"
                        required
                        list="qb-edit-topics"
                        value={topic}
                        onChange={(e) => setTopic(e.target.value)}
                        placeholder="e.g. Arrays & Hashing"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                        Marks
                      </label>
                      <input
                        type="number"
                        min={0.5}
                        max={100}
                        step={0.5}
                        value={question.marks}
                        onChange={(e) => setQuestion((q) => ({ ...q, marks: e.target.value }))}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                    <div className="flex items-end">
                      <label className="flex w-full cursor-pointer items-center gap-2 rounded-xl border border-sky-200 bg-sky-50/60 px-3 py-2 text-xs font-semibold text-slate-800">
                        <input
                          type="checkbox"
                          checked={question.is_practice !== false}
                          onChange={(e) =>
                            setQuestion((q) => ({ ...q, is_practice: e.target.checked }))
                          }
                          className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                        />
                        Visible in Practice
                      </label>
                    </div>
                  </div>
                </Card>
              )}

              <Card className="p-5 sm:p-6">
                <QuestionEditorFields
                  question={question}
                  indexKey="bank-full-page"
                  showPracticeToggle={false}
                  onChange={(patch) => setQuestion((q) => ({ ...q, ...patch }))}
                />
              </Card>
            </div>

            {/* Right Sticky Studio Sidebar for Non-Coding Questions */}
            {!isCoding && (
              <div className="space-y-5 xl:sticky xl:top-20">
                <Card className="p-5">
                  <h3 className="mb-3.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                    Classification & Visibility
                  </h3>
                  <div className="space-y-3.5">
                    <div>
                      <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <BookOpen className="h-3.5 w-3.5 text-sky-600" />
                        Subject *
                      </label>
                      <input
                        type="text"
                        required
                        list="qb-edit-subjects"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="e.g. Computer Science"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <Tag className="h-3.5 w-3.5 text-sky-600" />
                        Topic *
                      </label>
                      <input
                        type="text"
                        required
                        list="qb-edit-topics"
                        value={topic}
                        onChange={(e) => setTopic(e.target.value)}
                        placeholder="e.g. == vs equals()"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                      />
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
                        value={question.marks}
                        onChange={(e) => setQuestion((q) => ({ ...q, marks: e.target.value }))}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                      />
                    </div>

                    <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-xs">
                      <input
                        type="checkbox"
                        checked={question.is_practice !== false}
                        onChange={(e) =>
                          setQuestion((q) => ({ ...q, is_practice: e.target.checked }))
                        }
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                      />
                      <div>
                        <span className="block font-bold text-slate-900">
                          Visible on MCQ Practice Page
                        </span>
                        <span className="mt-0.5 block text-slate-600">
                          Uncheck to keep this question strictly Quiz-Only.
                        </span>
                      </div>
                    </label>
                  </div>
                </Card>

                <StudentLivePreview question={question} subject={subject} topic={topic} />

                <Card className="flex flex-col gap-2.5 border-sky-100 bg-gradient-to-r from-sky-50/70 to-white p-4">
                  <Button type="submit" loading={saving} className="w-full">
                    <CheckCircle2 className="h-4 w-4" />
                    {isEditing ? "Save & Back to Bank" : "Save to Question Bank"}
                  </Button>
                  {isEditing && nextItemId && (
                    <Button
                      type="button"
                      variant="emerald"
                      loading={saving}
                      onClick={(e) => handleSubmit(e, { advanceNext: true })}
                      className="w-full"
                    >
                      Save & Next Question
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  )}
                  <Link to="/admin/question-bank" className="w-full">
                    <Button variant="secondary" type="button" className="w-full">
                      Cancel
                    </Button>
                  </Link>
                </Card>
              </div>
            )}
          </div>

          {/* Bottom Save Strip for Coding Mode */}
          {isCoding && (
            <div className="flex flex-wrap items-center justify-end gap-3">
              <Link to="/admin/question-bank">
                <Button variant="secondary" type="button">
                  Cancel
                </Button>
              </Link>
              {isEditing && nextItemId && (
                <Button
                  type="button"
                  variant="emerald"
                  loading={saving}
                  onClick={(e) => handleSubmit(e, { advanceNext: true })}
                >
                  Save & Next Question
                  <ChevronRight className="h-4 w-4" />
                </Button>
              )}
              <Button type="submit" loading={saving}>
                <Save className="h-4 w-4" />
                {isEditing ? "Save Changes" : "Save to Question Bank"}
              </Button>
            </div>
          )}

          <datalist id="qb-edit-subjects">
            {metaOptions.subjects.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          <datalist id="qb-edit-topics">
            {metaOptions.topics.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </form>
      )}
    </PortalLayout>
  );
}
