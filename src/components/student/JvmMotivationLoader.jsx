import { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Cpu,
  Minimize2,
  RefreshCw,
  Shuffle,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import {
  JVM_MOTIVATION_QUOTES,
  MOTIVATION_CATEGORIES,
} from "../../data/jvmMotivationQuotes";

const ROTATE_INTERVAL_MS = 4500;

function pickRandomIndex(length, exclude = -1) {
  if (length <= 1) return 0;
  let next = Math.floor(Math.random() * length);
  if (next === exclude) next = (next + 1) % length;
  return next;
}

/**
 * Uplifting full-screen JVM loading screen with rotating motivational speeches
 * (coding, career, comeback, happiness, discipline) plus a non-blocking minimize option
 * so students can read the prompt and start typing immediately while CheerpJ boots.
 */
export default function JvmMotivationLoader({ runtime, onRetry }) {
  const isLoading =
    runtime.status === "idle" ||
    runtime.status === "loading" ||
    runtime.status === "terminated";
  const isError = runtime.status === "error";
  const isReady = runtime.status === "ready";

  const [visible, setVisible] = useState(() => !isReady);
  const [minimized, setMinimized] = useState(false);
  const [category, setCategory] = useState("all");
  const [quoteIdx, setQuoteIdx] = useState(() =>
    pickRandomIndex(JVM_MOTIVATION_QUOTES.length)
  );
  const [quoteTick, setQuoteTick] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [justReady, setJustReady] = useState(false);

  const pool = useMemo(() => {
    if (category === "all") return JVM_MOTIVATION_QUOTES;
    const filtered = JVM_MOTIVATION_QUOTES.filter((q) => q.category === category);
    return filtered.length > 0 ? filtered : JVM_MOTIVATION_QUOTES;
  }, [category]);

  const safeIdx = quoteIdx % pool.length;
  const activeQuote = pool[safeIdx] || JVM_MOTIVATION_QUOTES[0];

  // Show smoothly when JVM restarts/reloads; auto-dismiss briefly after Ready.
  useEffect(() => {
    if (isLoading || isError) {
      setVisible(true);
      setJustReady(false);
      return undefined;
    }
    if (isReady && visible) {
      setJustReady(true);
      const t = window.setTimeout(() => {
        setVisible(false);
        setMinimized(false);
        setJustReady(false);
      }, 650);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [isLoading, isError, isReady, visible]);

  // Track elapsed boot seconds while loading
  useEffect(() => {
    if (!isLoading) return undefined;
    const id = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isLoading]);

  // Auto-rotate motivational speeches every 4.5s while visible & not in error
  useEffect(() => {
    if (!visible || isError || justReady) return undefined;
    const id = window.setInterval(() => {
      setQuoteIdx((prev) => (prev + 1) % pool.length);
      setQuoteTick((t) => t + 1);
    }, ROTATE_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [visible, isError, justReady, pool.length]);

  const handleSelectCategory = (nextCat) => {
    setCategory(nextCat);
    const nextPool =
      nextCat === "all"
        ? JVM_MOTIVATION_QUOTES
        : JVM_MOTIVATION_QUOTES.filter((q) => q.category === nextCat);
    setQuoteIdx(pickRandomIndex(nextPool.length));
    setQuoteTick((t) => t + 1);
  };

  const handlePrev = () => {
    setQuoteIdx((prev) => (prev - 1 + pool.length) % pool.length);
    setQuoteTick((t) => t + 1);
  };

  const handleNext = () => {
    setQuoteIdx((prev) => (prev + 1) % pool.length);
    setQuoteTick((t) => t + 1);
  };

  const handleShuffle = () => {
    setQuoteIdx((prev) => pickRandomIndex(pool.length, prev));
    setQuoteTick((t) => t + 1);
  };

  if (!visible) return null;

  const pct = justReady ? 100 : Math.max(4, Math.min(99, Number(runtime.progress || 8)));
  const ringRadius = 32;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (pct / 100) * ringCircumference;

  // Compact docked banner when minimized so the student can read/code right away
  if (minimized && !isError) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="animate-fade-in-up rounded-2xl border border-sky-200/90 bg-gradient-to-r from-sky-50/95 via-white to-indigo-50/95 px-3.5 py-2.5 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-2xs ${
                justReady
                  ? "bg-emerald-500"
                  : "bg-gradient-to-br from-sky-500 to-indigo-600"
              }`}
            >
              {justReady ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <Cpu className="h-4 w-4 animate-pulse" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-800">
                  {justReady ? "Java 17 Ready" : `Loading JVM ${pct}%`}
                </span>
                <span className="hidden text-[11px] font-semibold text-indigo-700 sm:inline">
                  {activeQuote.title}
                </span>
              </div>
              <p className="truncate text-xs text-slate-600">{activeQuote.speech}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next motivational quote"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 transition-colors hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800"
            >
              Next Quote
            </button>
            <button
              type="button"
              onClick={() => setMinimized(false)}
              className="rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-bold text-white transition-colors hover:bg-sky-700"
            >
              Expand
            </button>
          </div>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-sky-100">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              justReady
                ? "bg-emerald-500"
                : "bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600"
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Java 17 JVM runtime"
      className={`fixed inset-0 z-[115] flex items-center justify-center p-3 sm:p-6 transition-opacity duration-300 ${
        justReady ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      {/* Clean soft atmospheric backdrop matching Portal theme */}
      <div
        className="absolute inset-0 bg-gradient-to-br from-slate-900/55 via-sky-950/50 to-indigo-950/55 backdrop-blur-sm"
        aria-hidden="true"
      />

      <div className="animate-scale-in relative z-10 w-full max-w-2xl overflow-hidden rounded-3xl border border-sky-200/80 bg-white shadow-2xl shadow-slate-950/25">
        {/* Soft ambient blobs */}
        <div
          className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-sky-200/40 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-16 -left-16 h-48 w-48 rounded-full bg-indigo-200/35 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative space-y-5 p-5 sm:p-7">
          {/* Header Row: Progress Ring + Engine Status + Minimize */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="relative flex h-[72px] w-[72px] shrink-0 items-center justify-center">
                <svg className="h-[72px] w-[72px] -rotate-90" viewBox="0 0 76 76" aria-hidden="true">
                  <circle
                    cx="38"
                    cy="38"
                    r={ringRadius}
                    fill="none"
                    stroke="#E0F2FE"
                    strokeWidth="5.5"
                  />
                  <circle
                    cx="38"
                    cy="38"
                    r={ringRadius}
                    fill="none"
                    stroke={isError ? "#F43F5E" : justReady ? "#10B981" : "#0284C7"}
                    strokeWidth="5.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    style={{ transition: "stroke-dashoffset 320ms ease" }}
                  />
                </svg>
                <span className="absolute font-mono text-sm font-black text-slate-900">
                  {isError ? "ERR" : `${pct}%`}
                </span>
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                      isError
                        ? "bg-rose-100 text-rose-700"
                        : justReady
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-sky-100 text-sky-800"
                    }`}
                  >
                    {isError ? (
                      <AlertTriangle className="h-3 w-3" />
                    ) : justReady ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : (
                      <Cpu className="h-3 w-3" />
                    )}
                    {isError
                      ? "Startup Issue"
                      : justReady
                      ? "Java 17 Ready"
                      : "Preparing Java 17 JVM"}
                  </span>
                  {!isError && !justReady && (
                    <span className="font-mono text-[11px] font-semibold text-slate-400">
                      {elapsedSec}s
                    </span>
                  )}
                </div>
                <h2 className="mt-1 text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                  {isError
                    ? "Could not start the Java 17 runtime"
                    : justReady
                    ? "All set. Let us build something great."
                    : "Take a breath while your Java engine warms up"}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {isError
                    ? runtime.errorMessage || "Please retry loading the Java engine."
                    : runtime.progressMessage || "Loading OpenJDK 17 modules..."}
                </p>
              </div>
            </div>

            {!isError && !justReady && (
              <button
                type="button"
                onClick={() => setMinimized(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 shadow-2xs transition-colors hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                <span>Read &amp; code now</span>
              </button>
            )}
          </div>

          {/* Smooth Linear Progress Bar */}
          {!isError && (
            <div className="space-y-1.5">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-sky-100/90">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    justReady
                      ? "bg-emerald-500"
                      : "bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10.5px] font-semibold text-slate-400">
                <span>First load caches Java 17 in your browser for faster runs later</span>
                <span className="font-mono text-sky-700">{pct}%</span>
              </div>
            </div>
          )}

          {/* Error Recovery */}
          {isError && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-rose-700"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry JVM Load
              </button>
            </div>
          )}

          {/* Category Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {MOTIVATION_CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat.id)}
                  className={`rounded-full border px-3 py-1 text-[11px] font-bold transition-all ${
                    active
                      ? "border-indigo-500 bg-indigo-600 text-white shadow-2xs"
                      : "border-slate-200 bg-white/90 text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* Rotating Motivational Speech Card */}
          <div
            key={`${activeQuote.id}_${quoteTick}`}
            className="animate-fade-in-up rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/75 via-white to-sky-50/85 p-5 shadow-2xs sm:p-6"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/70 bg-white px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider text-indigo-700">
                <Sparkles className="h-3 w-3 text-indigo-500" />
                {activeQuote.tag}
              </span>
              <span className="font-mono text-[11px] font-bold text-slate-400">
                {safeIdx + 1} / {pool.length}
              </span>
            </div>

            <h3 className="mt-3 text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
              {activeQuote.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-700 sm:text-[15px]">
              {activeQuote.speech}
            </p>
          </div>

          {/* Speech Navigation Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <span className="text-[11px] font-medium text-slate-400">
              Auto-rotates every few seconds while the JVM loads
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous motivational speech"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleShuffle}
                aria-label="Shuffle motivational speech"
                className="inline-flex h-8 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
              >
                <Shuffle className="h-3.5 w-3.5" />
                <span>Shuffle</span>
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next motivational speech"
                className="inline-flex h-8 items-center gap-1 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 px-3 text-xs font-bold text-white shadow-2xs transition-transform hover:scale-[1.02] active:scale-[0.98]"
              >
                <span>Next</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
