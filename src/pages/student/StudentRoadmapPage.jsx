import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Circle,
  Clock,
  Code2,
  Database,
  ExternalLink,
  GitBranch,
  Layers,
  LayoutList,
  ListOrdered,
  Map as MapIcon,
  Play,
  Search,
  Star,
  Timer,
} from "lucide-react";
import PortalLayout from "../../components/layout/PortalLayout";
import RoadmapDiagramCanvas from "../../components/roadmap/RoadmapDiagramCanvas";
import {
  computeDifficultyBreakdown,
  DIFFICULTY_LEVELS,
  DifficultyGroupSection,
  DifficultyPill,
  normalizeDifficulty,
  RoadmapDifficultyTelemetry,
  TopicDifficultyBar,
} from "../../components/roadmap/RoadmapDifficultyStats";
import { Badge, Button, Card, Spinner } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";
import { roadmapApi, studentApi } from "../../services/api";

function StatusBadgeIcon({ status }) {
  if (status === "solved") {
    return (
      <span
        title="Solved"
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200"
      >
        <CheckCircle2 className="h-3.5 w-3.5" />
      </span>
    );
  }
  if (status === "revisit") {
    return (
      <span
        title="Marked to Revisit"
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-purple-50 text-purple-600 ring-1 ring-purple-200"
      >
        <Bookmark className="h-3.5 w-3.5 fill-purple-500" />
      </span>
    );
  }
  if (status === "attempted") {
    return (
      <span
        title="Attempted"
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600 ring-1 ring-amber-200"
      >
        <Clock className="h-3.5 w-3.5" />
      </span>
    );
  }
  return (
    <span
      title="Unanswered"
      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-50 text-slate-300 ring-1 ring-slate-200"
    >
      <Circle className="h-3.5 w-3.5" />
    </span>
  );
}

function StudentQuestionRow({
  question,
  sequenceNumber,
  solveBaseRoute,
  queueIds,
  togglingStarId,
  onToggleRevisit,
}) {
  const isSolved = question.status === "solved";
  const isRevisit = question.status === "revisit";

  return (
    <div
      className={`group flex flex-col gap-2.5 px-3.5 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between ${
        isSolved ? "bg-emerald-50/20 hover:bg-emerald-50/40" : "hover:bg-sky-50/50"
      }`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center">
        {/* Sequence # */}
        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 font-mono text-[10px] font-extrabold text-slate-700 sm:mt-0">
          {sequenceNumber}
        </span>

        {/* Completion Status */}
        <StatusBadgeIcon status={question.status} />

        {/* Revisit / Star Quick Toggle */}
        <button
          type="button"
          disabled={togglingStarId === question.id}
          onClick={() => onToggleRevisit(question)}
          title={isRevisit ? "Remove Revisit bookmark" : "Star / Mark for Revisit"}
          aria-label={isRevisit ? `Unmark ${question.title} for revisit` : `Mark ${question.title} for revisit`}
          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition-all sm:mt-0 ${
            isRevisit
              ? "border-purple-200 bg-purple-50 text-purple-600 shadow-2xs"
              : "border-transparent text-slate-300 hover:border-amber-200 hover:bg-amber-50 hover:text-amber-500"
          }`}
        >
          <Star className={`h-3.5 w-3.5 ${isRevisit ? "fill-purple-500" : ""}`} />
        </button>

        {/* Title & Metadata */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              to={`${solveBaseRoute}/${question.id}`}
              state={{ queueIds }}
              className="inline-flex max-w-full items-center gap-1 text-xs font-bold text-slate-900 hover:text-sky-700 sm:text-sm"
            >
              <span className="break-words">{question.title}</span>
              <ExternalLink className="h-3 w-3 shrink-0 text-slate-400 opacity-70 transition-opacity group-hover:text-sky-600 group-hover:opacity-100" />
            </Link>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <DifficultyPill difficulty={question.difficulty} compact />
            <span className="inline-flex items-center gap-0.5 rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
              <Timer className="h-3 w-3 text-slate-400" />
              {question.recommended_minutes}m
            </span>
            {question.database_name && <Badge variant="violet">{question.database_name}</Badge>}
            {question.status === "attempted" && question.total_count > 0 && (
              <span className="rounded-md bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-700">
                {question.best_passed_count}/{question.total_count} cases
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Solve CTA */}
      <Link
        to={`${solveBaseRoute}/${question.id}`}
        state={{ queueIds }}
        className="shrink-0"
      >
        <Button
          variant={isSolved ? "secondary" : "primary"}
          size="sm"
          className="w-full sm:w-auto"
        >
          {isSolved ? "Review" : question.status === "attempted" ? "Resume" : "Solve"}
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </Link>
    </div>
  );
}

export default function StudentRoadmapPage() {
  const { addToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTrack = searchParams.get("track") === "sql" ? "sql" : "coding";

  const [track, setTrack] = useState(initialTrack);
  const [viewMode, setViewMode] = useState("diagram"); // "diagram" | "list"
  const [loading, setLoading] = useState(true);
  const [roadmap, setRoadmap] = useState(null);
  const [selectedNodeId, setSelectedNodeId] = useState(null);

  // Explorer filtering & grouping state
  const [questionGrouping, setQuestionGrouping] = useState("grouped"); // "grouped" | "ordered"
  const [diffFilter, setDiffFilter] = useState("All"); // "All" | "Easy" | "Medium" | "Hard"
  const [statusFilter, setStatusFilter] = useState("all"); // "all" | "todo" | "solved" | "revisit"
  const [searchQuery, setSearchQuery] = useState("");
  const [openGroups, setOpenGroups] = useState({ Easy: true, Medium: true, Hard: true });
  const [togglingStarId, setTogglingStarId] = useState(null);

  const loadRoadmap = useCallback(
    async (targetTrack) => {
      setLoading(true);
      try {
        const res = await roadmapApi.studentGet(targetTrack);
        setRoadmap(res);
        setSelectedNodeId((prev) =>
          prev && res?.nodes?.some((n) => n.id === prev) ? prev : res?.nodes?.[0]?.id || null
        );
      } catch (err) {
        addToast(err.message || "Failed to load learning roadmap.", "error");
      } finally {
        setLoading(false);
      }
    },
    [addToast]
  );

  useEffect(() => {
    loadRoadmap(track);
  }, [loadRoadmap, track]);

  const handleTrackSwitch = (nextTrack) => {
    setTrack(nextTrack);
    setDiffFilter("All");
    setStatusFilter("all");
    setSearchQuery("");
    setSelectedNodeId(null);
    setSearchParams({ track: nextTrack }, { replace: true });
  };

  const nodes = useMemo(() => roadmap?.nodes || [], [roadmap]);
  const edges = useMemo(() => roadmap?.edges || [], [roadmap]);

  const trackBreakdown = useMemo(() => {
    const allQuestions = nodes.flatMap((n) => n.questions || []);
    return computeDifficultyBreakdown(allQuestions, { deduplicateById: true });
  }, [nodes]);

  const nextUnsolvedTarget = useMemo(() => {
    for (const node of nodes) {
      const q = (node.questions || []).find((item) => item.status !== "solved");
      if (q) {
        return {
          question: q,
          queueIds: node.question_ids || [],
          topicTitle: node.title,
        };
      }
    }
    return null;
  }, [nodes]);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) || null,
    [nodes, selectedNodeId]
  );

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const parentTopics = useMemo(
    () =>
      edges
        .filter((e) => e.target === selectedNodeId)
        .map((e) => nodeMap.get(e.source))
        .filter(Boolean),
    [edges, selectedNodeId, nodeMap]
  );

  const childTopics = useMemo(
    () =>
      edges
        .filter((e) => e.source === selectedNodeId)
        .map((e) => nodeMap.get(e.target))
        .filter(Boolean),
    [edges, selectedNodeId, nodeMap]
  );

  const selectedTopicBreakdown = useMemo(
    () => computeDifficultyBreakdown(selectedNode?.questions || []),
    [selectedNode]
  );

  // Filtered question list preserving original 1-based sequence numbers
  const filteredTopicQuestions = useMemo(() => {
    const raw = selectedNode?.questions || [];
    const term = searchQuery.trim().toLowerCase();
    return raw
      .map((q, idx) => ({ ...q, _seq: idx + 1, _normDiff: normalizeDifficulty(q.difficulty) }))
      .filter((q) => {
        if (diffFilter !== "All" && q._normDiff !== diffFilter) return false;
        if (statusFilter === "solved" && q.status !== "solved") return false;
        if (statusFilter === "revisit" && q.status !== "revisit") return false;
        if (statusFilter === "todo" && q.status === "solved") return false;
        if (term && !`${q.title} ${q.topic || ""} ${q.database_name || ""}`.toLowerCase().includes(term)) {
          return false;
        }
        return true;
      });
  }, [selectedNode, diffFilter, statusFilter, searchQuery]);

  const groupedTopicQuestions = useMemo(() => {
    const buckets = { Easy: [], Medium: [], Hard: [] };
    filteredTopicQuestions.forEach((q) => {
      buckets[q._normDiff].push(q);
    });
    return buckets;
  }, [filteredTopicQuestions]);

  const handleToggleRevisit = async (question) => {
    const nextStatus = question.status === "revisit" ? "unanswered" : "revisit";
    setTogglingStarId(question.id);
    try {
      await studentApi.updatePracticeStatus(question.id, nextStatus);
      setRoadmap((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          nodes: (prev.nodes || []).map((n) => ({
            ...n,
            questions: (n.questions || []).map((item) =>
              item.id === question.id ? { ...item, status: nextStatus } : item
            ),
          })),
        };
      });
      addToast(
        nextStatus === "revisit"
          ? `Starred "${question.title}" for revisit.`
          : `Removed revisit star from "${question.title}".`,
        "info",
        1800
      );
    } catch (err) {
      addToast(err.message || "Could not update revisit status.", "error");
    } finally {
      setTogglingStarId(null);
    }
  };

  const totalQ = roadmap?.total_questions || 0;
  const solvedQ = roadmap?.total_solved || 0;
  const pct = totalQ > 0 ? Math.round((solvedQ / totalQ) * 100) : 0;
  const solveBaseRoute = track === "sql" ? "/student/sql-practice" : "/student/practice";

  return (
    <PortalLayout
      title={track === "sql" ? "SQL Mastery Roadmap" : "DSA & Coding Roadmap"}
      subtitle="Follow step-by-step topic branches curated by your instructor and track Easy, Medium, and Hard mastery."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-sky-200 bg-sky-50/70 p-1">
            <button
              type="button"
              onClick={() => handleTrackSwitch("coding")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                track === "coding"
                  ? "bg-white text-sky-800 shadow-xs ring-1 ring-sky-200"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Code2 className="h-3.5 w-3.5 text-sky-600" />
              Coding Roadmap
            </button>
            <button
              type="button"
              onClick={() => handleTrackSwitch("sql")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                track === "sql"
                  ? "bg-white text-indigo-800 shadow-xs ring-1 ring-indigo-200"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Database className="h-3.5 w-3.5 text-indigo-600" />
              SQL Roadmap
            </button>
          </div>
        </div>
      }
    >
      {loading ? (
        <Card className="p-12">
          <Spinner label="Loading roadmap..." />
        </Card>
      ) : !roadmap?.is_published || nodes.length === 0 ? (
        <Card className="p-10 text-center">
          <MapIcon className="mx-auto mb-3 h-10 w-10 text-sky-400" />
          <h2 className="text-base font-extrabold text-slate-900">
            {track === "sql" ? "SQL Roadmap" : "Coding Roadmap"} Not Published Yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
            Once your instructor publishes the {track === "sql" ? "SQL" : "Coding"} roadmap branches
            and problem sequence, you&apos;ll be able to follow every topic here.
          </p>
          <div className="mt-4">
            <Link to={solveBaseRoute}>
              <Button variant="primary" size="sm">
                <Play className="h-3.5 w-3.5" />
                Browse {track === "sql" ? "SQL" : "Coding"} Practice Arena
              </Button>
            </Link>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          {/* Progress Summary Hero Strip + Multi-Segment Difficulty Telemetry */}
          <Card className="overflow-hidden border-sky-200/80 bg-gradient-to-br from-white via-sky-50/65 to-indigo-50/45 p-4 sm:p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="info">
                    <GitBranch className="mr-1 inline h-3 w-3" />
                    {nodes.length} Topics
                  </Badge>
                  <Badge variant="success">
                    {solvedQ}/{totalQ} Solved ({pct}%)
                  </Badge>
                </div>

                <div>
                  <h2 className="text-base font-extrabold tracking-tight text-slate-900 sm:text-xl">
                    {roadmap.title}
                  </h2>
                  {roadmap.description && (
                    <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">{roadmap.description}</p>
                  )}
                </div>

                {/* Overall Track Bar */}
                <div className="h-2 w-full max-w-lg overflow-hidden rounded-full bg-sky-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-500 via-blue-600 to-emerald-500 transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                {/* Action & View Mode Bar */}
                <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                  {nextUnsolvedTarget && (
                    <Link
                      to={`${solveBaseRoute}/${nextUnsolvedTarget.question.id}`}
                      state={{ queueIds: nextUnsolvedTarget.queueIds }}
                    >
                      <Button variant="primary" size="sm">
                        <Play className="h-3.5 w-3.5" />
                        Resume: {nextUnsolvedTarget.topicTitle}
                      </Button>
                    </Link>
                  )}

                  <div className="inline-flex rounded-xl border border-sky-200 bg-white p-1 shadow-2xs">
                    <button
                      type="button"
                      onClick={() => setViewMode("diagram")}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                        viewMode === "diagram"
                          ? "bg-sky-600 text-white shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <GitBranch className="h-3.5 w-3.5" />
                      Diagram View
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("list")}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                        viewMode === "list"
                          ? "bg-sky-600 text-white shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <LayoutList className="h-3.5 w-3.5" />
                      List View
                    </button>
                  </div>
                </div>
              </div>

              {/* Difficulty Radial Ring & Easy / Medium / Hard Telemetry */}
              <RoadmapDifficultyTelemetry breakdown={trackBreakdown} showSolved />
            </div>
          </Card>

          {/* Main Workspace: Interactive Diagram/List + Grouped Difficulty Question Explorer */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.28fr)_minmax(360px,1fr)] xl:items-start">
            {viewMode === "diagram" ? (
              <RoadmapDiagramCanvas
                mode="student"
                fitTrigger={`${track}:${nodes.length}:${roadmap?.updated_at || "init"}`}
                nodes={nodes}
                edges={edges}
                selectedNodeId={selectedNodeId}
                onSelectNode={(id) => {
                  setSelectedNodeId(id);
                  setDiffFilter("All");
                }}
                heightClass="h-[460px] sm:h-[540px] xl:h-[670px]"
              />
            ) : (
              <div className="space-y-3">
                {nodes.map((node, idx) => {
                  const isActive = node.id === selectedNodeId;
                  const nPct =
                    node.total_count > 0
                      ? Math.round((node.solved_count / node.total_count) * 100)
                      : 0;
                  const nodeDiff = computeDifficultyBreakdown(node.questions || []);
                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => {
                        setSelectedNodeId(node.id);
                        setDiffFilter("All");
                      }}
                      className={`w-full rounded-2xl border p-4 text-left transition-all ${
                        isActive
                          ? "border-sky-500 bg-sky-50/70 shadow-sm ring-1 ring-sky-300"
                          : "border-sky-100 bg-white hover:border-sky-300"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-sky-600 font-mono text-xs font-extrabold text-white">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-extrabold text-slate-900">
                              {node.title}
                            </p>
                            {node.description && (
                              <p className="truncate text-xs text-slate-500">{node.description}</p>
                            )}
                          </div>
                        </div>
                        <Badge
                          variant={
                            node.total_count > 0 && node.solved_count === node.total_count
                              ? "success"
                              : "info"
                          }
                        >
                          {node.solved_count}/{node.total_count} solved
                        </Badge>
                      </div>

                      <div className="mt-3">
                        <TopicDifficultyBar breakdown={nodeDiff} showSolved />
                      </div>

                      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-sky-100">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all"
                          style={{ width: `${nPct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Topic Question Explorer (Grouped by Difficulty + Sequence View) */}
            <Card className="overflow-hidden xl:sticky xl:top-20">
              {!selectedNode ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Click any topic node on the roadmap to view Easy, Medium, and Hard problems.
                </div>
              ) : (
                <div>
                  {/* Topic Header + Difficulty Breakdown */}
                  <div className="border-b border-sky-100 bg-gradient-to-r from-sky-50/85 via-white to-blue-50/50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="info">
                        Milestone #{nodes.findIndex((n) => n.id === selectedNode.id) + 1}
                      </Badge>
                      <Badge
                        variant={
                          selectedNode.total_count > 0 &&
                          selectedNode.solved_count === selectedNode.total_count
                            ? "success"
                            : "neutral"
                        }
                      >
                        {selectedNode.solved_count} / {selectedNode.total_count} Solved
                      </Badge>
                    </div>

                    <h3 className="mt-2 text-base font-extrabold text-slate-900 sm:text-lg">
                      {selectedNode.title}
                    </h3>
                    {selectedNode.description && (
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {selectedNode.description}
                      </p>
                    )}

                    {/* Topic Difficulty Distribution & Quick Filter */}
                    <div className="mt-3">
                      <TopicDifficultyBar
                        breakdown={selectedTopicBreakdown}
                        showSolved
                        activeFilter={diffFilter}
                        onFilterChange={setDiffFilter}
                      />
                    </div>

                    {/* Prerequisite & Next Branch Quick Links */}
                    {(parentTopics.length > 0 || childTopics.length > 0) && (
                      <div className="mt-3 space-y-1.5 border-t border-sky-100 pt-2.5 text-[11px]">
                        {parentTopics.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="font-bold text-slate-400">From:</span>
                            {parentTopics.map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => setSelectedNodeId(p.id)}
                                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-semibold text-slate-700 hover:border-sky-300 hover:text-sky-800"
                              >
                                {p.title}
                              </button>
                            ))}
                          </div>
                        )}
                        {childTopics.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="font-bold text-slate-400">Unlocks Next:</span>
                            {childTopics.map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => setSelectedNodeId(c.id)}
                                className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 font-semibold text-sky-800 hover:bg-sky-100"
                              >
                                <span>{c.title}</span>
                                <ArrowRight className="h-2.5 w-2.5" />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Grouping + Search + Status Filter Controls */}
                  <div className="space-y-2 border-b border-slate-100 bg-slate-50/60 px-3.5 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {/* By Difficulty vs Sequence Order Toggle */}
                      <div className="inline-flex rounded-xl border border-sky-200 bg-white p-0.5">
                        <button
                          type="button"
                          onClick={() => setQuestionGrouping("grouped")}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                            questionGrouping === "grouped"
                              ? "bg-sky-600 text-white shadow-2xs"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          <Layers className="h-3 w-3" />
                          By Difficulty
                        </button>
                        <button
                          type="button"
                          onClick={() => setQuestionGrouping("ordered")}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                            questionGrouping === "ordered"
                              ? "bg-sky-600 text-white shadow-2xs"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          <ListOrdered className="h-3 w-3" />
                          Sequence Order
                        </button>
                      </div>

                      {/* Status Filter */}
                      <div className="flex flex-wrap items-center gap-1">
                        {[
                          { id: "all", label: "All" },
                          { id: "todo", label: "Todo" },
                          { id: "solved", label: "Solved" },
                          { id: "revisit", label: "Revisit" },
                        ].map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setStatusFilter(tab.id)}
                            className={`rounded-lg px-2 py-1 text-[10px] font-bold transition-colors ${
                              statusFilter === tab.id
                                ? "bg-slate-900 text-white"
                                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:text-slate-900"
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Search inside topic */}
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={`Search ${selectedNode.title} problems...`}
                        className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Problems Body */}
                  {(selectedNode.questions || []).length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      No questions added to this topic milestone yet.
                    </div>
                  ) : filteredTopicQuestions.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      No problems match your current difficulty or search filters.
                    </div>
                  ) : questionGrouping === "grouped" ? (
                    <div className="max-h-[480px] space-y-2.5 overflow-y-auto p-3">
                      {DIFFICULTY_LEVELS.map((diff) => {
                        const groupList = groupedTopicQuestions[diff];
                        if (!groupList.length) return null;
                        const groupSolved = groupList.filter((item) => item.status === "solved").length;
                        return (
                          <DifficultyGroupSection
                            key={diff}
                            difficulty={diff}
                            totalCount={groupList.length}
                            solvedCount={groupSolved}
                            expanded={openGroups[diff]}
                            onToggle={() =>
                              setOpenGroups((prev) => ({ ...prev, [diff]: !prev[diff] }))
                            }
                          >
                            {groupList.map((q) => (
                              <StudentQuestionRow
                                key={q.id}
                                question={q}
                                sequenceNumber={q._seq}
                                solveBaseRoute={solveBaseRoute}
                                queueIds={selectedNode.question_ids}
                                togglingStarId={togglingStarId}
                                onToggleRevisit={handleToggleRevisit}
                              />
                            ))}
                          </DifficultyGroupSection>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="max-h-[480px] divide-y divide-slate-100 overflow-y-auto">
                      {filteredTopicQuestions.map((q) => (
                        <StudentQuestionRow
                          key={q.id}
                          question={q}
                          sequenceNumber={q._seq}
                          solveBaseRoute={solveBaseRoute}
                          queueIds={selectedNode.question_ids}
                          togglingStarId={togglingStarId}
                          onToggleRevisit={handleToggleRevisit}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
    </PortalLayout>
  );
}
