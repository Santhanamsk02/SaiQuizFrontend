import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Award,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  HelpCircle,
  Link2,
  Lock,
  Maximize2,
  Play,
  Plus,
  Search,
  Sparkles,
  Unlink,
  XCircle,
} from "lucide-react";
import { adminApi, coursesAdminApi, coursesStudentApi } from "../../services/api";
import { Badge, Button, Modal, Spinner } from "../ui/Common";
import { useToast } from "../ui/ToastContext";

export function CourseUnitQuizEditor({
  courseId,
  unitType,
  unitId,
  unitTitle,
  courseQuiz,
  onQuizChanged,
  onSaveBeforeNavigate,
}) {
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [navigatingCreate, setNavigatingCreate] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [loadingQuizzes, setLoadingQuizzes] = useState(false);
  const [allQuizzes, setAllQuizzes] = useState([]);
  const [quizSearch, setQuizSearch] = useState("");
  const [linkingId, setLinkingId] = useState(null);

  const unitLabel = unitType === "topic" ? "Topic" : "Subtopic";

  const handleOpenCreateQuiz = async () => {
    setNavigatingCreate(true);
    try {
      if (onSaveBeforeNavigate) {
        const ok = await onSaveBeforeNavigate();
        if (!ok) return;
      }
      const qs = new URLSearchParams({
        courseId: String(courseId),
        unitType: String(unitType),
        unitId: String(unitId),
        unitTitle: String(unitTitle || ""),
      });
      navigate(`/admin/quizzes/new?${qs.toString()}`);
    } finally {
      setNavigatingCreate(false);
    }
  };

  const handleOpenEditQuiz = async () => {
    if (!courseQuiz?.id) return;
    if (onSaveBeforeNavigate) {
      const ok = await onSaveBeforeNavigate();
      if (!ok) return;
    }
    const qs = new URLSearchParams({
      courseId: String(courseId),
      unitType: String(unitType),
      unitId: String(unitId),
    });
    navigate(`/admin/quizzes/${courseQuiz.id}/edit?${qs.toString()}`);
  };

  const handleDetachQuiz = async () => {
    if (!window.confirm(`Remove "${courseQuiz?.title}" from this ${unitLabel.toLowerCase()}? (The quiz itself will remain available in Quizzes.)`)) {
      return;
    }
    setUnlinking(true);
    try {
      const updatedUnit =
        unitType === "topic"
          ? await coursesAdminApi.updateTopic(unitId, { quiz_id: null })
          : await coursesAdminApi.updateSubtopic(unitId, { quiz_id: null });
      onQuizChanged?.(updatedUnit);
      addToast(`Course quiz detached from ${unitLabel.toLowerCase()}.`, "info");
    } catch (err) {
      addToast(err.message || "Failed to detach course quiz.", "error");
    } finally {
      setUnlinking(false);
    }
  };

  const openLinkExistingModal = async () => {
    setLinkModalOpen(true);
    setQuizSearch("");
    setLoadingQuizzes(true);
    try {
      const list = await adminApi.listQuizzes();
      setAllQuizzes(Array.isArray(list) ? list : []);
    } catch (err) {
      addToast(err.message || "Failed to load quizzes.", "error");
    } finally {
      setLoadingQuizzes(false);
    }
  };

  useEffect(() => {
    if (!linkModalOpen) setLinkingId(null);
  }, [linkModalOpen]);

  const filteredQuizzes = useMemo(() => {
    const q = quizSearch.trim().toLowerCase();
    const list = allQuizzes.filter((qz) => (qz.question_count || 0) > 0);
    if (!q) return list;
    return list.filter(
      (qz) =>
        (qz.title || "").toLowerCase().includes(q) ||
        (qz.description || "").toLowerCase().includes(q)
    );
  }, [allQuizzes, quizSearch]);

  const handleLinkQuiz = async (quizItem) => {
    setLinkingId(quizItem.id);
    try {
      const updatedUnit =
        unitType === "topic"
          ? await coursesAdminApi.updateTopic(unitId, { quiz_id: quizItem.id })
          : await coursesAdminApi.updateSubtopic(unitId, { quiz_id: quizItem.id });
      onQuizChanged?.(updatedUnit);
      setLinkModalOpen(false);
      addToast(`Linked "${quizItem.title}" to this ${unitLabel.toLowerCase()}.`, "success");
    } catch (err) {
      addToast(err.message || "Failed to link quiz.", "error");
    } finally {
      setLinkingId(null);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-sky-200/80 bg-white p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
            <BookOpenCheck className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
              {unitLabel} Course Quiz
            </h3>
            <p className="text-[11px] text-slate-500">
              Students attend this quiz in the fullscreen exam workspace with instant answer lock &amp; explanations.
            </p>
          </div>
        </div>

        {!courseQuiz && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={openLinkExistingModal}>
              <Link2 className="h-3.5 w-3.5 text-sky-600" />
              Link Existing Quiz
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={navigatingCreate}
              onClick={handleOpenCreateQuiz}
            >
              <Plus className="h-3.5 w-3.5" />
              Create Course Quiz
            </Button>
          </div>
        )}
      </div>

      {!courseQuiz ? (
        <div className="rounded-xl border border-dashed border-sky-200 bg-sky-50/35 px-4 py-6 text-center">
          <p className="text-xs font-semibold text-slate-700">
            No Course Quiz attached to this {unitLabel.toLowerCase()} yet.
          </p>
          <p className="mx-auto mt-1 max-w-md text-[11px] text-slate-500">
            Create a Course Quiz with MCQs, Fillups, Match, True/False, Coding, or SQL questions.
            Students can launch it in fullscreen and see locked answers with explanations after selecting.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Button
              variant="primary"
              size="sm"
              loading={navigatingCreate}
              onClick={handleOpenCreateQuiz}
            >
              <Plus className="h-3.5 w-3.5" />
              Create Course Quiz
            </Button>
            <Button variant="secondary" size="sm" onClick={openLinkExistingModal}>
              <Link2 className="h-3.5 w-3.5 text-sky-600" />
              Link Existing Quiz
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-sky-200 bg-gradient-to-br from-sky-50/60 via-white to-blue-50/40 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info">Course Quiz #{courseQuiz.id}</Badge>
                {courseQuiz.show_answer ? (
                  <Badge variant="success">
                    <Lock className="mr-1 inline h-3 w-3" />
                    Instant Lock &amp; Explanation ON
                  </Badge>
                ) : (
                  <Badge variant="warning">Instant Answer Lock OFF</Badge>
                )}
              </div>
              <h4 className="break-words text-sm font-bold text-slate-900 sm:text-base">
                {courseQuiz.title}
              </h4>
              {courseQuiz.description && (
                <p className="text-xs text-slate-600">{courseQuiz.description}</p>
              )}

              <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-medium text-slate-600">
                <span className="inline-flex items-center gap-1 rounded-lg border border-sky-200/80 bg-white px-2.5 py-1">
                  <HelpCircle className="h-3.5 w-3.5 text-sky-600" />
                  {courseQuiz.questions_to_ask
                    ? `${courseQuiz.effective_question_count}/${courseQuiz.question_count} Qs`
                    : `${courseQuiz.question_count} Qs`}
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg border border-sky-200/80 bg-white px-2.5 py-1">
                  <Clock className="h-3.5 w-3.5 text-sky-600" />
                  {courseQuiz.duration_minutes} mins
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg border border-sky-200/80 bg-white px-2.5 py-1 font-mono">
                  {courseQuiz.total_marks} marks (Pass {courseQuiz.passing_percentage}%)
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg border border-sky-200/80 bg-white px-2.5 py-1">
                  Max {courseQuiz.max_attempts} attempt{courseQuiz.max_attempts === 1 ? "" : "s"}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" size="sm" onClick={handleOpenEditQuiz}>
                <Edit3 className="h-3.5 w-3.5" />
                Edit Course Quiz
              </Button>
              <Link to={`/admin/results/quiz/${courseQuiz.id}`}>
                <Button variant="secondary" size="sm">
                  <BarChart3 className="h-3.5 w-3.5 text-sky-600" />
                  Results
                </Button>
              </Link>
              <Button
                variant="secondary"
                size="sm"
                loading={unlinking}
                onClick={handleDetachQuiz}
                className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
              >
                <Unlink className="h-3.5 w-3.5" />
                Detach
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Link Existing Quiz Modal */}
      <Modal
        open={linkModalOpen}
        onClose={() => setLinkModalOpen(false)}
        title={`Link Quiz to ${unitLabel}`}
        subtitle="Select an existing quiz (with at least 1 question) to attach to this lesson."
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={quizSearch}
              onChange={(e) => setQuizSearch(e.target.value)}
              placeholder="Search quizzes by title..."
              className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-sky-500 focus:outline-none"
            />
          </div>

          {loadingQuizzes ? (
            <Spinner label="Loading available quizzes..." />
          ) : filteredQuizzes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
              No matching quizzes with questions found. Use <strong>Create Course Quiz</strong> to build a new one.
            </div>
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {filteredQuizzes.map((qz) => (
                <div
                  key={qz.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3 hover:border-sky-300 hover:bg-sky-50/30"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-slate-900">{qz.title}</span>
                      {qz.is_course_quiz && <Badge variant="info">Course Quiz</Badge>}
                      {qz.show_answer && <Badge variant="success">Instant Answer Lock</Badge>}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {qz.question_count} Qs • {qz.duration_minutes}m • Pass {qz.passing_percentage}%
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    loading={linkingId === qz.id}
                    onClick={() => handleLinkQuiz(qz)}
                  >
                    Attach Quiz
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

export function CourseUnitQuizCard({ courseId, unitType, unitId, unitKey, courseQuiz }) {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [opening, setOpening] = useState(false);

  if (!courseQuiz) return null;

  const returnTo = `/student/courses/${courseId}${unitKey ? `?unit=${encodeURIComponent(unitKey)}` : ""}`;
  const returnQuery = `?returnTo=${encodeURIComponent(returnTo)}`;

  const handleOpenQuiz = async () => {
    setOpening(true);
    try {
      const assignment = await coursesStudentApi.openUnitQuiz(courseId, unitType, unitId);
      navigate(`/student/exam/${assignment.assignment_id}${returnQuery}`);
    } catch (err) {
      addToast(err.message || "Could not open course quiz.", "error");
    } finally {
      setOpening(false);
    }
  };

  const hasResult =
    courseQuiz.latest_attempt_id != null &&
    !courseQuiz.has_in_progress_attempt &&
    courseQuiz.attempts_used > 0;

  return (
    <div className="border-t border-sky-100 pt-5 sm:pt-6">
      <div className="overflow-hidden rounded-2xl border border-sky-200/90 bg-gradient-to-br from-sky-50/85 via-white to-indigo-50/50 p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between md:gap-5">
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-sky-500 to-blue-600 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white shadow-2xs">
                <Sparkles className="h-3 w-3 shrink-0" />
                <span>Course Quiz</span>
              </span>
              {courseQuiz.show_answer && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                  <Lock className="h-3 w-3 shrink-0 text-emerald-600" />
                  <span>Instant Answer Lock &amp; Explanation</span>
                </span>
              )}
              {hasResult && courseQuiz.latest_passed != null && (
                <Badge variant={courseQuiz.latest_passed ? "success" : "warning"}>
                  {courseQuiz.latest_passed ? (
                    <CheckCircle2 className="mr-1 inline h-3 w-3 shrink-0" />
                  ) : (
                    <XCircle className="mr-1 inline h-3 w-3 shrink-0" />
                  )}
                  Last Score: {Math.round(courseQuiz.latest_percentage ?? 0)}%
                </Badge>
              )}
            </div>

            <h3 className="break-words text-base font-extrabold leading-snug text-slate-900 sm:text-lg">
              {courseQuiz.title}
            </h3>

            {courseQuiz.description && (
              <p className="break-words text-xs leading-relaxed text-slate-600 sm:text-sm">
                {courseQuiz.description}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1 text-xs font-medium text-slate-700 sm:flex sm:flex-wrap">
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200/80 bg-white px-2.5 py-1.5 shadow-2xs sm:px-3">
                <HelpCircle className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                <span className="truncate">{courseQuiz.effective_question_count} Questions</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200/80 bg-white px-2.5 py-1.5 shadow-2xs sm:px-3">
                <Clock className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                <span className="truncate">{courseQuiz.duration_minutes} mins</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200/80 bg-white px-2.5 py-1.5 font-mono shadow-2xs sm:px-3">
                <Award className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                <span className="truncate">Pass {courseQuiz.passing_percentage}%</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200/80 bg-white px-2.5 py-1.5 shadow-2xs sm:px-3">
                <span className="truncate">
                  Attempts: {courseQuiz.attempts_used}/{courseQuiz.max_attempts}
                </span>
              </span>
            </div>
          </div>

          <div className="flex w-full shrink-0 flex-col gap-2 border-t border-sky-200/70 pt-3.5 sm:flex-row sm:items-center md:w-auto md:flex-col md:items-end md:border-t-0 md:pt-0 lg:flex-row">
            {hasResult && (
              <Link
                to={`/student/result/${courseQuiz.latest_attempt_id}${returnQuery}`}
                className="w-full sm:w-auto"
              >
                <Button variant="secondary" size="sm" className="w-full justify-center sm:w-auto">
                  <ExternalLink className="h-3.5 w-3.5 text-sky-600" />
                  View Result
                </Button>
              </Link>
            )}

            {courseQuiz.question_count === 0 ? (
              <span className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-center text-xs font-semibold text-amber-800">
                Quiz questions are being prepared
              </span>
            ) : courseQuiz.can_start_new_attempt ? (
              <Button
                variant="primary"
                size="md"
                loading={opening}
                onClick={handleOpenQuiz}
                className="w-full justify-center sm:w-auto"
              >
                {courseQuiz.has_in_progress_attempt ? (
                  <>
                    <Play className="h-4 w-4 shrink-0" />
                    Resume Quiz (Fullscreen)
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-4 w-4 shrink-0" />
                    {courseQuiz.attempts_used > 0 ? "Retake Course Quiz" : "Attend Course Quiz"}
                  </>
                )}
              </Button>
            ) : (
              <span className="rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-center text-xs font-semibold text-slate-600">
                All {courseQuiz.max_attempts} attempt{courseQuiz.max_attempts === 1 ? "" : "s"} completed
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
