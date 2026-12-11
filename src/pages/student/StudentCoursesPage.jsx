import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Layers,
  Search,
} from "lucide-react";
import { coursesStudentApi } from "../../services/api";
import PortalLayout from "../../components/layout/PortalLayout";
import { Badge, Button, Card, Spinner } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";

function difficultyVariant(diff) {
  if (diff === "Beginner") return "success";
  if (diff === "Advanced") return "danger";
  return "warning";
}

export default function StudentCoursesPage() {
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");

  const loadCourses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await coursesStudentApi.listCourses();
      setCourses(res || []);
    } catch (err) {
      addToast(err.message || "Failed to load courses.", "error");
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  const categories = useMemo(() => {
    const set = new Set(courses.map((c) => c.category).filter(Boolean));
    return ["All", ...Array.from(set).sort()];
  }, [courses]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return courses.filter((c) => {
      if (category !== "All" && c.category !== category) return false;
      if (
        q &&
        !(c.title || "").toLowerCase().includes(q) &&
        !(c.subtitle || "").toLowerCase().includes(q) &&
        !(c.category || "").toLowerCase().includes(q) &&
        !(Array.isArray(c.tags) ? c.tags.join(" ") : "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [courses, category, search]);

  const completedCount = courses.filter((c) => c.is_completed).length;

  return (
    <PortalLayout
      title="Learning Courses"
      subtitle="Master structured topics, interactive code lessons, diagrams, and hands-on practice tasks."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="info">{courses.length} Courses</Badge>
          <Badge variant="success">{completedCount} Completed</Badge>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Filter Bar */}
        <Card className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
          <div className="relative sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search courses..."
              aria-label="Search courses"
              className="w-full rounded-xl border border-sky-200 bg-white py-2 pl-8 pr-3 text-xs font-medium focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                  category === cat
                    ? "border-sky-500 bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-xs"
                    : "border-sky-200 bg-white text-slate-600 hover:bg-sky-50"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </Card>

        {loading ? (
          <Card className="p-12">
            <Spinner label="Loading learning courses..." />
          </Card>
        ) : filtered.length === 0 ? (
          <Card className="flex flex-col items-center justify-center gap-2 p-12 text-center">
            <BookOpen className="h-9 w-9 text-sky-500" />
            <h2 className="text-base font-bold text-slate-900">No Courses Available</h2>
            <p className="text-xs text-slate-500">
              Published courses will appear here once added by your instructor.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((course) => {
              const pct = Math.round(course.progress_percentage || 0);
              return (
                <Card key={course.id} hover className="flex flex-col justify-between overflow-hidden p-0">
                  {course.thumbnail_url ? (
                    <div className="h-36 w-full shrink-0 overflow-hidden border-b border-sky-100 bg-slate-100">
                      <img
                        src={course.thumbnail_url}
                        alt={course.title}
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                    </div>
                  ) : (
                    <div className="h-2.5 w-full shrink-0 bg-gradient-to-r from-sky-500 via-blue-500 to-cyan-400" />
                  )}
                  <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          <Badge variant="info">{course.category}</Badge>
                          <Badge variant={difficultyVariant(course.difficulty)}>
                            {course.difficulty}
                          </Badge>
                        </div>
                        {course.is_completed ? (
                          <Badge variant="success">
                            <CheckCircle2 className="h-3 w-3" /> Completed
                          </Badge>
                        ) : pct > 0 ? (
                          <Badge variant="sky">{pct}% Done</Badge>
                        ) : (
                          <Badge variant="neutral">New</Badge>
                        )}
                      </div>

                      <h3 className="mt-3 text-base font-extrabold text-slate-900">
                        {course.title}
                      </h3>
                      {course.subtitle && (
                        <p className="mt-1 line-clamp-2 text-xs font-medium text-slate-500">
                          {course.subtitle}
                        </p>
                      )}
                      {Array.isArray(course.tags) && course.tags.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {course.tags.slice(0, 4).map((tag) => (
                            <span
                              key={tag}
                              className="rounded-md border border-sky-200 bg-sky-50/70 px-2 py-0.5 text-[10px] font-semibold text-sky-700"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="mt-4 flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Layers className="h-3.5 w-3.5 text-sky-600" />
                          {course.topics_count} topics • {course.subtopics_count} subtopics
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-sky-600" />
                          {course.estimated_hours} hrs
                        </span>
                      </div>

                      <div className="mt-4 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-bold">
                          <span className="text-slate-600">Progress</span>
                          <span className="font-mono text-sky-800">{pct}%</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-sky-100">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              course.is_completed
                                ? "bg-gradient-to-r from-emerald-500 to-teal-500"
                                : "bg-gradient-to-r from-sky-500 to-blue-600"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 border-t border-sky-100 pt-3">
                      <Link to={`/student/courses/${course.id}`} className="block">
                        <Button
                          variant={course.is_completed ? "secondary" : "primary"}
                          size="sm"
                          className="w-full justify-between"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            {course.is_completed ? (
                              <>
                                <Award className="h-4 w-4 text-emerald-600" /> Review Course
                              </>
                            ) : pct > 0 ? (
                              "Continue Learning"
                            ) : (
                              "Start Course"
                            )}
                          </span>
                          <ArrowRight className="h-4 w-4" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </PortalLayout>
  );
}
