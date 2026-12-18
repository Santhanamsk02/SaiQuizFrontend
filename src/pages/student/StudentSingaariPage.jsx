import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Database,
  Flame,
  Layers,
  ListChecks,
  Lock,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Star,
  Target,
  Trash2,
  Trophy,
  Zap,
} from "lucide-react";
import PortalLayout from "../../components/layout/PortalLayout";
import { Badge, Button, Card } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";
import { getStoredToken, singaariApi } from "../../services/api";
import SingaariAvatar from "../../singaari/SingaariAvatar";
import { useSingaari } from "../../singaari/SingaariContext";
import { getLocalDateKey } from "../../singaari/storage";
import { matchIntent } from "../../singaari/IntentRouter";
import { sanitizeSingaariText, sanitizeStreamChunk } from "../../singaari/sanitizer";

function formatDayHeading(dateKey) {
  const today = getLocalDateKey();
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const yesterday = getLocalDateKey(y);
  if (dateKey === today) return "Today";
  if (dateKey === yesterday) return "Yesterday";
  return dateKey;
}

function renderMessageContent(text) {
  const safe = sanitizeSingaariText(text);
  const parts = safe.split(/(```[\s\S]*?```)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("```") && part.endsWith("```")) {
      const inner = part.slice(3, -3);
      const nl = inner.indexOf("\n");
      const lang = nl > -1 ? inner.slice(0, nl).trim() : "";
      const code = nl > -1 ? inner.slice(nl + 1) : inner;
      return (
        <pre
          key={idx}
          className="my-2 overflow-x-auto rounded-xl border border-slate-700 bg-slate-900 p-3 font-mono text-xs leading-relaxed text-sky-100"
        >
          {lang && (
            <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-sky-400">
              {lang}
            </div>
          )}
          <code>{code.trimEnd()}</code>
        </pre>
      );
    }
    return (
      <span key={idx} className="whitespace-pre-wrap">
        {part}
      </span>
    );
  });
}

function unlockProgressMeta(item, totalXp, bestStreak) {
  if (item.unlocked || item.unlock_type === "default") {
    return { current: item.requirement || 1, target: item.requirement || 1, pct: 100, label: "Unlocked" };
  }
  if (item.unlock_type === "xp") {
    const req = Math.max(1, Number(item.requirement || 1));
    const cur = Math.min(req, Number(totalXp || 0));
    return { current: cur, target: req, pct: Math.round((cur / req) * 100), label: `${cur}/${req} XP` };
  }
  const req = Math.max(1, Number(item.requirement || 1));
  const cur = Math.min(req, Number(bestStreak || 0));
  return { current: cur, target: req, pct: Math.round((cur / req) * 100), label: `${cur}/${req}d streak` };
}

export default function StudentSingaariPage() {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { state, updateSettings, startSingleTourStep, refreshState } = useSingaari();
  const isTanglish = Boolean(state?.settings?.tanglish_enabled);
  const langKey = isTanglish ? "ta" : "en";
  const outfit = state?.settings?.equipped_outfit || "classic_hoodie";
  const accessory = state?.settings?.equipped_accessory || "pencil_bun";

  const [tab, setTab] = useState("chats"); // "chats" | "revision" | "wardrobe"

  // ---- Titled Everyday Chats state ----
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [activeTitle, setActiveTitle] = useState("New Study Chat");
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [explainLevel, setExplainLevel] = useState("normal");
  const [streaming, setStreaming] = useState(false);
  const abortRef = useRef(null);
  const msgEndRef = useRef(null);

  // ---- Revision Cards state ----
  const [revData, setRevData] = useState({ due_count: 0, quick_revisit_count: 0, total_count: 0, cards: [] });
  const [flippedIds, setFlippedIds] = useState({});

  // ---- Wardrobe, Study Plans, Reflections, Milestones, Feedback ----
  const [wardrobe, setWardrobe] = useState(null);
  const [plans, setPlans] = useState([]);
  const [planTitle, setPlanTitle] = useState("");
  const [reflections, setReflections] = useState([]);
  const [reflForm, setReflForm] = useState({ learned_note: "", stuck_note: "", next_step_note: "" });
  const [milestones, setMilestones] = useState([]);
  const [msForm, setMsForm] = useState({ title: "", target_metric: "total_solved", target_value: 20 });
  const [feedback, setFeedback] = useState({ category: "helpful", rating: 5, comment: "" });

  const loadSessions = useCallback(async () => {
    try {
      const res = await singaariApi.listSessions();
      const list = res.sessions || [];
      setSessions(list);
      return list;
    } catch {
      return [];
    }
  }, []);

  const openSession = useCallback(async (id) => {
    try {
      const res = await singaariApi.getSession(id);
      setActiveSessionId(res.id);
      setActiveTitle(res.title);
      setMessages(res.messages || []);
      setEditingTitle(false);
    } catch (err) {
      addToast(err.message || "Could not open chat.", "error");
    }
  }, [addToast]);

  const handleCreateSession = useCallback(async () => {
    try {
      const res = await singaariApi.createSession({
        date_key: getLocalDateKey(),
        title: "New Study Chat",
        language: langKey,
      });
      await loadSessions();
      setActiveSessionId(res.id);
      setActiveTitle(res.title);
      setMessages([]);
      setEditingTitle(false);
    } catch (err) {
      addToast(err.message || "Could not start new chat.", "error");
    }
  }, [langKey, loadSessions, addToast]);

  useEffect(() => {
    loadSessions().then((list) => {
      if (list.length > 0 && !activeSessionId) {
        openSession(list[0].id);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    msgEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, streaming]);

  useEffect(() => {
    if (tab === "revision") {
      singaariApi.listRevisionCards(getLocalDateKey()).then(setRevData).catch(() => {});
    } else if (tab === "wardrobe") {
      singaariApi.getWardrobe().then(setWardrobe).catch(() => {});
      singaariApi.listStudyPlans().then((r) => setPlans(r.plans || [])).catch(() => {});
      singaariApi.listReflections().then((r) => setReflections(r.reflections || [])).catch(() => {});
      singaariApi.listMilestones().then((r) => setMilestones(r.milestones || [])).catch(() => {});
    }
  }, [tab]);

  const groupedSessions = useMemo(() => {
    const groups = new Map();
    for (const s of sessions) {
      const key = s.date_key || getLocalDateKey();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(s);
    }
    return Array.from(groups.entries());
  }, [sessions]);

  const handleRenameSave = async () => {
    if (!activeSessionId || !titleDraft.trim()) {
      setEditingTitle(false);
      return;
    }
    try {
      const res = await singaariApi.renameSession(activeSessionId, titleDraft.trim());
      setActiveTitle(res.title);
      setEditingTitle(false);
      await loadSessions();
    } catch (err) {
      addToast(err.message || "Could not rename chat.", "error");
    }
  };

  const handleDeleteSession = async (id) => {
    try {
      await singaariApi.deleteSession(id);
      const list = await loadSessions();
      if (activeSessionId === id) {
        if (list.length > 0) openSession(list[0].id);
        else {
          setActiveSessionId(null);
          setActiveTitle("New Study Chat");
          setMessages([]);
        }
      }
    } catch (err) {
      addToast(err.message || "Could not delete chat.", "error");
    }
  };

  const sendMessage = async (rawText) => {
    const clean = sanitizeSingaariText(rawText, 1400);
    if (!clean || streaming) return;

    let sid = activeSessionId;
    if (!sid) {
      const created = await singaariApi.createSession({
        date_key: getLocalDateKey(),
        title: "New Study Chat",
        language: langKey,
      });
      sid = created.id;
      setActiveSessionId(sid);
      setActiveTitle(created.title);
    }

    setMessages((prev) => [...prev, { id: `u_${Date.now()}`, role: "user", content: clean }]);
    setChatInput("");

    // Deterministic IntentRouter runs first
    const intent = matchIntent(clean, isTanglish);
    if (intent && !/explain|why|how does/i.test(clean)) {
      setMessages((prev) => [
        ...prev,
        {
          id: `i_${Date.now()}`,
          role: "assistant",
          content: intent.text,
          actionLabel: intent.label,
          actionTo: intent.to,
          tourStepIndex: intent.showTourButton ? intent.tourStepIndex : null,
        },
      ]);
      return;
    }

    const assistantId = `a_${Date.now()}`;
    setMessages((prev) => [...prev, { id: assistantId, role: "assistant", content: "" }]);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const token = getStoredToken();
      const base = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
      const resp = await fetch(`${base}/api/student/singaari/sessions/${sid}/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message: clean,
          language: langKey,
          explain_level: explainLevel,
          current_page: "/student/singaari",
        }),
        signal: controller.signal,
      });

      if (!resp.ok || !resp.body) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: "I had a quick hiccup. Please try again in a moment." }
              : m
          )
        );
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let acc = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const parts = buf.split("\n\n");
        buf = parts.pop() || "";
        for (const chunk of parts) {
          const line = chunk.trim();
          if (!line.startsWith("data:")) continue;
          try {
            const payload = JSON.parse(line.slice(5).trim());
            if (payload.title) setActiveTitle(sanitizeSingaariText(payload.title));
            if (payload.token) {
              acc += sanitizeStreamChunk(payload.token);
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, content: acc } : m))
              );
            }
            if (payload.done && payload.text) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, content: sanitizeSingaariText(payload.text) } : m
                )
              );
            }
          } catch {
            // Skip malformed SSE chunk
          }
        }
      }
      loadSessions();
    } catch (err) {
      if (err?.name !== "AbortError") {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: "I'm having a little trouble connecting right now. Try again shortly." }
              : m
          )
        );
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  const handleEquip = async (kind, id) => {
    const patch = kind === "outfit" ? { equipped_outfit: id } : { equipped_accessory: id };
    await updateSettings(patch);
    setWardrobe((prev) =>
      prev
        ? {
            ...prev,
            ...(kind === "outfit" ? { equipped_outfit: id } : { equipped_accessory: id }),
          }
        : prev
    );
    await refreshState?.();
    addToast("Avatar style updated.", "success");
  };

  const handleReviewCard = async (queueId, remembered) => {
    await singaariApi.reviewRevisionCard(queueId, remembered, getLocalDateKey());
    const fresh = await singaariApi.listRevisionCards(getLocalDateKey());
    setRevData(fresh);
    setFlippedIds((p) => ({ ...p, [queueId]: false }));
  };

  return (
    <PortalLayout
      title="Singaari Study Studio"
      subtitle="Your study buddy for daily titled chats, revision flashcards, and style unlocks"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => { setTab("chats"); handleCreateSession(); }}>
            <Plus className="h-4 w-4" />
            New Chat
          </Button>
        </div>
      }
    >
      {/* Top Studio Hero Strip */}
      <div className="relative mb-6 overflow-hidden rounded-3xl border border-indigo-200/75 bg-gradient-to-br from-indigo-50/90 via-white to-sky-50/95 p-5 shadow-sm sm:p-6">
        <div
          className="pointer-events-none absolute -right-14 -top-16 h-48 w-48 rounded-full bg-sky-200/35 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-16 left-10 h-44 w-44 rounded-full bg-indigo-200/30 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="flex items-center gap-4">
            <div className="relative shrink-0 rounded-full bg-white p-1.5 shadow-md shadow-indigo-500/10 ring-1 ring-indigo-100">
              <SingaariAvatar
                expression={state?.progress?.is_goal_complete ? "celebrating" : "happy"}
                outfit={outfit}
                accessory={accessory}
                size={76}
                showRing={true}
                progressPct={state?.progress?.completion_pct || 0}
              />
            </div>
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/80 bg-white/90 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-indigo-700 shadow-2xs">
                <Sparkles className="h-3 w-3 text-indigo-500" />
                Singaari, your study buddy
              </span>
              <h2 className="mt-1.5 truncate text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
                {state?.settings?.nickname
                  ? `Welcome back, ${state.settings.nickname}`
                  : "Ready for a calm study session"}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50/90 px-2.5 py-1 text-amber-800">
                  <Flame className="h-3.5 w-3.5 text-amber-500" />
                  {state?.streak?.current_streak || 0} day streak
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50/90 px-2.5 py-1 text-indigo-700">
                  <Zap className="h-3.5 w-3.5 text-indigo-500" />
                  Level {state?.xp?.level || 1} ({state?.xp?.total_xp || 0} XP)
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50/90 px-2.5 py-1 text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  {state?.progress?.completion_pct || 0}% today
                </span>
              </div>
            </div>
          </div>

          {/* Studio Navigation Tabs */}
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-200/80 bg-white/90 p-1.5 shadow-2xs backdrop-blur-sm sm:inline-flex sm:flex-wrap">
            {[
              { id: "chats", label: "Daily Chats", icon: MessageSquare },
              { id: "revision", label: "Revision Deck", icon: Layers },
              { id: "wardrobe", label: "Wardrobe & Growth", icon: Trophy },
            ].map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                    active
                      ? "bg-gradient-to-r from-indigo-600 to-sky-500 text-white shadow-sm shadow-indigo-500/25"
                      : "text-slate-600 hover:bg-slate-50 hover:text-indigo-700"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* TAB 1: Daily Titled Chats */}
      {tab === "chats" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[296px_1fr]">
          {/* Everyday Chats Sidebar */}
          <Card className="flex max-h-[660px] flex-col overflow-hidden rounded-3xl border-slate-200/80 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-slate-50/90 to-indigo-50/40 px-4 py-3.5">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-indigo-600" />
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Your Daily Chats
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCreateSession}
                aria-label="Create new chat"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-indigo-200 bg-white text-indigo-700 shadow-2xs transition-colors hover:bg-indigo-600 hover:text-white"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-3">
              {groupedSessions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-indigo-200 bg-indigo-50/30 p-5 text-center">
                  <MessageSquare className="mx-auto h-6 w-6 text-indigo-400" />
                  <p className="mt-2 text-xs font-bold text-slate-700">No conversations yet</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Click the plus button above to begin your first titled chat.
                  </p>
                </div>
              ) : (
                groupedSessions.map(([dateKey, items]) => (
                  <div key={dateKey}>
                    <p className="mb-1.5 px-2.5 text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                      {formatDayHeading(dateKey)}
                    </p>
                    <div className="space-y-1">
                      {items.map((s) => {
                        const isActive = activeSessionId === s.id;
                        return (
                          <div
                            key={s.id}
                            className={`group relative flex items-center justify-between gap-1.5 rounded-2xl border px-3 py-2.5 transition-all ${
                              isActive
                                ? "border-indigo-200 bg-gradient-to-r from-indigo-50 to-sky-50/70 text-indigo-900 shadow-2xs"
                                : "border-transparent text-slate-700 hover:border-slate-200/80 hover:bg-slate-50"
                            }`}
                          >
                            {isActive && (
                              <span
                                className="absolute bottom-2.5 left-0 top-2.5 w-1 rounded-r-full bg-indigo-600"
                                aria-hidden="true"
                              />
                            )}
                            <button
                              type="button"
                              onClick={() => openSession(s.id)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <p className="truncate text-xs font-bold">{s.title}</p>
                              <p className="mt-0.5 text-[10.5px] font-medium text-slate-400">
                                {s.message_count} {s.message_count === 1 ? "message" : "messages"}
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSession(s.id)}
                              aria-label={`Delete chat ${s.title}`}
                              className="rounded-lg p-1.5 text-slate-400 opacity-70 transition-colors hover:bg-rose-50 hover:text-rose-600 sm:opacity-0 sm:group-hover:opacity-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>

          {/* Main Chat Workspace */}
          <Card className="flex min-h-[560px] max-h-[660px] flex-col overflow-hidden rounded-3xl border-slate-200/80 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 bg-gradient-to-r from-white via-indigo-50/25 to-sky-50/40 px-4 py-3.5 sm:px-5">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="rounded-full bg-white p-0.5 shadow-2xs ring-1 ring-indigo-100">
                  <SingaariAvatar
                    expression={streaming ? "thinking" : "happy"}
                    outfit={outfit}
                    accessory={accessory}
                    size={38}
                  />
                </div>
                {editingTitle ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={titleDraft}
                      onChange={(e) => setTitleDraft(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleRenameSave()}
                      className="rounded-xl border border-indigo-300 bg-white px-3 py-1.5 text-xs font-bold shadow-2xs focus:border-indigo-500 focus:outline-none"
                    />
                    <Button size="sm" onClick={handleRenameSave}>Save</Button>
                  </div>
                ) : (
                  <div className="flex min-w-0 items-center gap-1.5">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-extrabold text-slate-900">
                        {activeTitle}
                      </h3>
                      <p className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-slate-500">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            streaming ? "animate-pulse bg-indigo-500" : "bg-emerald-500"
                          }`}
                        />
                        {streaming ? "Singaari is thinking..." : "Online and ready"}
                      </p>
                    </div>
                    {activeSessionId && (
                      <button
                        type="button"
                        onClick={() => {
                          setTitleDraft(activeTitle);
                          setEditingTitle(true);
                        }}
                        aria-label="Rename chat"
                        className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white hover:text-indigo-600"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="hidden text-[11px] font-bold text-slate-500 sm:inline">Style:</span>
                <div className="inline-flex overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                  {["simple", "normal", "interview"].map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setExplainLevel(lvl)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize transition-all ${
                        explainLevel === lvl
                          ? "bg-white text-indigo-700 shadow-2xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex-1 space-y-3.5 overflow-y-auto bg-gradient-to-b from-slate-50/35 to-white p-4 sm:p-5">
              {messages.length === 0 ? (
                <div className="mx-auto max-w-md py-10 text-center">
                  <div className="mx-auto mb-3 inline-flex rounded-full bg-gradient-to-br from-indigo-50 to-sky-50 p-3 shadow-inner ring-1 ring-indigo-100">
                    <SingaariAvatar expression="happy" outfit={outfit} accessory={accessory} size={84} waving={true} />
                  </div>
                  <h4 className="text-base font-extrabold tracking-tight text-slate-900">
                    Start a titled conversation with Singaari
                  </h4>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    Every chat automatically earns a clean title from your first message and saves under today&apos;s date so you can revisit it anytime.
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {[
                      "Explain HashMap in Java",
                      "Difference between WHERE and HAVING",
                      "How do I solve Two Sum?",
                      "Show me how to run SQL",
                    ].map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => sendMessage(prompt)}
                        className="rounded-full border border-indigo-200/80 bg-white px-3.5 py-2 text-xs font-semibold text-indigo-800 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-indigo-300 hover:bg-indigo-50"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex items-end gap-2 ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    {m.role !== "user" && (
                      <div className="hidden shrink-0 rounded-full bg-white p-0.5 ring-1 ring-indigo-100 sm:block">
                        <SingaariAvatar expression="happy" outfit={outfit} accessory={accessory} size={26} />
                      </div>
                    )}
                    <div
                      className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed shadow-2xs sm:max-w-[80%] sm:text-sm ${
                        m.role === "user"
                          ? "rounded-br-sm bg-gradient-to-br from-indigo-600 to-sky-600 text-white"
                          : "rounded-bl-sm border border-slate-200/90 bg-white text-slate-800"
                      }`}
                    >
                      {m.content ? renderMessageContent(m.content) : (
                        <span className="inline-flex items-center gap-1 py-1 text-slate-400">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-400" />
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-400" style={{ animationDelay: "120ms" }} />
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-400" style={{ animationDelay: "240ms" }} />
                        </span>
                      )}
                      {m.actionTo && (
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => navigate(m.actionTo)}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1 text-xs font-bold text-white transition-colors hover:bg-indigo-700"
                          >
                            {m.actionLabel || "Take me there"}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                          {m.tourStepIndex !== null && m.tourStepIndex !== undefined && (
                            <button
                              type="button"
                              onClick={() => startSingleTourStep(m.tourStepIndex)}
                              className="rounded-lg border border-indigo-200 bg-white px-3 py-1 text-xs font-bold text-indigo-700 transition-colors hover:bg-indigo-50"
                            >
                              Show me
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
              <div ref={msgEndRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(chatInput);
              }}
              className="flex items-end gap-2.5 border-t border-slate-100 bg-white p-3.5 sm:px-4"
            >
              <textarea
                rows={1}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage(chatInput);
                  }
                }}
                placeholder={isTanglish ? "Singaari kitta kelunga..." : "Ask Singaari anything about Java, SQL, or your study plan..."}
                className="max-h-28 flex-1 resize-none rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-sm text-slate-900 transition-colors focus:border-indigo-400 focus:bg-white focus:outline-none"
              />
              {streaming ? (
                <Button
                  type="button"
                  variant="danger"
                  onClick={() => {
                    abortRef.current?.abort();
                    setStreaming(false);
                  }}
                >
                  <Square className="h-4 w-4 fill-current" />
                </Button>
              ) : (
                <Button type="submit" disabled={!chatInput.trim()}>
                  <Send className="h-4 w-4" />
                  Send
                </Button>
              )}
            </form>
          </Card>
        </div>
      )}

      {/* TAB 2: Revision Cards & Spaced Repetition (1 / 3 / 7 days) */}
      {tab === "revision" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <Card className="relative overflow-hidden rounded-2xl border-indigo-200/80 bg-gradient-to-br from-white to-indigo-50/60 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-700">Due Today</p>
                <span className="rounded-xl bg-indigo-100 p-2 text-indigo-600">
                  <Clock className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2 font-mono text-3xl font-black tracking-tight text-slate-900">{revData.due_count}</p>
              <p className="mt-0.5 text-[11px] font-medium text-slate-500">Scheduled on 1, 3, and 7 day intervals</p>
            </Card>
            <Card className="relative overflow-hidden rounded-2xl border-amber-200/80 bg-gradient-to-br from-white to-amber-50/60 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700">Quick Revisit</p>
                <span className="rounded-xl bg-amber-100 p-2 text-amber-600">
                  <RotateCcw className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2 font-mono text-3xl font-black tracking-tight text-slate-900">{revData.quick_revisit_count}</p>
              <p className="mt-0.5 text-[11px] font-medium text-slate-500">Queued from tricky attempts and wrong MCQs</p>
            </Card>
            <Card className="relative overflow-hidden rounded-2xl border-emerald-200/80 bg-gradient-to-br from-white to-emerald-50/60 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">Total Flashcards</p>
                <span className="rounded-xl bg-emerald-100 p-2 text-emerald-600">
                  <Layers className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2 font-mono text-3xl font-black tracking-tight text-slate-900">{revData.total_count}</p>
              <p className="mt-0.5 text-[11px] font-medium text-slate-500">Auto-generated as you practice</p>
            </Card>
          </div>

          {revData.cards.length === 0 ? (
            <Card className="rounded-3xl border-dashed border-indigo-200 bg-gradient-to-b from-indigo-50/30 to-white p-10 text-center">
              <div className="mx-auto mb-3 inline-flex rounded-2xl bg-white p-3 shadow-sm ring-1 ring-indigo-100">
                <Layers className="h-7 w-7 text-indigo-500" />
              </div>
              <p className="text-base font-extrabold text-slate-900">Your Revision Deck is ready</p>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-600">
                Solve a Java or SQL problem to generate flashcards automatically, or miss an MCQ to queue a Quick revisit card.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <Button size="sm" onClick={() => navigate("/student/practice")}>
                  <Code2 className="h-3.5 w-3.5" />
                  Java Practice
                </Button>
                <Button size="sm" variant="secondary" onClick={() => navigate("/student/sql-practice")}>
                  <Database className="h-3.5 w-3.5" />
                  SQL Practice
                </Button>
                <Button size="sm" variant="secondary" onClick={() => navigate("/student/mcq-practice")}>
                  <ListChecks className="h-3.5 w-3.5" />
                  MCQ Practice
                </Button>
              </div>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {revData.cards.map((c) => {
                const flipped = Boolean(flippedIds[c.queue_id]);
                return (
                  <Card
                    key={c.queue_id}
                    className={`flex flex-col justify-between rounded-2xl border p-5 transition-all hover:-translate-y-0.5 hover:shadow-md ${
                      flipped
                        ? "border-emerald-200 bg-gradient-to-br from-emerald-50/60 via-white to-teal-50/40"
                        : "border-slate-200/90 bg-gradient-to-br from-white via-white to-indigo-50/35"
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Badge variant={c.tag === "Quick revisit" ? "warning" : "info"}>
                            {c.tag}
                          </Badge>
                          <Badge variant="neutral">{c.interval_days}d cycle</Badge>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                            c.is_mastered
                              ? "bg-emerald-100 text-emerald-800"
                              : c.is_due
                              ? "bg-indigo-100 text-indigo-800"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {c.is_mastered ? "Mastered" : c.is_due ? "Due now" : `Due ${c.due_date}`}
                        </span>
                      </div>
                      <p className="mt-2 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-400">
                        {flipped ? "Key Takeaway" : "Recall Prompt"}
                      </p>
                      <p className="mt-1.5 text-sm font-bold leading-relaxed text-slate-900">
                        {flipped ? c.back : c.front}
                      </p>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3.5">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setFlippedIds((p) => ({ ...p, [c.queue_id]: !p[c.queue_id] }))}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        {flipped ? "Show Prompt" : "Flip Answer"}
                      </Button>
                      {!c.is_mastered && (
                        <>
                          <Button size="sm" variant="secondary" onClick={() => handleReviewCard(c.queue_id, false)}>
                            Still learning
                          </Button>
                          <Button size="sm" onClick={() => handleReviewCard(c.queue_id, true)}>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Got it
                          </Button>
                        </>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Wardrobe (Visual Avatar Dressing Room) & Growth Studio */}
      {tab === "wardrobe" && (
        <div className="space-y-6">
          {wardrobe && (() => {
            const totalItems = (wardrobe.outfits?.length || 0) + (wardrobe.accessories?.length || 0);
            const unlockedItems =
              (wardrobe.outfits || []).filter((i) => i.unlocked).length +
              (wardrobe.accessories || []).filter((i) => i.unlocked).length;
            const currentOutfitObj = (wardrobe.outfits || []).find((o) => o.id === wardrobe.equipped_outfit);
            const currentAccObj = (wardrobe.accessories || []).find((a) => a.id === wardrobe.equipped_accessory);

            return (
              <div className="space-y-5">
                {/* Flagship Dressing Room Hero */}
                <Card className="relative overflow-hidden rounded-3xl border-indigo-200/80 bg-gradient-to-br from-indigo-50/85 via-white to-sky-50/90 p-5 shadow-sm sm:p-7">
                  <div
                    className="pointer-events-none absolute -left-20 -top-20 h-60 w-60 rounded-full bg-indigo-200/35 blur-3xl"
                    aria-hidden="true"
                  />
                  <div
                    className="pointer-events-none absolute -bottom-24 right-10 h-64 w-64 rounded-full bg-sky-200/40 blur-3xl"
                    aria-hidden="true"
                  />

                  <div className="relative grid grid-cols-1 items-center gap-6 lg:grid-cols-[260px_1fr]">
                    {/* Live Avatar Stage */}
                    <div className="flex flex-col items-center rounded-3xl border border-white/80 bg-white/80 p-5 text-center shadow-lg shadow-indigo-500/10 backdrop-blur-sm">
                      <div className="relative flex h-40 w-40 items-center justify-center rounded-full bg-gradient-to-b from-sky-50 via-white to-indigo-50 ring-4 ring-indigo-100/70">
                        <SingaariAvatar
                          expression="celebrating"
                          outfit={wardrobe.equipped_outfit}
                          accessory={wardrobe.equipped_accessory}
                          size={136}
                          showRing={true}
                          progressPct={totalItems > 0 ? Math.round((unlockedItems / totalItems) * 100) : 100}
                          waving={true}
                        />
                      </div>
                      <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-indigo-600 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                        Live Preview
                      </span>
                      <p className="mt-2 text-sm font-extrabold text-slate-900">
                        {currentOutfitObj?.name || "Indigo Hoodie"}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-500">
                        with {currentAccObj?.name || "Study Pencil"}
                      </p>
                    </div>

                    {/* Wardrobe Stats & Summary */}
                    <div className="space-y-4">
                      <div>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white/90 px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-wider text-indigo-700">
                          <Sparkles className="h-3 w-3" />
                          Singaari Dressing Room
                        </span>
                        <h3 className="mt-2 text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
                          Style your study buddy as you grow
                        </h3>
                        <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-600 sm:text-sm">
                          Every problem solved, streak kept, and daily goal finished unlocks fresh outfits and accessories automatically across the entire portal.
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        <div className="rounded-2xl border border-indigo-100 bg-white/90 p-3.5 shadow-2xs">
                          <div className="flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-indigo-600">
                            <Zap className="h-3.5 w-3.5" />
                            Total XP
                          </div>
                          <p className="mt-1 font-mono text-2xl font-black text-slate-900">{wardrobe.total_xp}</p>
                        </div>
                        <div className="rounded-2xl border border-amber-100 bg-white/90 p-3.5 shadow-2xs">
                          <div className="flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-amber-600">
                            <Flame className="h-3.5 w-3.5" />
                            Best Streak
                          </div>
                          <p className="mt-1 font-mono text-2xl font-black text-slate-900">{wardrobe.best_streak}d</p>
                        </div>
                        <div className="col-span-2 rounded-2xl border border-emerald-100 bg-white/90 p-3.5 shadow-2xs sm:col-span-1">
                          <div className="flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-600">
                            <Award className="h-3.5 w-3.5" />
                            Collection
                          </div>
                          <p className="mt-1 font-mono text-2xl font-black text-slate-900">
                            {unlockedItems}/{totalItems}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </Card>

                {/* Outfits Visual Gallery */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">
                      Outfits Collection
                    </h3>
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-indigo-700">
                      {wardrobe.outfits.filter((o) => o.unlocked).length}/{wardrobe.outfits.length} unlocked
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                    {wardrobe.outfits.map((o) => {
                      const active = wardrobe.equipped_outfit === o.id;
                      const meta = unlockProgressMeta(o, wardrobe.total_xp, wardrobe.best_streak);
                      return (
                        <button
                          key={o.id}
                          type="button"
                          disabled={!o.unlocked}
                          onClick={() => handleEquip("outfit", o.id)}
                          className={`group relative flex flex-col items-center rounded-2xl border p-3.5 text-center transition-all ${
                            active
                              ? "border-indigo-500 bg-gradient-to-b from-indigo-50/90 to-white shadow-md shadow-indigo-500/15 ring-2 ring-indigo-500/20"
                              : o.unlocked
                              ? "border-slate-200 bg-white hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
                              : "cursor-not-allowed border-slate-200/80 bg-slate-50/80"
                          }`}
                        >
                          {active ? (
                            <span className="absolute right-2.5 top-2.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 text-white">
                              <Check className="h-3 w-3" />
                            </span>
                          ) : !o.unlocked ? (
                            <span className="absolute right-2.5 top-2.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-slate-500">
                              <Lock className="h-3 w-3" />
                            </span>
                          ) : null}

                          <div
                            className={`rounded-full p-1 transition-transform ${
                              o.unlocked ? "bg-sky-50/70 group-hover:scale-105" : "opacity-55 grayscale"
                            }`}
                          >
                            <SingaariAvatar
                              expression={active ? "cheering" : "happy"}
                              outfit={o.id}
                              accessory={wardrobe.equipped_accessory}
                              size={68}
                            />
                          </div>

                          <p className="mt-2.5 text-xs font-extrabold text-slate-900">{o.name}</p>
                          <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-slate-500">
                            {o.description}
                          </p>

                          <div className="mt-3 w-full">
                            {active ? (
                              <span className="block rounded-lg bg-indigo-600 py-1 text-[10.5px] font-bold text-white">
                                Equipped
                              </span>
                            ) : o.unlocked ? (
                              <span className="block rounded-lg border border-indigo-200 bg-indigo-50/70 py-1 text-[10.5px] font-bold text-indigo-700 group-hover:bg-indigo-600 group-hover:text-white">
                                Equip
                              </span>
                            ) : (
                              <div className="space-y-1">
                                <div className="h-1.5 overflow-hidden rounded-full bg-slate-200">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-sky-400"
                                    style={{ width: `${meta.pct}%` }}
                                  />
                                </div>
                                <span className="block font-mono text-[10px] font-bold text-slate-500">
                                  {meta.label}
                                </span>
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Accessories Visual Gallery */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">
                      Accessories Collection
                    </h3>
                    <span className="rounded-full bg-sky-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-sky-700">
                      {wardrobe.accessories.filter((a) => a.unlocked).length}/{wardrobe.accessories.length} unlocked
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                    {wardrobe.accessories.map((a) => {
                      const active = wardrobe.equipped_accessory === a.id;
                      const meta = unlockProgressMeta(a, wardrobe.total_xp, wardrobe.best_streak);
                      return (
                        <button
                          key={a.id}
                          type="button"
                          disabled={!a.unlocked}
                          onClick={() => handleEquip("accessory", a.id)}
                          className={`group relative flex flex-col items-center rounded-2xl border p-3.5 text-center transition-all ${
                            active
                              ? "border-sky-500 bg-gradient-to-b from-sky-50/90 to-white shadow-md shadow-sky-500/15 ring-2 ring-sky-500/20"
                              : a.unlocked
                              ? "border-slate-200 bg-white hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md"
                              : "cursor-not-allowed border-slate-200/80 bg-slate-50/80"
                          }`}
                        >
                          {active ? (
                            <span className="absolute right-2.5 top-2.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-sky-600 text-white">
                              <Check className="h-3 w-3" />
                            </span>
                          ) : !a.unlocked ? (
                            <span className="absolute right-2.5 top-2.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-slate-500">
                              <Lock className="h-3 w-3" />
                            </span>
                          ) : null}

                          <div
                            className={`rounded-full p-1 transition-transform ${
                              a.unlocked ? "bg-indigo-50/60 group-hover:scale-105" : "opacity-55 grayscale"
                            }`}
                          >
                            <SingaariAvatar
                              expression={active ? "happy" : "neutral"}
                              outfit={wardrobe.equipped_outfit}
                              accessory={a.id}
                              size={68}
                            />
                          </div>

                          <p className="mt-2.5 text-xs font-extrabold text-slate-900">{a.name}</p>
                          <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-slate-500">
                            {a.description}
                          </p>

                          <div className="mt-3 w-full">
                            {active ? (
                              <span className="block rounded-lg bg-sky-600 py-1 text-[10.5px] font-bold text-white">
                                Equipped
                              </span>
                            ) : a.unlocked ? (
                              <span className="block rounded-lg border border-sky-200 bg-sky-50/70 py-1 text-[10.5px] font-bold text-sky-700 group-hover:bg-sky-600 group-hover:text-white">
                                Equip
                              </span>
                            ) : (
                              <div className="space-y-1">
                                <div className="h-1.5 overflow-hidden rounded-full bg-slate-200">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-sky-500 to-indigo-400"
                                    style={{ width: `${meta.pct}%` }}
                                  />
                                </div>
                                <span className="block font-mono text-[10px] font-bold text-slate-500">
                                  {meta.label}
                                </span>
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>
            );
          })()}

          {/* Growth Studio Bento Grid */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Custom Milestones */}
            <Card className="overflow-hidden rounded-3xl border-indigo-200/75 p-0 shadow-sm">
              <div className="flex items-center justify-between border-b border-indigo-100 bg-gradient-to-r from-indigo-50/80 to-white px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-2xs">
                    <Target className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">Custom Milestones</h3>
                    <p className="text-[11px] text-slate-500">Set personal targets for solves, streaks, or XP</p>
                  </div>
                </div>
                <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-indigo-800">
                  {milestones.length}
                </span>
              </div>
              <div className="p-5">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!msForm.title.trim()) return;
                    await singaariApi.createMilestone(msForm);
                    setMsForm({ title: "", target_metric: "total_solved", target_value: 20 });
                    const r = await singaariApi.listMilestones();
                    setMilestones(r.milestones || []);
                    addToast("Milestone added.", "success");
                  }}
                  className="flex flex-wrap gap-2"
                >
                  <input
                    type="text"
                    placeholder="e.g. Solve 25 Java problems"
                    value={msForm.title}
                    onChange={(e) => setMsForm((p) => ({ ...p, title: e.target.value }))}
                    className="min-w-[150px] flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 focus:border-indigo-400 focus:bg-white focus:outline-none"
                  />
                  <select
                    value={msForm.target_metric}
                    onChange={(e) => setMsForm((p) => ({ ...p, target_metric: e.target.value }))}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-xs font-semibold text-slate-700 focus:border-indigo-400 focus:bg-white focus:outline-none"
                  >
                    <option value="total_solved">Solved</option>
                    <option value="streak">Streak</option>
                    <option value="xp">XP</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={msForm.target_value}
                    onChange={(e) => setMsForm((p) => ({ ...p, target_value: Number(e.target.value) || 1 }))}
                    className="w-16 rounded-xl border border-slate-200 bg-slate-50/70 px-2 py-2 text-center font-mono text-xs font-bold text-slate-900 focus:border-indigo-400 focus:bg-white focus:outline-none"
                  />
                  <Button type="submit" size="sm">
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </Button>
                </form>

                <div className="mt-4 space-y-2.5">
                  {milestones.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 p-4 text-center text-xs text-slate-500">
                      No custom milestones yet. Create one to track a personal challenge.
                    </p>
                  ) : (
                    milestones.map((m) => {
                      const pct = Math.min(100, Math.round(((m.current_value || 0) / Math.max(1, m.target_value || 1)) * 100));
                      return (
                        <div
                          key={m.id}
                          className={`rounded-2xl border p-3.5 transition-colors ${
                            m.is_achieved
                              ? "border-emerald-200 bg-emerald-50/50"
                              : "border-slate-200/80 bg-white"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-xs font-extrabold text-slate-900">{m.title}</p>
                              <p className="mt-0.5 font-mono text-[11px] font-semibold text-slate-500">
                                {m.current_value}/{m.target_value} {m.target_metric.replace("_", " ")} ({pct}%)
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              {m.is_achieved && <Badge variant="success">Achieved</Badge>}
                              <button
                                type="button"
                                aria-label={`Delete milestone ${m.title}`}
                                onClick={async () => {
                                  await singaariApi.deleteMilestone(m.id);
                                  const r = await singaariApi.listMilestones();
                                  setMilestones(r.milestones || []);
                                }}
                                className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                m.is_achieved
                                  ? "bg-emerald-500"
                                  : "bg-gradient-to-r from-indigo-500 to-sky-400"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </Card>

            {/* Daily Reflection */}
            <Card className="overflow-hidden rounded-3xl border-sky-200/75 p-0 shadow-sm">
              <div className="flex items-center justify-between border-b border-sky-100 bg-gradient-to-r from-sky-50/80 to-white px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-sky-600 text-white shadow-2xs">
                    <BookOpen className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">Quick Reflection</h3>
                    <p className="text-[11px] text-slate-500">Capture what clicked today in two short lines</p>
                  </div>
                </div>
                <span className="rounded-full bg-sky-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-sky-800">
                  {reflections.length}
                </span>
              </div>
              <div className="p-5">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!reflForm.learned_note.trim() && !reflForm.stuck_note.trim()) return;
                    await singaariApi.addReflection({ date_key: getLocalDateKey(), ...reflForm });
                    setReflForm({ learned_note: "", stuck_note: "", next_step_note: "" });
                    addToast("Reflection saved.", "success");
                    const r = await singaariApi.listReflections();
                    setReflections(r.reflections || []);
                  }}
                  className="space-y-2.5"
                >
                  <input
                    type="text"
                    placeholder="One concept that clicked today"
                    value={reflForm.learned_note}
                    onChange={(e) => setReflForm((p) => ({ ...p, learned_note: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs text-slate-900 focus:border-sky-400 focus:bg-white focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="One spot where I want to improve"
                    value={reflForm.stuck_note}
                    onChange={(e) => setReflForm((p) => ({ ...p, stuck_note: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs text-slate-900 focus:border-sky-400 focus:bg-white focus:outline-none"
                  />
                  <Button type="submit" size="sm">Save Reflection</Button>
                </form>
                <div className="mt-4 space-y-2">
                  {reflections.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 p-4 text-center text-xs text-slate-500">
                      Your study journal is empty. Write one short note after solving today.
                    </p>
                  ) : (
                    reflections.slice(0, 3).map((r) => (
                      <div key={r.id} className="rounded-2xl border border-sky-100 bg-sky-50/40 px-3.5 py-2.5 text-xs">
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-sky-700">
                          {r.date_key}
                        </p>
                        {r.learned_note && (
                          <p className="mt-1 font-semibold text-slate-800">{r.learned_note}</p>
                        )}
                        {r.stuck_note && (
                          <p className="mt-0.5 text-[11px] text-slate-600">Focus next: {r.stuck_note}</p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </Card>

            {/* Study Plans */}
            <Card className="overflow-hidden rounded-3xl border-emerald-200/75 p-0 shadow-sm">
              <div className="flex items-center justify-between border-b border-emerald-100 bg-gradient-to-r from-emerald-50/80 to-white px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-2xs">
                    <CalendarDays className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">Study Plans</h3>
                    <p className="text-[11px] text-slate-500">Keep your short-term focus topics organized</p>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-800">
                  {plans.length}
                </span>
              </div>
              <div className="p-5">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!planTitle.trim()) return;
                    await singaariApi.createStudyPlan({ title: planTitle.trim(), focus_track: "both", items: [] });
                    setPlanTitle("");
                    const r = await singaariApi.listStudyPlans();
                    setPlans(r.plans || []);
                    addToast("Study plan added.", "success");
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    placeholder="e.g. Finish SQL Joins by Friday"
                    value={planTitle}
                    onChange={(e) => setPlanTitle(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs text-slate-900 focus:border-emerald-400 focus:bg-white focus:outline-none"
                  />
                  <Button type="submit" size="sm">
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </Button>
                </form>
                <div className="mt-4 space-y-2">
                  {plans.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 p-4 text-center text-xs text-slate-500">
                      No study plans added yet. Outline your next topic goal above.
                    </p>
                  ) : (
                    plans.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs shadow-2xs"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                          <span className="truncate font-bold text-slate-800">{p.title}</span>
                        </div>
                        <button
                          type="button"
                          aria-label={`Delete plan ${p.title}`}
                          onClick={async () => {
                            await singaariApi.deleteStudyPlan(p.id);
                            const r = await singaariApi.listStudyPlans();
                            setPlans(r.plans || []);
                          }}
                          className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </Card>

            {/* Feedback for Singaari */}
            <Card className="overflow-hidden rounded-3xl border-amber-200/75 p-0 shadow-sm">
              <div className="flex items-center justify-between border-b border-amber-100 bg-gradient-to-r from-amber-50/80 to-white px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500 text-white shadow-2xs">
                    <Star className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">Share Feedback</h3>
                    <p className="text-[11px] text-slate-500">Help shape Singaari into an even better study buddy</p>
                  </div>
                </div>
              </div>
              <div className="p-5">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await singaariApi.submitFeedback(feedback);
                    setFeedback({ category: "helpful", rating: 5, comment: "" });
                    addToast("Thank you for sharing feedback.", "success");
                  }}
                  className="space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { id: "helpful", label: "Helpful" },
                        { id: "tone", label: "Tone" },
                        { id: "bug", label: "Issue" },
                        { id: "general", label: "General" },
                      ].map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setFeedback((p) => ({ ...p, category: cat.id }))}
                          className={`rounded-full border px-3 py-1 text-[11px] font-bold transition-colors ${
                            feedback.category === cat.id
                              ? "border-amber-400 bg-amber-100 text-amber-900"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>
                    <div className="inline-flex items-center gap-0.5" role="group" aria-label="Rating out of 5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          aria-label={`Rate ${n} out of 5`}
                          onClick={() => setFeedback((p) => ({ ...p, rating: n }))}
                          className="rounded-md p-1 transition-transform hover:scale-110"
                        >
                          <Star
                            className={`h-4 w-4 ${
                              n <= feedback.rating
                                ? "fill-amber-400 text-amber-400"
                                : "text-slate-300"
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    placeholder="What do you love or what should Singaari improve next?"
                    value={feedback.comment}
                    onChange={(e) => setFeedback((p) => ({ ...p, comment: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs text-slate-900 focus:border-amber-400 focus:bg-white focus:outline-none"
                  />
                  <Button type="submit" size="sm">Send Feedback</Button>
                </form>
              </div>
            </Card>
          </div>
        </div>
      )}
    </PortalLayout>
  );
}
