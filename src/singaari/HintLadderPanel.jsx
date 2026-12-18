import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Eye, HelpCircle, Lock, Sparkles } from "lucide-react";
import { singaariApi } from "../services/api";
import { useSingaari } from "./SingaariContext";
import { sanitizeSingaariText } from "./sanitizer";

const LEVEL_LABELS = {
  1: "Level 1: Nudge",
  2: "Level 2: Stronger Hint",
  3: "Level 3: Step-by-Step Outline",
};

/**
 * Progressive Hint Ladder for Java and SQL practice problems.
 * Unlocks Level 1 -> Level 2 -> Level 3; reveals full solution only after Level 3.
 */
export default function HintLadderPanel({ bankItemId }) {
  const { state } = useSingaari();
  const lang = state?.settings?.tanglish_enabled ? "ta" : "en";

  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState({ max_level_unlocked: 0, solution_viewed: false, hints: {} });
  const [solutionText, setSolutionText] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    setOpen(false);
    setStatus({ max_level_unlocked: 0, solution_viewed: false, hints: {} });
    setSolutionText("");
    setErrorMsg("");
    if (!bankItemId) return undefined;
    let cancelled = false;
    singaariApi
      .getHints(bankItemId)
      .then((res) => {
        if (!cancelled && res) setStatus(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [bankItemId]);

  if (!bankItemId) return null;

  const handleUnlock = async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await singaariApi.unlockHint(bankItemId, lang);
      setStatus(res);
    } catch (err) {
      setErrorMsg(err?.message || "Could not load hint right now.");
    } finally {
      setLoading(false);
    }
  };

  const handleRevealSolution = async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await singaariApi.revealSolution(bankItemId);
      setStatus((prev) => ({ ...prev, solution_viewed: true }));
      setSolutionText(res.solution || "");
    } catch (err) {
      setErrorMsg(err?.message || "Unlock all 3 hint levels first.");
    } finally {
      setLoading(false);
    }
  };

  const maxLvl = status.max_level_unlocked || 0;

  return (
    <div className="rounded-xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/40 via-white to-sky-50/40">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left"
      >
        <span className="inline-flex items-center gap-2 text-xs font-extrabold text-indigo-900">
          <HelpCircle className="h-4 w-4 text-indigo-600" />
          Singaari Hint Ladder
          <span className="ml-1 inline-flex items-center gap-1" aria-label={`${maxLvl} of 3 hints unlocked`}>
            {[1, 2, 3].map((step) => (
              <span
                key={step}
                className={`h-2 w-4 rounded-full transition-colors ${
                  maxLvl >= step ? "bg-indigo-600" : "bg-indigo-200/80"
                }`}
              />
            ))}
          </span>
        </span>
        {open ? (
          <ChevronUp className="h-4 w-4 text-slate-400" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-400" />
        )}
      </button>

      {open && (
        <div className="space-y-2.5 border-t border-indigo-100 p-3.5">
          {[1, 2, 3].map((lvl) => {
            const unlocked = maxLvl >= lvl;
            const text = status.hints?.[String(lvl)];
            return (
              <div
                key={lvl}
                className={`rounded-xl border p-2.5 text-xs ${
                  unlocked
                    ? "border-sky-200 bg-sky-50/50 text-slate-800"
                    : "border-slate-200 bg-slate-50/70 text-slate-400"
                }`}
              >
                <p className="inline-flex items-center gap-1.5 text-[11px] font-bold">
                  {unlocked ? (
                    <Sparkles className="h-3.5 w-3.5 text-sky-600" />
                  ) : (
                    <Lock className="h-3 w-3 text-slate-400" />
                  )}
                  {LEVEL_LABELS[lvl]}
                </p>
                {unlocked && text && (
                  <p className="mt-1 whitespace-pre-wrap leading-relaxed text-slate-700">
                    {sanitizeSingaariText(text)}
                  </p>
                )}
              </div>
            );
          })}

          {errorMsg && <p className="text-[11px] font-semibold text-rose-600">{errorMsg}</p>}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {maxLvl < 3 && (
              <button
                type="button"
                disabled={loading}
                onClick={handleUnlock}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {loading ? "Loading..." : `Unlock Level ${maxLvl + 1} Hint`}
              </button>
            )}
            <button
              type="button"
              disabled={loading || maxLvl < 3}
              onClick={handleRevealSolution}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Eye className="h-3.5 w-3.5" />
              {status.solution_viewed ? "View Full Solution Again" : "Reveal Full Solution"}
            </button>
            {status.solution_viewed && (
              <span className="text-[10.5px] font-semibold text-slate-500">
                Solution viewed recorded
              </span>
            )}
          </div>

          {solutionText && (
            <pre className="overflow-x-auto rounded-xl border border-slate-700 bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-sky-100">
              <code>{solutionText}</code>
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
