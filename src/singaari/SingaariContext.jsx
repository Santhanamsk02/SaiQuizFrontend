import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { createSingaariStorage, getLocalDateKey } from "./storage";
import {
  canSendProactiveNudge,
  getGoalNudge,
  getGoalRemainingSummary,
  getGreetingMessage,
  getHookMessage,
  getReactionMessage,
} from "./MotivationEngine";
import { sanitizeSingaariText } from "./sanitizer";
import { playSingaariSound, triggerSingaariHaptic } from "./sound";
import { singaariBus } from "./eventBus";
import personality from "./personality.json";
import {
  applyEmotionEvent,
  applyFeel,
  computeBaseMood,
  createEmotionEngineState,
  tickEmotionEngine,
} from "./emotionEngine";

const EMOTION_PREFS_KEY = "singaari_emotion_prefs_v1";

function loadClientEmotionPrefs() {
  try {
    const raw = JSON.parse(window.localStorage.getItem(EMOTION_PREFS_KEY) || "{}");
    const expr = ["full", "gentle", "minimal"].includes(raw.expressiveness) ? raw.expressiveness : "full";
    return { expressiveness: expr, hapticsEnabled: Boolean(raw.hapticsEnabled) };
  } catch {
    return { expressiveness: "full", hapticsEnabled: false };
  }
}

function saveClientEmotionPrefs(prefs) {
  try {
    window.localStorage.setItem(EMOTION_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage issues
  }
}

const SingaariContext = createContext(null);

export function SingaariProvider({ children }) {
  const { user } = useAuth();
  const location = useLocation();
  const isStudent = user?.role === "student";
  const isProctoredExam = location.pathname.startsWith("/student/exam/");
  const enabled = Boolean(isStudent && user?.id);

  const storage = useMemo(() => createSingaariStorage(user?.id), [user?.id]);

  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(false);
  const [editorSnapshot, setEditorSnapshotState] = useState(null);

  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [tourActive, setTourActive] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const [singleTourStep, setSingleTourStep] = useState(false);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [visitHookPopup, setVisitHookPopup] = useState(null);
  const [milestonePopup, setMilestonePopup] = useState(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelTab, setPanelTab] = useState("chat");
  const [confettiActive, setConfettiActive] = useState(false);

  const [bubble, setBubble] = useState(null);
  const [hasUnread, setHasUnread] = useState(false);
  const [resumeTourPrompt, setResumeTourPrompt] = useState(false);

  // Client-only EmotionEngine preferences & state (no backend schema needed)
  const initialPrefs = useMemo(() => loadClientEmotionPrefs(), []);
  const [expressiveness, setExpressivenessState] = useState(initialPrefs.expressiveness);
  const [hapticsEnabled, setHapticsEnabledState] = useState(initialPrefs.hapticsEnabled);
  const [emotionState, setEmotionState] = useState(() => ({
    ...createEmotionEngineState({ now: Date.now(), hour: new Date().getHours() }),
    expressiveness: initialPrefs.expressiveness,
  }));
  const emotionRef = useRef(emotionState);
  useEffect(() => {
    emotionRef.current = emotionState;
  }, [emotionState]);

  const setExpressiveness = useCallback((nextExpr) => {
    const clean = ["full", "gentle", "minimal"].includes(nextExpr) ? nextExpr : "full";
    setExpressivenessState(clean);
    saveClientEmotionPrefs({ expressiveness: clean, hapticsEnabled });
    setEmotionState((prev) => ({
      ...prev,
      expressiveness: clean,
      ...(clean === "minimal" ? { activeAction: null, intensity: 1 } : {}),
    }));
  }, [hapticsEnabled]);

  const setHapticsEnabled = useCallback((nextVal) => {
    const clean = Boolean(nextVal);
    setHapticsEnabledState(clean);
    saveClientEmotionPrefs({ expressiveness, hapticsEnabled: clean });
  }, [expressiveness]);

  const feel = useCallback(
    (emotion, opts = {}) => {
      const now = Date.now();
      const hour = new Date().getHours();
      const cur = emotionRef.current;
      const result = applyFeel(cur, emotion, { ...opts, now, hour });
      if (result.accepted) {
        emotionRef.current = result.state;
        setEmotionState(result.state);
        if (result.state.soundHint && stateRef.current?.settings?.sound_enabled) {
          playSingaariSound(result.state.soundHint, true);
        }
        if (result.state.shouldHaptic && hapticsEnabled) {
          triggerSingaariHaptic(true);
        }
      }
      return result;
    },
    [hapticsEnabled]
  );

  // Sync base mood, snooze, and editor typing with EmotionEngine + subscribe to eventBus
  useEffect(() => {
    if (!enabled) return undefined;
    const unsub = singaariBus.onAny((eventName, payload) => {
      const now = Date.now();
      const hour = new Date().getHours();
      const result = applyEmotionEvent(emotionRef.current, eventName, payload || {}, { now, hour });
      emotionRef.current = result.state;
      setEmotionState(result.state);
      if (result.accepted) {
        if (result.state.soundHint && stateRef.current?.settings?.sound_enabled) {
          playSingaariSound(result.state.soundHint, true);
        }
        if (result.state.shouldHaptic && hapticsEnabled) {
          triggerSingaariHaptic(true);
        }
      }
    });
    return unsub;
  }, [enabled, hapticsEnabled]);

  // Shared single-interval emotion ticker: neutral bridge, follow-ups, expiry, inactivity ladder
  useEffect(() => {
    if (!enabled) return undefined;
    const id = window.setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      const next = tickEmotionEngine(emotionRef.current, Date.now());
      if (next !== emotionRef.current) {
        emotionRef.current = next;
        setEmotionState(next);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [enabled]);

  // Track user activity for inactivity ladder (2m relaxed, 10m sleepy, 30m quiet) + wake stretch
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return undefined;
    const bump = () => {
      const now = Date.now();
      const cur = emotionRef.current;
      const wasSleeping = cur.inactivityStage === "sleepy" || cur.inactivityStage === "quiet";
      const next = {
        ...cur,
        lastActivityAt: now,
        inactivityStage: "active",
        ...(wasSleeping ? { currentEmotion: "relieved", activeAction: "stretch", expiresAt: now + 1800 } : {}),
      };
      emotionRef.current = next;
      if (wasSleeping || cur.inactivityStage !== "active") {
        setEmotionState(next);
      }
    };
    window.addEventListener("pointerdown", bump, { passive: true });
    window.addEventListener("keydown", bump, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", bump);
      window.removeEventListener("keydown", bump);
    };
  }, [enabled]);

  // Calm idle micro-actions every 20-40s only when no bubble is open and not typing/focused
  useEffect(() => {
    if (!enabled || expressiveness === "minimal") return undefined;
    const pool = personality.idle_micro_actions || ["adjust_hair", "sip_tea", "write_in_notebook", "stretch"];
    let timer = null;
    const schedule = () => {
      const wait = 20000 + Math.random() * 20000;
      timer = window.setTimeout(() => {
        const cur = emotionRef.current;
        if (
          !document.hidden &&
          !bubble &&
          !cur.isTypingInEditor &&
          !cur.focusMode &&
          !cur.snoozed &&
          cur.inactivityStage === "active" &&
          cur.expiresAt === 0
        ) {
          const action = pool[Math.floor(Math.random() * pool.length)];
          const next = { ...cur, activeAction: action, expiresAt: Date.now() + 2000 };
          emotionRef.current = next;
          setEmotionState(next);
        }
        schedule();
      }, wait);
    };
    schedule();
    return () => {
      if (timer) window.clearTimeout(timer);
    };
  }, [enabled, expressiveness, bubble]);

  // Expose dev-only helper for manual testing in console
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    window.singaari = { feel, emit: (ev, payload) => singaariBus.emit(ev, payload) };
    return () => {
      delete window.singaari;
    };
  }, [feel]);

  // Keep EmotionEngine baseMood and snooze synced with loaded state
  useEffect(() => {
    if (!state) return;
    const baseMood = computeBaseMood({
      hour: new Date().getHours(),
      mood: state.goal?.mood || null,
      completionPct: state.progress?.completion_pct || 0,
      missedYesterday: Boolean(state.streak?.missed_yesterday),
    });
    const snoozed = state.settings?.snoozed_date === getLocalDateKey();
    setEmotionState((prev) => {
      const next = { ...prev, baseMood, snoozed };
      emotionRef.current = next;
      return next;
    });
  }, [state]);

  const bubbleTimerRef = useRef(null);
  const popupTimerRef = useRef(null);
  const isTypingRef = useRef(false);
  const typingIdleTimerRef = useRef(null);
  const messageQueueRef = useRef([]);
  const stateRef = useRef(null);
  const dateKeyRef = useRef(getLocalDateKey());

  const VISIT_GOAL_FLAG = "singaari_goal_prompt_seen_";
  const VISIT_HOOK_FLAG = "singaari_visit_hook_seen_";

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const clearBubbleTimer = () => {
    if (bubbleTimerRef.current) {
      window.clearTimeout(bubbleTimerRef.current);
      bubbleTimerRef.current = null;
    }
  };

  const dismissBubble = useCallback(() => {
    clearBubbleTimer();
    setBubble(null);
  }, []);

  const clearPopupTimer = () => {
    if (popupTimerRef.current) {
      window.clearTimeout(popupTimerRef.current);
      popupTimerRef.current = null;
    }
  };

  const dismissVisitHook = useCallback(() => {
    setVisitHookPopup(null);
  }, []);

  const dismissMilestonePopup = useCallback(() => {
    clearPopupTimer();
    setMilestonePopup(null);
  }, []);

  const sendBrowserNotification = useCallback(
    (title, body, { requireHidden = false } = {}) => {
      const s = stateRef.current;
      if (!s?.settings?.browser_notifications) return;
      if (typeof window === "undefined" || !("Notification" in window)) return;
      if (window.Notification.permission !== "granted") return;
      if (requireHidden && !document.hidden) return;
      try {
        new window.Notification(sanitizeSingaariText(title || "Singaari"), {
          body: sanitizeSingaariText(body || ""),
        });
      } catch {
        // Ignore notification errors
      }
    },
    []
  );

  const displayBubbleNow = useCallback(
    (msg, { force = false, sound = "pop", notify = false } = {}) => {
      const s = stateRef.current;
      if (!enabled || isProctoredExam) return;
      if (!force && s?.settings?.snoozed_date === getLocalDateKey()) return;
      if (!force && s?.settings?.avatar_hidden) return;

      const cleanText = sanitizeSingaariText(msg.text);
      if (!cleanText) return;

      clearBubbleTimer();
      setBubble({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        text: cleanText,
        expression: msg.expression || "happy",
        actionLabel: msg.actionLabel ? sanitizeSingaariText(msg.actionLabel) : null,
        onAction: msg.onAction || null,
      });
      setHasUnread(true);
      // Sound is off by default; plays only when student explicitly enables it
      playSingaariSound(sound, Boolean(s?.settings?.sound_enabled));

      if (notify) {
        sendBrowserNotification("Singaari", cleanText, { requireHidden: true });
      }

      bubbleTimerRef.current = window.setTimeout(() => {
        setBubble(null);
      }, 8200);
    },
    [enabled, isProctoredExam, sendBrowserNotification]
  );

  const enqueueMessage = useCallback(
    (msg, opts = {}) => {
      if (!enabled || isProctoredExam) return;
      if (isTypingRef.current && !opts.immediate) {
        messageQueueRef.current.push({ msg, opts });
        return;
      }
      displayBubbleNow(msg, opts);
    },
    [enabled, isProctoredExam, displayBubbleNow]
  );

  const flushQueue = useCallback(() => {
    if (messageQueueRef.current.length === 0) return;
    const next = messageQueueRef.current.shift();
    messageQueueRef.current = [];
    if (next) displayBubbleNow(next.msg, next.opts);
  }, [displayBubbleNow]);

  const setEditorTyping = useCallback(
    (typing) => {
      if (typingIdleTimerRef.current) {
        window.clearTimeout(typingIdleTimerRef.current);
        typingIdleTimerRef.current = null;
      }
      if (typing) {
        isTypingRef.current = true;
        emotionRef.current = { ...emotionRef.current, isTypingInEditor: true };
        setEmotionState(emotionRef.current);
        typingIdleTimerRef.current = window.setTimeout(() => {
          isTypingRef.current = false;
          emotionRef.current = { ...emotionRef.current, isTypingInEditor: false };
          setEmotionState(emotionRef.current);
        }, 12000);
      } else {
        isTypingRef.current = false;
        emotionRef.current = { ...emotionRef.current, isTypingInEditor: false };
        setEmotionState(emotionRef.current);
        flushQueue();
      }
    },
    [flushQueue]
  );

  const setEditorSnapshot = useCallback((snapshot) => {
    setEditorSnapshotState(snapshot || null);
  }, []);

  const refreshState = useCallback(async () => {
    if (!enabled) return null;
    const dk = getLocalDateKey();
    dateKeyRef.current = dk;
    const loaded = await storage.loadState(dk);
    setState(loaded);
    return loaded;
  }, [enabled, storage]);

  useEffect(() => {
    if (!enabled) {
      setState(null);
      setWelcomeOpen(false);
      setTourActive(false);
      setGoalModalOpen(false);
      setVisitHookPopup(null);
      setMilestonePopup(null);
      setPanelOpen(false);
      setBubble(null);
      setEditorSnapshotState(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    storage
      .loadState(getLocalDateKey())
      .then((loaded) => {
        if (cancelled) return;
        setState(loaded);
        setLoading(false);
        if (isProctoredExam) return;

        const today = getLocalDateKey();
        const s = loaded.settings || {};

        if (!s.welcome_seen) {
          singaariBus.emit("app_opened_first_time");
          setWelcomeOpen(true);
          return;
        }
        singaariBus.emit("daily_first_visit", {
          missedYesterday: Boolean(loaded.streak?.missed_yesterday && !loaded.streak?.active_today),
          hour: new Date().getHours(),
        });
        if (s.tour_status === "in_progress") {
          setTourStep(s.tour_step || 0);
          setResumeTourPrompt(true);
          return;
        }
        const goalSeenKey = `${VISIT_GOAL_FLAG}${user.id}_${today}`;
        const hookSeenKey = `${VISIT_HOOK_FLAG}${user.id}_${today}`;
        const goalPromptSeenThisVisit = (() => {
          try { return window.sessionStorage.getItem(goalSeenKey) === "1"; } catch { return false; }
        })();
        const hookSeenThisVisit = (() => {
          try { return window.sessionStorage.getItem(hookSeenKey) === "1"; } catch { return false; }
        })();

        if (!loaded.goal?.is_set && !goalPromptSeenThisVisit && !s.avatar_hidden && s.snoozed_date !== today) {
          try { window.sessionStorage.setItem(goalSeenKey, "1"); } catch { /* ignore */ }
          window.setTimeout(() => {
            if (!cancelled && !window.location.pathname.startsWith("/student/exam/")) {
              setGoalModalOpen(true);
            }
          }, 900);
          return;
        }

        if (loaded.goal?.is_set && !loaded.progress?.is_goal_complete && !hookSeenThisVisit && !s.avatar_hidden && s.snoozed_date !== today) {
          try { window.sessionStorage.setItem(hookSeenKey, "1"); } catch { /* ignore */ }
          const summary = getGoalRemainingSummary(loaded);
          const hook = getHookMessage("visit_pending_goal", s.tanglish_enabled, {
            left: summary.leftTotal || 1,
            track: summary.nextLabel || "Java",
          });
          const title = s.tanglish_enabled
            ? "Vaanga, today's goal mudikkalaam"
            : "Ready for today's study win?";
          window.setTimeout(() => {
            if (!cancelled && !window.location.pathname.startsWith("/student/exam/")) {
              setVisitHookPopup({
                title,
                hookText: hook.text,
                expression: hook.expression,
                route: summary.nextRoute,
                actionLabel: s.tanglish_enabled
                  ? `Solve Next ${summary.nextLabel}`
                  : `Solve Next ${summary.nextLabel}`,
              });
              sendBrowserNotification("Singaari", hook.text, { requireHidden: true });
            }
          }, 900);
          return;
        }

        const isSunday = new Date().getDay() === 0;
        if (
          isSunday &&
          loaded.weekly_summary?.week_key &&
          s.last_weekly_summary_week !== loaded.weekly_summary.week_key &&
          !s.avatar_hidden &&
          s.snoozed_date !== today
        ) {
          displayBubbleNow({
            text: s.tanglish_enabled
              ? "Iniya Sunday. Indha week summary ready-a irukku, paarunga."
              : "Happy Sunday. Your weekly learning summary is ready to view.",
            expression: "cheering",
            actionLabel: "View Summary",
            onAction: () => {
              setPanelTab("summary");
              setPanelOpen(true);
              storage.patchSettings({ last_weekly_summary_week: loaded.weekly_summary.week_key });
            },
          });
          return;
        }

        if (canSendProactiveNudge(s, today)) {
          const greeting = getGreetingMessage(s.tanglish_enabled);
          const nudge = getGoalNudge(loaded, s.tanglish_enabled);
          const text = loaded.streak?.missed_yesterday && !loaded.streak?.active_today
            ? nudge.text
            : greeting.text;
          const expression = loaded.streak?.missed_yesterday && !loaded.streak?.active_today
            ? nudge.expression
            : greeting.expression;
          window.setTimeout(() => {
            if (!cancelled && !window.location.pathname.startsWith("/student/exam/")) {
              displayBubbleNow({ text, expression }, { notify: true });
              storage.patchSettings({ touch_nudge: true }).then((updated) => {
                setState((prev) => (prev ? { ...prev, settings: updated } : prev));
              });
            }
          }, 900);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, user?.id]);

  useEffect(() => {
    if (!enabled) return undefined;
    const id = window.setInterval(() => {
      const nowKey = getLocalDateKey();
      if (nowKey !== dateKeyRef.current) {
        dateKeyRef.current = nowKey;
        refreshState();
      }
    }, 60 * 1000);
    return () => window.clearInterval(id);
  }, [enabled, refreshState]);

  useEffect(() => {
    if (!enabled || isProctoredExam) return undefined;
    const id = window.setInterval(() => {
      const s = stateRef.current;
      if (!s || panelOpen || tourActive || goalModalOpen || welcomeOpen || visitHookPopup || milestonePopup) return;
      if (isTypingRef.current) return;
      if (!canSendProactiveNudge(s.settings, getLocalDateKey())) return;
      const nudge = getGoalNudge(s, s.settings?.tanglish_enabled);
      displayBubbleNow(nudge, { notify: true });
      storage.patchSettings({ touch_nudge: true }).then((updated) => {
        setState((prev) => (prev ? { ...prev, settings: updated } : prev));
      });
    }, 5 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [enabled, isProctoredExam, panelOpen, tourActive, goalModalOpen, welcomeOpen, visitHookPopup, milestonePopup, displayBubbleNow, storage]);

  const requestNotificationPermission = useCallback(async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
    let result = window.Notification.permission;
    if (result === "default") {
      try {
        result = await window.Notification.requestPermission();
      } catch {
        return "denied";
      }
    }
    if (result === "granted") {
      const updated = await storage.patchSettings({ browser_notifications: true });
      setState((prev) => (prev ? { ...prev, settings: updated } : prev));
      try {
        new window.Notification("Singaari", {
          body: stateRef.current?.settings?.tanglish_enabled
            ? "Notifications on aayiduchu. Daily goals and wins-ku gentle reminders kuduppen."
            : "Reminders are on. I'll send gentle nudges for your daily goals and celebrations.",
        });
      } catch {
        // Ignore notification errors
      }
    }
    return result;
  }, [storage]);

  const updateSettings = useCallback(
    async (patch) => {
      const updated = await storage.patchSettings(patch);
      setState((prev) => (prev ? { ...prev, settings: updated } : prev));
      return updated;
    },
    [storage]
  );

  const dismissWelcome = useCallback(
    async (prefs = {}) => {
      setWelcomeOpen(false);
      await updateSettings({
        welcome_seen: true,
        tour_status: "dismissed",
        ...(prefs.nickname !== undefined ? { nickname: prefs.nickname || null } : {}),
        ...(prefs.tanglish_enabled !== undefined ? { tanglish_enabled: Boolean(prefs.tanglish_enabled) } : {}),
      });
      if (!stateRef.current?.goal?.is_set) {
        window.setTimeout(() => setGoalModalOpen(true), 350);
      }
    },
    [updateSettings]
  );

  const startTour = useCallback(
    async (startAtStep = 0, prefs = {}) => {
      setWelcomeOpen(false);
      setResumeTourPrompt(false);
      setSingleTourStep(false);
      setTourStep(startAtStep);
      setTourActive(true);
      await updateSettings({
        welcome_seen: true,
        tour_status: "in_progress",
        tour_step: startAtStep,
        ...(prefs.nickname !== undefined ? { nickname: prefs.nickname || null } : {}),
        ...(prefs.tanglish_enabled !== undefined ? { tanglish_enabled: Boolean(prefs.tanglish_enabled) } : {}),
      });
    },
    [updateSettings]
  );

  const startSingleTourStep = useCallback((stepIdx) => {
    setResumeTourPrompt(false);
    setSingleTourStep(true);
    setTourStep(stepIdx);
    setTourActive(true);
  }, []);

  const changeTourStep = useCallback(
    async (nextStep) => {
      setTourStep(nextStep);
      if (!singleTourStep) {
        await updateSettings({ tour_status: "in_progress", tour_step: nextStep });
      }
    },
    [singleTourStep, updateSettings]
  );

  const skipTour = useCallback(async () => {
    const wasSingle = singleTourStep;
    setTourActive(false);
    setSingleTourStep(false);
    if (wasSingle) return;
    setResumeTourPrompt(false);
    await updateSettings({
      welcome_seen: true,
      tour_status: "in_progress",
      tour_step: tourStep,
    });
    if (!stateRef.current?.goal?.is_set) {
      window.setTimeout(() => setGoalModalOpen(true), 300);
    }
  }, [singleTourStep, tourStep, updateSettings]);

  const completeTour = useCallback(async () => {
    const wasSingle = singleTourStep;
    setTourActive(false);
    setSingleTourStep(false);
    if (wasSingle) return;
    setResumeTourPrompt(false);
    setConfettiActive(true);
    singaariBus.emit("tour_completed");
    const res = await storage.recordEvent("tour_completed");
    if (res?.state) setState(res.state);
    const isTanglish = Boolean(stateRef.current?.settings?.tanglish_enabled);
    displayBubbleNow(
      {
        text: isTanglish
          ? "Tour complete. Tour Completed badge unlock aayiduchu."
          : "Tour complete. You earned the Tour Completed badge.",
        expression: "celebrating",
      },
      { force: true, sound: "celebrate" }
    );
    window.setTimeout(() => {
      if (!stateRef.current?.goal?.is_set) setGoalModalOpen(true);
    }, 1500);
  }, [singleTourStep, storage, displayBubbleNow]);

  const saveGoals = useCallback(
    async (payload) => {
      const next = await storage.saveGoals({ date_key: getLocalDateKey(), ...payload });
      setState(next);
      singaariBus.emit("goal_set");
      const isTanglish = Boolean(next?.settings?.tanglish_enabled);
      displayBubbleNow(
        {
          text: isTanglish
            ? "Today's goal set aayiduchu. Step by step pogalaam, naan inga irukken."
            : "Today's goal is locked in. I'll cheer you on after every step.",
          expression: "cheering",
        },
        { force: true, sound: "chime" }
      );
      return next;
    },
    [storage, displayBubbleNow]
  );

  const resetGoals = useCallback(async () => {
    const next = await storage.resetGoals(getLocalDateKey());
    setState(next);
    displayBubbleNow(
      { text: "Today's goal cleared. Set a fresh one whenever you're ready.", expression: "happy" },
      { force: true }
    );
  }, [storage, displayBubbleNow]);

  const recordMood = useCallback(
    async (mood, { silent = false } = {}) => {
      const next = await storage.saveMood(mood, getLocalDateKey());
      setState(next);
      if (mood === "tired") singaariBus.emit("mood_tired");
      else if (mood === "happy" || mood === "good") singaariBus.emit("mood_good");
      if (!silent) {
        const key = mood === "happy" ? "mood_happy" : mood === "tired" ? "mood_tired" : "mood_neutral";
        displayBubbleNow(getReactionMessage(key, next?.settings?.tanglish_enabled), {
          force: true,
          sound: "pop",
        });
      }
      return next;
    },
    [storage, displayBubbleNow]
  );

  const snoozeToday = useCallback(async () => {
    await updateSettings({ snoozed_date: getLocalDateKey() });
    dismissBubble();
  }, [updateSettings, dismissBubble]);

  const activateStreakFreeze = useCallback(async () => {
    try {
      const next = await storage.useStreakFreeze(getLocalDateKey());
      setState(next);
      displayBubbleNow(
        { text: "Streak freeze applied. Your streak is safe for today.", expression: "encouraging" },
        { force: true, sound: "chime" }
      );
    } catch (err) {
      displayBubbleNow(
        { text: err?.message || "Weekly streak freeze already used.", expression: "concerned" },
        { force: true }
      );
    }
  }, [storage, displayBubbleNow]);

  const clearChatHistory = useCallback(async () => {
    await storage.clearChatHistory();
    displayBubbleNow(
      { text: "Chat history cleared. Ready for a fresh conversation anytime.", expression: "happy" },
      { force: true }
    );
  }, [storage, displayBubbleNow]);

  const getWeeklySummaryMessage = useCallback(
    (language = "en") => storage.getWeeklySummaryMessage(language),
    [storage]
  );

  const notifyTimerPhase = useCallback(
    (finishedMode) => {
      const isTanglish = Boolean(stateRef.current?.settings?.tanglish_enabled);
      const text = finishedMode === "focus"
        ? isTanglish
          ? "Twenty-five minutes mudinjiduchu. Five minutes break eduthukkonga."
          : "Nice twenty-five minute focus block. Take a gentle five-minute break and stretch."
        : isTanglish
        ? "Break mudinjiduchu. Ready-a irundhaa next calm block start pannalaam."
        : "Break is done. Start your next calm focus block whenever you're ready.";
      displayBubbleNow({ text, expression: "encouraging" }, { force: true, sound: "chime" });
    },
    [displayBubbleNow]
  );

  const emitEvent = useCallback(
    async (eventType, { attemptsCount = 1, isCorrect = true, meta = {} } = {}) => {
      if (!enabled) return;
      isTypingRef.current = false;

      const prevState = stateRef.current;
      const res = await storage.recordEvent(eventType, { attemptsCount, isCorrect, meta });
      if (res?.state) setState(res.state);

      if (isProctoredExam) return;
      const nextState = res?.state || prevState;
      const isTanglish = Boolean(nextState?.settings?.tanglish_enabled);

      if (res?.goal_just_completed) {
        singaariBus.emit("goal_completed");
        const streakVal = nextState?.streak?.current_streak || 1;
        const hook = getHookMessage("after_solve_goal_complete", isTanglish, { streak: streakVal });
        setConfettiActive(true);
        displayBubbleNow(
          getReactionMessage("goal_complete", isTanglish, { streak: streakVal }),
          { force: true, sound: "celebrate", notify: true }
        );
        clearPopupTimer();
        setVisitHookPopup(null);
        setPanelOpen(false);
        setGoalModalOpen(false);
        popupTimerRef.current = window.setTimeout(() => {
          setMilestonePopup({
            badgeLabel: isTanglish ? "Daily Goal Complete" : "Daily Goal Complete",
            title: isTanglish ? "Semma work, innikki goal done" : "You finished today's goal",
            hookText: hook.text,
            xpAwarded: res?.xp_awarded || 40,
            expression: "celebrating",
            unlockedBadgeName: res?.newly_unlocked_badges?.[0]?.name || null,
          });
        }, eventType === "java_solved" || eventType === "sql_solved" ? 700 : 120);
        sendBrowserNotification("Singaari", hook.text, { requireHidden: false });
        return;
      }

      if (res?.newly_unlocked_badges?.length > 0 && (eventType === "java_solved" || eventType === "sql_solved" || eventType === "match_win")) {
        const badge = res.newly_unlocked_badges[0];
        const summary = getGoalRemainingSummary(nextState);
        const hook = !summary.hasGoal
          ? getHookMessage("after_solve_no_goal", isTanglish)
          : summary.isComplete
          ? getHookMessage("after_solve_goal_complete", isTanglish, { streak: nextState?.streak?.current_streak || 1 })
          : getHookMessage("after_solve_goal_pending", isTanglish, {
              done: summary.doneTotal,
              target: summary.targetTotal,
              left: summary.leftTotal,
              track: summary.nextLabel,
            });
        setConfettiActive(true);
        displayBubbleNow(
          {
            text: `${badge.name} badge unlocked. Plus ${res.xp_awarded || 0} XP.`,
            expression: "celebrating",
          },
          { force: true, sound: "celebrate", notify: true }
        );
        clearPopupTimer();
        setVisitHookPopup(null);
        setPanelOpen(false);
        setGoalModalOpen(false);
        popupTimerRef.current = window.setTimeout(() => {
          setMilestonePopup({
            badgeLabel: isTanglish ? "Badge Unlocked" : "Badge Unlocked",
            title: isTanglish ? "Pudhu milestone reach panniteenga" : "You unlocked a new badge",
            unlockedBadgeName: badge.name,
            hookText: hook.text,
            xpAwarded: res?.xp_awarded || 0,
            expression: "celebrating",
            nextRoute: summary.nextRoute,
          });
        }, 700);
        return;
      }

      if (eventType === "java_run_error" || eventType === "sql_run_error") {
        singaariBus.emit(eventType === "sql_run_error" ? "sql_syntax_error" : "code_compile_error");
        enqueueMessage(getReactionMessage("error", isTanglish), { immediate: true, sound: "pop" });
      } else if (eventType === "tests_failed") {
        singaariBus.emit("tests_failed");
        enqueueMessage(getReactionMessage("tests_failed", isTanglish), { immediate: true, sound: "pop" });
      } else if (eventType === "java_solved" || eventType === "sql_solved") {
        singaariBus.emit(attemptsCount <= 1 ? "solved_first_attempt" : "solved_after_many_attempts", {
          attempts: attemptsCount,
        });
        const cat = attemptsCount <= 1 ? "solved_first_try" : "solved_persistent";
        const base = getReactionMessage(cat, isTanglish);
        const summary = getGoalRemainingSummary(nextState);

        let text = base.text;
        if (summary.hasGoal && summary.doneTotal > 0 && summary.leftTotal > 0) {
          if (Math.abs(summary.doneTotal / summary.targetTotal - 0.5) < 0.08) {
            singaariBus.emit("goal_halfway");
            text = `${getReactionMessage("progress_halfway", isTanglish).text} (${summary.doneTotal}/${summary.targetTotal})`;
          } else {
            singaariBus.emit("goal_unit_completed", { remaining: summary.leftTotal });
            text = getReactionMessage("progress_step", isTanglish, {
              done: summary.doneTotal,
              left: summary.leftTotal,
            }).text;
          }
        }
        const hook = !summary.hasGoal
          ? getHookMessage("after_solve_no_goal", isTanglish)
          : summary.isComplete
          ? getHookMessage("after_solve_goal_complete", isTanglish, { streak: nextState?.streak?.current_streak || 1 })
          : getHookMessage("after_solve_goal_pending", isTanglish, {
              done: summary.doneTotal,
              target: summary.targetTotal,
              left: summary.leftTotal,
              track: summary.nextLabel,
            });
        setConfettiActive(true);
        displayBubbleNow(
          { text: res?.xp_awarded ? `${text} (+${res.xp_awarded} XP)` : text, expression: "cheering" },
          { force: true, sound: "celebrate", notify: true }
        );
        clearPopupTimer();
        setVisitHookPopup(null);
        setPanelOpen(false);
        setGoalModalOpen(false);
        popupTimerRef.current = window.setTimeout(() => {
          setMilestonePopup({
            badgeLabel:
              attemptsCount <= 1
                ? isTanglish ? "First Try Solve" : "First Try Solve"
                : isTanglish ? "Solved With Persistence" : "Solved",
            title:
              eventType === "sql_solved"
                ? isTanglish ? "SQL query accepted" : "SQL query accepted"
                : isTanglish ? "Java problem accepted" : "Java problem accepted",
            hookText: hook.text,
            xpAwarded: res?.xp_awarded || 0,
            expression: summary.isComplete ? "celebrating" : "cheering",
            nextRoute: summary.nextRoute,
          });
        }, 750);
      } else if (eventType === "mcq_completed" && isCorrect) {
        const g = nextState?.goal;
        const p = nextState?.progress;
        if (g?.mcq_target > 0 && (p?.mcq_solved || 0) <= g.mcq_target) {
          const left = Math.max(0, g.mcq_target - (p?.mcq_solved || 0));
          displayBubbleNow(
            getReactionMessage("progress_step", isTanglish, { done: p.mcq_solved, left }),
            { force: true, sound: "chime", notify: true }
          );
          if (left > 0 && p.mcq_solved === Math.ceil(g.mcq_target / 2)) {
            const summary = getGoalRemainingSummary(nextState);
            const hook = getHookMessage("after_solve_goal_pending", isTanglish, {
              done: summary.doneTotal,
              target: summary.targetTotal,
              left: summary.leftTotal,
              track: summary.nextLabel,
            });
            setMilestonePopup({
              badgeLabel: "Halfway Through MCQ Goal",
              title: isTanglish ? "MCQ halfway mark crossed" : "Halfway through your MCQ goal",
              hookText: hook.text,
              xpAwarded: res?.xp_awarded || 10,
              expression: "cheering",
              nextRoute: "/student/mcq-practice",
            });
          }
        }
      } else if (eventType === "match_win") {
        singaariBus.emit("match_won");
        setConfettiActive(true);
        displayBubbleNow(getReactionMessage("match_win", isTanglish), {
          force: true,
          sound: "celebrate",
        });
      } else if (eventType === "match_loss") {
        singaariBus.emit("match_lost");
        displayBubbleNow(getReactionMessage("match_loss", isTanglish), {
          force: true,
          sound: "pop",
        });
      }
    },
    [enabled, isProctoredExam, storage, displayBubbleNow, enqueueMessage, sendBrowserNotification]
  );

  const openPanel = useCallback((tab = "chat") => {
    setHasUnread(false);
    setGoalModalOpen(false);
    setVisitHookPopup(null);
    setMilestonePopup(null);
    setPanelTab(tab);
    setPanelOpen(true);
  }, []);

  const openGoalModal = useCallback(() => {
    setPanelOpen(false);
    setVisitHookPopup(null);
    setMilestonePopup(null);
    setGoalModalOpen(true);
  }, []);

  const value = {
    enabled,
    isProctoredExam,
    loading,
    state,
    editorSnapshot,
    emotionState,
    expressiveness,
    hapticsEnabled,
    setExpressiveness,
    setHapticsEnabled,
    feel,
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
    setEditorTyping,
    setEditorSnapshot,
    openPanel,
    openGoalModal,
    dismissBubble,
    dismissVisitHook,
    dismissMilestonePopup,
    requestNotificationPermission,
    dismissWelcome,
    startTour,
    startSingleTourStep,
    changeTourStep,
    skipTour,
    completeTour,
    saveGoals,
    resetGoals,
    recordMood,
    updateSettings,
    snoozeToday,
    activateStreakFreeze,
    clearChatHistory,
    getWeeklySummaryMessage,
    notifyTimerPhase,
    emitEvent,
    refreshState,
  };

  return <SingaariContext.Provider value={value}>{children}</SingaariContext.Provider>;
}

export function useSingaari() {
  const ctx = useContext(SingaariContext);
  if (!ctx) {
    return {
      enabled: false,
      state: null,
      loading: false,
      setEditorTyping: () => {},
      setEditorSnapshot: () => {},
      emitEvent: () => {},
      feel: () => ({ accepted: false }),
      emotionState: null,
      expressiveness: "full",
      hapticsEnabled: false,
      setExpressiveness: () => {},
      setHapticsEnabled: () => {},
      openPanel: () => {},
      openGoalModal: () => {},
      requestNotificationPermission: async () => "unsupported",
    };
  }
  return ctx;
}
