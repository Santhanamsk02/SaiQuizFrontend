import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Code2,
  Database,
  Layers,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import PortalLayout from "../../components/layout/PortalLayout";
import { Badge, Button, Card, Modal, Spinner } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";
import { adminApi, coursesAdminApi } from "../../services/api";
import { questionTypeLabel } from "../../utils/formatters";
import BulkUploadModal from "../../components/admin/BulkUploadModal";
import QuestionBankPickerModal from "../../components/admin/QuestionBankPickerModal";
import QuestionEditorFields, {
  createDefaultQuestion,
  sanitizeQuestionForApi,
  validateQuestionInput,
} from "../../components/admin/QuestionEditorFields";

const PAGE_SIZE = 20;
const ALL_QUESTION_TYPES = [
  { id: "mcq", label: "MCQ" },
  { id: "fillup", label: "Fillup" },
  { id: "match", label: "Match" },
  { id: "true_false", label: "True/False" },
  { id: "coding", label: "Coding" },
  { id: "sql", label: "SQL" },
];

function createSection(index = 1, preset = null) {
  return {
    id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: preset?.title || `Section ${index}`,
    description: preset?.description || "",
    allowed_types: preset?.allowed_types || ["mcq", "fillup", "match", "true_false", "coding", "sql"],
    questions_to_ask: preset?.questions_to_ask || "",
  };
}

export default function AdminQuizFormPage() {
  const { quizId } = useParams();
  const [searchParams] = useSearchParams();
  const isEditing = Boolean(quizId);
  const navigate = useNavigate();
  const { addToast } = useToast();

  const courseId = searchParams.get("courseId");
  const unitType = searchParams.get("unitType");
  const unitId = searchParams.get("unitId");
  const unitTitleParam = searchParams.get("unitTitle") || "";
  const isCourseQuizContext = Boolean(courseId && (unitType === "topic" || unitType === "subtopic") && unitId);
  const backPath = isCourseQuizContext
    ? `/admin/courses/${courseId}?unit=${unitType}:${unitId}`
    : "/admin/quizzes";

  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState(() =>
    !isEditing && isCourseQuizContext && unitTitleParam ? `${unitTitleParam} Quiz` : ""
  );
  const [description, setDescription] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [passingPercentage, setPassingPercentage] = useState(50);
  const [maxViolations, setMaxViolations] = useState(3);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [showAnswer, setShowAnswer] = useState(!isEditing && isCourseQuizContext);
  const [isCourseQuiz, setIsCourseQuiz] = useState(isCourseQuizContext);
  const [questionsToAsk, setQuestionsToAsk] = useState("");
  const [maxAttempts, setMaxAttempts] = useState(() => (!isEditing && isCourseQuizContext ? 3 : 1));
  const [sections, setSections] = useState([]);
  const [questions, setQuestions] = useState([createDefaultQuestion("mcq")]);

  const [page, setPage] = useState(1);
  const [bankPickerOpen, setBankPickerOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [insufficientModal, setInsufficientModal] = useState(null);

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
        setIsCourseQuiz(Boolean(quiz.is_course_quiz) || isCourseQuizContext);
        setQuestionsToAsk(quiz.questions_to_ask != null ? String(quiz.questions_to_ask) : "");
        setMaxAttempts(quiz.max_attempts || 1);
        setSections(
          (quiz.sections || []).map((sec) => ({
            id: sec.id,
            title: sec.title,
            description: sec.description || "",
            allowed_types: sec.allowed_types || ["mcq", "fillup", "match", "true_false", "coding", "sql"],
            questions_to_ask: sec.questions_to_ask != null ? String(sec.questions_to_ask) : "",
          }))
        );
        setQuestions(
          quiz.questions.map((q) => ({
            bank_item_id: q.bank_item_id || null,
            section_id: q.section_id || null,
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
    const cleanItems = newItems.map((item) => ({
      ...item,
      section_id: null,
    }));
    setQuestions((prev) => {
      // If the only existing question is an untouched blank default, replace it cleanly
      const isSingleBlank =
        prev.length === 1 &&
        !prev[0].prompt.trim() &&
        prev[0].question_type === "mcq" &&
        prev[0].payload.options.every((o) => !o.trim());
      const merged = isSingleBlank ? [...cleanItems] : [...prev, ...cleanItems];
      const nextTotalPages = Math.max(1, Math.ceil(merged.length / PAGE_SIZE));
      setPage(nextTotalPages);
      return merged;
    });
  };

  const addQuestion = (type) => {
    const item = {
      ...createDefaultQuestion(type),
      section_id: null,
    };
    setQuestions((prev) => {
      const next = [...prev, item];
      setPage(Math.max(1, Math.ceil(next.length / PAGE_SIZE)));
      return next;
    });
  };

  const addSection = () => {
    const sec = createSection(sections.length + 1);
    setSections((prev) => [...prev, sec]);
  };

  const applyThreeSectionPreset = () => {
    const s1 = createSection(1, {
      title: "Section 1: MCQ & Fill in the Blank",
      description: "Core theoretical concepts and syntax questions.",
      allowed_types: ["mcq", "fillup"],
    });
    const s2 = createSection(2, {
      title: "Section 2: Match & True / False",
      description: "Rapid concept pairing and boolean verification.",
      allowed_types: ["match", "true_false"],
    });
    const s3 = createSection(3, {
      title: "Section 3: Java Coding Challenge",
      description: "LeetCode-style Java programming evaluated by testcases.",
      allowed_types: ["coding"],
    });
    setSections([s1, s2, s3]);
    addToast("Created 3 customizable sections. Questions will be selected randomly by type!", "success");
  };

  const updateSection = (secId, patch) => {
    setSections((prev) => prev.map((sec) => (sec.id === secId ? { ...sec, ...patch } : sec)));
  };

  const toggleSectionType = (secId, typeId) => {
    setSections((prev) =>
      prev.map((sec) => {
        if (sec.id !== secId) return sec;
        const has = sec.allowed_types.includes(typeId);
        const nextTypes = has
          ? sec.allowed_types.filter((t) => t !== typeId)
          : [...sec.allowed_types, typeId];
        return {
          ...sec,
          allowed_types: nextTypes.length > 0 ? nextTypes : [typeId],
        };
      })
    );
  };

  const moveSection = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= sections.length) return;
    setSections((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const removeSection = (secId) => {
    setSections((prev) => prev.filter((sec) => sec.id !== secId));
    setQuestions((prev) => prev.map((q) => (q.section_id === secId ? { ...q, section_id: null } : q)));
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
        return { ...fresh, prompt: q.prompt, marks: q.marks, section_id: q.section_id || null };
      })
    );
  };

  const evaluateSectionCapacities = () => {
    if (sections.length === 0) return { issues: [], autoFixedSections: sections };

    const issues = [];
    const ordered = sections
      .map((sec, origIdx) => ({ sec, origIdx }))
      .sort((a, b) => {
        const aUnbounded = !String(a.sec.questions_to_ask || "").trim();
        const bUnbounded = !String(b.sec.questions_to_ask || "").trim();
        if (aUnbounded !== bUnbounded) return aUnbounded ? 1 : -1;
        const aTypes = a.sec.allowed_types?.length || 5;
        const bTypes = b.sec.allowed_types?.length || 5;
        if (aTypes !== bTypes) return aTypes - bTypes;
        return a.origIdx - b.origIdx;
      });

    const usedIndices = new Set();
    const cappedById = new Map();

    for (const { sec } of ordered) {
      const allowed = new Set(sec.allowed_types?.length ? sec.allowed_types : ["mcq", "fillup", "match", "true_false", "coding"]);
      const rawReq = String(sec.questions_to_ask || "").trim();
      const req = rawReq ? Number(rawReq) : null;
      const totalMatching = questions.filter((q) => allowed.has(q.question_type)).length;
      const remainingIndices = [];
      questions.forEach((q, idx) => {
        if (!usedIndices.has(idx) && allowed.has(q.question_type)) {
          remainingIndices.push(idx);
        }
      });

      if (req !== null) {
        if (!Number.isInteger(req) || req < 1) {
          issues.push({
            sectionId: sec.id,
            title: sec.title || "Section",
            requested: req,
            available: remainingIndices.length,
            allowedLabels: Array.from(allowed).map(questionTypeLabel),
            reason: `Questions to ask must be a positive whole number.`,
          });
        } else if (remainingIndices.length < req) {
          issues.push({
            sectionId: sec.id,
            title: sec.title || "Section",
            requested: req,
            available: remainingIndices.length,
            totalMatching,
            allowedLabels: Array.from(allowed).map(questionTypeLabel),
            reason:
              totalMatching < req
                ? `Requested ${req}, but only ${totalMatching} matching question(s) exist in the Question Pool.`
                : `Requested ${req}, but only ${remainingIndices.length} unused question(s) remain after earlier overlapping sections.`,
          });
          cappedById.set(sec.id, remainingIndices.length > 0 ? String(remainingIndices.length) : "");
        }
        remainingIndices.slice(0, Math.min(req || 0, remainingIndices.length)).forEach((i) => usedIndices.add(i));
      } else {
        remainingIndices.forEach((i) => usedIndices.add(i));
      }
    }

    const autoFixedSections = sections.map((sec) =>
      cappedById.has(sec.id) ? { ...sec, questions_to_ask: cappedById.get(sec.id) } : sec
    );
    return { issues, autoFixedSections };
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
        setInsufficientModal({
          summary: `Requested ${parsedLimit} questions per attempt, but only ${questions.length} question(s) exist in the Question Pool.`,
          issues: [
            {
              sectionId: "__global__",
              title: "Overall Quiz Limit",
              requested: parsedLimit,
              available: questions.length,
              allowedLabels: ["All Types"],
              reason: `Need ${parsedLimit - questions.length} more question(s) in the pool.`,
            },
          ],
          canAutoCap: false,
        });
        return;
      }
    }

    if (sections.length > 0) {
      const { issues } = evaluateSectionCapacities();
      if (issues.length > 0) {
        setInsufficientModal({
          summary:
            "One or more sections require more questions than are currently available in your Question Pool.",
          issues,
          canAutoCap: true,
        });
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
      is_course_quiz: Boolean(isCourseQuiz || isCourseQuizContext),
      questions_to_ask: parsedLimit,
      max_attempts: Number(maxAttempts) || 1,
      sections: sections.map((sec) => ({
        id: sec.id,
        title: sec.title.trim() || "Section",
        description: sec.description.trim(),
        allowed_types: sec.allowed_types,
        questions_to_ask: String(sec.questions_to_ask || "").trim()
          ? Number(sec.questions_to_ask)
          : null,
      })),
      questions: questions.map((q) => sanitizeQuestionForApi({ ...q, section_id: null })),
    };

    setSaving(true);
    try {
      if (isEditing) {
        await adminApi.updateQuiz(quizId, payload);
        addToast(
          isCourseQuizContext ? "Course quiz updated." : "Quiz updated successfully.",
          "success"
        );
      } else {
        const created = await adminApi.createQuiz(payload);
        if (isCourseQuizContext && created?.id) {
          if (unitType === "topic") {
            await coursesAdminApi.updateTopic(unitId, { quiz_id: created.id });
          } else {
            await coursesAdminApi.updateSubtopic(unitId, { quiz_id: created.id });
          }
          addToast("Course quiz created and attached to lesson.", "success");
        } else {
          addToast("Quiz created successfully.", "success");
        }
      }
      navigate(backPath);
    } catch (err) {
      addToast(err.message || "Failed to save quiz", "error");
    } finally {
      setSaving(false);
    }
  };

  const totalMarks = questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
  const totalFilteredPages = Math.max(1, Math.ceil(questions.length / PAGE_SIZE));
  const safePage = Math.min(page, totalFilteredPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const visibleQuestions = questions
    .map((q, idx) => ({ q, idx }))
    .slice(pageStart, pageStart + PAGE_SIZE);

  return (
    <PortalLayout
      title={
        isCourseQuizContext
          ? isEditing
            ? "Edit Course Quiz"
            : "Create Course Quiz"
          : isEditing
          ? "Edit Quiz"
          : "Create New Quiz"
      }
      subtitle="Upload up to hundreds of questions, pull from Question Bank, and configure random questions & attempts"
      actions={
        <Link to={backPath}>
          <Button variant="secondary" size="sm">
            <ArrowLeft className="h-4 w-4" />
            {isCourseQuizContext ? "Back to Course Builder" : "Back to Quizzes"}
          </Button>
        </Link>
      }
    >
      {loading ? (
        <Spinner label="Loading quiz editor..." />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          {(isCourseQuizContext || isCourseQuiz) && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-gradient-to-r from-sky-50 via-white to-indigo-50/70 px-5 py-3.5 text-xs text-sky-950 shadow-2xs">
              <div className="space-y-0.5">
                <p className="font-bold text-sky-900">
                  Course Quiz Mode {unitTitleParam ? `• ${unitTitleParam}` : ""}
                </p>
                <p className="text-sky-700">
                  Students open this quiz directly at the end of the lesson in fullscreen exam mode. Single-select answer locking with immediate correct answer &amp; explanation is enabled by default.
                </p>
              </div>
              <Badge variant="info">Course Quiz</Badge>
            </div>
          )}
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
                      For MCQ, Fillup, Match &amp; True/False, students can select only once and
                      immediately see the correct answer. For coding questions, code stays unlocked
                      and the first failing testcase is shown on submit.
                    </span>
                  </span>
                </label>
              </div>
            </div>
          </Card>

          {/* Customizable Quiz Sections */}
          <Card className="p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm">
                  <Layers className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Quiz Sections ({sections.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Define question types and how many random questions to draw per section from the pool. No manual per-question section assignment needed.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {sections.length === 0 && (
                  <Button variant="secondary" size="sm" onClick={applyThreeSectionPreset}>
                    <Sparkles className="h-3.5 w-3.5" />
                    3-Section Java Preset
                  </Button>
                )}
                <Button variant="secondary" size="sm" onClick={addSection}>
                  <Plus className="h-3.5 w-3.5" />
                  Add Section
                </Button>
              </div>
            </div>

            {sections.length > 0 && (
              <div className="space-y-3">
                {sections.map((sec, sIdx) => {
                  const allowedSet = new Set(sec.allowed_types || []);
                  const matchingPoolCount = questions.filter((q) =>
                    allowedSet.has(q.question_type)
                  ).length;
                  const requestedRaw = String(sec.questions_to_ask || "").trim();
                  const requestedNum = requestedRaw ? Number(requestedRaw) : null;
                  const isShort = requestedNum !== null && requestedNum > matchingPoolCount;
                  return (
                    <div
                      key={sec.id}
                      className={`rounded-xl border p-4 space-y-3 ${
                        isShort
                          ? "border-rose-300 bg-rose-50/40"
                          : "border-sky-200 bg-gradient-to-br from-white to-sky-50/50"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-sky-100 font-mono text-xs font-bold text-sky-800">
                            {sIdx + 1}
                          </span>
                          <Badge variant={isShort ? "danger" : matchingPoolCount > 0 ? "info" : "warning"}>
                            {isShort
                              ? `Insufficient: Need ${requestedNum}, Pool has ${matchingPoolCount}`
                              : `${matchingPoolCount} matching in pool`}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={sIdx === 0}
                            onClick={() => moveSection(sIdx, -1)}
                            aria-label="Move section up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={sIdx === sections.length - 1}
                            onClick={() => moveSection(sIdx, 1)}
                            aria-label="Move section down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => removeSection(sec.id)}
                            aria-label="Delete section"
                            className="text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            Section Title *
                          </label>
                          <input
                            type="text"
                            value={sec.title}
                            onChange={(e) => updateSection(sec.id, { title: e.target.value })}
                            placeholder="e.g. Section 1: Core Concepts"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-brand-600 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            Random Questions to Ask
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={500}
                            value={sec.questions_to_ask}
                            onChange={(e) => updateSection(sec.id, { questions_to_ask: e.target.value })}
                            placeholder={`All matching (${matchingPoolCount})`}
                            className={`w-full rounded-lg border bg-white px-3 py-1.5 text-sm focus:outline-none ${
                              isShort
                                ? "border-rose-400 focus:border-rose-600"
                                : "border-slate-300 focus:border-brand-600"
                            }`}
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            Section Description
                          </label>
                          <input
                            type="text"
                            value={sec.description}
                            onChange={(e) => updateSection(sec.id, { description: e.target.value })}
                            placeholder="Brief guide for this section..."
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-brand-600 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mr-1">
                          Question Types in This Section:
                        </span>
                        {ALL_QUESTION_TYPES.map((t) => {
                          const active = sec.allowed_types.includes(t.id);
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => toggleSectionType(sec.id, t.id)}
                              className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                                active
                                  ? "border-sky-300 bg-sky-100 text-sky-800"
                                  : "border-slate-200 bg-white text-slate-400 hover:text-slate-600"
                              }`}
                            >
                              {t.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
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
                {questions.some((q) => q.question_type === "coding" || q.question_type === "sql") &&
                  " • New coding/SQL questions are automatically saved to Question Bank"}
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
                Upload Excel / CSV / Word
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
              <Button
                variant="secondary"
                size="sm"
                onClick={() => addQuestion("coding")}
                className="border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100"
              >
                <Code2 className="h-3.5 w-3.5" /> Coding
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => addQuestion("sql")}
                className="border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100"
              >
                <Database className="h-3.5 w-3.5" /> SQL
              </Button>
            </div>
          </div>

          {/* Pagination bar when pool is large */}
          {totalFilteredPages > 1 && (
            <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between">
              <span className="font-medium text-slate-600">
                Showing questions {pageStart + 1}–{Math.min(pageStart + PAGE_SIZE, questions.length)} of{" "}
                {questions.length}
              </span>
              <div className="flex items-center justify-between gap-2 sm:justify-end">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={safePage === 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </Button>
                <span className="font-mono font-semibold text-slate-800">
                  Page {safePage} / {totalFilteredPages}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={safePage === totalFilteredPages}
                  onClick={() => setPage((p) => Math.min(totalFilteredPages, p + 1))}
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}

          {/* Question Cards */}
          <div className="space-y-4">
            {visibleQuestions.map(({ q, idx }) => {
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
                        <option value="coding">Java Coding (LeetCode)</option>
                        <option value="sql">SQL Coding (PostgreSQL)</option>
                      </select>
                      <Badge variant={q.question_type === "coding" || q.question_type === "sql" ? "info" : "neutral"}>
                        {questionTypeLabel(q.question_type)}
                      </Badge>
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
              <Link to={backPath}>
                <Button variant="secondary" size="sm">Cancel</Button>
              </Link>
              <Button type="submit" loading={saving} size="sm">
                <Save className="h-4 w-4" />
                {isCourseQuizContext
                  ? isEditing
                    ? "Save Course Quiz"
                    : "Save & Attach Course Quiz"
                  : isEditing
                  ? "Update Quiz"
                  : "Save Quiz"}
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

      {/* Insufficient Questions Popup Modal */}
      <Modal
        open={Boolean(insufficientModal)}
        onClose={() => setInsufficientModal(null)}
        title="Insufficient Questions in Pool"
        subtitle={insufficientModal?.summary}
        maxWidth="max-w-lg"
      >
        {insufficientModal && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 text-xs text-rose-900">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <p>
                Add more questions of the required type(s) to your Question Pool (or pull from Question Bank), or reduce the section&apos;s random question count.
              </p>
            </div>

            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {insufficientModal.issues.map((issue, idx) => (
                <div
                  key={`${issue.sectionId}-${idx}`}
                  className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{issue.title}</span>
                    <Badge variant="danger">
                      Requested {issue.requested} / Available {issue.available}
                    </Badge>
                  </div>
                  <p className="text-slate-600">{issue.reason}</p>
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {issue.allowedLabels.map((lbl) => (
                      <span
                        key={lbl}
                        className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-800 border border-sky-200"
                      >
                        {lbl}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              {insufficientModal.canAutoCap && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    const { autoFixedSections } = evaluateSectionCapacities();
                    setSections(autoFixedSections);
                    setInsufficientModal(null);
                    addToast("Adjusted section counts to match available pool questions.", "info");
                  }}
                >
                  Adjust Counts to Available
                </Button>
              )}
              <Button onClick={() => setInsufficientModal(null)}>
                Add More Questions / Edit
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </PortalLayout>
  );
}
