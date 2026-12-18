import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Award,
  Bell,
  CheckCircle2,
  Code2,
  Database,
  Flame,
  ListChecks,
  Sparkles,
  Swords,
  Target,
  X,
  Zap,
} from "lucide-react";
import SingaariAvatar from "./SingaariAvatar";
import { getGoalRemainingSummary } from "./MotivationEngine";
import { sanitizeSingaariText } from "./sanitizer";

function CompactGoalBar({ label, done, target, icon: Icon, barClass }) {
  if (!target || target <= 0) return null;
  const pct = Math.min(100, Math.round((done / target) * 100));
  const complete = done >= target;
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white/90 px-3 py-2">
      <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-bold text-slate-700">
          <Icon className="h-3.5 w-3.5 text-slate-500" />
          {label}
        </span>
        <span className={`font-mono font-extrabold ${complete ? "text-emerald-600" : "text-slate-700"}`}>
          {complete && <CheckCircle2 className="mr-1 inline h-3 w-3 text-emerald-500" />}
          {done}/{target}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all duration-500 ${complete ? "bg-emerald-500" : barClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function NotificationOptInBanner({ settings, isTanglish, onEnable }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  if (typeof window === "undefined" || !("Notification" in window)) return null;
  const perm = window.Notification.permission;
  if (perm === "denied") return null;
  if (perm === "granted" && settings?.browser_notifications) return null;

  const handleClick = async () => {
    setBusy(true);
    setNote("");
    try {
      const res = await onEnable?.();
      if (res === "denied") {
        setNote(
          isTanglish
            ? "Browser notifications off-la irukku. Settings-la on pannikkalaam."
            : "Notifications were blocked by the browser. You can enable them anytime in browser settings."
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200/80 bg-sky-50/70 px-3 py-2 text-left">
      <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] font-semibold text-sky-900">
        <Bell className="h-3.5 w-3.5 shrink-0 text-sky-600" />
        <span className="truncate">
          {note ||
            (isTanglish
              ? "Gentle Singaari reminders on pannalaama?"
              : "Want gentle study reminders from Singaari?")}
        </span>
      </span>
      {!note && (
        <button
          type="button"
          disabled={busy}
          onClick={handleClick}
          className="shrink-0 rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-bold text-white transition-colors hover:bg-sky-700 disabled:opacity-50"
        >
          {busy ? "Enabling..." : "Turn On"}
        </button>
      )}
    </div>
  );
}

/**
 * Friendly popup shown on website visit when today's goal is already set but incomplete.
 */
export function SingaariVisitHookModal({
  popup,
  state,
  onClose,
  onEditGoal,
  onEnableNotifications,
}) {
  const navigate = useNavigate();

  useEffect(() => {
    if (!popup) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [popup, onClose]);

  if (!popup || !state) return null;

  const isTanglish = Boolean(state.settings?.tanglish_enabled);
  const outfit = state.settings?.equipped_outfit || "classic_hoodie";
  const accessory = state.settings?.equipped_accessory || "pencil_bun";
  const summary = getGoalRemainingSummary(state);
  const streakDays = state.streak?.current_streak || 0;
  const xpTotal = state.xp?.total_xp || 0;

  const handleGoSolve = () => {
    onClose?.();
    navigate(popup.route || summary.nextRoute || "/student/practice");
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[122] flex items-end justify-center bg-slate-900/45 p-3 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Singaari daily study reminder"
    >
      <div className="animate-scale-in relative w-full max-w-md overflow-hidden rounded-3xl border border-sky-200 bg-gradient-to-b from-white via-white to-indigo-50/40 p-5 shadow-2xl sm:p-6">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close reminder popup"
          className="absolute right-3.5 top-3.5 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3.5 pr-7">
          <SingaariAvatar
            expression={popup.expression || "encouraging"}
            outfit={outfit}
            accessory={accessory}
            size={68}
            showRing={true}
            progressPct={summary.pct}
            waving={true}
          />
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">
              <Sparkles className="h-3 w-3" />
              Singaari, your study buddy
            </span>
            <h2 className="mt-1 text-base font-extrabold leading-snug text-slate-900 sm:text-lg">
              {sanitizeSingaariText(popup.title)}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-800">
                <Flame className="h-3 w-3 text-amber-500" />
                {streakDays}d streak
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-indigo-700">
                <Zap className="h-3 w-3 text-indigo-500" />
                {xpTotal} XP
              </span>
            </div>
          </div>
        </div>

        <p className="mt-3.5 rounded-2xl border border-indigo-100 bg-indigo-50/55 px-3.5 py-3 text-xs font-medium leading-relaxed text-slate-800 sm:text-[13px]">
          {sanitizeSingaariText(popup.hookText)}
        </p>

        {summary.hasGoal && (
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <CompactGoalBar
              label="Java"
              done={summary.javaDone}
              target={summary.javaTarget}
              icon={Code2}
              barClass="bg-gradient-to-r from-blue-500 to-sky-400"
            />
            <CompactGoalBar
              label="SQL"
              done={summary.sqlDone}
              target={summary.sqlTarget}
              icon={Database}
              barClass="bg-gradient-to-r from-indigo-500 to-violet-400"
            />
            {summary.mcqTarget > 0 && (
              <div className="sm:col-span-2">
                <CompactGoalBar
                  label="MCQ"
                  done={summary.mcqDone}
                  target={summary.mcqTarget}
                  icon={ListChecks}
                  barClass="bg-gradient-to-r from-emerald-500 to-teal-400"
                />
              </div>
            )}
          </div>
        )}

        <NotificationOptInBanner
          settings={state.settings}
          isTanglish={isTanglish}
          onEnable={onEnableNotifications}
        />

        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center justify-center gap-2 sm:justify-start">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-600 transition-colors hover:bg-slate-50"
            >
              {isTanglish ? "Later" : "Maybe Later"}
            </button>
            <button
              type="button"
              onClick={() => {
                onClose?.();
                onEditGoal?.();
              }}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs font-bold text-indigo-700 transition-colors hover:bg-indigo-100"
            >
              <Target className="h-3.5 w-3.5" />
              {isTanglish ? "Edit Goal" : "Adjust Goal"}
            </button>
          </div>
          <button
            type="button"
            onClick={handleGoSolve}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-500 px-4 py-2 text-xs font-extrabold text-white shadow-md shadow-indigo-500/20 transition-transform hover:scale-[1.02] active:scale-[0.98]"
          >
            {sanitizeSingaariText(popup.actionLabel || `Solve Next ${summary.nextLabel}`)}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/**
 * Celebration & next-goal popup shown after solving a problem, unlocking a badge, or finishing today's goal.
 */
export function SingaariMilestoneModal({
  popup,
  state,
  onClose,
  onOpenGoalModal,
}) {
  const navigate = useNavigate();

  useEffect(() => {
    if (!popup) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [popup, onClose]);

  if (!popup || !state) return null;

  const isTanglish = Boolean(state.settings?.tanglish_enabled);
  const outfit = state.settings?.equipped_outfit || "classic_hoodie";
  const accessory = state.settings?.equipped_accessory || "pencil_bun";
  const summary = getGoalRemainingSummary(state);
  const streakDays = state.streak?.current_streak || 0;

  const handlePrimaryAction = () => {
    onClose?.();
    if (!summary.hasGoal) {
      onOpenGoalModal?.();
      return;
    }
    if (summary.isComplete) {
      navigate("/student/friendly-match");
      return;
    }
    navigate(popup.nextRoute || summary.nextRoute || "/student/practice");
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-end justify-center bg-slate-900/50 p-3 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Singaari celebration and goal progress"
    >
      <div className="animate-scale-in relative w-full max-w-md overflow-hidden rounded-3xl border border-emerald-200 bg-gradient-to-b from-emerald-50/55 via-white to-sky-50/45 p-5 text-center shadow-2xl sm:p-6">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close celebration popup"
          className="absolute right-3.5 top-3.5 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mx-auto flex justify-center">
          <SingaariAvatar
            expression={popup.expression || (summary.isComplete ? "celebrating" : "cheering")}
            outfit={outfit}
            accessory={accessory}
            size={84}
            showRing={true}
            progressPct={summary.hasGoal ? summary.pct : 100}
            waving={true}
          />
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-700">
            <Sparkles className="h-3 w-3" />
            {sanitizeSingaariText(popup.badgeLabel || "Problem Solved")}
          </span>
          {popup.xpAwarded > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 font-mono text-[10.5px] font-extrabold text-indigo-700">
              <Zap className="h-3 w-3 text-indigo-500" />
              +{popup.xpAwarded} XP
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10.5px] font-extrabold text-amber-800">
            <Flame className="h-3 w-3 text-amber-500" />
            {streakDays}d streak
          </span>
        </div>

        <h2 className="mt-2.5 text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
          {sanitizeSingaariText(popup.title)}
        </h2>

        {popup.unlockedBadgeName && (
          <div className="mt-2 inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-extrabold text-amber-900">
            <Award className="h-4 w-4 text-amber-600" />
            {isTanglish
              ? `${sanitizeSingaariText(popup.unlockedBadgeName)} badge unlock aayiduchu.`
              : `Unlocked badge: ${sanitizeSingaariText(popup.unlockedBadgeName)}`}
          </div>
        )}

        <p className="mt-3 rounded-2xl border border-sky-100 bg-white/90 px-3.5 py-3 text-xs font-medium leading-relaxed text-slate-700 sm:text-[13px]">
          {sanitizeSingaariText(popup.hookText)}
        </p>

        {summary.hasGoal && (
          <div className="mt-3 space-y-2 text-left">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
              <span>{isTanglish ? "Today's goal progress" : "Today's goal progress"}</span>
              <span className="font-mono text-indigo-700">
                {summary.doneTotal}/{summary.targetTotal} ({summary.pct}%)
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <CompactGoalBar
                label="Java"
                done={summary.javaDone}
                target={summary.javaTarget}
                icon={Code2}
                barClass="bg-gradient-to-r from-blue-500 to-sky-400"
              />
              <CompactGoalBar
                label="SQL"
                done={summary.sqlDone}
                target={summary.sqlTarget}
                icon={Database}
                barClass="bg-gradient-to-r from-indigo-500 to-violet-400"
              />
              {summary.mcqTarget > 0 && (
                <div className="sm:col-span-2">
                  <CompactGoalBar
                    label="MCQ"
                    done={summary.mcqDone}
                    target={summary.mcqTarget}
                    icon={ListChecks}
                    barClass="bg-gradient-to-r from-emerald-500 to-teal-400"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50"
          >
            {summary.isComplete
              ? isTanglish
                ? "Done for Now"
                : "Celebrate & Close"
              : isTanglish
              ? "Stay Here"
              : "Stay Here"}
          </button>
          <button
            type="button"
            onClick={handlePrimaryAction}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-500 px-5 py-2 text-xs font-extrabold text-white shadow-md shadow-indigo-500/20 transition-transform hover:scale-[1.02] active:scale-[0.98]"
          >
            {!summary.hasGoal ? (
              <>
                <Target className="h-3.5 w-3.5" />
                {isTanglish ? "Set Today's Goal" : "Set Today's Goal"}
              </>
            ) : summary.isComplete ? (
              <>
                <Swords className="h-3.5 w-3.5" />
                {isTanglish ? "Play Friendly Match" : "Play Friendly Match"}
              </>
            ) : (
              <>
                {isTanglish
                  ? `Next ${summary.nextLabel} (${summary.leftTotal} left)`
                  : `Solve Next ${summary.nextLabel} (${summary.leftTotal} left)`}
                <ArrowRight className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
