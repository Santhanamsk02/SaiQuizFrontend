import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  BookOpen,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Layers,
  ListChecks,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { coursesAdminApi } from "../../services/api";
import PortalLayout from "../../components/layout/PortalLayout";
import CourseMetadataForm, { EMPTY_COURSE_FORM } from "../../components/lms/CourseMetadataForm";
import { Badge, Button, Card, Modal, Spinner } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";

function difficultyVariant(diff) {
  if (diff === "Beginner") return "success";
  if (diff === "Advanced") return "danger";
  return "warning";
}

export default function AdminCoursesPage() {
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(() => ({ ...EMPTY_COURSE_FORM }));

  const loadCourses = useCallback(async () => {
    setLoading(true);
    try {
      const list = await coursesAdminApi.listCourses();
      setCourses(list || []);
    } catch (err) {
      addToast(err.message || "Failed to load courses.", "error");
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setCreating(true);
    try {
      const created = await coursesAdminApi.createCourse({
        ...form,
        learning_objectives: (form.learning_objectives || []).map((s) => s.trim()).filter(Boolean),
        prerequisites: (form.prerequisites || []).map((s) => s.trim()).filter(Boolean),
        tags: (form.tags || []).map((s) => s.trim()).filter(Boolean),
        estimated_hours: Number(form.estimated_hours || 2),
      });
      addToast("Course created. Add topics, subtopics, and rich content blocks.", "success");
      setCreateOpen(false);
      navigate(`/admin/courses/${created.id}`);
    } catch (err) {
      addToast(err.message || "Failed to create course.", "error");
    } finally {
      setCreating(false);
    }
  };

  const handleTogglePublish = async (course) => {
    try {
      const updated = await coursesAdminApi.updateCourse(course.id, {
        is_published: !course.is_published,
      });
      setCourses((prev) => prev.map((c) => (c.id === course.id ? { ...c, ...updated } : c)));
      addToast(updated.is_published ? "Course published to students." : "Course set to draft.", "info");
    } catch (err) {
      addToast(err.message || "Failed to update publish status.", "error");
    }
  };

  const handleDelete = async (course) => {
    try {
      await coursesAdminApi.deleteCourse(course.id);
      setCourses((prev) => prev.filter((c) => c.id !== course.id));
      addToast("Course deleted.", "success");
    } catch (err) {
      addToast(err.message || "Failed to delete course.", "error");
    }
  };

  return (
    <PortalLayout
      title="Learning Management (Courses)"
      subtitle="Build structured courses with topics, subtopics, block-based lessons, and attached quizzes or coding tasks."
      actions={
        <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          New Course
        </Button>
      }
    >
      {loading ? (
        <Card className="p-12">
          <Spinner label="Loading courses..." />
        </Card>
      ) : courses.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-3 p-12 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 text-sky-600 ring-1 ring-sky-200">
            <BookOpen className="h-7 w-7" />
          </div>
          <h2 className="text-base font-bold text-slate-900">No Courses Created Yet</h2>
          <p className="max-w-md text-xs text-slate-500">
            Create your first structured course and author rich interactive lessons with headings, code, diagrams, formulas, quizzes, and coding tasks.
          </p>
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Create First Course
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {courses.map((course) => (
            <Card key={course.id} hover className="flex flex-col justify-between overflow-hidden">
              <div>
                {course.thumbnail_url ? (
                  <img
                    src={course.thumbnail_url}
                    alt={course.title}
                    className="h-36 w-full border-b border-sky-100 object-cover"
                  />
                ) : (
                  <div className="h-3 w-full bg-gradient-to-r from-sky-500 via-blue-500 to-cyan-400" />
                )}
                <div className="p-5 pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="info">{course.category}</Badge>
                    <Badge variant={difficultyVariant(course.difficulty)}>
                      {course.difficulty}
                    </Badge>
                  </div>
                  <Badge variant={course.is_published ? "success" : "neutral"}>
                    {course.is_published ? "Published" : "Draft"}
                  </Badge>
                </div>

                <h3 className="mt-3 text-base font-extrabold text-slate-900">{course.title}</h3>
                {course.subtitle && (
                  <p className="mt-1 line-clamp-2 text-xs font-medium text-slate-500">
                    {course.subtitle}
                  </p>
                )}

                {(course.tags || []).length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {course.tags.slice(0, 4).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md border border-sky-100 bg-sky-50/70 px-2 py-0.5 text-[10px] font-semibold text-sky-800"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl border border-sky-100 bg-sky-50/40 px-3 py-2">
                    <span className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                      <Layers className="h-3 w-3 text-sky-600" /> Structure
                    </span>
                    <p className="mt-0.5 font-mono font-bold text-slate-800">
                      {course.topics_count} topics • {course.subtopics_count} sub
                    </p>
                  </div>
                  <div className="rounded-xl border border-sky-100 bg-sky-50/40 px-3 py-2">
                    <span className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                      <FileText className="h-3 w-3 text-sky-600" /> Content
                    </span>
                    <p className="mt-0.5 font-mono font-bold text-slate-800">
                      {course.blocks_count} blocks • {course.questions_count} Qs
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-3 text-[11px] font-semibold text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-sky-600" />
                    {course.estimated_hours} hrs
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ListChecks className="h-3.5 w-3.5 text-emerald-600" />
                    {course.questions_count} attached questions
                  </span>
                </div>
                </div>
              </div>

              <div className="mx-5 mb-5 mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-sky-100 pt-3">
                <Link to={`/admin/courses/${course.id}`} className="flex-1">
                  <Button variant="primary" size="sm" className="w-full">
                    <Pencil className="h-3.5 w-3.5" />
                    Open Content Builder
                  </Button>
                </Link>
                <button
                  type="button"
                  onClick={() => handleTogglePublish(course)}
                  title={course.is_published ? "Unpublish" : "Publish"}
                  aria-label={course.is_published ? "Unpublish course" : "Publish course"}
                  className="rounded-xl border border-sky-200 bg-white p-2 text-slate-600 hover:bg-sky-50 hover:text-sky-800"
                >
                  {course.is_published ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(course)}
                  title="Delete course"
                  aria-label="Delete course"
                  className="rounded-xl border border-rose-200 bg-white p-2 text-rose-500 hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Course"
        subtitle="Configure course details, thumbnail, objectives, prerequisites, and tags."
        maxWidth="max-w-2xl"
      >
        <CourseMetadataForm
          form={form}
          onChange={setForm}
          onSubmit={handleCreate}
          onCancel={() => setCreateOpen(false)}
          submitLabel="Create & Open Builder"
          submitting={creating}
        />
      </Modal>
    </PortalLayout>
  );
}
