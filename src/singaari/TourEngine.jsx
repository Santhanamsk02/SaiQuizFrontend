import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight, Sparkles, X } from "lucide-react";
import SingaariAvatar from "./SingaariAvatar";
import { SINGAARI_TOUR_STEPS } from "./tourSteps";
import { sanitizeSingaariText } from "./sanitizer";
import { singaariBus } from "./eventBus";

/**
 * Interactive spotlight tour overlay with graceful missing-element fallback,
 * keyboard navigation (ArrowLeft / ArrowRight / Escape), and saved progress.
 * Supports singleStepMode when triggered via "Show me" in chat.
 */
export default function TourEngine({
  active,
  stepIndex = 0,
  singleStepMode = false,
  tanglishEnabled = false,
  onStepChange,
  onSkip,
  onComplete,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [targetRect, setTargetRect] = useState(null);
  const [pointAction, setPointAction] = useState("peek");

  const totalSteps = SINGAARI_TOUR_STEPS.length;
  const safeIdx = Math.max(0, Math.min(totalSteps - 1, stepIndex));
  const step = SINGAARI_TOUR_STEPS[safeIdx];
  const lang = tanglishEnabled ? "ta" : "en";

  useEffect(() => {
    if (!active || !step?.route) return;
    if (location.pathname !== step.route) {
      navigate(step.route);
    }
  }, [active, step?.route, location.pathname, navigate]);

  useLayoutEffect(() => {
    if (!active || !step) return undefined;

    const measure = () => {
      if (!step.selector) {
        setTargetRect(null);
        return;
      }
      const el = document.querySelector(step.selector);
      if (!el) {
        setTargetRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) {
        setTargetRect(null);
        return;
      }
      el.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
      const updated = el.getBoundingClientRect();
      setTargetRect({
        top: Math.max(6, updated.top - 6),
        left: Math.max(6, updated.left - 6),
        width: Math.min(window.innerWidth - 12, updated.width + 12),
        height: Math.min(window.innerHeight - 12, updated.height + 12),
      });
    };

    measure();
    const t = window.setTimeout(measure, 220);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [active, step, location.pathname]);

  useEffect(() => {
    if (!active) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") {
        onSkip?.();
      } else if (e.key === "ArrowRight") {
        if (singleStepMode || safeIdx >= totalSteps - 1) onComplete?.();
        else onStepChange?.(safeIdx + 1);
      } else if (e.key === "ArrowLeft" && !singleStepMode && safeIdx > 0) {
        onStepChange?.(safeIdx - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, safeIdx, totalSteps, singleStepMode, onStepChange, onSkip, onComplete]);

  useEffect(() => {
    if (!active || !step) return;
    let nextPoint = "peek";
    if (targetRect && typeof window !== "undefined") {
      const spaceRight = window.innerWidth - (targetRect.left + targetRect.width);
      const spaceBottom = window.innerHeight - (targetRect.top + targetRect.height);
      if (window.innerWidth < 768) {
        nextPoint = "point_up";
      } else if (spaceRight >= 398) {
        nextPoint = "point_left";
      } else if (spaceBottom >= 260) {
        nextPoint = "point_up";
      } else {
        nextPoint = "point_down";
      }
    }
    setPointAction(nextPoint);
    singaariBus.emit("tour_step_changed", { action: nextPoint, stepId: step.id });
  }, [active, safeIdx, step, targetRect]);

  if (!active || !step) return null;

  const isMobile = typeof window !== "undefined" && window.innerWidth < 768;
  const bubbleWidth = isMobile ? Math.min(window.innerWidth - 24, 380) : 370;
  let bubbleStyle = {
    top: "50%",
    left: "50%",
    transform: "translate(-50%, -50%)",
    width: bubbleWidth,
  };

  if (targetRect && !isMobile) {
    const spaceRight = window.innerWidth - (targetRect.left + targetRect.width);
    const spaceBottom = window.innerHeight - (targetRect.top + targetRect.height);
    if (spaceRight >= bubbleWidth + 28) {
      bubbleStyle = {
        top: Math.max(16, Math.min(window.innerHeight - 280, targetRect.top)),
        left: targetRect.left + targetRect.width + 18,
        width: bubbleWidth,
      };
    } else if (spaceBottom >= 260) {
      bubbleStyle = {
        top: targetRect.top + targetRect.height + 16,
        left: Math.max(16, Math.min(window.innerWidth - bubbleWidth - 16, targetRect.left)),
        width: bubbleWidth,
      };
    } else {
      bubbleStyle = {
        top: Math.max(16, targetRect.top - 250),
        left: Math.max(16, Math.min(window.innerWidth - bubbleWidth - 16, targetRect.left)),
        width: bubbleWidth,
      };
    }
  } else if (targetRect && isMobile) {
    bubbleStyle = {
      bottom: 16,
      left: "50%",
      transform: "translateX(-50%)",
      width: bubbleWidth,
    };
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[120]"
      role="dialog"
      aria-modal="true"
      aria-label={`Singaari Tour: Step ${safeIdx + 1} of ${totalSteps} - ${step.title}`}
    >
      {targetRect ? (
        <div
          className="fixed rounded-2xl transition-all duration-300 ease-out"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
            boxShadow: "0 0 0 9999px rgba(15, 23, 42, 0.58), 0 0 0 3px rgba(56, 189, 248, 0.95)",
            pointerEvents: "none",
          }}
          aria-hidden="true"
        />
      ) : (
        <div className="fixed inset-0 bg-slate-900/58 backdrop-blur-[1px]" aria-hidden="true" />
      )}

      <div className="fixed inset-0" onClick={onSkip} aria-hidden="true" />

      <div
        className="animate-scale-in fixed z-[121] rounded-2xl border border-sky-200 bg-white p-4 shadow-2xl shadow-slate-900/25 sm:p-5"
        style={bubbleStyle}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <SingaariAvatar
              expression={step.expression || "curious"}
              action={pointAction}
              size={48}
            />
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                <Sparkles className="h-3 w-3" />
                {singleStepMode ? "Quick Guide" : `Step ${safeIdx + 1} of ${totalSteps}`}
              </span>
              <h3 className="mt-1 text-sm font-extrabold text-slate-900 sm:text-base">
                {sanitizeSingaariText(step.title)}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label="Close tour"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-slate-600 sm:text-sm">
          {sanitizeSingaariText(step.body[lang] || step.body.en)}
        </p>

        {!singleStepMode && (
          <div className="mt-4 flex items-center justify-center gap-1.5" aria-hidden="true">
            {SINGAARI_TOUR_STEPS.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  idx === safeIdx
                    ? "w-5 bg-indigo-600"
                    : idx < safeIdx
                    ? "w-1.5 bg-sky-400"
                    : "w-1.5 bg-slate-200"
                }`}
              />
            ))}
          </div>
        )}

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={onSkip}
            className="text-xs font-semibold text-slate-500 transition-colors hover:text-slate-800"
          >
            {singleStepMode ? "Close" : "Skip"}
          </button>
          <div className="flex items-center gap-2">
            {!singleStepMode && (
              <button
                type="button"
                onClick={() => onStepChange?.(safeIdx - 1)}
                disabled={safeIdx === 0}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Back
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (singleStepMode || safeIdx >= totalSteps - 1) {
                  if (!singleStepMode) singaariBus.emit("tour_completed");
                  onComplete?.();
                } else {
                  onStepChange?.(safeIdx + 1);
                }
              }}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-500 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98]"
            >
              {singleStepMode ? "Got it" : safeIdx >= totalSteps - 1 ? "Finish" : "Next"}
              {!singleStepMode && safeIdx < totalSteps - 1 && <ChevronRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
