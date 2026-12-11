import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Clock,
  Layers,
  ListChecks,
  Target,
} from "lucide-react";
import { coursesStudentApi } from "../../services/api";
import PortalLayout from "../../components/layout/PortalLayout";
import BlockRenderer from "../../components/lms/BlockRenderer";
import { CourseUnitQuizCard } from "../../components/lms/CourseUnitQuizSection";
import { Badge, Button, Card, Spinner } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";

export default function StudentCourseViewerPage() {
  const { courseId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [course, setCourse] = useState(null);
  const [activeKey, setActiveKey] = useState(null); // "topic:id" | "subtopic:id"
  const [updatingUnit, setUpdatingUnit] = useState(false);
  const [updatingCourse, setUpdatingCourse] = useState(false);
  const [showOverview, setShowOverview] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const loadCourse = useCallback(async () => {
    setLoading(true);
    try {
      const res = await coursesStudentApi.getCourse(courseId);
      setCourse(res);
      const requestedUnit = searchParams.get("unit");
      const firstTopic = res?.topics?.[0];
      if (requestedUnit) {
        setActiveKey(requestedUnit);
      } else if (firstTopic) {
        setActiveKey(`topic:${firstTopic.id}`);
      }
    } catch (err) {
      addToast(err.message || "Failed to load course.", "error");
    } finally {
      setLoading(false);
    }
  }, [courseId, addToast, searchParams]);

  useEffect(() => {
    loadCourse();
  }, [loadCourse]);

  // Flat ordered curriculum sequence for Next/Previous navigation
  const orderedUnits = useMemo(() => {
    const seq = [];
    (course?.topics || []).forEach((t, tIdx) => {
      seq.push({
        key: `topic:${t.id}`,
        unitType: "topic",
        unitId: t.id,
        label: `${tIdx + 1}. ${t.title}`,
        item: t,
      });
      (t.subtopics || []).forEach((s, sIdx) => {
        seq.push({
          key: `subtopic:${s.id}`,
          unitType: "subtopic",
          unitId: s.id,
          label: `${tIdx + 1}.${sIdx + 1} ${s.title}`,
          item: s,
        });
      });
    });
    return seq;
  }, [course]);

  const activeIdx = orderedUnits.findIndex((u) => u.key === activeKey);
  const activeUnit = orderedUnits[activeIdx] || orderedUnits[0] || null;
  const prevUnit = activeIdx > 0 ? orderedUnits[activeIdx - 1] : null;
  const nextUnit =
    activeIdx >= 0 && activeIdx < orderedUnits.length - 1 ? orderedUnits[activeIdx + 1] : null;

  const applyProgressUpdate = (progressRes) => {
    const compTopics = new Set(progressRes.completed_topic_ids || []);
    const compSubs = new Set(progressRes.completed_subtopic_ids || []);
    setCourse((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        completed_units: progressRes.completed_units,
        total_units: progressRes.total_units,
        progress_percentage: progressRes.progress_percentage,
        is_completed: progressRes.is_completed,
        completed_at: progressRes.completed_at,
        topics: (prev.topics || []).map((t) => ({
          ...t,
          is_completed: compTopics.has(t.id),
          subtopics: (t.subtopics || []).map((s) => ({
            ...s,
            is_completed: compSubs.has(s.id),
          })),
        })),
      };
    });
  };

  const handleToggleUnitCompleted = async (unit, desiredState, advanceNext = false) => {
    if (!unit) return;
    setUpdatingUnit(true);
    try {
      const res = await coursesStudentApi.toggleUnitProgress(courseId, {
        unit_type: unit.unitType,
        unit_id: unit.unitId,
        is_completed: desiredState,
      });
      applyProgressUpdate(res);
      if (advanceNext && nextUnit) {
        setActiveKey(nextUnit.key);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      addToast(
        desiredState ? "Marked lesson completed." : "Marked lesson incomplete.",
        "success"
      );
    } catch (err) {
      addToast(err.message || "Failed to update lesson progress.", "error");
    } finally {
      setUpdatingUnit(false);
    }
  };

  const handleToggleCourseComplete = async () => {
    if (!course) return;
    const nextState = !course.is_completed;
    setUpdatingCourse(true);
    try {
      const res = await coursesStudentApi.toggleCourseCompletion(courseId, nextState);
      applyProgressUpdate(res);
      addToast(
        nextState ? "Congratulations! Course marked as completed." : "Course reopened for study.",
        "success"
      );
    } catch (err) {
      addToast(err.message || "Failed to update course completion.", "error");
    } finally {
      setUpdatingCourse(false);
    }
  };

  const handleLaunchPracticeTask = (taskData) => {
    if (!taskData?.bank_item_id) return;
    const path =
      taskData.question_type === "sql"
        ? `/student/sql-practice/${taskData.bank_item_id}`
        : `/student/practice/${taskData.bank_item_id}`;
    navigate(path);
  };

  if (loading) {
    return (
      <PortalLayout title="Loading Course...">
        <Card className="p-12">
          <Spinner label="Loading course content..." />
        </Card>
      </PortalLayout>
    );
  }

  if (!course) {
    return (
      <PortalLayout title="Course Unavailable">
        <Card className="p-8 text-center text-sm text-rose-700">
          Course not found or unpublished.
        </Card>
      </PortalLayout>
    );
  }

  const pct = Math.round(course.progress_percentage || 0);

  return (
    <PortalLayout
      title={course.title}
      subtitle={`${course.category} • ${course.difficulty} • ${course.completed_units}/${course.total_units} lessons completed (${pct}%)`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/student/courses">
            <Button variant="secondary" size="sm">
              <ArrowLeft className="h-3.5 w-3.5" /> All Courses
            </Button>
          </Link>
          <Button
            variant={course.is_completed ? "emerald" : "primary"}
            size="sm"
            loading={updatingCourse}
            onClick={handleToggleCourseComplete}
          >
            {course.is_completed ? (
              <>
                <Award className="h-4 w-4" /> Course Completed
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" /> Mark Course Completed
              </>
            )}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Collapsible Course Overview */}
        {(course.description ||
          course.thumbnail_url ||
          (course.learning_objectives || []).length > 0 ||
          (course.prerequisites || []).length > 0 ||
          (course.tags || []).length > 0) && (
          <Card className="overflow-hidden border-sky-200/80 p-0">
            <button
              type="button"
              onClick={() => setShowOverview((v) => !v)}
              className="flex w-full items-center justify-between gap-3 bg-gradient-to-r from-sky-50/80 via-white to-blue-50/50 px-5 py-3 text-left transition-colors hover:bg-sky-50/60"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Target className="h-4 w-4 text-sky-600" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-sky-800">
                  Course Overview, Objectives & Prerequisites
                </span>
                {course.estimated_hours > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
                    <Clock className="h-3 w-3 text-sky-600" /> {course.estimated_hours}h
                  </span>
                )}
                {(course.tags || []).slice(0, 4).map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
              {showOverview ? (
                <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
              ) : (
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
              )}
            </button>

            {showOverview && (
              <div className="space-y-4 border-t border-sky-100 bg-white p-5">
                <div className="flex flex-col gap-4 md:flex-row">
                  {course.thumbnail_url && (
                    <div className="h-40 w-full shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 md:w-64">
                      <img
                        src={course.thumbnail_url}
                        alt={course.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-3">
                    {course.description && (
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                        {course.description}
                      </p>
                    )}
                    {(course.tags || []).length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {course.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-md border border-sky-200 bg-sky-50/70 px-2 py-0.5 text-xs font-semibold text-sky-700"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {((course.learning_objectives || []).length > 0 ||
                  (course.prerequisites || []).length > 0) && (
                  <div className="grid gap-4 md:grid-cols-2">
                    {(course.learning_objectives || []).length > 0 && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                        <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-800">
                          <ListChecks className="h-4 w-4 text-emerald-600" /> What you will learn
                        </div>
                        <ul className="space-y-1.5 text-xs font-medium text-slate-700">
                          {course.learning_objectives.map((obj, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                              <span>{obj}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {(course.prerequisites || []).length > 0 && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
                        <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-800">
                          <BookOpen className="h-4 w-4 text-amber-600" /> Prerequisites
                        </div>
                        <ul className="space-y-1.5 text-xs font-medium text-slate-700">
                          {course.prerequisites.map((pre, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                              <span>{pre}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </Card>
        )}

        {/* Progress Ribbon */}
        <Card className="flex flex-wrap items-center justify-between gap-4 border-sky-200/80 bg-gradient-to-r from-sky-50/80 via-white to-blue-50/50 px-4 py-3 sm:px-5">
          <div className="min-w-0 w-full flex-1 space-y-1.5 sm:w-auto sm:min-w-[200px]">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-slate-700">Course Completion</span>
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

          <button
            type="button"
            onClick={() => setMobileMenuOpen((m) => !m)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-white px-3 py-1.5 text-xs font-bold text-sky-800 lg:hidden"
          >
            <Layers className="h-3.5 w-3.5" />
            {mobileMenuOpen ? "Hide Curriculum" : "Browse Curriculum"}
          </button>
        </Card>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[310px_minmax(0,1fr)] lg:items-start">
          {/* Curriculum Tree Sidebar */}
          <Card
            className={`${
              mobileMenuOpen ? "block" : "hidden lg:block"
            } overflow-hidden lg:sticky lg:top-20`}
          >
            <div className="flex items-center gap-2 border-b border-sky-100 bg-sky-50/60 px-4 py-3">
              <BookOpen className="h-4 w-4 text-sky-600" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Course Curriculum
              </span>
            </div>

            <div className="max-h-[70vh] space-y-2 overflow-y-auto p-3">
              {(course.topics || []).map((topic, tIdx) => {
                const tKey = `topic:${topic.id}`;
                const tActive = activeUnit?.key === tKey;
                return (
                  <div key={topic.id} className="rounded-xl border border-sky-100 bg-sky-50/25 p-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveKey(tKey);
                        setSearchParams({ unit: tKey }, { replace: true });
                        setMobileMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-bold transition-colors ${
                        tActive
                          ? "bg-sky-600 text-white shadow-xs"
                          : "text-slate-800 hover:bg-white"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate">
                          {tIdx + 1}. {topic.title}
                        </span>
                        {topic.course_quiz && (
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                              tActive ? "bg-white/20 text-white" : "bg-sky-100 text-sky-800"
                            }`}
                          >
                            Quiz
                          </span>
                        )}
                      </span>
                      {topic.is_completed ? (
                        <CheckCircle2
                          className={`h-4 w-4 shrink-0 ${
                            tActive ? "text-emerald-200" : "text-emerald-600"
                          }`}
                        />
                      ) : (
                        <Circle className="h-3.5 w-3.5 shrink-0 opacity-40" />
                      )}
                    </button>

                    {(topic.subtopics || []).length > 0 && (
                      <div className="mt-1 space-y-1 pl-2.5">
                        {topic.subtopics.map((sub, sIdx) => {
                          const sKey = `subtopic:${sub.id}`;
                          const sActive = activeUnit?.key === sKey;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => {
                                setActiveKey(sKey);
                                setSearchParams({ unit: sKey }, { replace: true });
                                setMobileMenuOpen(false);
                              }}
                              className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                                sActive
                                  ? "border border-sky-300 bg-white font-bold text-sky-800 shadow-2xs"
                                  : "text-slate-600 hover:bg-white/80"
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-1.5">
                                <ChevronRight className="h-3 w-3 shrink-0 text-sky-500" />
                                <span className="truncate">
                                  {tIdx + 1}.{sIdx + 1} {sub.title}
                                </span>
                                {sub.course_quiz && (
                                  <span className="shrink-0 rounded bg-sky-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-sky-800">
                                    Quiz
                                  </span>
                                )}
                              </span>
                              {sub.is_completed ? (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                              ) : (
                                <Circle className="h-3 w-3 shrink-0 text-slate-300" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Active Lesson Reader */}
          <div className="min-w-0 space-y-5">
            {!activeUnit ? (
              <Card className="p-10 text-center text-sm text-slate-500">
                No topics or lessons have been added to this course yet.
              </Card>
            ) : (
              <Card className="space-y-5 p-3.5 sm:space-y-6 sm:p-7">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-sky-100 pb-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="info">
                        {activeUnit.unitType === "topic" ? "Topic Overview" : "Subtopic Lesson"}
                      </Badge>
                      {activeUnit.item.is_completed && (
                        <Badge variant="success">Completed</Badge>
                      )}
                    </div>
                    <h2 className="mt-2 text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
                      {activeUnit.label}
                    </h2>
                    {activeUnit.item.description && (
                      <p className="mt-1 text-sm text-slate-600">{activeUnit.item.description}</p>
                    )}
                  </div>

                  <Button
                    variant={activeUnit.item.is_completed ? "emerald" : "secondary"}
                    size="sm"
                    loading={updatingUnit}
                    onClick={() =>
                      handleToggleUnitCompleted(activeUnit, !activeUnit.item.is_completed)
                    }
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {activeUnit.item.is_completed ? "Lesson Completed" : "Mark Lesson Completed"}
                  </Button>
                </div>

                {(activeUnit.item.content_blocks || []).length === 0 ? (
                  <div className="rounded-xl border border-dashed border-sky-200 bg-sky-50/30 p-6 text-center text-xs text-slate-500">
                    No written content blocks on this section. Select a subtopic from the outline or attend the Course Quiz below if attached.
                  </div>
                ) : (
                  <BlockRenderer
                    blocks={activeUnit.item.content_blocks}
                    onLaunchPracticeTask={handleLaunchPracticeTask}
                  />
                )}

                <CourseUnitQuizCard
                  courseId={courseId}
                  unitType={activeUnit.unitType}
                  unitId={activeUnit.unitId}
                  unitKey={activeUnit.key}
                  courseQuiz={activeUnit.item.course_quiz}
                />

                {/* Lesson Footer Navigation */}
                <div className="flex flex-col-reverse gap-2.5 border-t border-sky-100 pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:pt-5">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!prevUnit}
                    onClick={() => prevUnit && setActiveKey(prevUnit.key)}
                    className="w-full justify-center sm:w-auto sm:max-w-full"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{prevUnit ? `Prev: ${prevUnit.label}` : "First Lesson"}</span>
                  </Button>

                  <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                    {nextUnit ? (
                      <Button
                        variant="primary"
                        size="sm"
                        loading={updatingUnit}
                        onClick={() => handleToggleUnitCompleted(activeUnit, true, true)}
                        className="w-full justify-center sm:w-auto"
                      >
                        <span>Complete &amp; Next Lesson</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    ) : (
                      <Button
                        variant={course.is_completed ? "emerald" : "primary"}
                        size="sm"
                        loading={updatingCourse}
                        onClick={handleToggleCourseComplete}
                        className="w-full justify-center sm:w-auto"
                      >
                        <Award className="h-4 w-4" />
                        {course.is_completed ? "Course Completed" : "Finish & Mark Course Completed"}
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            )}
          </div>
        </div>
      </div>
    </PortalLayout>
  );
}
