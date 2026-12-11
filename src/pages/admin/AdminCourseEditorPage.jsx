import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  ChevronRight,
  Eye,
  EyeOff,
  FolderPlus,
  GripVertical,
  Layers,
  Plus,
  Save,
  Settings,
  Trash2,
} from "lucide-react";
import { coursesAdminApi } from "../../services/api";
import PortalLayout from "../../components/layout/PortalLayout";
import BlockEditor from "../../components/lms/BlockEditor";
import { CourseUnitQuizEditor } from "../../components/lms/CourseUnitQuizSection";
import CourseMetadataForm from "../../components/lms/CourseMetadataForm";
import { Badge, Button, Card, Modal, Spinner } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";

export default function AdminCourseEditorPage() {
  const { courseId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { addToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [course, setCourse] = useState(null);
  const [selection, setSelection] = useState(null); // { type: "topic" | "subtopic", id, topicId? }

  // Working draft state for active topic or subtopic
  const [unitDraft, setUnitDraft] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // Quick modals
  const [courseSettingsOpen, setCourseSettingsOpen] = useState(false);
  const [courseForm, setCourseForm] = useState({});
  const [newTopicOpen, setNewTopicOpen] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState("");
  const [addingTopic, setAddingTopic] = useState(false);
  const [newSubModal, setNewSubModal] = useState(null); // topicId | null
  const [newSubTitle, setNewSubTitle] = useState("");
  const [addingSubtopic, setAddingSubtopic] = useState(false);
  const addingTopicRef = useRef(false);
  const addingSubtopicRef = useRef(false);
  const [dragTopicId, setDragTopicId] = useState(null);
  const [dragSub, setDragSub] = useState(null); // { topicId, subId }

  const syncSelectionDraft = useCallback((loadedCourse, preferredSel = null) => {
    const topics = loadedCourse?.topics || [];
    let targetSel = preferredSel;
    let foundUnit = null;

    if (targetSel?.type === "subtopic") {
      for (const t of topics) {
        const sub = (t.subtopics || []).find((s) => s.id === targetSel.id);
        if (sub) {
          foundUnit = sub;
          targetSel = { type: "subtopic", id: sub.id, topicId: t.id };
          break;
        }
      }
    } else if (targetSel?.type === "topic") {
      const top = topics.find((t) => t.id === targetSel.id);
      if (top) {
        foundUnit = top;
      }
    }

    if (!foundUnit && topics.length > 0) {
      foundUnit = topics[0];
      targetSel = { type: "topic", id: topics[0].id };
    }

    setSelection(targetSel);
    setUnitDraft(
      foundUnit
        ? {
            title: foundUnit.title || "",
            description: foundUnit.description || "",
            is_published: foundUnit.is_published !== undefined ? Boolean(foundUnit.is_published) : true,
            content_blocks: Array.isArray(foundUnit.content_blocks)
              ? JSON.parse(JSON.stringify(foundUnit.content_blocks))
              : [],
            attached_questions: Array.isArray(foundUnit.attached_questions)
              ? JSON.parse(JSON.stringify(foundUnit.attached_questions))
              : [],
            quiz_id: foundUnit.quiz_id ?? null,
            course_quiz: foundUnit.course_quiz || null,
          }
        : null
    );
    setDirty(false);
  }, []);

  const loadCourse = useCallback(
    async (preferredSel = null) => {
      setLoading(true);
      try {
        const res = await coursesAdminApi.getCourse(courseId);
        setCourse(res);
        setCourseForm({
          title: res.title || "",
          subtitle: res.subtitle || "",
          description: res.description || "",
          thumbnail_url: res.thumbnail_url || "",
          category: res.category || "General",
          difficulty: res.difficulty || "Beginner",
          learning_objectives:
            Array.isArray(res.learning_objectives) && res.learning_objectives.length
              ? res.learning_objectives
              : [""],
          prerequisites:
            Array.isArray(res.prerequisites) && res.prerequisites.length
              ? res.prerequisites
              : [""],
          tags: Array.isArray(res.tags) ? res.tags : [],
          estimated_hours: res.estimated_hours || 2,
          is_published: Boolean(res.is_published),
        });
        let resolvedSel = preferredSel;
        const unitParam = searchParams.get("unit");
        if (!resolvedSel && unitParam && unitParam.includes(":")) {
          const [uType, uIdStr] = unitParam.split(":");
          const uId = Number(uIdStr);
          if ((uType === "topic" || uType === "subtopic") && Number.isFinite(uId)) {
            resolvedSel = { type: uType, id: uId };
          }
        }
        syncSelectionDraft(res, resolvedSel);
      } catch (err) {
        addToast(err.message || "Failed to load course.", "error");
      } finally {
        setLoading(false);
      }
    },
    [courseId, addToast, syncSelectionDraft, searchParams]
  );

  useEffect(() => {
    loadCourse();
  }, [loadCourse]);

  const handleSelectUnit = (sel) => {
    if (!course) return;
    if (dirty && !window.confirm("Discard unsaved changes on the current section?")) {
      return;
    }
    setSearchParams(
      sel ? { unit: `${sel.type}:${sel.id}` } : {},
      { replace: true }
    );
    syncSelectionDraft(course, sel);
  };

  const handleSaveUnit = useCallback(async () => {
    if (!selection || !unitDraft) return false;
    if (!unitDraft.title.trim()) {
      addToast("Section title cannot be empty.", "warning");
      return false;
    }
    setSaving(true);
    try {
      const payload = {
        title: unitDraft.title.trim(),
        description: unitDraft.description || "",
        ...(selection.type === "topic" ? { is_published: Boolean(unitDraft.is_published) } : {}),
        content_blocks: unitDraft.content_blocks || [],
      };
      if (selection.type === "topic") {
        await coursesAdminApi.updateTopic(selection.id, payload);
      } else {
        await coursesAdminApi.updateSubtopic(selection.id, payload);
      }
      const fresh = await coursesAdminApi.getCourse(courseId);
      setCourse(fresh);
      syncSelectionDraft(fresh, selection);
      addToast("Lesson content saved successfully.", "success");
      return true;
    } catch (err) {
      addToast(err.message || "Failed to save lesson content.", "error");
      return false;
    } finally {
      setSaving(false);
    }
  }, [selection, unitDraft, courseId, addToast, syncSelectionDraft]);

  const handleAddTopic = async (e) => {
    e.preventDefault();
    const cleanTitle = newTopicTitle.trim();
    if (!cleanTitle || addingTopicRef.current) return;
    if (
      (course?.topics || []).some(
        (t) => (t.title || "").trim().toLowerCase() === cleanTitle.toLowerCase()
      )
    ) {
      addToast(`A topic named "${cleanTitle}" already exists in this course.`, "warning");
      return;
    }
    addingTopicRef.current = true;
    setAddingTopic(true);
    try {
      const created = await coursesAdminApi.createTopic(courseId, {
        title: cleanTitle,
        content_blocks: [{ id: `h_${Date.now()}`, type: "heading", data: { level: "h2", text: cleanTitle } }],
        attached_questions: [],
      });
      setNewTopicTitle("");
      setNewTopicOpen(false);
      const fresh = await coursesAdminApi.getCourse(courseId);
      setCourse(fresh);
      syncSelectionDraft(fresh, { type: "topic", id: created.id });
      addToast("Topic added.", "success");
    } catch (err) {
      addToast(err.message || "Failed to add topic.", "error");
    } finally {
      addingTopicRef.current = false;
      setAddingTopic(false);
    }
  };

  const handleAddSubtopic = async (e) => {
    e.preventDefault();
    const cleanTitle = newSubTitle.trim();
    if (!newSubModal || !cleanTitle || addingSubtopicRef.current) return;
    const parentTopic = (course?.topics || []).find((t) => t.id === newSubModal);
    if (
      (parentTopic?.subtopics || []).some(
        (s) => (s.title || "").trim().toLowerCase() === cleanTitle.toLowerCase()
      )
    ) {
      addToast(`A subtopic named "${cleanTitle}" already exists under this topic.`, "warning");
      return;
    }
    addingSubtopicRef.current = true;
    setAddingSubtopic(true);
    try {
      const tid = newSubModal;
      const created = await coursesAdminApi.createSubtopic(tid, {
        title: cleanTitle,
        content_blocks: [{ id: `h_${Date.now()}`, type: "heading", data: { level: "h2", text: cleanTitle } }],
        attached_questions: [],
      });
      setNewSubTitle("");
      setNewSubModal(null);
      const fresh = await coursesAdminApi.getCourse(courseId);
      setCourse(fresh);
      syncSelectionDraft(fresh, { type: "subtopic", id: created.id, topicId: tid });
      addToast("Subtopic added.", "success");
    } catch (err) {
      addToast(err.message || "Failed to add subtopic.", "error");
    } finally {
      addingSubtopicRef.current = false;
      setAddingSubtopic(false);
    }
  };

  const handleDeleteTopic = async (topicId) => {
    try {
      await coursesAdminApi.deleteTopic(topicId);
      await loadCourse(null);
      addToast("Topic deleted.", "success");
    } catch (err) {
      addToast(err.message || "Failed to delete topic.", "error");
    }
  };

  const handleDeleteSubtopic = async (subId) => {
    try {
      await coursesAdminApi.deleteSubtopic(subId);
      await loadCourse(null);
      addToast("Subtopic deleted.", "success");
    } catch (err) {
      addToast(err.message || "Failed to delete subtopic.", "error");
    }
  };

  const persistReorder = async (nextTopics) => {
    const topicIds = nextTopics.map((t) => t.id);
    const subtopicOrders = {};
    nextTopics.forEach((t) => {
      subtopicOrders[t.id] = (t.subtopics || []).map((s) => s.id);
    });
    setCourse((prev) => (prev ? { ...prev, topics: nextTopics } : prev));
    try {
      const updated = await coursesAdminApi.reorderCourse(courseId, {
        topic_ids: topicIds,
        subtopic_orders: subtopicOrders,
      });
      setCourse(updated);
      addToast("Order updated.", "success");
    } catch (err) {
      addToast(err.message || "Failed to save new order.", "error");
    }
  };

  const moveTopicOrder = (idx, delta) => {
    const list = [...(course?.topics || [])];
    const target = idx + delta;
    if (target < 0 || target >= list.length) return;
    const [moved] = list.splice(idx, 1);
    list.splice(target, 0, moved);
    persistReorder(list);
  };

  const handleTopicDrop = (targetTopicId) => {
    if (!dragTopicId || dragTopicId === targetTopicId) {
      setDragTopicId(null);
      return;
    }
    const list = [...(course?.topics || [])];
    const fromIdx = list.findIndex((t) => t.id === dragTopicId);
    const toIdx = list.findIndex((t) => t.id === targetTopicId);
    setDragTopicId(null);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    persistReorder(list);
  };

  const moveSubtopicOrder = (topicId, idx, delta) => {
    const nextTopics = (course?.topics || []).map((t) => {
      if (t.id !== topicId) return t;
      const subs = [...(t.subtopics || [])];
      const target = idx + delta;
      if (target < 0 || target >= subs.length) return t;
      const [moved] = subs.splice(idx, 1);
      subs.splice(target, 0, moved);
      return { ...t, subtopics: subs };
    });
    persistReorder(nextTopics);
  };

  const handleSubtopicDrop = (topicId, targetSubId) => {
    if (!dragSub || dragSub.topicId !== topicId || dragSub.subId === targetSubId) {
      setDragSub(null);
      return;
    }
    const nextTopics = (course?.topics || []).map((t) => {
      if (t.id !== topicId) return t;
      const subs = [...(t.subtopics || [])];
      const fromIdx = subs.findIndex((s) => s.id === dragSub.subId);
      const toIdx = subs.findIndex((s) => s.id === targetSubId);
      if (fromIdx < 0 || toIdx < 0) return t;
      const [moved] = subs.splice(fromIdx, 1);
      subs.splice(toIdx, 0, moved);
      return { ...t, subtopics: subs };
    });
    setDragSub(null);
    persistReorder(nextTopics);
  };

  const handleToggleTopicPublish = async (topic) => {
    try {
      const nextPub = !topic.is_published;
      await coursesAdminApi.updateTopic(topic.id, { is_published: nextPub });
      setCourse((prev) =>
        prev
          ? {
              ...prev,
              topics: (prev.topics || []).map((t) =>
                t.id === topic.id ? { ...t, is_published: nextPub } : t
              ),
            }
          : prev
      );
      if (selection?.type === "topic" && selection?.id === topic.id) {
        setUnitDraft((d) => (d ? { ...d, is_published: nextPub } : d));
      }
      addToast(nextPub ? "Topic published." : "Topic set to draft.", "info");
    } catch (err) {
      addToast(err.message || "Failed to update topic status.", "error");
    }
  };

  const handleSaveCourseSettings = async (e) => {
    e.preventDefault();
    try {
      const updated = await coursesAdminApi.updateCourse(courseId, {
        ...courseForm,
        learning_objectives: (courseForm.learning_objectives || []).map((s) => s.trim()).filter(Boolean),
        prerequisites: (courseForm.prerequisites || []).map((s) => s.trim()).filter(Boolean),
        tags: (courseForm.tags || []).map((s) => s.trim()).filter(Boolean),
        estimated_hours: Number(courseForm.estimated_hours || 2),
      });
      setCourse(updated);
      setCourseSettingsOpen(false);
      addToast("Course details updated.", "success");
    } catch (err) {
      addToast(err.message || "Failed to update course details.", "error");
    }
  };

  if (loading) {
    return (
      <PortalLayout title="Course Content Builder">
        <Card className="p-12">
          <Spinner label="Loading course builder..." />
        </Card>
      </PortalLayout>
    );
  }

  if (!course) {
    return (
      <PortalLayout title="Course Not Found">
        <Card className="p-8 text-center text-sm text-rose-700">Course not found.</Card>
      </PortalLayout>
    );
  }

  return (
    <PortalLayout
      title={course.title}
      subtitle={`${course.category} • ${course.difficulty} • ${course.topics_count} topics • ${course.subtopics_count} subtopics`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/admin/courses">
            <Button variant="secondary" size="sm">
              <ArrowLeft className="h-3.5 w-3.5" /> All Courses
            </Button>
          </Link>
          <Button variant="secondary" size="sm" onClick={() => setCourseSettingsOpen(true)}>
            <Settings className="h-3.5 w-3.5 text-sky-600" /> Course Settings
          </Button>
          {unitDraft && (
            <Button variant="primary" size="sm" loading={saving} onClick={handleSaveUnit}>
              <Save className="h-3.5 w-3.5" />
              {dirty ? "Save Changes *" : "Save Content"}
            </Button>
          )}
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[310px_minmax(0,1fr)] lg:items-start">
        {/* Curriculum Sidebar */}
        <Card className="overflow-hidden lg:sticky lg:top-20">
          <div className="flex items-center justify-between border-b border-sky-100 bg-gradient-to-r from-sky-50/90 to-white px-4 py-3">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-sky-600" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Course Outline
              </span>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setNewTopicOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Topic
            </Button>
          </div>

          <div className="max-h-[68vh] space-y-2 overflow-y-auto p-3">
            {(course.topics || []).length === 0 ? (
              <div className="rounded-xl border border-dashed border-sky-200 bg-sky-50/30 p-5 text-center text-xs text-slate-500">
                No topics yet. Click <strong>+ Topic</strong> to begin building your course structure.
              </div>
            ) : (
              course.topics.map((topic, tIdx) => {
                const isTopicSelected =
                  selection?.type === "topic" && selection?.id === topic.id;
                return (
                  <div
                    key={topic.id}
                    draggable
                    onDragStart={() => setDragTopicId(topic.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleTopicDrop(topic.id)}
                    onDragEnd={() => setDragTopicId(null)}
                    className={`rounded-xl border p-2 transition-all ${
                      dragTopicId === topic.id
                        ? "border-sky-400 bg-sky-50 opacity-70"
                        : "border-sky-100 bg-sky-50/30"
                    }`}
                  >
                    <div
                      className={`flex flex-wrap items-center justify-between gap-1.5 rounded-lg px-2 py-2 transition-colors sm:flex-nowrap sm:gap-1 ${
                        isTopicSelected
                          ? "bg-sky-600 text-white shadow-xs"
                          : "hover:bg-white text-slate-800"
                      }`}
                    >
                      <span
                        title="Drag to reorder topic"
                        className="cursor-grab opacity-60 active:cursor-grabbing"
                      >
                        <GripVertical className="h-3.5 w-3.5 shrink-0" />
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSelectUnit({ type: "topic", id: topic.id })}
                        className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-xs font-bold"
                      >
                        <BookOpen className="h-3.5 w-3.5 shrink-0 opacity-80" />
                        <span className="truncate">
                          {tIdx + 1}. {topic.title}
                        </span>
                        {topic.quiz_id && (
                          <span
                            className={`shrink-0 rounded px-1 py-0.2 text-[9px] font-bold uppercase ${
                              isTopicSelected
                                ? "bg-emerald-300/30 text-white"
                                : "bg-sky-100 text-sky-800"
                            }`}
                          >
                            Quiz
                          </span>
                        )}
                        {!topic.is_published && (
                          <span
                            className={`shrink-0 rounded px-1 py-0.2 text-[9px] font-bold uppercase ${
                              isTopicSelected
                                ? "bg-white/20 text-white"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            Draft
                          </span>
                        )}
                      </button>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          disabled={tIdx === 0}
                          onClick={() => moveTopicOrder(tIdx, -1)}
                          title="Move topic up"
                          className={`rounded p-0.5 disabled:opacity-30 ${
                            isTopicSelected ? "hover:bg-white/20" : "hover:bg-sky-100"
                          }`}
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={tIdx === course.topics.length - 1}
                          onClick={() => moveTopicOrder(tIdx, 1)}
                          title="Move topic down"
                          className={`rounded p-0.5 disabled:opacity-30 ${
                            isTopicSelected ? "hover:bg-white/20" : "hover:bg-sky-100"
                          }`}
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleTopicPublish(topic)}
                          title={topic.is_published ? "Published (click to Draft)" : "Draft (click to Publish)"}
                          className={`rounded p-1 ${
                            isTopicSelected
                              ? "text-white hover:bg-white/20"
                              : topic.is_published
                              ? "text-emerald-600 hover:bg-emerald-50"
                              : "text-slate-400 hover:bg-slate-100"
                          }`}
                        >
                          {topic.is_published ? (
                            <Eye className="h-3.5 w-3.5" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setNewSubModal(topic.id)}
                          title="Add subtopic"
                          className={`rounded p-1 ${
                            isTopicSelected
                              ? "text-white hover:bg-white/20"
                              : "text-sky-600 hover:bg-sky-100"
                          }`}
                        >
                          <FolderPlus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTopic(topic.id)}
                          title="Delete topic"
                          className={`rounded p-1 ${
                            isTopicSelected
                              ? "text-white/80 hover:bg-white/20"
                              : "text-slate-400 hover:text-rose-600"
                          }`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Subtopics (Drag & Reorder Lessons) */}
                    {(topic.subtopics || []).length > 0 && (
                      <div className="mt-1.5 space-y-1 pl-3">
                        {topic.subtopics.map((sub, sIdx) => {
                          const isSubSelected =
                            selection?.type === "subtopic" && selection?.id === sub.id;
                          return (
                            <div
                              key={sub.id}
                              draggable
                              onDragStart={(e) => {
                                e.stopPropagation();
                                setDragSub({ topicId: topic.id, subId: sub.id });
                              }}
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                              }}
                              onDrop={(e) => {
                                e.stopPropagation();
                                handleSubtopicDrop(topic.id, sub.id);
                              }}
                              onDragEnd={() => setDragSub(null)}
                              className={`flex items-center justify-between gap-1 rounded-lg px-2 py-1.5 text-xs transition-colors ${
                                isSubSelected
                                  ? "border border-sky-300 bg-white font-bold text-sky-800 shadow-2xs"
                                  : "text-slate-600 hover:bg-white/80"
                              }`}
                            >
                              <span
                                title="Drag to reorder lesson"
                                className="cursor-grab opacity-50 active:cursor-grabbing"
                              >
                                <GripVertical className="h-3 w-3 shrink-0" />
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleSelectUnit({
                                    type: "subtopic",
                                    id: sub.id,
                                    topicId: topic.id,
                                  })
                                }
                                className="flex min-w-0 flex-1 items-center gap-1 text-left"
                              >
                                <ChevronRight className="h-3 w-3 shrink-0 text-sky-500" />
                                <span className="truncate">
                                  {tIdx + 1}.{sIdx + 1} {sub.title}
                                </span>
                                {sub.quiz_id && (
                                  <span className="shrink-0 rounded bg-sky-100 px-1 py-0.2 text-[9px] font-bold uppercase text-sky-800">
                                    Quiz
                                  </span>
                                )}
                              </button>
                              <div className="flex shrink-0 items-center gap-0.5">
                                <button
                                  type="button"
                                  disabled={sIdx === 0}
                                  onClick={() => moveSubtopicOrder(topic.id, sIdx, -1)}
                                  title="Move lesson up"
                                  className="rounded p-0.5 text-slate-400 hover:text-sky-700 disabled:opacity-30"
                                >
                                  <ArrowUp className="h-2.5 w-2.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={sIdx === topic.subtopics.length - 1}
                                  onClick={() => moveSubtopicOrder(topic.id, sIdx, 1)}
                                  title="Move lesson down"
                                  className="rounded p-0.5 text-slate-400 hover:text-sky-700 disabled:opacity-30"
                                >
                                  <ArrowDown className="h-2.5 w-2.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSubtopic(sub.id)}
                                  title="Delete subtopic"
                                  className="rounded p-1 text-slate-400 hover:text-rose-600"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </Card>

        {/* Active Topic / Subtopic Block & Question Builder */}
        <div className="min-w-0 space-y-5">
          {!unitDraft ? (
            <Card className="flex flex-col items-center justify-center gap-3 p-12 text-center">
              <Layers className="h-10 w-10 text-sky-500" />
              <h2 className="text-base font-bold text-slate-900">
                Add a Topic to Start Authoring Content
              </h2>
              <p className="max-w-md text-xs text-slate-500">
                Both Topics and Subtopics support full block-based rich lessons and attached Question Bank / manual questions.
              </p>
              <Button variant="primary" size="sm" onClick={() => setNewTopicOpen(true)}>
                <Plus className="h-4 w-4" /> Add First Topic
              </Button>
            </Card>
          ) : (
            <>
              <Card className="space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant={selection?.type === "topic" ? "info" : "sky"}>
                      {selection?.type === "topic" ? "Editing Topic Lesson" : "Editing Subtopic Lesson"}
                    </Badge>
                    {selection?.type === "topic" && (
                      <button
                        type="button"
                        onClick={() => {
                          setUnitDraft((d) => ({ ...d, is_published: !d.is_published }));
                          setDirty(true);
                        }}
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                          unitDraft.is_published
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-amber-200 bg-amber-50 text-amber-800"
                        }`}
                      >
                        {unitDraft.is_published ? "Published Topic" : "Draft Topic"}
                      </button>
                    )}
                  </div>
                  {dirty && <Badge variant="warning">Unsaved Changes</Badge>}
                </div>

                <input
                  type="text"
                  value={unitDraft.title}
                  onChange={(e) => {
                    setUnitDraft((d) => ({ ...d, title: e.target.value }));
                    setDirty(true);
                  }}
                  placeholder="Topic / Subtopic Title"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={unitDraft.description}
                  onChange={(e) => {
                    setUnitDraft((d) => ({ ...d, description: e.target.value }));
                    setDirty(true);
                  }}
                  placeholder="Optional concise summary shown at top of lesson..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-700 focus:border-sky-500 focus:outline-none"
                />
              </Card>

              <BlockEditor
                blocks={unitDraft.content_blocks}
                onChange={(nextBlocks) => {
                  setUnitDraft((d) => ({ ...d, content_blocks: nextBlocks }));
                  setDirty(true);
                }}
              />

              <CourseUnitQuizEditor
                courseId={courseId}
                unitType={selection.type}
                unitId={selection.id}
                unitTitle={unitDraft.title}
                courseQuiz={unitDraft.course_quiz}
                onSaveBeforeNavigate={async () => {
                  if (!dirty) return true;
                  return await handleSaveUnit();
                }}
                onQuizChanged={async () => {
                  const fresh = await coursesAdminApi.getCourse(courseId);
                  setCourse(fresh);
                  syncSelectionDraft(fresh, selection);
                }}
              />

              <div className="flex justify-end">
                <Button variant="primary" loading={saving} onClick={handleSaveUnit}>
                  <Save className="h-4 w-4" />
                  Save {selection?.type === "topic" ? "Topic" : "Subtopic"} Content
                </Button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Add Topic Modal */}
      <Modal
        open={newTopicOpen}
        onClose={() => !addingTopic && setNewTopicOpen(false)}
        title="Add Course Topic"
      >
        <form onSubmit={handleAddTopic} className="space-y-4">
          <input
            type="text"
            required
            minLength={2}
            disabled={addingTopic}
            value={newTopicTitle}
            onChange={(e) => setNewTopicTitle(e.target.value)}
            placeholder="e.g. Module 1: Arrays & Strings"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={addingTopic}
              onClick={() => setNewTopicOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={addingTopic}>
              Add Topic
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add Subtopic Modal */}
      <Modal
        open={Boolean(newSubModal)}
        onClose={() => !addingSubtopic && setNewSubModal(null)}
        title="Add Subtopic"
      >
        <form onSubmit={handleAddSubtopic} className="space-y-4">
          <input
            type="text"
            required
            minLength={2}
            disabled={addingSubtopic}
            value={newSubTitle}
            onChange={(e) => setNewSubTitle(e.target.value)}
            placeholder="e.g. Sliding Window Pattern"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={addingSubtopic}
              onClick={() => setNewSubModal(null)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={addingSubtopic}>
              Add Subtopic
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Course Settings Modal */}
      <Modal
        open={courseSettingsOpen}
        onClose={() => setCourseSettingsOpen(false)}
        title="Course Settings"
        subtitle="Update title, thumbnail, learning objectives, prerequisites, tags, and publish status."
        maxWidth="max-w-2xl"
      >
        <CourseMetadataForm
          form={courseForm}
          onChange={setCourseForm}
          onSubmit={handleSaveCourseSettings}
          onCancel={() => setCourseSettingsOpen(false)}
          submitLabel="Save Course Details"
        />
      </Modal>
    </PortalLayout>
  );
}
