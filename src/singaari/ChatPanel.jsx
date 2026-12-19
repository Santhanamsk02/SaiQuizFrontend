import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Code2,
  Compass,
  Menu,
  MoonStar,
  Send,
  Settings,
  Square,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import SingaariAvatar from "./SingaariAvatar";
import StudyTimer from "./StudyTimer";
import { matchIntent } from "./IntentRouter";
import { getFallbackText, getTimePeriod } from "./MotivationEngine";
import { sanitizeSingaariText, sanitizeStreamChunk } from "./sanitizer";
import { getStoredToken } from "../services/api";
import { singaariBus } from "./eventBus";
import { detectUserSentiment } from "./sentimentCheck";
import { useSingaari } from "./SingaariContext";

function renderFormattedMessage(text) {
  const safe = sanitizeSingaariText(text);
  const parts = safe.split(/(```[\s\S]*?```)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("```") && part.endsWith("```")) {
      const inner = part.slice(3, -3);
      const newlineIdx = inner.indexOf("\n");
      const lang = newlineIdx > -1 ? inner.slice(0, newlineIdx).trim() : "";
      const code = newlineIdx > -1 ? inner.slice(newlineIdx + 1) : inner;
      return (
        <pre
          key={idx}
          className="my-2 overflow-x-auto rounded-lg border border-slate-700 bg-slate-900 p-2.5 font-mono text-[11px] leading-relaxed text-sky-100"
        >
          {lang && (
            <div className="mb-1 text-[9px] font-bold uppercase tracking-wider text-sky-400">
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

function buildStreamUrl() {
  const base = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
  return `${base}/api/student/singaari/chat`;
}

/**
 * Conversational LLM-powered chat tab inside Singaari's panel.
 * Runs IntentRouter first for instant offline navigation & single-step tour launches.
 */
export default function ChatPanel({
  state,
  editorSnapshot,
  onOpenSettings,
  onStartTour,
  onSnooze,
  onClearHistory,
  onClosePanel,
  onTimerPhaseComplete,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { feel, emotionState, expressiveness } = useSingaari();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [insideCodeBlock, setInsideCodeBlock] = useState(false);
  const [userTyping, setUserTyping] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showTimer, setShowTimer] = useState(false);
  const [attachCode, setAttachCode] = useState(false);
  const [explainLevel, setExplainLevel] = useState("normal"); // "simple" | "normal" | "interview"

  const abortRef = useRef(null);
  const endRef = useRef(null);
  const lastTypingEmitRef = useRef(0);
  const isTanglish = Boolean(state?.settings?.tanglish_enabled);
  const langKey = isTanglish ? "ta" : "en";
  const hasCodeSnapshot = Boolean(editorSnapshot?.code && String(editorSnapshot.code).trim());
  const hasProblemSnapshot = Boolean(editorSnapshot?.problemTitle || editorSnapshot?.problemStatement);

  // Load persisted recent conversation on mount
  useEffect(() => {
    let active = true;
    const token = getStoredToken();
    if (!token) return undefined;
    const base = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
    fetch(`${base}/api/student/singaari/chat/history`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.messages) return;
        setMessages(
          data.messages.map((m, i) => ({
            id: `hist_${i}`,
            role: m.role,
            content: sanitizeSingaariText(m.content),
          }))
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, streaming]);

  const stopStreaming = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setStreaming(false);
  };

  const sendMessage = async (rawText, { includeCode = attachCode } = {}) => {
    const clean = sanitizeSingaariText(rawText, 1400);
    if (!clean || streaming) return;

    const userMsg = { id: `u_${Date.now()}`, role: "user", content: clean };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setUserTyping(false);
    setInsideCodeBlock(false);

    // Pre-check user message sentiment (English + Tanglish) so face reacts immediately
    const sentiment = detectUserSentiment(clean);
    if (sentiment?.emotion) {
      feel(sentiment.emotion, {
        intensity: sentiment.intensity || 2,
        reason: "user_sentiment",
        force: true,
      });
    } else {
      singaariBus.emit("message_sent");
    }

    // 1. Deterministic IntentRouter runs BEFORE the LLM (works offline too)
    // Skip IntentRouter when the student is asking for a hint/help on an active problem or sharing code.
    const asksForHint = /\b(hint|hints|clue|stuck|debug|fix|error|wrong|solve|approach|my code|my query|this problem|this question|this query)\b/i.test(clean);
    const shouldIncludeCode = Boolean(includeCode || (asksForHint && hasCodeSnapshot));
    const intent = !shouldIncludeCode && !asksForHint ? matchIntent(clean, isTanglish) : null;
    if (intent) {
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

    // 2. Call backend LLM Gateway with SSE streaming
    const assistantId = `a_${Date.now()}`;
    setMessages((prev) => [...prev, { id: assistantId, role: "assistant", content: "" }]);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    const g = state?.goal;
    const p = state?.progress;
    const ctx = {
      first_name: state?.settings?.nickname || undefined,
      current_page: location.pathname,
      time_of_day: getTimePeriod(),
      goal_summary: g
        ? `Java ${p?.java_solved || 0}/${g.java_target}, SQL ${p?.sql_solved || 0}/${g.sql_target}, MCQ ${p?.mcq_solved || 0}/${g.mcq_target}`
        : undefined,
      streak_days: state?.streak?.current_streak ?? 0,
      mood: g?.mood || undefined,
      ...(hasProblemSnapshot
        ? {
            problem_title: editorSnapshot.problemTitle ? String(editorSnapshot.problemTitle).slice(0, 180) : undefined,
            problem_statement: editorSnapshot.problemStatement ? String(editorSnapshot.problemStatement).slice(0, 2200) : undefined,
            problem_type: editorSnapshot.problemType || editorSnapshot.language || undefined,
            problem_topic: editorSnapshot.problemTopic ? String(editorSnapshot.problemTopic).slice(0, 110) : undefined,
            schema_summary: editorSnapshot.schemaSummary ? String(editorSnapshot.schemaSummary).slice(0, 1600) : undefined,
          }
        : {}),
      ...(shouldIncludeCode && hasCodeSnapshot
        ? {
            attached_code: String(editorSnapshot.code).slice(0, 3500),
            code_language: editorSnapshot.language || "java",
            last_error: editorSnapshot.lastError ? String(editorSnapshot.lastError).slice(0, 800) : undefined,
          }
        : {}),
    };
    setAttachCode(false);

    const historyPayload = messages
      .slice(-10)
      .filter((m) => m.content)
      .map((m) => ({ role: m.role, content: m.content }));

    try {
      const token = getStoredToken();
      const resp = await fetch(buildStreamUrl(), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message: clean,
          language: langKey,
          explain_level: explainLevel || undefined,
          context: ctx,
          history: historyPayload,
          stream: true,
        }),
        signal: controller.signal,
      });

      if (!resp.ok) {
        singaariBus.emit("llm_unavailable");
        const errBody = await resp.json().catch(() => ({}));
        const fallbackMsg =
          resp.status === 429
            ? errBody.detail || "You're sending messages quickly. Take a short pause and try again."
            : getFallbackText(isTanglish);
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, content: sanitizeSingaariText(fallbackMsg) } : m))
        );
        return;
      }

      const reader = resp.body?.getReader();
      if (!reader) {
        const data = await resp.json();
        if (data?.emotion) {
          feel(data.emotion, { reason: "llm_tag", force: true });
        }
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, content: sanitizeSingaariText(data?.text || getFallbackText(isTanglish)) } : m
          )
        );
        singaariBus.emit("reply_done");
        return;
      }

      const decoder = new TextDecoder();
      let buffer = "";
      let accumulated = "";
      let startedStreamEvent = false;
      let sawFallback = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() || "";

        for (const chunk of parts) {
          const line = chunk.trim();
          if (!line.startsWith("data:")) continue;
          try {
            const payload = JSON.parse(line.slice(5).trim());
            if (payload.emotion) {
              feel(payload.emotion, { reason: "llm_tag", force: true });
            }
            if (payload.fallback) {
              sawFallback = true;
              singaariBus.emit("llm_unavailable");
            }
            if (payload.token) {
              if (!startedStreamEvent && !sawFallback) {
                startedStreamEvent = true;
                singaariBus.emit("reply_streaming");
              }
              accumulated += sanitizeStreamChunk(payload.token);
              const fenceCount = (accumulated.match(/```/g) || []).length;
              setInsideCodeBlock(fenceCount % 2 === 1);
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, content: accumulated } : m))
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
            // Skip malformed SSE line
          }
        }
      }
      if (!sawFallback) {
        singaariBus.emit("reply_done");
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        singaariBus.emit("llm_unavailable");
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, content: getFallbackText(isTanglish) } : m))
        );
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
      setInsideCodeBlock(false);
    }
  };

  const handleClear = async () => {
    setMessages([]);
    setMenuOpen(false);
    await onClearHistory?.();
  };

  const activeEmotion = emotionState?.currentEmotion || "happy";
  const pose = streaming && insideCodeBlock
    ? "explaining"
    : streaming
    ? (activeEmotion === "neutral" || activeEmotion === "happy" ? "thinking" : activeEmotion)
    : userTyping
    ? "listening"
    : activeEmotion;

  return (
    <div className="flex h-full min-h-[360px] flex-col">
      {/* Compact chat control bar */}
      <div className="relative flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-3 py-2">
        <div className="flex items-center gap-2">
          <SingaariAvatar
            expression={pose}
            intensity={emotionState?.intensity || 1}
            action={insideCodeBlock ? null : emotionState?.activeAction || null}
            outfit={state?.settings?.equipped_outfit || "classic_hoodie"}
            accessory={state?.settings?.equipped_accessory || "pencil_bun"}
            speaking={streaming && !insideCodeBlock}
            gazeTarget={userTyping ? { x: 0, y: 1.8 } : null}
            expressiveness={expressiveness}
            size={32}
          />
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                streaming ? "animate-pulse bg-indigo-500" : userTyping ? "bg-sky-500" : "bg-emerald-500"
              }`}
            />
            {streaming ? "Thinking..." : userTyping ? "Listening..." : "Ready to help"}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Toggle focus timer"
            onClick={() => setShowTimer((s) => !s)}
            className={`rounded-lg border p-1.5 ${
              showTimer
                ? "border-sky-300 bg-sky-100 text-sky-800"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Timer className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            aria-label="Chat options menu"
            onClick={() => setMenuOpen((m) => !m)}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
          >
            <Menu className="h-3.5 w-3.5" />
          </button>
        </div>

        {menuOpen && (
          <div className="absolute right-2 top-11 z-20 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onStartTour?.(0);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Compass className="h-3.5 w-3.5 text-indigo-600" />
              Take the tour again
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenSettings?.();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Settings className="h-3.5 w-3.5 text-slate-500" />
              Settings
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onSnooze?.();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <MoonStar className="h-3.5 w-3.5 text-slate-500" />
              Snooze for today
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear chat history
            </button>
          </div>
        )}
      </div>

      {/* Optional Study Timer */}
      {showTimer && (
        <div className="border-b border-slate-100 p-2.5">
          <StudyTimer onPhaseComplete={onTimerPhaseComplete} />
        </div>
      )}

      {/* Explain it simply level strip */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-white px-3 py-1.5">
        <span className="text-[10.5px] font-bold text-slate-500">Explain style:</span>
        <div className="inline-flex overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-0.5">
          {[
            { id: "simple", label: "Simple" },
            { id: "normal", label: "Normal" },
            { id: "interview", label: "Interview" },
          ].map((lvl) => (
            <button
              key={lvl.id}
              type="button"
              onClick={() => setExplainLevel(lvl.id)}
              className={`rounded-lg px-2.5 py-0.5 text-[10px] font-bold transition-all ${
                explainLevel === lvl.id
                  ? "bg-white text-indigo-700 shadow-2xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {lvl.label}
            </button>
          ))}
        </div>
      </div>

      {/* Message Feed */}
      <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
        {messages.length === 0 && (
          <div className="rounded-2xl border border-sky-100 bg-sky-50/50 p-3.5 text-center">
            <p className="text-xs font-semibold text-slate-800">
              {isTanglish
                ? "Java, SQL, illa study plan pathi edhaavadhu kelunga."
                : "Ask about a Java concept, a tricky SQL query, or where to go next."}
            </p>
            <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
              {[
                "Show me how to run SQL",
                "Create a match",
                "Explain LEFT JOIN simply",
                "Where is the roadmap?",
              ].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => sendMessage(chip)}
                  className="rounded-full border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-50"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[88%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-2xs ${
                m.role === "user"
                  ? "rounded-br-sm bg-gradient-to-br from-indigo-600 to-sky-600 text-white"
                  : "rounded-bl-sm border border-slate-200/90 bg-white text-slate-800"
              }`}
            >
              {m.content ? (
                renderFormattedMessage(m.content)
              ) : (
                <span className="inline-flex items-center gap-1 py-0.5 text-slate-500">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-400" />
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-400" style={{ animationDelay: "120ms" }} />
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-400" style={{ animationDelay: "240ms" }} />
                </span>
              )}

              {(m.actionTo || m.tourStepIndex !== null && m.tourStepIndex !== undefined) && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {m.actionTo && (
                    <button
                      type="button"
                      onClick={() => {
                        onClosePanel?.();
                        navigate(m.actionTo);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-indigo-700"
                    >
                      {m.actionLabel || "Take me there"}
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  )}
                  {m.tourStepIndex !== null && m.tourStepIndex !== undefined && (
                    <button
                      type="button"
                      onClick={() => {
                        onClosePanel?.();
                        onStartTour?.(m.tourStepIndex);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-50"
                    >
                      Show me
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="border-t border-slate-100 bg-white p-2.5"
      >
        {(hasProblemSnapshot || hasCodeSnapshot) && (
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            {hasProblemSnapshot && (
              <span className="inline-flex max-w-full items-center gap-1 truncate rounded-lg border border-indigo-200 bg-indigo-50/80 px-2 py-1 text-[10.5px] font-bold text-indigo-800">
                Context: {String(editorSnapshot.problemTitle || "Active problem").slice(0, 38)}
                {editorSnapshot.problemType ? ` (${String(editorSnapshot.problemType).toUpperCase()})` : ""}
              </span>
            )}
            {hasCodeSnapshot && (
              <button
                type="button"
                onClick={() => setAttachCode((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  attachCode
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                    : "border-slate-200 bg-slate-50 text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                {attachCode ? "Code attached" : "Attach my code"}
                {attachCode && <X className="h-3 w-3" />}
              </button>
            )}
          </div>
        )}
        <div className="flex items-end gap-2">
          <textarea
            rows={1}
            maxLength={1400}
            value={input}
            onChange={(e) => {
              const val = e.target.value;
              setInput(val);
              const typing = Boolean(val.trim());
              setUserTyping(typing);
              if (typing) {
                const now = Date.now();
                if (now - lastTypingEmitRef.current > 1500) {
                  lastTypingEmitRef.current = now;
                  singaariBus.emit("user_typing_in_chat");
                }
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendMessage(input);
              }
            }}
            placeholder={
              isTanglish
                ? "Singaari kitta kelunga..."
                : "Ask Singaari anything about Java, SQL, or this site..."
            }
            aria-label="Message Singaari"
            className="max-h-24 flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
          {streaming ? (
            <button
              type="button"
              onClick={stopStreaming}
              aria-label="Stop response"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white hover:bg-rose-700"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label="Send message"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
