import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import {
  Award,
  Bell,
  CheckCircle2,
  Code2,
  Database,
  Flame,
  Lightbulb,
  ListChecks,
  Pencil,
  Shield,
  Sparkles,
  Target,
  X,
  Zap,
} from "lucide-react";
import SingaariAvatar from "./SingaariAvatar";
import { getDailyTip, getHookMessage } from "./MotivationEngine";
import { useSingaari } from "./SingaariContext";

const QUICK_CHIPS = [1, 2, 3, 5];

function ChipStepper({ label, icon: Icon, value, onChange, colorCls, max = 30 }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
          <Icon className={`h-4 w-4 ${colorCls}`} />
          {label}
        </span>
        <input
          type="number"
          min={0}
          max={max}
          value={value}
          onChange={(e) => {
            const v = Math.max(0, Math.min(max, Number(e.target.value) || 0));
            onChange(v);
          }}
          aria-label={`${label} target count`}
          className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center font-mono text-xs font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {QUICK_CHIPS.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            className={`min-h-[30px] flex-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors ${
              value === n
                ? "border-indigo-500 bg-indigo-600 text-white shadow-sm"
                : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Morning / post-tour Daily Goal Setup Modal (supports editing once per day).
 */
export function GoalSetupModal({ open, onClose }) {
  const { state, saveGoals, recordMood, requestNotificationPermission } = useSingaari();
  const goal = state?.goal;
  const smart = state?.smart_defaults;
  const isTanglish = Boolean(state?.settings?.tanglish_enabled);

  const [javaTarget, setJavaTarget] = useState(2);
  const [sqlTarget, setSqlTarget] = useState(2);
  const [mcqTarget, setMcqTarget] = useState(0);
  const [minutesTarget, setMinutesTarget] = useState(0);
  const [selectedMood, setSelectedMood] = useState(null);
  const [hookText, setHookText] = useState("");
  const [notifBusy, setNotifBusy] = useState(false);
  const [notifNote, setNotifNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!open) return;
    setJavaTarget(goal?.is_set ? goal.java_target : smart?.java_suggested ?? 2);
    setSqlTarget(goal?.is_set ? goal.sql_target : smart?.sql_suggested ?? 2);
    setMcqTarget(goal?.is_set ? goal.mcq_target : 0);
    setMinutesTarget(goal?.is_set ? goal.study_minutes_target : 0);
    setSelectedMood(goal?.mood || null);
    setHookText(getHookMessage("visit_no_goal", isTanglish).text);
    setNotifNote("");
    setErr("");
  }, [open, goal, smart, isTanglish]);

  if (!open) return null;

  const avgJava = smart?.avg_java_7d || 0;
  const avgSql = smart?.avg_sql_7d || 0;
  const isEditing = Boolean(goal?.is_set);
  const cannotEdit = isEditing && !goal?.can_edit;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (cannotEdit) {
      onClose?.();
      return;
    }
    if (javaTarget === 0 && sqlTarget === 0 && mcqTarget === 0 && minutesTarget === 0) {
      setErr("Pick at least one tiny goal — even 1 problem counts!");
      return;
    }
    setSaving(true);
    setErr("");
    try {
      await saveGoals({
        java_target: javaTarget,
        sql_target: sqlTarget,
        mcq_target: mcqTarget,
        study_minutes_target: minutesTarget,
      });
      if (selectedMood) {
        await recordMood(selectedMood, { silent: true });
      }
      onClose?.();
    } catch (error) {
      setErr(error?.message || "Could not save today's goal.");
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[115] flex items-end justify-center bg-slate-900/50 p-3 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Set today's daily goal"
    >
      <div className="animate-scale-in max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-sky-200 bg-white p-4 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <SingaariAvatar
              expression={selectedMood === "tired" ? "concerned" : "happy"}
              outfit={state?.settings?.equipped_outfit || "classic_hoodie"}
              accessory={state?.settings?.equipped_accessory || "pencil_bun"}
              size={58}
              waving={!isEditing}
            />
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">
                <Target className="h-3 w-3" />
                {isEditing ? "Edit Today's Goal" : "Daily Goal Check-In"}
              </span>
              <h2 className="mt-1 text-base font-extrabold text-slate-900 sm:text-lg">
                {isTanglish ? "Inniki enna goal set pannalaam?" : "Let's plan today's study goal!"}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close goal setup"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!isEditing && hookText && (
          <p className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/60 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-indigo-950">
            {hookText}
          </p>
        )}

        {(avgJava > 0 || avgSql > 0) && !isEditing && (
          <div className="mt-3 rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-2 text-xs font-medium text-sky-900">
            <Sparkles className="mr-1 inline h-3.5 w-3.5 text-sky-600" />
            You usually solve about{" "}
            <strong>{avgJava > 0 ? avgJava : 1} Java</strong> and{" "}
            <strong>{avgSql > 0 ? avgSql : 1} SQL</strong> problems/day — shall we go for{" "}
            <strong>{smart?.java_suggested} Java</strong> &amp;{" "}
            <strong>{smart?.sql_suggested} SQL</strong> today?
          </div>
        )}

        {/* Mood check-in */}
        <div className="mt-4">
          <p className="mb-2 text-xs font-bold text-slate-700">
            {isTanglish ? "Inniki epdi feel panra?" : "How are you feeling today?"}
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
                onClick={() => {
                  setSelectedMood(m.id);
                  if (m.id === "tired" && !isEditing) {
                    setJavaTarget(1);
                    setSqlTarget(1);
                    setMcqTarget(0);
                  }
                }}
                className={`flex min-h-[42px] items-center justify-center rounded-xl border px-2 py-2 text-xs font-bold transition-colors ${
                  selectedMood === m.id
                    ? "border-indigo-500 bg-indigo-50 text-indigo-800"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                }`}
              >
                <span>{m.label}</span>
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <ChipStepper
            label="Java problems today"
            icon={Code2}
            value={javaTarget}
            onChange={setJavaTarget}
            colorCls="text-blue-600"
          />
          <ChipStepper
            label="SQL queries/problems today"
            icon={Database}
            value={sqlTarget}
            onChange={setSqlTarget}
            colorCls="text-indigo-600"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700">
                <ListChecks className="h-3.5 w-3.5 text-emerald-600" />
                MCQs (optional)
              </span>
              <input
                type="number"
                min={0}
                max={100}
                value={mcqTarget}
                onChange={(e) => setMcqTarget(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </label>
            <label className="block rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
              <span className="text-[11px] font-bold text-slate-700">
                Study mins (optional)
              </span>
              <input
                type="number"
                min={0}
                max={600}
                value={minutesTarget}
                onChange={(e) => setMinutesTarget(Math.max(0, Math.min(600, Number(e.target.value) || 0)))}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </label>
          </div>

          {cannotEdit && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
              You already used today&apos;s one goal edit. You can set a fresh goal tomorrow!
            </p>
          )}
          {err && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
              {err}
            </p>
          )}

          {typeof window !== "undefined" &&
            "Notification" in window &&
            window.Notification.permission !== "denied" &&
            !(window.Notification.permission === "granted" && state?.settings?.browser_notifications) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-sky-900">
                  <Bell className="h-3.5 w-3.5 text-sky-600" />
                  {notifNote ||
                    (isTanglish
                      ? "Browser notifications on panni gentle reminders vaangalaam."
                      : "Turn on Singaari notifications for gentle goal reminders.")}
                </span>
                {!notifNote && (
                  <button
                    type="button"
                    disabled={notifBusy}
                    onClick={async () => {
                      setNotifBusy(true);
                      try {
                        const res = await requestNotificationPermission?.();
                        if (res === "granted") setNotifNote("Reminders enabled.");
                        else if (res === "denied") setNotifNote("Blocked by browser settings.");
                      } finally {
                        setNotifBusy(false);
                      }
                    }}
                    className="rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-sky-700 disabled:opacity-50"
                  >
                    {notifBusy ? "Enabling..." : "Enable"}
                  </button>
                )}
              </div>
            )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              Later
            </button>
            <button
              type="submit"
              disabled={saving || cannotEdit}
              className="min-h-[38px] rounded-xl bg-gradient-to-r from-indigo-600 to-sky-500 px-5 py-2 text-xs font-bold text-white shadow-sm transition-transform hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Saving..." : isEditing ? "Save Edit (1/1)" : "Lock Today's Goal"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

function ProgressBarRow({ label, done, target, barClass, icon: Icon, to }) {
  const pct = target > 0 ? Math.min(100, Math.round((done / target) * 100)) : 0;
  const complete = target > 0 && done >= target;
  return (
    <Link
      to={to}
      className="group block rounded-xl border border-slate-200/80 bg-white/95 p-3 transition-all hover:border-sky-300 hover:shadow-sm"
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 group-hover:text-indigo-700">
          <Icon className="h-3.5 w-3.5 shrink-0 text-slate-500 group-hover:text-indigo-600" />
          {label}
        </span>
        <span className={`font-mono text-xs font-extrabold ${complete ? "text-emerald-600" : "text-slate-700"}`}>
          {complete && <CheckCircle2 className="mr-1 inline h-3.5 w-3.5 text-emerald-500" />}
          {done}/{target}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all duration-500 ${complete ? "bg-emerald-500" : barClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </Link>
  );
}

/**
 * Dashboard Daily Goal Widget with streak, XP level, daily tip, and quick mood.
 */
export function SingaariGoalCard() {
  const { state, openGoalModal, openPanel, activateStreakFreeze, loading } = useSingaari();
  const [freezing, setFreezing] = useState(false);

  if (loading || !state) return null;

  const { goal, progress, streak, xp, settings } = state;
  const tip = getDailyTip(goal?.date_key || "today", Boolean(settings?.tanglish_enabled));
  const expression = progress?.is_goal_complete
    ? "celebrating"
    : streak?.missed_yesterday && !streak?.active_today
    ? "concerned"
    : "happy";

  const handleFreeze = async () => {
    setFreezing(true);
    try {
      await activateStreakFreeze();
    } finally {
      setFreezing(false);
    }
  };

  const unlockedCount = (xp?.badges || []).filter((b) => b.unlocked).length;
  const xpPct = xp?.xp_for_next_level
    ? Math.min(100, Math.round((xp.xp_in_level / xp.xp_for_next_level) * 100))
    : 0;

  return (
    <section
      aria-label="Singaari daily goal tracker"
      className="relative mb-5 overflow-hidden rounded-3xl border border-indigo-200/80 bg-gradient-to-br from-white via-indigo-50/35 to-sky-50/65 p-4 shadow-sm sm:mb-6 sm:p-5"
    >
      <div
        className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-sky-200/30 blur-3xl"
        aria-hidden="true"
      />
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="shrink-0 rounded-full bg-white p-1 shadow-sm ring-1 ring-indigo-100">
            <SingaariAvatar
              expression={expression}
              outfit={state?.settings?.equipped_outfit || "classic_hoodie"}
              accessory={state?.settings?.equipped_accessory || "pencil_bun"}
              size={56}
              showRing={true}
              progressPct={progress?.completion_pct || 0}
            />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-extrabold text-slate-900 sm:text-base">
                Today&apos;s Goal with Singaari
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                <Flame className="h-3.5 w-3.5 text-amber-500" />
                {streak?.current_streak || 0} day streak
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700">
                <Zap className="h-3 w-3 text-indigo-500" />
                Lvl {xp?.level || 1} ({xp?.total_xp || 0} XP)
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              {progress?.is_goal_complete
                ? `Daily goal complete. Your streak is now ${streak?.current_streak || 0} days.`
                : goal?.is_set
                ? `${progress?.completion_pct || 0}% done, best streak: ${streak?.longest_streak || 0} days`
                : "Set a small daily target so Singaari can cheer every step."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {streak?.missed_yesterday && streak?.freeze_available && !streak?.active_today && (
            <button
              type="button"
              onClick={handleFreeze}
              disabled={freezing}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-800 transition-colors hover:bg-sky-100 disabled:opacity-50"
            >
              <Shield className="h-3.5 w-3.5 text-sky-600" />
              {freezing ? "Applying..." : "Use Streak Freeze"}
            </button>
          )}
          <button
            type="button"
            onClick={openGoalModal}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:border-indigo-300 hover:text-indigo-700"
          >
            <Pencil className="h-3.5 w-3.5" />
            {goal?.is_set ? (goal?.can_edit ? "Edit Goal" : "View Goal") : "Set Goal"}
          </button>
          <button
            type="button"
            onClick={() => openPanel("today")}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-indigo-700"
          >
            <Award className="h-3.5 w-3.5" />
            Badges ({unlockedCount})
          </button>
        </div>
      </div>

      {/* Animated Progress Bars */}
      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <ProgressBarRow
          label="Java Practice"
          done={progress?.java_solved || 0}
          target={goal?.java_target ?? 2}
          barClass="bg-gradient-to-r from-blue-500 to-sky-400"
          icon={Code2}
          to="/student/practice"
        />
        <ProgressBarRow
          label="SQL Practice"
          done={progress?.sql_solved || 0}
          target={goal?.sql_target ?? 2}
          barClass="bg-gradient-to-r from-indigo-500 to-violet-400"
          icon={Database}
          to="/student/sql-practice"
        />
        <ProgressBarRow
          label={goal?.mcq_target > 0 ? "MCQ Practice" : "XP to Next Level"}
          done={goal?.mcq_target > 0 ? progress?.mcq_solved || 0 : xp?.xp_in_level || 0}
          target={goal?.mcq_target > 0 ? goal.mcq_target : xp?.xp_for_next_level || 150}
          barClass="bg-gradient-to-r from-emerald-500 to-teal-400"
          icon={goal?.mcq_target > 0 ? ListChecks : Zap}
          to={goal?.mcq_target > 0 ? "/student/mcq-practice" : "/student/profile"}
        />
      </div>

      {/* Tip of the day & XP strip */}
      <div className="mt-3 flex flex-col gap-2 border-t border-indigo-100/90 pt-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-1.5 text-xs text-slate-600">
          <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
          <span>{tip}</span>
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <span className="font-mono text-[10.5px] font-bold text-indigo-700">
            Level {xp?.level || 1} • {xpPct}%
          </span>
          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-indigo-100">
            <div
              className="h-full rounded-full bg-indigo-600 transition-all duration-500"
              style={{ width: `${xpPct}%` }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
