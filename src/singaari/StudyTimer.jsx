import { useEffect, useState } from "react";
import { Pause, Play, RotateCcw, Timer } from "lucide-react";
import { singaariBus } from "./eventBus";

const FOCUS_SEC = 25 * 60;
const BREAK_SEC = 5 * 60;

/**
 * Optional 25/5 Pomodoro focus timer inside the Singaari chat menu.
 */
export default function StudyTimer({ onPhaseComplete }) {
  const [mode, setMode] = useState("focus"); // "focus" | "break"
  const [secondsLeft, setSecondsLeft] = useState(FOCUS_SEC);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return undefined;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          const finishedMode = mode;
          const nextMode = finishedMode === "focus" ? "break" : "focus";
          setMode(nextMode);
          setRunning(false);
          if (finishedMode === "focus") {
            singaariBus.emit("focus_mode_end", { minutes: Math.round(FOCUS_SEC / 60) });
          }
          onPhaseComplete?.(finishedMode);
          return nextMode === "focus" ? FOCUS_SEC : BREAK_SEC;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, mode, onPhaseComplete]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

  const reset = (nextMode = mode) => {
    if (running && mode === "focus") {
      const elapsedMin = Math.max(0, Math.round((FOCUS_SEC - secondsLeft) / 60));
      singaariBus.emit("focus_mode_end", { minutes: elapsedMin });
    }
    setRunning(false);
    setMode(nextMode);
    setSecondsLeft(nextMode === "focus" ? FOCUS_SEC : BREAK_SEC);
  };

  const toggleRunning = () => {
    setRunning((r) => {
      const next = !r;
      if (mode === "focus") {
        if (next) {
          singaariBus.emit("focus_mode_start");
        } else {
          const elapsedMin = Math.max(0, Math.round((FOCUS_SEC - secondsLeft) / 60));
          singaariBus.emit("focus_mode_end", { minutes: elapsedMin });
        }
      }
      return next;
    });
  };

  return (
    <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
          <Timer className="h-3.5 w-3.5 text-sky-600" />
          Focus Timer ({mode === "focus" ? "25m Focus" : "5m Break"})
        </span>
        <span className="font-mono text-sm font-extrabold text-indigo-700">
          {mins}:{secs}
        </span>
      </div>
      <div className="mt-2.5 flex items-center gap-1.5">
        <button
          type="button"
          onClick={toggleRunning}
          className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-700"
        >
          {running ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          {running ? "Pause" : "Start"}
        </button>
        <button
          type="button"
          onClick={() => reset(mode === "focus" ? "break" : "focus")}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
        >
          {mode === "focus" ? "Break" : "Focus"}
        </button>
        <button
          type="button"
          aria-label="Reset study timer"
          onClick={() => reset(mode)}
          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
