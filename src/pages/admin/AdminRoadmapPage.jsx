import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
  Code2,
  Database,
  Eye,
  EyeOff,
  GitBranch,
  Layers,
  LayoutGrid,
  Link2,
  ListOrdered,
  MousePointerClick,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  Unlink,
  Wand2,
  X,
} from "lucide-react";
import PortalLayout from "../../components/layout/PortalLayout";
import RoadmapDiagramCanvas, {
  CARD_HEIGHT,
  CARD_WIDTH,
  computeAutoTreeLayout,
} from "../../components/roadmap/RoadmapDiagramCanvas";
import {
  computeDifficultyBreakdown,
  DIFFICULTY_LEVELS,
  DifficultyGroupSection,
  DifficultyPill,
  normalizeDifficulty,
  TopicDifficultyBar,
} from "../../components/roadmap/RoadmapDifficultyStats";
import RoadmapQuestionPickerModal from "../../components/roadmap/RoadmapQuestionPickerModal";
import { Badge, Button, Card, Spinner } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";
import { roadmapApi } from "../../services/api";

const DIFF_ORDER_RANK = { Easy: 0, Medium: 1, Hard: 2 };

function makeId(prefix = "node") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function AdminQuestionRow({ q, canMoveUp, canMoveDown, onMoveUp, onMoveDown, onRemove }) {
  return (
    <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-sky-50/40">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 font-mono text-[10px] font-extrabold text-slate-700">
          #{q._seq}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-slate-900">{q.title}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-1">
            <DifficultyPill difficulty={q.difficulty} compact />
            {q.database_name && <Badge variant="violet">{q.database_name}</Badge>}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          disabled={!canMoveUp}
          onClick={onMoveUp}
          aria-label={`Move ${q.title} up`}
          className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-sky-50 disabled:opacity-35"
        >
          <ArrowUp className="h-3 w-3" />
        </button>
        <button
          type="button"
          disabled={!canMoveDown}
          onClick={onMoveDown}
          aria-label={`Move ${q.title} down`}
          className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-sky-50 disabled:opacity-35"
        >
          <ArrowDown className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${q.title} from topic`}
          className="rounded border border-rose-200 p-1 text-rose-500 hover:bg-rose-50"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}

export default function AdminRoadmapPage() {
  const { addToast } = useToast();
  const [track, setTrack] = useState("coding"); // "coding" | "sql"
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [dirty, setDirty] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [isPublished, setIsPublished] = useState(true);
  const [nodes, setNodes] = useState([]);
  const [edges, setEdges] = useState([]);
  const [questionMetaById, setQuestionMetaById] = useState({});

  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState(null);
  const [linkingFromId, setLinkingFromId] = useState(null);
  const [placeMode, setPlaceMode] = useState(false);
  const [inspectorTab, setInspectorTab] = useState("node"); // "node" | "order"
  const [questionViewMode, setQuestionViewMode] = useState("grouped"); // "grouped" | "ordered"
  const [questionDiffFilter, setQuestionDiffFilter] = useState("All");
  const [questionSearch, setQuestionSearch] = useState("");
  const [openDiffGroups, setOpenDiffGroups] = useState({ Easy: true, Medium: true, Hard: true });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [layoutVersion, setLayoutVersion] = useState(0);

  const applyHydratedRoadmap = useCallback((rm) => {
    setTitle(rm?.title || "");
    setDescription(rm?.description || "");
    setIsPublished(rm?.is_published ?? true);

    const metaMap = {};
    const hydratedNodes = (rm?.nodes || []).map((n, idx) => {
      (n.questions || []).forEach((q) => {
        metaMap[q.id] = q;
      });
      return {
        id: n.id,
        title: n.title,
        description: n.description || "",
        x: Number(n.x || 0),
        y: Number(n.y || 0),
        order_index: n.order_index ?? idx,
        question_ids: [...(n.question_ids || [])],
      };
    });

    setQuestionMetaById((prev) => ({ ...prev, ...metaMap }));
    setNodes(hydratedNodes);
    setEdges(rm?.edges || []);
    setSelectedNodeId((prev) =>
      prev && hydratedNodes.some((n) => n.id === prev) ? prev : hydratedNodes[0]?.id || null
    );
    setSelectedEdgeId(null);
    setLinkingFromId(null);
    setPlaceMode(false);
    setDirty(false);
    setLayoutVersion((v) => v + 1);
  }, []);

  const loadRoadmap = useCallback(
    async (targetTrack) => {
      setLoading(true);
      try {
        const res = await roadmapApi.adminGet(targetTrack);
        applyHydratedRoadmap(res);
      } catch (err) {
        addToast(err.message || "Failed to load roadmap.", "error");
      } finally {
        setLoading(false);
      }
    },
    [addToast, applyHydratedRoadmap]
  );

  useEffect(() => {
    loadRoadmap(track);
  }, [loadRoadmap, track]);

  const handleTrackSwitch = (nextTrack) => {
    if (nextTrack === track) return;
    if (dirty && !window.confirm("You have unsaved roadmap changes. Discard and switch tracks?")) {
      return;
    }
    setSelectedNodeId(null);
    setTrack(nextTrack);
  };

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) || null,
    [nodes, selectedNodeId]
  );

  const selectedNodeIndex = useMemo(
    () => nodes.findIndex((n) => n.id === selectedNodeId),
    [nodes, selectedNodeId]
  );

  const addRootNode = (customX = null, customY = null) => {
    const idx = nodes.length;
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const nextX = customX ?? Math.round(180 + col * (CARD_WIDTH + 50));
    const nextY = customY ?? Math.round(50 + row * (CARD_HEIGHT + 75));
    const newId = makeId("topic");
    const newNode = {
      id: newId,
      title: `Topic ${idx + 1}`,
      description: "",
      x: nextX,
      y: nextY,
      order_index: idx,
      question_ids: [],
    };
    setNodes((prev) => [...prev, newNode]);
    setSelectedNodeId(newId);
    setSelectedEdgeId(null);
    setPlaceMode(false);
    setInspectorTab("node");
    setDirty(true);
  };

  const addChildBranch = (parentId) => {
    const parent = nodes.find((n) => n.id === parentId);
    if (!parent) return;
    const candY = Math.round(parent.y + CARD_HEIGHT + 86);
    const stepX = CARD_WIDTH + 40;
    const offsets = [0, -stepX, stepX, -2 * stepX, 2 * stepX, -3 * stepX, 3 * stepX];
    let candX = Math.round(parent.x);
    for (const off of offsets) {
      const testX = Math.round(parent.x + off);
      const collides = nodes.some(
        (n) => Math.abs(n.y - candY) < CARD_HEIGHT + 24 && Math.abs(n.x - testX) < CARD_WIDTH + 20
      );
      if (!collides) {
        candX = testX;
        break;
      }
    }

    const newId = makeId("branch");
    const newNode = {
      id: newId,
      title: `Sub-Topic ${nodes.length + 1}`,
      description: "",
      x: candX,
      y: candY,
      order_index: nodes.length,
      question_ids: [],
    };
    const newEdge = {
      id: makeId("edge"),
      source: parentId,
      target: newId,
    };

    setNodes((prev) => [...prev, newNode]);
    setEdges((prev) => [...prev, newEdge]);
    setSelectedNodeId(newId);
    setSelectedEdgeId(null);
    setInspectorTab("node");
    setDirty(true);
    addToast(`Branched new topic from "${parent.title}".`, "success", 2000);
  };

  const handleMoveNode = useCallback((nodeId, nextX, nextY) => {
    setNodes((prev) =>
      prev.map((n) => (n.id === nodeId ? { ...n, x: nextX, y: nextY } : n))
    );
    setDirty(true);
  }, []);

  const handleCompleteLinkTo = (targetNodeId) => {
    if (!linkingFromId || linkingFromId === targetNodeId) {
      setLinkingFromId(null);
      return;
    }
    const exists = edges.some(
      (e) => e.source === linkingFromId && e.target === targetNodeId
    );
    if (!exists) {
      setEdges((prev) => [
        ...prev,
        { id: makeId("edge"), source: linkingFromId, target: targetNodeId },
      ]);
      setDirty(true);
      addToast("Branch connection added.", "success", 1800);
    }
    setLinkingFromId(null);
  };

  const handleDeleteEdge = (edgeId) => {
    setEdges((prev) => prev.filter((e) => e.id !== edgeId));
    if (selectedEdgeId === edgeId) setSelectedEdgeId(null);
    setDirty(true);
  };

  const handleDeleteNode = (nodeId) => {
    const target = nodes.find((n) => n.id === nodeId);
    if (!target) return;
    if (!window.confirm(`Delete topic "${target.title}" and its connected branch lines?`)) {
      return;
    }
    const remaining = nodes
      .filter((n) => n.id !== nodeId)
      .map((n, idx) => ({ ...n, order_index: idx }));
    setNodes(remaining);
    setEdges((prev) => prev.filter((e) => e.source !== nodeId && e.target !== nodeId));
    if (selectedNodeId === nodeId) {
      setSelectedNodeId(remaining[0]?.id || null);
    }
    setDirty(true);
  };

  const handleAutoArrange = () => {
    if (nodes.length === 0) return;
    setNodes((prev) => computeAutoTreeLayout(prev, edges));
    setLayoutVersion((v) => v + 1);
    setDirty(true);
    addToast("Auto-arranged diagram tree layout.", "info", 1800);
  };

  const moveNodeOrder = (index, direction) => {
    const swapIdx = direction === "up" ? index - 1 : index + 1;
    if (swapIdx < 0 || swapIdx >= nodes.length) return;
    setNodes((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(swapIdx, 0, item);
      return next.map((n, i) => ({ ...n, order_index: i }));
    });
    setDirty(true);
  };

  const updateSelectedNodeField = (field, value) => {
    if (!selectedNodeId) return;
    setNodes((prev) =>
      prev.map((n) => (n.id === selectedNodeId ? { ...n, [field]: value } : n))
    );
    setDirty(true);
  };

  const moveQuestionById = (qid, direction, scopedDiff = null) => {
    if (!selectedNode) return;
    const qids = [...(selectedNode.question_ids || [])];
    const fromIdx = qids.indexOf(qid);
    if (fromIdx === -1) return;

    if (!scopedDiff) {
      const swapIdx = direction === "up" ? fromIdx - 1 : fromIdx + 1;
      if (swapIdx < 0 || swapIdx >= qids.length) return;
      [qids[fromIdx], qids[swapIdx]] = [qids[swapIdx], qids[fromIdx]];
      updateSelectedNodeField("question_ids", qids);
      return;
    }

    const step = direction === "up" ? -1 : 1;
    let cursor = fromIdx + step;
    while (cursor >= 0 && cursor < qids.length) {
      const candidateDiff = normalizeDifficulty(questionMetaById[qids[cursor]]?.difficulty);
      if (candidateDiff === scopedDiff) {
        [qids[fromIdx], qids[cursor]] = [qids[cursor], qids[fromIdx]];
        updateSelectedNodeField("question_ids", qids);
        return;
      }
      cursor += step;
    }
  };

  const sortSelectedQuestionsByDifficulty = () => {
    if (!selectedNode || !(selectedNode.question_ids || []).length) return;
    const sorted = [...selectedNode.question_ids].sort((a, b) => {
      const da = DIFF_ORDER_RANK[normalizeDifficulty(questionMetaById[a]?.difficulty)] ?? 1;
      const db = DIFF_ORDER_RANK[normalizeDifficulty(questionMetaById[b]?.difficulty)] ?? 1;
      return da - db;
    });
    updateSelectedNodeField("question_ids", sorted);
    addToast("Sorted topic questions from Easy to Hard.", "info", 1600);
  };

  const removeQuestionFromNode = (qid) => {
    if (!selectedNode) return;
    updateSelectedNodeField(
      "question_ids",
      (selectedNode.question_ids || []).filter((id) => id !== qid)
    );
  };

  const handleAddQuestionsFromPicker = (pickedItems) => {
    if (!selectedNode || !pickedItems?.length) return;
    const metaPatch = {};
    const addedIds = [];
    pickedItems.forEach((item) => {
      addedIds.push(item.id);
      metaPatch[item.id] = {
        id: item.id,
        question_type: item.question_type,
        title: item.payload?.title || item.prompt,
        topic: item.topic,
        difficulty: item.payload?.difficulty || "Medium",
        database_key: item.payload?.database_key || "",
        database_name: item.payload?.database_name || "",
      };
    });
    setQuestionMetaById((prev) => ({ ...prev, ...metaPatch }));
    const existing = selectedNode.question_ids || [];
    const merged = [...existing, ...addedIds.filter((id) => !existing.includes(id))];
    updateSelectedNodeField("question_ids", merged);
  };

  const handleSave = async () => {
    if (!title.trim()) {
      addToast("Please enter a roadmap title.", "warning");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        is_published: isPublished,
        nodes: nodes.map((n, idx) => ({
          id: n.id,
          title: (n.title || `Topic ${idx + 1}`).trim(),
          description: (n.description || "").trim(),
          x: n.x,
          y: n.y,
          order_index: idx,
          question_ids: n.question_ids || [],
        })),
        edges,
      };
      const saved = await roadmapApi.adminSave(track, payload);
      applyHydratedRoadmap(saved);
      addToast(
        `${track === "sql" ? "SQL" : "Coding"} roadmap saved & synced with students!`,
        "success"
      );
    } catch (err) {
      addToast(err.message || "Failed to save roadmap.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSeedFromBank = async () => {
    if (
      nodes.length > 0 &&
      !window.confirm(
        `This will replace the current ${track.toUpperCase()} diagram with auto-grouped topics and questions from your Question Bank. Continue?`
      )
    ) {
      return;
    }
    setSeeding(true);
    try {
      const seeded = await roadmapApi.adminSeedTopics(track);
      applyHydratedRoadmap(seeded);
      addToast(`Generated branched ${track.toUpperCase()} roadmap from Question Bank!`, "success");
    } catch (err) {
      addToast(err.message || "Could not generate starter roadmap.", "error");
    } finally {
      setSeeding(false);
    }
  };

  const parentEdges = useMemo(
    () => edges.filter((e) => e.target === selectedNodeId),
    [edges, selectedNodeId]
  );
  const childEdges = useMemo(
    () => edges.filter((e) => e.source === selectedNodeId),
    [edges, selectedNodeId]
  );
  const availableChildTargets = useMemo(() => {
    if (!selectedNodeId) return [];
    const connected = new Set(childEdges.map((e) => e.target));
    return nodes.filter((n) => n.id !== selectedNodeId && !connected.has(n.id));
  }, [nodes, selectedNodeId, childEdges]);

  const totalQuestionsCount = useMemo(
    () => new Set(nodes.flatMap((n) => n.question_ids || [])).size,
    [nodes]
  );

  // Live hydrated nodes for canvas cards so difficulty badges update immediately as admin adds/removes questions
  const diagramNodes = useMemo(
    () =>
      nodes.map((n) => ({
        ...n,
        questions: (n.question_ids || []).map((qid) => questionMetaById[qid]).filter(Boolean),
      })),
    [nodes, questionMetaById]
  );

  const trackBreakdown = useMemo(() => {
    const uniqueMeta = [];
    const seen = new Set();
    nodes.forEach((n) => {
      (n.question_ids || []).forEach((qid) => {
        if (!seen.has(qid) && questionMetaById[qid]) {
          seen.add(qid);
          uniqueMeta.push(questionMetaById[qid]);
        }
      });
    });
    return computeDifficultyBreakdown(uniqueMeta);
  }, [nodes, questionMetaById]);

  const selectedNodeQuestions = useMemo(
    () =>
      (selectedNode?.question_ids || []).map((qid, idx) => {
        const meta = questionMetaById[qid];
        return {
          id: qid,
          _seq: idx + 1,
          _normDiff: normalizeDifficulty(meta?.difficulty),
          title: meta?.title || `Question #${qid}`,
          difficulty: meta?.difficulty || "Medium",
          database_name: meta?.database_name || "",
          topic: meta?.topic || "",
        };
      }),
    [selectedNode, questionMetaById]
  );

  const selectedNodeBreakdown = useMemo(
    () => computeDifficultyBreakdown(selectedNodeQuestions),
    [selectedNodeQuestions]
  );

  const filteredSelectedQuestions = useMemo(() => {
    const term = questionSearch.trim().toLowerCase();
    return selectedNodeQuestions.filter((q) => {
      if (questionDiffFilter !== "All" && q._normDiff !== questionDiffFilter) return false;
      if (term && !`${q.title} ${q.topic} ${q.database_name}`.toLowerCase().includes(term)) {
        return false;
      }
      return true;
    });
  }, [selectedNodeQuestions, questionDiffFilter, questionSearch]);

  const groupedSelectedQuestions = useMemo(() => {
    const buckets = { Easy: [], Medium: [], Hard: [] };
    filteredSelectedQuestions.forEach((q) => {
      buckets[q._normDiff].push(q);
    });
    return buckets;
  }, [filteredSelectedQuestions]);

  return (
    <PortalLayout
      title="Roadmap Creator Studio"
      subtitle="Design separate interactive Coding & SQL topic diagrams, child branches, and ordered problem tracks."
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

          <Button
            variant={isPublished ? "emerald" : "secondary"}
            size="sm"
            onClick={() => {
              setIsPublished((v) => !v);
              setDirty(true);
            }}
          >
            {isPublished ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            {isPublished ? "Published" : "Draft Hidden"}
          </Button>

          <Button variant="primary" size="sm" loading={saving} onClick={handleSave}>
            <Save className="h-3.5 w-3.5" />
            {dirty ? "Save Changes*" : "Save Roadmap"}
          </Button>
        </div>
      }
    >
      {loading ? (
        <Card className="p-12">
          <Spinner label={`Loading ${track.toUpperCase()} roadmap studio...`} />
        </Card>
      ) : (
        <div className="space-y-4">
          {/* Roadmap Metadata & Diagram Toolbar */}
          <Card className="p-4">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1.2fr_1.4fr_auto] lg:items-end">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {track === "sql" ? "SQL" : "Coding"} Roadmap Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="Enter roadmap title..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:border-sky-500 focus:outline-none sm:text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Overview Subtitle
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="Describe this learning track for students..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="info">{nodes.length} Topics</Badge>
                <Badge variant="violet">{totalQuestionsCount} Questions</Badge>
                {DIFFICULTY_LEVELS.map((diff) => (
                  <span
                    key={diff}
                    className={`rounded-lg border px-2 py-0.5 font-mono text-[10px] font-bold ${
                      diff === "Easy"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : diff === "Hard"
                        ? "border-rose-200 bg-rose-50 text-rose-700"
                        : "border-amber-200 bg-amber-50 text-amber-700"
                    }`}
                  >
                    {diff}: {trackBreakdown[diff].total}
                  </span>
                ))}
                {dirty && <Badge variant="warning">Unsaved Edits</Badge>}
              </div>
            </div>

            {/* Canvas Tools */}
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-sky-100 pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="primary" size="sm" onClick={() => addRootNode()}>
                  <Plus className="h-3.5 w-3.5" />
                  Add Root Topic
                </Button>
                <Button
                  variant={placeMode ? "emerald" : "secondary"}
                  size="sm"
                  onClick={() => {
                    setLinkingFromId(null);
                    setPlaceMode((p) => !p);
                  }}
                >
                  <MousePointerClick className="h-3.5 w-3.5" />
                  {placeMode ? "Click Canvas to Drop Node (Active)" : "Click Diagram to Add"}
                </Button>
                {linkingFromId && (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setLinkingFromId(null)}
                  >
                    <X className="h-3.5 w-3.5" />
                    Cancel Link Mode
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="sm" onClick={handleAutoArrange}>
                  <LayoutGrid className="h-3.5 w-3.5 text-sky-600" />
                  Auto-Arrange Tree
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={seeding}
                  onClick={handleSeedFromBank}
                >
                  <Wand2 className="h-3.5 w-3.5 text-indigo-600" />
                  Seed from QB Topics
                </Button>
              </div>
            </div>
          </Card>

          {/* Main 2-Pane Interactive Diagram + Topic/Question Order Studio */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(360px,1fr)] xl:items-start">
            {/* LEFT PANE: Visual Branching Diagram */}
            <RoadmapDiagramCanvas
              mode="admin"
              fitTrigger={`${track}:${layoutVersion}`}
              nodes={diagramNodes}
              edges={edges}
              selectedNodeId={selectedNodeId}
              selectedEdgeId={selectedEdgeId}
              linkingFromId={linkingFromId}
              placeMode={placeMode}
              onSelectNode={(id) => {
                setSelectedEdgeId(null);
                setSelectedNodeId(id);
                setQuestionDiffFilter("All");
                setInspectorTab("node");
              }}
              onSelectEdge={setSelectedEdgeId}
              onMoveNode={handleMoveNode}
              onAddChildBranch={addChildBranch}
              onStartLinkFrom={(id) => {
                setPlaceMode(false);
                setLinkingFromId(id);
              }}
              onCompleteLinkTo={handleCompleteLinkTo}
              onDeleteNode={handleDeleteNode}
              onDeleteEdge={handleDeleteEdge}
              onCanvasPlaceAt={(x, y) => addRootNode(x, y)}
              heightClass="h-[480px] sm:h-[560px] xl:h-[670px]"
            />

            {/* RIGHT PANE: Topic Branches & Question Sequence Editor */}
            <Card className="overflow-hidden">
              {/* Inspector Mode Tabs */}
              <div className="flex items-center justify-between gap-2 border-b border-sky-100 bg-sky-50/60 px-4 py-2.5">
                <div className="inline-flex rounded-xl border border-sky-200 bg-white/90 p-0.5">
                  <button
                    type="button"
                    onClick={() => setInspectorTab("node")}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                      inspectorTab === "node"
                        ? "bg-sky-600 text-white shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <GitBranch className="h-3.5 w-3.5" />
                    Selected Topic
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectorTab("order")}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                      inspectorTab === "order"
                        ? "bg-sky-600 text-white shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    Topic Order ({nodes.length})
                  </button>
                </div>

                {selectedNode && inspectorTab === "node" && (
                  <span className="font-mono text-[11px] font-bold text-sky-800">
                    Topic #{selectedNodeIndex + 1} of {nodes.length}
                  </span>
                )}
              </div>

              {inspectorTab === "order" ? (
                <div className="max-h-[610px] space-y-2 overflow-y-auto p-4">
                  {nodes.length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-500">
                      No topics in this roadmap yet.
                    </p>
                  ) : (
                    nodes.map((node, idx) => (
                      <div
                        key={node.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                          node.id === selectedNodeId
                            ? "border-sky-400 bg-sky-50/70"
                            : "border-slate-200 bg-white hover:border-sky-200"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedNodeId(node.id);
                            setInspectorTab("node");
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-100 font-mono text-xs font-extrabold text-sky-800">
                            {idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-slate-900">
                              {node.title}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {(node.question_ids || []).length} questions
                            </p>
                          </div>
                        </button>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveNodeOrder(idx, "up")}
                            aria-label={`Move ${node.title} earlier`}
                            className="rounded-lg border border-slate-200 p-1 text-slate-600 hover:bg-sky-50 disabled:opacity-35"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === nodes.length - 1}
                            onClick={() => moveNodeOrder(idx, "down")}
                            aria-label={`Move ${node.title} later`}
                            className="rounded-lg border border-slate-200 p-1 text-slate-600 hover:bg-sky-50 disabled:opacity-35"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : !selectedNode ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Click any topic card on the diagram canvas (or add a root topic) to edit its
                  branches and question order.
                </div>
              ) : (
                <div className="max-h-[610px] space-y-4 overflow-y-auto p-4">
                  {/* Topic Title, Description, Position Order */}
                  <div className="space-y-3 rounded-xl border border-sky-100 bg-sky-50/35 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-sky-800">
                        <Sparkles className="h-3.5 w-3.5 text-sky-600" />
                        Topic Details &amp; Order
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={selectedNodeIndex <= 0}
                          onClick={() => moveNodeOrder(selectedNodeIndex, "up")}
                          title="Move topic earlier in sequence"
                          className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-sky-50 disabled:opacity-40"
                        >
                          <ArrowUp className="h-3 w-3" />
                          Earlier
                        </button>
                        <button
                          type="button"
                          disabled={selectedNodeIndex === nodes.length - 1}
                          onClick={() => moveNodeOrder(selectedNodeIndex, "down")}
                          title="Move topic later in sequence"
                          className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-sky-50 disabled:opacity-40"
                        >
                          <ArrowDown className="h-3 w-3" />
                          Later
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Topic Name
                      </label>
                      <input
                        type="text"
                        value={selectedNode.title}
                        onChange={(e) => updateSelectedNodeField("title", e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Description (optional)
                      </label>
                      <input
                        type="text"
                        value={selectedNode.description || ""}
                        onChange={(e) => updateSelectedNodeField("description", e.target.value)}
                        placeholder="Short guidance for students..."
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Branch Connections */}
                  <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        <GitBranch className="h-3.5 w-3.5 text-indigo-600" />
                        Branch Connections
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => addChildBranch(selectedNode.id)}
                      >
                        <Plus className="h-3.5 w-3.5 text-sky-600" />
                        Add Child Branch
                      </Button>
                    </div>

                    {parentEdges.length > 0 && (
                      <div className="space-y-1">
                        <p className="text-[10px] font-bold uppercase text-slate-400">
                          Branched From (Parents)
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {parentEdges.map((edge) => {
                            const p = nodes.find((n) => n.id === edge.source);
                            if (!p) return null;
                            return (
                              <span
                                key={edge.id}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700"
                              >
                                {p.title}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteEdge(edge.id)}
                                  aria-label={`Unlink parent ${p.title}`}
                                  className="text-slate-400 hover:text-rose-600"
                                >
                                  <Unlink className="h-3 w-3" />
                                </button>
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="space-y-1">
                      <p className="text-[10px] font-bold uppercase text-slate-400">
                        Child Branches ({childEdges.length})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {childEdges.map((edge) => {
                          const c = nodes.find((n) => n.id === edge.target);
                          if (!c) return null;
                          return (
                            <span
                              key={edge.id}
                              className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-900"
                            >
                              {c.title}
                              <button
                                type="button"
                                onClick={() => handleDeleteEdge(edge.id)}
                                aria-label={`Unlink child ${c.title}`}
                                className="text-sky-500 hover:text-rose-600"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          );
                        })}
                        {childEdges.length === 0 && (
                          <span className="text-[11px] text-slate-400">
                            No child branches yet.
                          </span>
                        )}
                      </div>

                      {availableChildTargets.length > 0 && (
                        <div className="flex items-center gap-1.5 pt-1">
                          <Link2 className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                          <select
                            aria-label="Connect existing topic as child branch"
                            value=""
                            onChange={(e) => {
                              const targetId = e.target.value;
                              if (!targetId) return;
                              setEdges((prev) => [
                                ...prev,
                                { id: makeId("edge"), source: selectedNode.id, target: targetId },
                              ]);
                              setDirty(true);
                            }}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 focus:border-sky-500 focus:outline-none"
                          >
                            <option value="">+ Connect branch arrow to existing topic...</option>
                            {availableChildTargets.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.title}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Assigned Questions — Grouped by Difficulty + Reorder Studio */}
                  <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        Questions ({selectedNodeQuestions.length})
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {selectedNodeQuestions.length > 1 && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={sortSelectedQuestionsByDifficulty}
                            title="Sort question sequence Easy -> Medium -> Hard"
                          >
                            <ArrowDownUp className="h-3.5 w-3.5 text-sky-600" />
                            Sort E→H
                          </Button>
                        )}
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => setPickerOpen(true)}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add Questions
                        </Button>
                      </div>
                    </div>

                    {selectedNodeQuestions.length > 0 && (
                      <div className="space-y-2.5 rounded-xl border border-sky-100 bg-sky-50/35 p-2.5">
                        <TopicDifficultyBar
                          breakdown={selectedNodeBreakdown}
                          activeFilter={questionDiffFilter}
                          onFilterChange={setQuestionDiffFilter}
                        />

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="inline-flex rounded-lg border border-sky-200 bg-white p-0.5">
                            <button
                              type="button"
                              onClick={() => setQuestionViewMode("grouped")}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold transition-colors ${
                                questionViewMode === "grouped"
                                  ? "bg-sky-600 text-white shadow-2xs"
                                  : "text-slate-600 hover:text-slate-900"
                              }`}
                            >
                              <Layers className="h-3 w-3" />
                              By Difficulty
                            </button>
                            <button
                              type="button"
                              onClick={() => setQuestionViewMode("ordered")}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold transition-colors ${
                                questionViewMode === "ordered"
                                  ? "bg-sky-600 text-white shadow-2xs"
                                  : "text-slate-600 hover:text-slate-900"
                              }`}
                            >
                              <ListOrdered className="h-3 w-3" />
                              Sequence
                            </button>
                          </div>

                          <div className="relative min-w-[140px] flex-1">
                            <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
                            <input
                              type="text"
                              value={questionSearch}
                              onChange={(e) => setQuestionSearch(e.target.value)}
                              placeholder="Filter topic problems..."
                              className="w-full rounded-lg border border-slate-200 bg-white py-1 pl-6 pr-2 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {selectedNodeQuestions.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-4 text-center text-xs text-slate-500">
                        No {track.toUpperCase()} questions attached to this topic yet. Click{" "}
                        <strong>Add Questions</strong> to pick and order problems.
                      </div>
                    ) : filteredSelectedQuestions.length === 0 ? (
                      <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 text-center text-xs text-slate-500">
                        No questions match this difficulty filter or search term.
                      </div>
                    ) : questionViewMode === "grouped" ? (
                      <div className="space-y-2.5">
                        {DIFFICULTY_LEVELS.map((diff) => {
                          const bucket = groupedSelectedQuestions[diff];
                          if (!bucket.length) return null;
                          return (
                            <DifficultyGroupSection
                              key={diff}
                              difficulty={diff}
                              totalCount={bucket.length}
                              expanded={openDiffGroups[diff]}
                              onToggle={() =>
                                setOpenDiffGroups((prev) => ({ ...prev, [diff]: !prev[diff] }))
                              }
                            >
                              {bucket.map((q, bIdx) => (
                                <AdminQuestionRow
                                  key={q.id}
                                  q={q}
                                  canMoveUp={bIdx > 0}
                                  canMoveDown={bIdx < bucket.length - 1}
                                  onMoveUp={() => moveQuestionById(q.id, "up", diff)}
                                  onMoveDown={() => moveQuestionById(q.id, "down", diff)}
                                  onRemove={() => removeQuestionFromNode(q.id)}
                                />
                              ))}
                            </DifficultyGroupSection>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                        {filteredSelectedQuestions.map((q) => (
                          <AdminQuestionRow
                            key={q.id}
                            q={q}
                            canMoveUp={q._seq > 1}
                            canMoveDown={q._seq < selectedNodeQuestions.length}
                            onMoveUp={() => moveQuestionById(q.id, "up")}
                            onMoveDown={() => moveQuestionById(q.id, "down")}
                            onRemove={() => removeQuestionFromNode(q.id)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      <RoadmapQuestionPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        track={track}
        topicTitle={selectedNode?.title || ""}
        existingQuestionIds={selectedNode?.question_ids || []}
        onAddQuestions={handleAddQuestionsFromPicker}
      />
    </PortalLayout>
  );
}
