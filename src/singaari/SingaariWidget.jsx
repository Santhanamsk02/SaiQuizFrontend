import { useState } from "react";
import { createPortal } from "react-dom";
import { Sparkles, X } from "lucide-react";
import ConfettiBurst from "../components/ui/ConfettiBurst";
import SingaariAvatar from "./SingaariAvatar";
import TourEngine from "./TourEngine";
import SingaariPanel from "./SingaariPanel";
import { GoalSetupModal } from "./GoalTracker";
import { SingaariMilestoneModal, SingaariVisitHookModal } from "./SingaariPopups";
import { getIntroText, getTimePeriod, getExpressionForPeriod } from "./MotivationEngine";
import { useSingaari } from "./SingaariContext";

/**
 * First-time student welcome modal asking optional preferred name and language (English / Tanglish).
 */
function WelcomeModal({ open, initialTanglish, onStartTour, onLater }) {
  const [nickname, setNickname] = useState("");
  const [tanglish, setTanglish] = useState(Boolean(initialTanglish));

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[125] flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Meet Singaari, your study buddy"
    >
      <div className="animate-scale-in relative w-full max-w-md overflow-hidden rounded-3xl border border-sky-200 bg-white p-6 text-center shadow-2xl">
        <div className="pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full bg-sky-100/70 blur-2xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-12 -left-12 h-32 w-32 rounded-full bg-indigo-100/70 blur-2xl" aria-hidden="true" />

        <div className="relative mx-auto mb-3 flex justify-center">
          <SingaariAvatar expression="cheering" size={96} waving={true} />
        </div>

        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-3 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider text-indigo-700">
          <Sparkles className="h-3 w-3" />
          Singaari, your study buddy
        </span>

        <h2 className="mt-2.5 text-xl font-extrabold tracking-tight text-slate-900">
          Hi, I&apos;m Singaari
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {getIntroText(tanglish)}
        </p>

        {/* Optional preferred name + language mode */}
        <div className="mt-4 space-y-2.5 text-left">
          <label className="block">
            <span className="text-[11px] font-bold text-slate-700">
              What should I call you? (optional)
            </span>
            <input
              type="text"
              maxLength={60}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Your preferred name"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </label>
          <div>
            <span className="text-[11px] font-bold text-slate-700">Language</span>
            <div className="mt-1 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTanglish(false)}
                className={`min-h-[36px] rounded-xl border text-xs font-bold transition-colors ${
                  !tanglish
                    ? "border-indigo-500 bg-indigo-50 text-indigo-800"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setTanglish(true)}
                className={`min-h-[36px] rounded-xl border text-xs font-bold transition-colors ${
                  tanglish
                    ? "border-indigo-500 bg-indigo-50 text-indigo-800"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                Tanglish
              </button>
            </div>
          </div>
        </div>

        <p className="mt-4 text-sm font-bold text-slate-800">
          Shall I show you around the website? It takes about three minutes.
        </p>

        <div className="mt-4 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => onLater({ nickname: nickname.trim(), tanglish_enabled: tanglish })}
            className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-5 py-2 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50"
          >
            Maybe Later
          </button>
          <button
            type="button"
            onClick={() => onStartTour({ nickname: nickname.trim(), tanglish_enabled: tanglish })}
            className="min-h-[42px] rounded-xl bg-gradient-to-r from-indigo-600 to-sky-500 px-6 py-2 text-sm font-bold text-white shadow-md shadow-indigo-500/20 transition-transform hover:scale-[1.02] active:scale-[0.98]"
          >
            Start Tour
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/**
 * Global floating Singaari host rendered once for authenticated students.
 * Stays hidden during proctored exams (/student/exam/*).
 */
export default function SingaariWidget() {
  const {
    enabled,
    isProctoredExam,
    state,
    emotionState,
    expressiveness,
    bubble,
    hasUnread,
    welcomeOpen,
    tourActive,
    tourStep,
    singleTourStep,
    goalModalOpen,
    visitHookPopup,
    milestonePopup,
    panelOpen,
    panelTab,
    confettiActive,
    resumeTourPrompt,
    setConfettiActive,
    setPanelOpen,
    setGoalModalOpen,
    setResumeTourPrompt,
    openPanel,
    openGoalModal,
    dismissBubble,
    dismissVisitHook,
    dismissMilestonePopup,
    requestNotificationPermission,
    dismissWelcome,
    startTour,
    changeTourStep,
    skipTour,
    completeTour,
    updateSettings,
  } = useSingaari();

  if (!enabled || isProctoredExam || !state) return null;

  const isHidden = Boolean(state.settings?.avatar_hidden);
  const isTanglish = Boolean(state.settings?.tanglish_enabled);
  const outfit = state.settings?.equipped_outfit || "classic_hoodie";
  const accessory = state.settings?.equipped_accessory || "pencil_bun";
  const pct = state.progress?.completion_pct || 0;
  const defaultExpression = state.progress?.is_goal_complete
    ? "celebrating"
    : state.streak?.missed_yesterday && !state.streak?.active_today
    ? "concerned"
    : getExpressionForPeriod(getTimePeriod());

  return (
    <>
      <ConfettiBurst active={confettiActive} onDone={() => setConfettiActive(false)} />

      <WelcomeModal
        open={welcomeOpen}
        initialTanglish={isTanglish}
        onStartTour={(prefs) => startTour(0, prefs)}
        onLater={dismissWelcome}
      />

      <TourEngine
        active={tourActive}
        stepIndex={tourStep}
        singleStepMode={singleTourStep}
        tanglishEnabled={isTanglish}
        onStepChange={changeTourStep}
        onSkip={skipTour}
        onComplete={completeTour}
      />

      <GoalSetupModal open={goalModalOpen} onClose={() => setGoalModalOpen(false)} />

      <SingaariVisitHookModal
        popup={visitHookPopup}
        state={state}
        onClose={dismissVisitHook}
        onEditGoal={openGoalModal}
        onEnableNotifications={requestNotificationPermission}
      />

      <SingaariMilestoneModal
        popup={milestonePopup}
        state={state}
        onClose={dismissMilestonePopup}
        onOpenGoalModal={openGoalModal}
      />

      <SingaariPanel
        key={`${panelTab}_${panelOpen}`}
        open={panelOpen}
        initialTab={panelTab}
        onClose={() => setPanelOpen(false)}
      />

      {!tourActive && !isHidden && (
        <div className="pointer-events-none fixed bottom-3 right-3 z-[90] flex flex-col items-end gap-2 sm:bottom-5 sm:right-5">
          {resumeTourPrompt && !bubble && (
            <div className="animate-fade-in-up pointer-events-auto max-w-[290px] rounded-2xl border border-indigo-200 bg-white p-3 shadow-xl shadow-slate-900/12">
              <p className="text-xs font-bold text-slate-800">
                Do you want to continue from where we stopped?
              </p>
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => startTour(tourStep)}
                  className="rounded-lg bg-indigo-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-indigo-700"
                >
                  Continue Tour
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setResumeTourPrompt(false);
                    updateSettings({ tour_status: "dismissed" });
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Later
                </button>
              </div>
            </div>
          )}

          {bubble && (
            <div
              role="status"
              aria-live="polite"
              className="animate-fade-in-up pointer-events-auto relative max-w-[296px] rounded-2xl rounded-br-sm border border-indigo-200/80 bg-white/95 px-3.5 py-3 pr-8 shadow-xl shadow-indigo-900/10 backdrop-blur-md sm:max-w-[320px]"
            >
              <button
                type="button"
                onClick={dismissBubble}
                aria-label="Dismiss message"
                className="absolute right-2 top-2 rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
              <p className="mb-1 inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-indigo-600">
                <Sparkles className="h-3 w-3" />
                Singaari
              </p>
              <p className="text-xs font-medium leading-relaxed text-slate-800">
                {bubble.text}
              </p>
              {bubble.actionLabel && bubble.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    dismissBubble();
                    bubble.onAction();
                  }}
                  className="mt-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-500 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm shadow-indigo-500/20 transition-transform hover:scale-[1.02]"
                >
                  {bubble.actionLabel}
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => openPanel(state.settings?.chat_enabled !== false ? "chat" : "today")}
            aria-label={`Open Singaari, your study buddy (${pct}% daily goal complete)`}
            title="Singaari, your study buddy"
            className="pointer-events-auto group relative flex h-[62px] w-[62px] items-center justify-center rounded-full bg-white shadow-xl shadow-indigo-500/20 ring-2 ring-indigo-100 transition-all duration-150 hover:-translate-y-0.5 hover:scale-105 hover:ring-indigo-300 focus-visible:outline-indigo-600 active:scale-95 sm:h-[66px] sm:w-[66px]"
          >
            <SingaariAvatar
              expression={emotionState?.currentEmotion || bubble?.expression || defaultExpression}
              intensity={emotionState?.intensity || 1}
              action={emotionState?.activeAction || null}
              expressiveness={expressiveness}
              announce={emotionState?.announceText || ""}
              outfit={outfit}
              accessory={accessory}
              size={emotionState?.focusMode ? 48 : 58}
              showRing={true}
              progressPct={pct}
            />
            {hasUnread && (
              <span
                className="absolute right-0.5 top-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-rose-500"
                aria-label="New message from Singaari"
              />
            )}
          </button>
        </div>
      )}
    </>
  );
}
