import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Moon, Play, RotateCcw, Sun } from "lucide-react";
import SingaariAvatar from "../../singaari/SingaariAvatar";
import { AVATAR_STATES, EMOTION_IDS } from "../../singaari/avatarStates";
import { ACTION_IDS, SINGAARI_ACTIONS, runActionSequence } from "../../singaari/actions";
import { getEmotionLine } from "../../singaari/MotivationEngine";
import {
  applyEmotionEvent,
  applyFeel,
  createEmotionEngineState,
  tickEmotionEngine,
} from "../../singaari/emotionEngine";

const SIM_EVENTS = [
  { id: "app_opened_first_time", label: "First App Open" },
  { id: "daily_first_visit", label: "Daily Visit" },
  { id: "tour_step_changed", label: "Tour Step (Point)" },
  { id: "tour_completed", label: "Tour Completed" },
  { id: "goal_set", label: "Goal Set" },
  { id: "goal_unit_completed", label: "Goal Unit Done", payload: { remaining: 2 } },
  { id: "goal_halfway", label: "Goal Halfway" },
  { id: "goal_completed", label: "Goal Completed" },
  { id: "code_run_success", label: "Code Run OK" },
  { id: "code_compile_error", label: "Java Error (Ladder)" },
  { id: "sql_syntax_error", label: "SQL Error (Ladder)" },
  { id: "tests_failed", label: "Tests Failed" },
  { id: "solved_first_attempt", label: "Solved First Try" },
  { id: "solved_after_many_attempts", label: "Solved Persistent" },
  { id: "streak_milestone", label: "Streak Milestone" },
  { id: "streak_at_risk", label: "Streak At Risk" },
  { id: "missed_yesterday", label: "Missed Yesterday" },
  { id: "three_plus_missed_days", label: "3+ Missed Days" },
  { id: "unexpected_win", label: "Surprised -> Proud" },
  { id: "match_won", label: "Match Won" },
  { id: "match_lost", label: "Match Lost" },
  { id: "match_invite_received", label: "Match Invite" },
  { id: "mood_tired", label: "Mood: Tired" },
  { id: "mood_good", label: "Mood: Good" },
  { id: "user_typing_in_chat", label: "Typing In Chat" },
  { id: "message_sent", label: "Message Sent" },
  { id: "reply_streaming", label: "Reply Streaming" },
  { id: "reply_done", label: "Reply Done" },
  { id: "user_thanks_her", label: "User Thanks Her" },
  { id: "llm_unavailable", label: "LLM Unavailable" },
  { id: "focus_mode_start", label: "Focus Start" },
  { id: "focus_mode_end", label: "Focus End (25m)", payload: { minutes: 25 } },
  { id: "late_night_session", label: "Late Night" },
  { id: "idle_long", label: "Idle Long" },
  { id: "weekend_or_friday", label: "Friday / Weekend" },
];

export default function SingaariEmotionsPage() {
  const [darkPreview, setDarkPreview] = useState(false);
  const [tanglish, setTanglish] = useState(false);
  const [expressiveness, setExpressiveness] = useState("full");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [simHour, setSimHour] = useState(11);
  const [svgBytes, setSvgBytes] = useState(0);
  const [selectedAction, setSelectedAction] = useState("wave");
  const [actionTick, setActionTick] = useState(0);
  const [lastOutcome, setLastOutcome] = useState("Ready");
  const [cardReplayMap, setCardReplayMap] = useState({});
  const [sequenceRunning, setSequenceRunning] = useState(false);

  const [engine, setEngine] = useState(() =>
    createEmotionEngineState({ now: Date.now(), hour: 11 })
  );
  const engineRef = useRef(engine);
  const measureRef = useRef(null);
  const stopSeqRef = useRef(null);

  useEffect(() => {
    engineRef.current = engine;
  }, [engine]);

  // Keep expressiveness synced with simulator engine
  useEffect(() => {
    setEngine((prev) => ({ ...prev, expressiveness }));
  }, [expressiveness]);

  // Single ticker for simulator continuity bridge, follow-ups, and expiry
  useEffect(() => {
    const id = window.setInterval(() => {
      const next = tickEmotionEngine(engineRef.current, Date.now());
      if (next !== engineRef.current) {
        engineRef.current = next;
        setEngine(next);
      }
    }, 200);
    return () => window.clearInterval(id);
  }, []);

  // Measure rendered avatar SVG byte size (< 30 KB budget)
  useEffect(() => {
    const el = measureRef.current?.querySelector("svg");
    if (!el) return;
    const bytes = new TextEncoder().encode(el.outerHTML).length;
    setSvgBytes(bytes);
  }, [engine.currentEmotion, engine.intensity, selectedAction]);

  useEffect(() => {
    return () => {
      stopSeqRef.current?.();
    };
  }, []);

  const emotionLines = useMemo(() => {
    const map = {};
    for (const id of EMOTION_IDS) {
      map[id] = {
        1: getEmotionLine(id, 1, tanglish, { streak: 7, done: 2, left: 1, name: "Friend" }).text,
        2: getEmotionLine(id, 2, tanglish, { streak: 7, done: 2, left: 1, name: "Friend" }).text,
        3: getEmotionLine(id, 3, tanglish, { streak: 7, done: 2, left: 1, name: "Friend" }).text,
      };
    }
    return map;
  }, [tanglish]);

  const triggerEvent = (ev) => {
    const now = Date.now();
    const res = applyEmotionEvent(engineRef.current, ev.id, ev.payload || {}, {
      now,
      hour: simHour,
    });
    engineRef.current = res.state;
    setEngine(res.state);
    setLastOutcome(
      res.accepted
        ? `${ev.id} -> ${res.state.currentEmotion} (intensity ${res.state.intensity})`
        : `${ev.id} suppressed (${res.blockedBy || "rule"})`
    );
  };

  const triggerManualFeel = (emotion, intensity) => {
    const now = Date.now();
    const res = applyFeel(engineRef.current, emotion, {
      intensity,
      hour: simHour,
      now,
      force: true,
    });
    engineRef.current = res.state;
    setEngine(res.state);
    setLastOutcome(`Manual -> ${res.state.currentEmotion} (intensity ${res.state.intensity})`);
  };

  const resetSimulator = () => {
    const fresh = {
      ...createEmotionEngineState({ now: Date.now(), hour: simHour }),
      expressiveness,
    };
    engineRef.current = fresh;
    setEngine(fresh);
    setLastOutcome("Simulator reset");
  };

  const playDemoSequence = () => {
    stopSeqRef.current?.();
    setSequenceRunning(true);
    stopSeqRef.current = runActionSequence(
      ["wave", "head_tilt", "thumbs_up", "clap_soft", "nod"],
      (actId) => {
        setSelectedAction(actId);
        setActionTick((t) => t + 1);
      },
      () => setSequenceRunning(false)
    );
  };

  const liveLine = getEmotionLine(
    engine.currentEmotion,
    engine.intensity,
    tanglish,
    { streak: 7, done: 2, left: 1, name: "Friend" }
  ).text;

  const kb = (svgBytes / 1024).toFixed(2);
  const underBudget = svgBytes > 0 && svgBytes < 30 * 1024;

  const shellClass = darkPreview
    ? "min-h-screen bg-slate-950 text-slate-100"
    : "min-h-screen bg-slate-50 text-slate-900";
  const cardClass = darkPreview
    ? "rounded-2xl border border-slate-800 bg-slate-900/90 shadow-sm"
    : "rounded-2xl border border-slate-200/90 bg-white shadow-sm";
  const mutedClass = darkPreview ? "text-slate-400" : "text-slate-500";
  const chipIdleClass = darkPreview
    ? "border-slate-700 bg-slate-800 text-slate-200 hover:border-indigo-400"
    : "border-slate-200 bg-white text-slate-700 hover:border-indigo-400 hover:text-indigo-700";

  return (
    <div className={shellClass}>
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Top Bar */}
        <header className={`${cardClass} flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5`}>
          <div className="min-w-0">
            <Link
              to="/student/singaari"
              className={`inline-flex items-center gap-1.5 text-xs font-bold ${mutedClass} hover:text-indigo-500`}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Singaari Studio
            </Link>
            <h1 className="mt-1 text-xl font-extrabold tracking-tight sm:text-2xl">
              Singaari Emotion and Action System
            </h1>
            <p className={`text-xs sm:text-sm ${mutedClass}`}>
              Preview all 21 emotions across intensities 1, 2, and 3, all 28 reusable actions, and live event rules.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Avatar byte budget */}
            <span
              className={`inline-flex items-center rounded-xl border px-3 py-1.5 font-mono text-xs font-bold ${
                underBudget
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : "border-amber-300 bg-amber-50 text-amber-800"
              }`}
            >
              SVG: {kb} KB / 30 KB
            </span>

            {/* English / Tanglish */}
            <div className={`inline-flex rounded-xl border p-0.5 ${darkPreview ? "border-slate-700 bg-slate-800" : "border-slate-200 bg-slate-100"}`}>
              <button
                type="button"
                onClick={() => setTanglish(false)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                  !tanglish ? "bg-indigo-600 text-white" : mutedClass
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setTanglish(true)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                  tanglish ? "bg-indigo-600 text-white" : mutedClass
                }`}
              >
                Tanglish
              </button>
            </div>

            {/* Expressiveness */}
            <select
              aria-label="Expressiveness level"
              value={expressiveness}
              onChange={(e) => setExpressiveness(e.target.value)}
              className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold ${
                darkPreview
                  ? "border-slate-700 bg-slate-800 text-slate-100"
                  : "border-slate-200 bg-white text-slate-800"
              }`}
            >
              <option value="full">Expressiveness: Full</option>
              <option value="gentle">Expressiveness: Gentle</option>
              <option value="minimal">Expressiveness: Minimal</option>
            </select>

            {/* Reduced motion */}
            <button
              type="button"
              onClick={() => setReducedMotion((v) => !v)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                reducedMotion
                  ? "border-indigo-500 bg-indigo-600 text-white"
                  : chipIdleClass
              }`}
            >
              {reducedMotion ? "Reduced Motion: On" : "Reduced Motion: Off"}
            </button>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={() => setDarkPreview((v) => !v)}
              aria-label="Toggle light or dark preview"
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${chipIdleClass}`}
            >
              {darkPreview ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              {darkPreview ? "Light" : "Dark"}
            </button>
          </div>
        </header>

        {/* Live Event Simulator */}
        <section className={`${cardClass} grid gap-6 p-5 lg:grid-cols-12`}>
          <div className="flex flex-col items-center justify-center rounded-2xl border border-indigo-200/60 bg-gradient-to-br from-indigo-500/10 via-transparent to-sky-500/10 p-6 text-center lg:col-span-4">
            <div ref={measureRef}>
              <SingaariAvatar
                expression={engine.currentEmotion}
                intensity={engine.intensity}
                action={engine.activeAction}
                expressiveness={expressiveness}
                reducedMotion={reducedMotion}
                size={132}
                announce={engine.announceText}
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
              <span className="rounded-full bg-indigo-600 px-3 py-0.5 text-xs font-extrabold text-white">
                {engine.currentEmotion}
              </span>
              <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${chipIdleClass}`}>
                Intensity {engine.intensity}
              </span>
              {engine.activeAction && (
                <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${chipIdleClass}`}>
                  {engine.activeAction}
                </span>
              )}
            </div>
            <p className={`mt-3 min-h-[2.5rem] max-w-xs text-xs font-medium leading-relaxed ${mutedClass}`}>
              {liveLine || "Select any event to inspect Singaari's response."}
            </p>
            <div className="mt-3 grid w-full grid-cols-2 gap-2 text-left text-[11px]">
              <div className={`rounded-xl border p-2 ${darkPreview ? "border-slate-700 bg-slate-800/70" : "border-slate-200 bg-white/80"}`}>
                <div className={mutedClass}>Base mood</div>
                <div className="font-bold">{engine.baseMood}</div>
              </div>
              <div className={`rounded-xl border p-2 ${darkPreview ? "border-slate-700 bg-slate-800/70" : "border-slate-200 bg-white/80"}`}>
                <div className={mutedClass}>Error streak</div>
                <div className="font-bold">
                  {engine.consecutiveErrors} {engine.offerHint ? "(hint offered)" : ""}
                </div>
              </div>
              <div className={`col-span-2 rounded-xl border p-2 ${darkPreview ? "border-slate-700 bg-slate-800/70" : "border-slate-200 bg-white/80"}`}>
                <div className={mutedClass}>Last status</div>
                <div className="truncate font-mono text-[10.5px] font-bold">{lastOutcome}</div>
              </div>
              <div className={`col-span-2 rounded-xl border p-2 ${darkPreview ? "border-slate-700 bg-slate-800/70" : "border-slate-200 bg-white/80"}`}>
                <div className={mutedClass}>Recent memory (last 3)</div>
                <div className="font-mono text-[10.5px] font-bold">
                  {engine.lastEmotions?.length ? engine.lastEmotions.join(" -> ") : "none"}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-3 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold">Event Simulator</h2>
                <p className={`text-xs ${mutedClass}`}>
                  Click Java/SQL Error 3 times in a row to test the ladder. Switch clock to 1 AM to see caring override.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSimHour((h) => (h === 11 ? 1 : 11))}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                    simHour === 1
                      ? "border-amber-400 bg-amber-100 text-amber-900"
                      : chipIdleClass
                  }`}
                >
                  Simulated Hour: {simHour === 1 ? "01:00 (Very Late)" : "11:00 (Day)"}
                </button>
                <button
                  type="button"
                  onClick={resetSimulator}
                  className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold ${chipIdleClass}`}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {SIM_EVENTS.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => triggerEvent(ev)}
                  className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${chipIdleClass}`}
                >
                  {ev.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Action Library Tester */}
        <section className={`${cardClass} p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold">
                Action Library ({ACTION_IDS.length} Reusable Motions)
              </h2>
              <p className={`text-xs ${mutedClass}`}>
                Each action animates transform and opacity only and honors reduced motion.
              </p>
            </div>
            <button
              type="button"
              disabled={sequenceRunning}
              onClick={playDemoSequence}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {sequenceRunning ? "Playing Sequence..." : "Play Sample Sequence"}
            </button>
          </div>

          <div className="mt-4 grid gap-5 lg:grid-cols-12">
            <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/70 bg-indigo-500/5 p-4 text-center lg:col-span-3">
              <SingaariAvatar
                key={`${selectedAction}_${actionTick}`}
                expression="happy"
                intensity={2}
                action={selectedAction}
                expressiveness={expressiveness}
                reducedMotion={reducedMotion}
                size={96}
              />
              <p className="mt-2 text-sm font-extrabold">
                {SINGAARI_ACTIONS[selectedAction]?.label || selectedAction}
              </p>
              <p className={`font-mono text-[10.5px] ${mutedClass}`}>
                {SINGAARI_ACTIONS[selectedAction]?.durationMs} ms |{" "}
                {SINGAARI_ACTIONS[selectedAction]?.reducedMotion}
              </p>
              <p className={`mt-1 text-[10.5px] ${mutedClass}`}>
                Layers: {(SINGAARI_ACTIONS[selectedAction]?.layers || []).join(", ")}
              </p>
            </div>

            <div className="flex flex-wrap content-start gap-1.5 lg:col-span-9">
              {ACTION_IDS.map((actId) => {
                const active = selectedAction === actId;
                return (
                  <button
                    key={actId}
                    type="button"
                    onClick={() => {
                      setSelectedAction(actId);
                      setActionTick((t) => t + 1);
                    }}
                    className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                      active
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : chipIdleClass
                    }`}
                  >
                    {actId}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* All 21 Emotions Grid (Intensity 1 / 2 / 3) */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold">
              Emotion Catalogue ({EMOTION_IDS.length} Emotions x 3 Intensities)
            </h2>
            <p className={`text-xs ${mutedClass}`}>
              Language: {tanglish ? "Tanglish (Latin script)" : "English"} | Zero emojis
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {EMOTION_IDS.map((emotionId) => {
              const meta = AVATAR_STATES[emotionId];
              const replayKey = cardReplayMap[emotionId] || 0;
              return (
                <article key={emotionId} className={`${cardClass} flex flex-col justify-between p-4`}>
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold">{meta.label}</h3>
                        <p className={`font-mono text-[10px] ${mutedClass}`}>
                          {emotionId} | brows:{meta.brows} | prop:{meta.prop}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCardReplayMap((prev) => ({
                            ...prev,
                            [emotionId]: (prev[emotionId] || 0) + 1,
                          }));
                          triggerManualFeel(emotionId, 2);
                        }}
                        className={`rounded-lg border px-2 py-1 text-[10px] font-bold ${chipIdleClass}`}
                      >
                        Test
                      </button>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2">
                      {[1, 2, 3].map((lvl) => (
                        <div
                          key={lvl}
                          className={`flex flex-col items-center rounded-xl border p-2 ${
                            darkPreview
                              ? "border-slate-800 bg-slate-950/60"
                              : "border-slate-100 bg-slate-50/80"
                          }`}
                        >
                          <SingaariAvatar
                            key={`${emotionId}_${lvl}_${replayKey}`}
                            expression={emotionId}
                            intensity={lvl}
                            action={meta.defaultAction}
                            expressiveness={expressiveness}
                            reducedMotion={reducedMotion}
                            size={56}
                          />
                          <span className={`mt-1 text-[10px] font-bold ${mutedClass}`}>
                            Level {lvl}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className={`mt-3 space-y-1 border-t pt-2.5 text-[11px] leading-snug ${darkPreview ? "border-slate-800" : "border-slate-100"}`}>
                    <p>
                      <span className="font-bold text-indigo-500">L1:</span>{" "}
                      {emotionLines[emotionId]?.[1]}
                    </p>
                    <p>
                      <span className="font-bold text-sky-500">L3:</span>{" "}
                      {emotionLines[emotionId]?.[3]}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
