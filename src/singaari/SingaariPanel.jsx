import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Award,
  Bell,
  BellOff,
  CalendarDays,
  CheckCircle2,
  Code2,
  Compass,
  Crown,
  Database,
  ExternalLink,
  EyeOff,
  Flame,
  Lightbulb,
  MessageSquare,
  MoonStar,
  RotateCcw,
  Settings,
  Shield,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import SingaariAvatar from "./SingaariAvatar";
import ChatPanel from "./ChatPanel";
import { getDailyTip } from "./MotivationEngine";
import { sanitizeSingaariText } from "./sanitizer";
import { useSingaari } from "./SingaariContext";

function BadgeIcon({ name, className }) {
  if (name === "compass") return <Compass className={className} />;
  if (name === "code") return <Code2 className={className} />;
  if (name === "database") return <Database className={className} />;
  if (name === "flame") return <Flame className={className} />;
  if (name === "crown") return <Crown className={className} />;
  if (name === "check") return <CheckCircle2 className={className} />;
  if (name === "trophy") return <Trophy className={className} />;
  if (name === "star") return <Star className={className} />;
  return <Award className={className} />;
}

/**
 * Singaari study buddy drawer (floating bottom-right on desktop, full-height sheet on mobile).
 * Tabs: Chat (LLM + IntentRouter), Today, Badges (Weekly Summary + shelf), Settings.
 * Zero emojis or emoticons.
 */
export default function SingaariPanel({ open, initialTab = "chat", onClose }) {
  const navigate = useNavigate();
  const {
    state,
    editorSnapshot,
    expressiveness,
    hapticsEnabled,
    setExpressiveness,
    setHapticsEnabled,
    updateSettings,
    recordMood,
    resetGoals,
    openGoalModal,
    startTour,
    startSingleTourStep,
    snoozeToday,
    activateStreakFreeze,
    clearChatHistory,
    getWeeklySummaryMessage,
    notifyTimerPhase,
  } = useSingaari();

  const chatEnabled = state?.settings?.chat_enabled !== false;
  const [tab, setTab] = useState(initialTab === "chat" && !chatEnabled ? "today" : initialTab);
  const [confirmReset, setConfirmReset] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState(state?.settings?.nickname || "");
  const [weeklyMsg, setWeeklyMsg] = useState("");

  useEffect(() => {
    setNicknameDraft(state?.settings?.nickname || "");
  }, [state?.settings?.nickname]);

  useEffect(() => {
    if (!open || tab !== "summary") return undefined;
    let active = true;
    const lang = state?.settings?.tanglish_enabled ? "ta" : "en";
    getWeeklySummaryMessage?.(lang).then((res) => {
      if (active && res?.message) setWeeklyMsg(sanitizeSingaariText(res.message));
    });
    return () => {
      active = false;
    };
  }, [open, tab, state?.settings?.tanglish_enabled, getWeeklySummaryMessage]);

  if (!open || !state) return null;

  const { goal, progress, streak, xp, settings, recommendations, weekly_summary: summary } = state;
  const isTanglish = Boolean(settings?.tanglish_enabled);
  const tip = getDailyTip(goal?.date_key || "today", isTanglish);

  const handleNav = (to) => {
    onClose?.();
    navigate(to);
  };

  const handleNotificationToggle = async () => {
    const next = !settings.browser_notifications;
    if (next && typeof window !== "undefined" && "Notification" in window) {
      try {
        const perm = await window.Notification.requestPermission();
        if (perm !== "granted") {
          await updateSettings({ browser_notifications: false });
          return;
        }
      } catch {
        return;
      }
    }
    await updateSettings({ browser_notifications: next });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[112] flex items-end justify-end sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Singaari, your study buddy panel"
    >
      <div
        className="animate-fade-in fixed inset-0 bg-slate-900/35 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="animate-slide-in-right relative flex h-[100dvh] w-full flex-col overflow-hidden border border-indigo-200/80 bg-white shadow-2xl shadow-indigo-900/15 sm:h-[640px] sm:max-h-[88vh] sm:max-w-[420px] sm:rounded-3xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-indigo-100 bg-gradient-to-r from-indigo-50/90 via-white to-sky-50/90 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="rounded-full bg-white p-0.5 shadow-sm ring-1 ring-indigo-100">
              <SingaariAvatar
                expression={progress?.is_goal_complete ? "celebrating" : "happy"}
                outfit={settings?.equipped_outfit || "classic_hoodie"}
                accessory={settings?.equipped_accessory || "pencil_bun"}
                size={44}
                showRing={true}
                progressPct={progress?.completion_pct || 0}
              />
            </div>
            <div>
              <h2 className="text-sm font-extrabold tracking-tight text-slate-900">
                Singaari, your study buddy
              </h2>
              <p className="text-[11px] font-semibold text-indigo-700">
                Level {xp?.level || 1} | {xp?.total_xp || 0} XP | {streak?.current_streak || 0}d streak
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onClose?.();
                navigate("/student/singaari");
              }}
              title="Open full Singaari page"
              aria-label="Open full Singaari page"
              className="rounded-xl p-1.5 text-indigo-600 transition-colors hover:bg-indigo-50 hover:text-indigo-800"
            >
              <ExternalLink className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Singaari panel"
              className="rounded-xl p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tab Strip */}
        <div className="grid shrink-0 grid-cols-4 gap-1 border-b border-slate-100 bg-slate-50/80 p-1.5">
          {[
            { id: "chat", label: "Chat", icon: MessageSquare, hidden: !chatEnabled },
            { id: "today", label: "Today", icon: Sparkles },
            { id: "summary", label: "Badges", icon: Award },
            { id: "settings", label: "Settings", icon: Settings },
          ]
            .filter((item) => !item.hidden)
            .map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl px-2 py-1 text-[11px] font-bold transition-all ${
                    active
                      ? "bg-gradient-to-r from-indigo-600 to-sky-500 text-white shadow-sm shadow-indigo-500/20"
                      : "text-slate-500 hover:bg-white hover:text-indigo-700"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
        </div>

        {/* Body */}
        {tab === "chat" && chatEnabled ? (
          <div className="min-h-0 flex-1">
            <ChatPanel
              state={state}
              editorSnapshot={editorSnapshot}
              onOpenSettings={() => setTab("settings")}
              onStartTour={(idx = 0) => {
                onClose?.();
                if (idx > 0) startSingleTourStep(idx);
                else startTour(0);
              }}
              onSnooze={() => {
                snoozeToday();
                onClose?.();
              }}
              onClearHistory={clearChatHistory}
              onClosePanel={onClose}
              onTimerPhaseComplete={notifyTimerPhase}
            />
          </div>
        ) : (
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {tab === "today" && (
              <>
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-center">
                    <Flame className="mx-auto h-4 w-4 text-amber-500" />
                    <p className="mt-1 font-mono text-sm font-extrabold text-slate-900">
                      {streak?.current_streak || 0}d
                    </p>
                    <p className="text-[10px] font-bold text-amber-800">Streak</p>
                  </div>
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-2.5 text-center">
                    <Zap className="mx-auto h-4 w-4 text-indigo-500" />
                    <p className="mt-1 font-mono text-sm font-extrabold text-slate-900">
                      {xp?.total_xp || 0}
                    </p>
                    <p className="text-[10px] font-bold text-indigo-700">Total XP</p>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 text-center">
                    <CheckCircle2 className="mx-auto h-4 w-4 text-emerald-500" />
                    <p className="mt-1 font-mono text-sm font-extrabold text-slate-900">
                      {progress?.completion_pct || 0}%
                    </p>
                    <p className="text-[10px] font-bold text-emerald-700">Today</p>
                  </div>
                </div>

                {/* Mood Check-in (text-only options, zero emojis) */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                  <p className="mb-2 text-xs font-bold text-slate-800">
                    How are you feeling today?
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: "happy", label: "Good" },
                      { id: "neutral", label: "Okay" },
                      { id: "tired", label: "Tired" },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => recordMood(m.id)}
                        className={`flex min-h-[38px] items-center justify-center rounded-xl border text-xs font-bold transition-colors ${
                          goal?.mood === m.id
                            ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                            : "border-slate-200 bg-white text-slate-600 hover:border-indigo-200"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-sky-200 bg-sky-50/60 px-3 py-2.5">
                  <div className="flex items-center gap-2 text-xs">
                    <Shield className="h-4 w-4 text-sky-600" />
                    <div>
                      <p className="font-bold text-slate-800">Weekly Streak Freeze</p>
                      <p className="text-[11px] text-slate-600">
                        {streak?.freeze_available ? "1 free freeze ready this week" : "Used this week, resets Monday"}
                      </p>
                    </div>
                  </div>
                  {streak?.freeze_available && streak?.missed_yesterday && !streak?.active_today && (
                    <button
                      type="button"
                      onClick={activateStreakFreeze}
                      className="rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-sky-700"
                    >
                      Use
                    </button>
                  )}
                </div>

                {recommendations?.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Suggested Next Steps
                    </h3>
                    <div className="space-y-2">
                      {recommendations.map((rec, i) => (
                        <button
                          key={`${rec.to}_${i}`}
                          type="button"
                          onClick={() => handleNav(rec.to)}
                          className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2.5 text-left transition-all hover:border-indigo-300 hover:bg-indigo-50/30"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-slate-900">{rec.title}</p>
                            <p className="truncate text-[11px] text-slate-500">{rec.subtitle}</p>
                          </div>
                          <ArrowRight className="h-4 w-4 shrink-0 text-indigo-500" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                  <p className="inline-flex items-center gap-1 text-[10.5px] font-extrabold uppercase tracking-wider text-amber-800">
                    <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                    Tip of the Day
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700">{tip}</p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onClose?.();
                    openGoalModal();
                  }}
                  className="w-full rounded-xl bg-gradient-to-r from-indigo-600 to-sky-500 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-95"
                >
                  {goal?.is_set ? "Manage Today's Goal" : "Set Today's Goal"}
                </button>
              </>
            )}

            {tab === "summary" && (
              <div className="space-y-4">
                {summary && (
                  <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/70 to-sky-50/70 p-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-indigo-900">
                      <CalendarDays className="h-4 w-4 text-indigo-600" />
                      Weekly Summary ({summary.start_date} to {summary.end_date})
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg bg-white p-2 shadow-2xs">
                        <p className="font-mono text-sm font-extrabold text-slate-900">{summary.total_solved}</p>
                        <p className="text-[10px] font-bold text-slate-500">Solved</p>
                      </div>
                      <div className="rounded-lg bg-white p-2 shadow-2xs">
                        <p className="font-mono text-sm font-extrabold text-emerald-700">{summary.accuracy_pct}%</p>
                        <p className="text-[10px] font-bold text-slate-500">MCQ Acc</p>
                      </div>
                      <div className="rounded-lg bg-white p-2 shadow-2xs">
                        <p className="font-mono text-sm font-extrabold text-amber-600">{summary.current_streak}d</p>
                        <p className="text-[10px] font-bold text-slate-500">Streak</p>
                      </div>
                    </div>
                    {weeklyMsg && (
                      <p className="mt-2.5 rounded-xl bg-white/80 p-2.5 text-[11.5px] leading-relaxed text-slate-700">
                        {weeklyMsg}
                      </p>
                    )}
                    {summary.best_day && (
                      <p className="mt-2 text-[11px] font-medium text-slate-700">
                        Best day: <strong>{summary.best_day}</strong> ({summary.best_day_count} solved)
                      </p>
                    )}
                    <p className="mt-1 text-[11px] text-indigo-900">
                      Focus next: <strong>{summary.focus_area}</strong>
                    </p>
                  </div>
                )}

                <div>
                  <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    Badges ({(xp?.badges || []).filter((b) => b.unlocked).length}/{(xp?.badges || []).length})
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    {(xp?.badges || []).map((b) => (
                      <div
                        key={b.id}
                        className={`rounded-xl border p-2.5 transition-all ${
                          b.unlocked
                            ? "border-amber-200 bg-amber-50/60"
                            : "border-slate-200 bg-slate-50 opacity-55"
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                              b.unlocked ? "bg-amber-400/25 text-amber-700" : "bg-slate-200 text-slate-500"
                            }`}
                          >
                            <BadgeIcon name={b.icon} className="h-3.5 w-3.5" />
                          </span>
                          <p className="truncate text-[11px] font-extrabold text-slate-900">{b.name}</p>
                        </div>
                        <p className="mt-1 text-[10px] leading-snug text-slate-600">{b.description}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === "settings" && (
              <div className="space-y-3">
                {/* Preferred Name */}
                <div className="rounded-xl border border-slate-200 p-3">
                  <label className="block text-xs font-bold text-slate-900">
                    Preferred name
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      type="text"
                      maxLength={60}
                      value={nicknameDraft}
                      onChange={(e) => setNicknameDraft(e.target.value)}
                      placeholder="What should Singaari call you?"
                      className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => updateSettings({ nickname: nicknameDraft.trim() || null })}
                      className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
                    >
                      Save
                    </button>
                  </div>
                </div>

                {/* Language toggle */}
                <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
                  <div>
                    <p className="text-xs font-bold text-slate-900">Language Mode</p>
                    <p className="text-[11px] text-slate-500">
                      {isTanglish ? "Tanglish (Tamil in English letters)" : "Simple warm English"}
                    </p>
                  </div>
                  <div className="inline-flex overflow-hidden rounded-lg border border-slate-200">
                    <button
                      type="button"
                      onClick={() => updateSettings({ tanglish_enabled: false })}
                      className={`px-2.5 py-1 text-[11px] font-bold ${
                        !isTanglish ? "bg-indigo-600 text-white" : "bg-white text-slate-600"
                      }`}
                    >
                      English
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSettings({ tanglish_enabled: true })}
                      className={`px-2.5 py-1 text-[11px] font-bold ${
                        isTanglish ? "bg-indigo-600 text-white" : "bg-white text-slate-600"
                      }`}
                    >
                      Tanglish
                    </button>
                  </div>
                </div>

                {/* Chat enabled */}
                <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
                  <div>
                    <p className="text-xs font-bold text-slate-900">Chat Enabled</p>
                    <p className="text-[11px] text-slate-500">Turn Singaari chat on or off</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={chatEnabled}
                    onClick={() => updateSettings({ chat_enabled: !chatEnabled })}
                    className={`relative h-6 w-11 rounded-full transition-colors ${
                      chatEnabled ? "bg-indigo-600" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                        chatEnabled ? "left-[22px]" : "left-0.5"
                      }`}
                    />
                  </button>
                </div>

                {/* Soft sounds (off by default) */}
                <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
                  <div className="flex items-center gap-2">
                    {settings.sound_enabled ? (
                      <Volume2 className="h-4 w-4 text-indigo-600" />
                    ) : (
                      <VolumeX className="h-4 w-4 text-slate-400" />
                    )}
                    <div>
                      <p className="text-xs font-bold text-slate-900">Soft UI Sounds</p>
                      <p className="text-[11px] text-slate-500">Off by default</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(settings.sound_enabled)}
                    onClick={() => updateSettings({ sound_enabled: !settings.sound_enabled })}
                    className={`relative h-6 w-11 rounded-full transition-colors ${
                      settings.sound_enabled ? "bg-indigo-600" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                        settings.sound_enabled ? "left-[22px]" : "left-0.5"
                      }`}
                    />
                  </button>
                </div>

                {/* Expressiveness (client storage only) */}
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-xs font-bold text-slate-900">Expressiveness</p>
                  <p className="mb-2 text-[11px] text-slate-500">
                    Minimal keeps calm face changes with no body gestures or sounds.
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: "full", label: "Full" },
                      { id: "gentle", label: "Gentle" },
                      { id: "minimal", label: "Minimal" },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setExpressiveness(opt.id)}
                        className={`min-h-[32px] rounded-lg border text-[11px] font-bold transition-colors ${
                          expressiveness === opt.id
                            ? "border-indigo-500 bg-indigo-600 text-white"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Soft mobile celebration haptics (off by default, client storage only) */}
                <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
                  <div>
                    <p className="text-xs font-bold text-slate-900">Celebration Vibration</p>
                    <p className="text-[11px] text-slate-500">Short mobile pulse on big wins only</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(hapticsEnabled)}
                    onClick={() => setHapticsEnabled(!hapticsEnabled)}
                    className={`relative h-6 w-11 rounded-full transition-colors ${
                      hapticsEnabled ? "bg-indigo-600" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                        hapticsEnabled ? "left-[22px]" : "left-0.5"
                      }`}
                    />
                  </button>
                </div>

                {/* Nudge frequency */}
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="mb-2 text-xs font-bold text-slate-900">Nudge Frequency</p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {["high", "normal", "low", "off"].map((freq) => (
                      <button
                        key={freq}
                        type="button"
                        onClick={() => updateSettings({ nudge_frequency: freq })}
                        className={`min-h-[32px] rounded-lg border text-[11px] font-bold capitalize transition-colors ${
                          settings.nudge_frequency === freq
                            ? "border-indigo-500 bg-indigo-600 text-white"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {freq}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Browser Notifications */}
                <button
                  type="button"
                  onClick={handleNotificationToggle}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 p-3 text-left hover:bg-slate-50"
                >
                  <div className="flex items-center gap-2">
                    {settings.browser_notifications ? (
                      <Bell className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <BellOff className="h-4 w-4 text-slate-400" />
                    )}
                    <div>
                      <p className="text-xs font-bold text-slate-900">Browser Reminders</p>
                      <p className="text-[11px] text-slate-500">
                        {settings.browser_notifications ? "Enabled" : "Off by default"}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-bold text-indigo-600">
                    {settings.browser_notifications ? "Turn off" : "Enable"}
                  </span>
                </button>

                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClose?.();
                      startTour(0);
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                  >
                    <Compass className="h-3.5 w-3.5" />
                    Take the tour again
                  </button>
                  <button
                    type="button"
                    onClick={clearChatHistory}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear chat history
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      snoozeToday();
                      onClose?.();
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <MoonStar className="h-3.5 w-3.5" />
                    Snooze Singaari for today
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateSettings({ avatar_hidden: true });
                      onClose?.();
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                    Hide floating avatar
                  </button>
                  {confirmReset ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="flex-1 rounded-xl border border-slate-200 bg-white py-2 text-xs font-bold text-slate-600"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await resetGoals();
                          setConfirmReset(false);
                        }}
                        className="flex-1 rounded-xl bg-rose-600 py-2 text-xs font-bold text-white hover:bg-rose-700"
                      >
                        Confirm Reset
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset today&apos;s goal
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>,
    document.body
  );
}
