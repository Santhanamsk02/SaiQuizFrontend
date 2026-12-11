import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  BarChart3,
  BookOpenCheck,
  Clock,
  Edit3,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import PortalLayout from "../../components/layout/PortalLayout";
import { Badge, Button, Card, EmptyState, Spinner } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";
import { adminApi } from "../../services/api";
import AssignQuizModal from "../../components/admin/AssignQuizModal";

const CARD_ACCENTS = [
  "from-brand-500 to-violet-500",
  "from-sky-500 to-cyan-500",
  "from-emerald-500 to-teal-500",
  "from-amber-500 to-orange-500",
];

export default function AdminQuizzesPage() {
  const { addToast } = useToast();
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [assignTarget, setAssignTarget] = useState(null);
  const [scopeFilter, setScopeFilter] = useState("all"); // "all" | "standalone" | "course"

  const loadQuizzes = useCallback(async () => {
    setLoading(true);
    try {
      const list = await adminApi.listQuizzes();
      setQuizzes(list);
    } catch (err) {
      addToast(err.message || "Failed to load quizzes", "error");
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadQuizzes();
  }, [loadQuizzes]);

  const handleDelete = async (quiz) => {
    if (!window.confirm(`Delete quiz "${quiz.title}" and all its assignments/attempts?`)) return;
    try {
      await adminApi.deleteQuiz(quiz.id);
      addToast(`Deleted "${quiz.title}"`, "info");
      loadQuizzes();
    } catch (err) {
      addToast(err.message || "Failed to delete quiz", "error");
    }
  };

  return (
    <PortalLayout
      title="Quizzes"
      subtitle="Build assessments with MCQ, Fill-in-the-Blank, Match, and True/False questions"
      actions={
        <Link to="/admin/quizzes/new">
          <Button size="sm">
            <Plus className="h-4 w-4" />
            Create Quiz
          </Button>
        </Link>
      }
    >
      {loading ? (
        <Spinner label="Loading quizzes..." />
      ) : quizzes.length === 0 ? (
        <EmptyState
          icon={BookOpenCheck}
          title="No quizzes created yet"
          description="Create your first quiz supporting MCQ, Fillup, Match, and True/False questions."
          action={
            <Link to="/admin/quizzes/new">
              <Button>
                <Plus className="h-4 w-4" />
                Create Quiz
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: "all", label: `All (${quizzes.length})` },
              { id: "standalone", label: `Standalone (${quizzes.filter((q) => !q.is_course_quiz).length})` },
              { id: "course", label: `Course Quizzes (${quizzes.filter((q) => q.is_course_quiz).length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setScopeFilter(tab.id)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                  scopeFilter === tab.id
                    ? "border-sky-600 bg-sky-600 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-sky-50"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="grid gap-5 md:grid-cols-2">
          {quizzes
            .filter((qz) =>
              scopeFilter === "course"
                ? Boolean(qz.is_course_quiz)
                : scopeFilter === "standalone"
                ? !qz.is_course_quiz
                : true
            )
            .map((quiz, idx) => {
            const accent = CARD_ACCENTS[idx % CARD_ACCENTS.length];
            return (
              <Card
                key={quiz.id}
                hover
                className="relative flex flex-col justify-between overflow-hidden p-5 sm:p-6"
              >
                <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${accent}`} />
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-slate-900 sm:text-lg">
                        {quiz.title}
                      </h2>
                      {quiz.description && (
                        <p className="mt-1 line-clamp-2 text-sm text-slate-600">
                          {quiz.description}
                        </p>
                      )}
                    </div>
                    <Badge variant="info" className="shrink-0">
                      {quiz.questions_to_ask
                        ? `${quiz.effective_question_count}/${quiz.question_count} Qs`
                        : `${quiz.question_count} Qs`}
                    </Badge>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
                      <Clock className="h-3.5 w-3.5 text-brand-600" />
                      {quiz.duration_minutes} mins
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono">
                      {quiz.total_marks} marks (pass {quiz.passing_percentage}%)
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
                      Max {quiz.max_attempts || 1} attempt{(quiz.max_attempts || 1) === 1 ? "" : "s"}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
                      <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                      Max {quiz.max_violations} warnings
                    </span>
                    {quiz.is_course_quiz && (
                      <Badge variant="emerald">Course Quiz</Badge>
                    )}
                    {quiz.show_answer && (
                      <Badge variant="sky">Instant Answer Lock</Badge>
                    )}
                    {(quiz.sections || []).length > 0 && (
                      <Badge variant="info">{quiz.sections.length} Sections</Badge>
                    )}
                  </div>
                </div>

                <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-xs font-semibold text-slate-500">
                    {quiz.completed_count} / {quiz.assigned_count} completed
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button variant="primary" size="sm" onClick={() => setAssignTarget(quiz)}>
                      <Send className="h-3.5 w-3.5" />
                      Assign
                    </Button>
                    <Link to={`/admin/results/quiz/${quiz.id}`}>
                      <Button variant="secondary" size="sm">
                        <BarChart3 className="h-3.5 w-3.5" />
                        Results
                      </Button>
                    </Link>
                    <Link to={`/admin/quizzes/${quiz.id}/edit`}>
                      <Button variant="ghost" size="sm" aria-label={`Edit ${quiz.title}`}>
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(quiz)}
                      aria-label={`Delete ${quiz.title}`}
                      className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
          </div>
        </div>
      )}

      <AssignQuizModal
        quiz={assignTarget}
        open={Boolean(assignTarget)}
        onClose={() => setAssignTarget(null)}
        onAssigned={loadQuizzes}
      />
    </PortalLayout>
  );
}
