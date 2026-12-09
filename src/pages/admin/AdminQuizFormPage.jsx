import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Database,
  Plus,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import PortalLayout from "../../components/layout/PortalLayout";
import { Badge, Button, Card, Spinner } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";
import { adminApi } from "../../services/api";
import { questionTypeLabel } from "../../utils/formatters";
import BulkUploadModal from "../../components/admin/BulkUploadModal";
import QuestionBankPickerModal from "../../components/admin/QuestionBankPickerModal";
import QuestionEditorFields, {
  createDefaultQuestion,
  sanitizeQuestionForApi,
  validateQuestionInput,
} from "../../components/admin/QuestionEditorFields";

const PAGE_SIZE = 20;

export default function AdminQuizFormPage() {
  const { quizId } = useParams();
  const isEditing = Boolean(quizId);
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [passingPercentage, setPassingPercentage] = useState(50);
  const [maxViolations, setMaxViolations] = useState(3);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [showAnswer, setShowAnswer] = useState(false);
  const [questionsToAsk, setQuestionsToAsk] = useState("");
  const [maxAttempts, setMaxAttempts] = useState(1);
  const [questions, setQuestions] = useState([createDefaultQuestion("mcq")]);

  const [page, setPage] = useState(1);
  const [bankPickerOpen, setBankPickerOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);

  useEffect(() => {
    if (!isEditing) return;
    adminApi
      .getQuiz(quizId)
      .then((quiz) => {
        setTitle(quiz.title);
        setDescription(quiz.description || "");
        setDurationMinutes(quiz.duration_minutes);
        setPassingPercentage(quiz.passing_percentage);
        setMaxViolations(quiz.max_violations);
        setShuffleQuestions(quiz.shuffle_questions);
        setShowAnswer(Boolean(quiz.show_answer));
        setQuestionsToAsk(quiz.questions_to_ask != null ? String(quiz.questions_to_ask) : "");
        setMaxAttempts(quiz.max_attempts || 1);
        setQuestions(
          quiz.questions.map((q) => ({
            bank_item_id: q.bank_item_id || null,
            question_type: q.question_type,
            prompt: q.prompt,
            marks: q.marks,
            payload: q.payload,
          }))
        );
      })
      .catch((err) => {
        addToast(err.message || "Failed to load quiz", "error");
        navigate("/admin/quizzes");
      })
      .finally(() => setLoading(false));
  }, [isEditing, quizId, addToast, navigate]);

  const totalPages = Math.max(1, Math.ceil(questions.length / PAGE_SIZE));
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const appendQuestions = (newItems) => {
    setQuestions((prev) => {
      // If the only existing question is an untouched blank default, replace it cleanly
      const isSingleBlank =
        prev.length === 1 &&
        !prev[0].prompt.trim() &&
        prev[0].question_type === "mcq" &&
        prev[0].payload.options.every((o) => !o.trim());
      const merged = isSingleBlank ? [...newItems] : [...prev, ...newItems];
      const nextTotalPages = Math.max(1, Math.ceil(merged.length / PAGE_SIZE));
      setPage(nextTotalPages);
      return merged;
    });
  };

  const addQuestion = (type) => {
    setQuestions((prev) => {
      const next = [...prev, createDefaultQuestion(type)];
      setPage(Math.max(1, Math.ceil(next.length / PAGE_SIZE)));
      return next;
    });
  };

  const removeQuestion = (idx) => {
    if (questions.length <= 1) {
      addToast("A quiz must have at least one question.", "warning");
      return;
    }
    setQuestions((prev) => prev.filter((_, i) => i !== idx));
  };

  const moveQuestion = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= questions.length) return;
    setQuestions((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const updateQuestion = (idx, patch) => {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  };

  const changeQuestionType = (idx, newType) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== idx) return q;
        const fresh = createDefaultQuestion(newType);
        return { ...fresh, prompt: q.prompt, marks: q.marks };
      })
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      addToast("Please enter a quiz title.", "warning");
      return;
    }

    const parsedLimit = questionsToAsk.trim() ? Number(questionsToAsk) : null;
    if (parsedLimit !== null) {
      if (!Number.isInteger(parsedLimit) || parsedLimit < 1) {
        addToast("Questions per attempt must be a positive whole number.", "warning");
        return;
      }
      if (parsedLimit > questions.length) {
        addToast(
          `Questions per attempt (${parsedLimit}) cannot exceed pool size (${questions.length}).`,
          "warning"
        );
        return;
      }
    }

    for (let i = 0; i < questions.length; i += 1) {
      const errMsg = validateQuestionInput(questions[i], `Question ${i + 1}`);
      if (errMsg) {
        addToast(errMsg, "warning");
        setPage(Math.floor(i / PAGE_SIZE) + 1);
        return;
      }
    }

    const payload = {
      title: title.trim(),
      description: description.trim(),
      duration_minutes: Number(durationMinutes),
      passing_percentage: Number(passingPercentage),
      max_violations: Number(maxViolations),
      shuffle_questions: Boolean(shuffleQuestions),
      show_answer: Boolean(showAnswer),
      questions_to_ask: parsedLimit,
      max_attempts: Number(maxAttempts) || 1,
      questions: questions.map(sanitizeQuestionForApi),
    };

    setSaving(true);
    try {
      if (isEditing) {
        await adminApi.updateQuiz(quizId, payload);
        addToast("Quiz updated successfully.", "success");
      } else {
        await adminApi.createQuiz(payload);
        addToast("Quiz created successfully.", "success");
      }
      navigate("/admin/quizzes");
    } catch (err) {
      addToast(err.message || "Failed to save quiz", "error");
    } finally {
      setSaving(false);
    }
  };

  const totalMarks = questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
  const pageStart = (page - 1) * PAGE_SIZE;
  const visibleQuestions = questions.slice(pageStart, pageStart + PAGE_SIZE);

  return (
    <PortalLayout
      title={isEditing ? "Edit Quiz" : "Create New Quiz"}
      subtitle="Upload up to hundreds of questions, pull from Question Bank, and configure random questions & attempts"
      actions={
        <Link to="/admin/quizzes">
          <Button variant="secondary" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Back to Quizzes
          </Button>
        </Link>
      }
    >
      {loading ? (
        <Spinner label="Loading quiz editor..." />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Quiz Settings Card */}
          <Card className="p-6">
            <h2 className="mb-4 text-base font-semibold text-slate-900">Quiz Configuration</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2">
                <label htmlFor="quiz-title" className="mb-1 block text-sm font-medium text-slate-700">
                  Quiz Title *
                </label>
                <input
                  id="quiz-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Data Structures & Algorithms Mid-Term"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="quiz-duration" className="mb-1 block text-sm font-medium text-slate-700">
                  Duration (minutes) *
                </label>
                <input
                  id="quiz-duration"
                  type="number"
                  min={1}
                  max={240}
                  required
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="quiz-pass" className="mb-1 block text-sm font-medium text-slate-700">
                  Passing % *
                </label>
                <input
                  id="quiz-pass"
                  type="number"
                  min={0}
                  max={100}
                  required
                  value={passingPercentage}
                  onChange={(e) => setPassingPercentage(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="quiz-desc" className="mb-1 block text-sm font-medium text-slate-700">
                  Instructions / Description
                </label>
                <textarea
                  id="quiz-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Brief overview or exam instructions for students..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="quiz-q-limit" className="mb-1 block text-sm font-medium text-slate-700">
                  Questions per Attempt
                </label>
                <input
                  id="quiz-q-limit"
                  type="number"
                  min={1}
                  max={5000}
                  value={questionsToAsk}
                  onChange={(e) => setQuestionsToAsk(e.target.value)}
                  placeholder={`All (${questions.length})`}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Leave blank to ask all {questions.length} pool questions.
                </p>
              </div>

              <div>
                <label htmlFor="quiz-attempts" className="mb-1 block text-sm font-medium text-slate-700">
                  Max Attempts per Student *
                </label>
                <input
                  id="quiz-attempts"
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={maxAttempts}
                  onChange={(e) => setMaxAttempts(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Every attempt serves random questions.
                </p>
              </div>

              <div>
                <label htmlFor="quiz-violations" className="mb-1 block text-sm font-medium text-slate-700">
                  Max Malpractice Warnings
                </label>
                <input
                  id="quiz-violations"
                  type="number"
                  min={1}
                  max={10}
                  required
                  value={maxViolations}
                  onChange={(e) => setMaxViolations(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Auto-submits quiz when reached.
                </p>
              </div>

              <div className="flex flex-col justify-center gap-2.5 pt-2 sm:col-span-2 lg:col-span-2">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={shuffleQuestions}
                    onChange={(e) => setShuffleQuestions(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                  />
                  Always shuffle question order
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-sky-100 bg-sky-50/60 p-3 text-sm text-slate-800">
                  <input
                    type="checkbox"
                    checked={showAnswer}
                    onChange={(e) => setShowAnswer(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                  />
                  <span>
                    <span className="font-semibold">Show Answer Immediately (Single-Select Lock)</span>
                    <span className="mt-0.5 block text-xs text-slate-500">
                      Students can answer each question only once; selecting an answer reveals
                      instant feedback and highlights wrong answers in red alongside the correct
                      answer.
                    </span>
                  </span>
                </label>
              </div>
            </div>
          </Card>

          {/* Questions Header & Import Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Question Pool ({questions.length})
              </h2>
              <p className="text-xs text-slate-500">
                Pool Total Marks: {totalMarks}
                {questionsToAsk ? ` • ${questionsToAsk} random questions served per attempt` : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => setBankPickerOpen(true)}
              >
                <Database className="h-3.5 w-3.5" />
                From Question Bank
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setUploadOpen(true)}
              >
                <Upload className="h-3.5 w-3.5" />
                Upload Excel / CSV
              </Button>
              <Button variant="secondary" size="sm" onClick={() => addQuestion("mcq")}>
                <Plus className="h-3.5 w-3.5" /> MCQ
              </Button>
              <Button variant="secondary" size="sm" onClick={() => addQuestion("fillup")}>
                <Plus className="h-3.5 w-3.5" /> Fillup
              </Button>
              <Button variant="secondary" size="sm" onClick={() => addQuestion("match")}>
                <Plus className="h-3.5 w-3.5" /> Match
              </Button>
              <Button variant="secondary" size="sm" onClick={() => addQuestion("true_false")}>
                <Plus className="h-3.5 w-3.5" /> True/False
              </Button>
            </div>
          </div>

          {/* Pagination bar when pool is large */}
          {totalPages > 1 && (
            <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between">
              <span className="font-medium text-slate-600">
                Showing questions {pageStart + 1}–{Math.min(pageStart + PAGE_SIZE, questions.length)} of{" "}
                {questions.length}
              </span>
              <div className="flex items-center justify-between gap-2 sm:justify-end">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page === 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </Button>
                <span className="font-mono font-semibold text-slate-800">
                  Page {page} / {totalPages}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page === totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}

          {/* Question Cards */}
          <div className="space-y-4">
            {visibleQuestions.map((q, localIdx) => {
              const idx = pageStart + localIdx;
              return (
                <Card key={idx} className="p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-50 font-mono text-xs font-bold text-sky-800">
                        Q{idx + 1}
                      </span>
                      <select
                        aria-label={`Question ${idx + 1} type`}
                        value={q.question_type}
                        onChange={(e) => changeQuestionType(idx, e.target.value)}
                        className="max-w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-sky-500 focus:outline-none"
                      >
                        <option value="mcq">Multiple Choice (MCQ)</option>
                        <option value="fillup">Fill in the Blank</option>
                        <option value="match">Match the Following</option>
                        <option value="true_false">True / False</option>
                      </select>
                      <Badge variant="neutral">{questionTypeLabel(q.question_type)}</Badge>
                      {q.bank_item_id && <Badge variant="info">Bank #{q.bank_item_id}</Badge>}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                        Marks:
                        <input
                          type="number"
                          min={0.5}
                          max={100}
                          step={0.5}
                          value={q.marks}
                          onChange={(e) => updateQuestion(idx, { marks: e.target.value })}
                          className="w-16 rounded-md border border-slate-300 px-2 py-1 text-center font-mono text-xs focus:border-brand-600 focus:outline-none"
                        />
                      </label>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => moveQuestion(idx, -1)}
                        disabled={idx === 0}
                        aria-label="Move question up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => moveQuestion(idx, 1)}
                        disabled={idx === questions.length - 1}
                        aria-label="Move question down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removeQuestion(idx)}
                        aria-label="Remove question"
                        className="text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  <QuestionEditorFields
                    question={q}
                    indexKey={`quiz-q-${idx}`}
                    onChange={(patch) => updateQuestion(idx, patch)}
                  />
                </Card>
              );
            })}
          </div>

          <div className="sticky bottom-3 z-20 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3.5 shadow-xl backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <p className="text-xs font-semibold text-slate-700 sm:text-sm">
              {questions.length} Pool Question{questions.length === 1 ? "" : "s"}
              {questionsToAsk ? ` (${questionsToAsk} asked/attempt)` : ""} • {maxAttempts} Attempt
              {Number(maxAttempts) === 1 ? "" : "s"}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Link to="/admin/quizzes">
                <Button variant="secondary" size="sm">Cancel</Button>
              </Link>
              <Button type="submit" loading={saving} size="sm">
                <Save className="h-4 w-4" />
                {isEditing ? "Update Quiz" : "Save Quiz"}
              </Button>
            </div>
          </div>
        </form>
      )}

      <QuestionBankPickerModal
        open={bankPickerOpen}
        onClose={() => setBankPickerOpen(false)}
        onAddQuestions={appendQuestions}
      />

      <BulkUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        mode="quiz"
        onSuccess={(res) => {
          const imported = (res.questions || []).map((q) => ({
            bank_item_id: q.bank_item_id || null,
            question_type: q.question_type,
            prompt: q.prompt,
            marks: q.marks,
            payload: q.payload,
          }));
          appendQuestions(imported);
        }}
      />
    </PortalLayout>
  );
}
