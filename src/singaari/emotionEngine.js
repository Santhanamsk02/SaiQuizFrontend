import emotionMap from "./emotionMap.json";
import personality from "./personality.json";
import { AVATAR_STATES, needsNeutralBridge, normalizeEmotion } from "./avatarStates.js";

/**
 * Pure, deterministic EmotionEngine for Singaari.
 * Manages base mood, fast-changing current emotion, intensity (1-3),
 * priority queue, cooldowns, continuity bridge, memory, error ladder,
 * anti-annoyance caps, inactivity ladder, and expressiveness levels.
 */

const PRIORITY = {
  idle: 0,
  low: 10,
  normal: 20,
  listening: 35,
  error: 50,
  encouragement: 60,
  celebration: 80,
  focus: 85,
  system: 90,
};

function priorityForEmotion(emotion, intensity = 1) {
  if (emotion === "focused") return PRIORITY.focus;
  if (emotion === "apologetic") return PRIORITY.system;
  if (emotion === "celebrating" || emotion === "cheering" || emotion === "surprised") {
    return PRIORITY.celebration + intensity;
  }
  if (emotion === "proud" || emotion === "encouraging") {
    return PRIORITY.encouragement + intensity;
  }
  if (emotion === "reassuring" || emotion === "concerned" || emotion === "comforting") {
    return PRIORITY.error + intensity;
  }
  if (emotion === "listening") return PRIORITY.listening;
  if (emotion === "sleepy" || emotion === "neutral") return PRIORITY.idle;
  return PRIORITY.normal + intensity;
}

export function getTimeBucket(hour) {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  if (hour >= 21 && hour <= 23) return "late_night";
  return "very_late";
}

export function computeBaseMood({ hour = 12, mood = null, completionPct = 0, missedYesterday = false } = {}) {
  if (hour >= 21 || hour < 5) return "sleepy";
  if (mood === "tired" || missedYesterday) return "caring";
  if (mood === "happy" || completionPct >= 50) return "cheerful";
  return "calm";
}

export function baseMoodToEmotion(baseMood) {
  if (baseMood === "sleepy") return "sleepy";
  if (baseMood === "caring") return "concerned";
  if (baseMood === "cheerful") return "happy";
  return "neutral";
}

export function createEmotionEngineState({ now = 0, hour = 12, mood = null, completionPct = 0 } = {}) {
  const baseMood = computeBaseMood({ hour, mood, completionPct });
  return {
    baseMood,
    currentEmotion: baseMoodToEmotion(baseMood),
    intensity: 1,
    activeAction: null,
    reason: "init",
    startedAt: now,
    expiresAt: 0,
    bridgeTo: null,
    followUp: null,
    followUpAt: 0,
    lastEmotions: [],
    lastFiredByEmotion: {},
    lastBigReactionAt: -Infinity,
    proactiveTimestamps: [],
    consecutiveErrors: 0,
    consecutiveSuccesses: 0,
    isTypingInEditor: false,
    focusMode: false,
    snoozed: false,
    expressiveness: "full", // "full" | "gentle" | "minimal"
    lastActivityAt: now,
    inactivityStage: "active", // "active" | "relaxed" | "sleepy" | "quiet"
    coldTeaDate: null,
    offerHint: false,
    offerGentleGoal: false,
    soundHint: null,
    shouldHaptic: false,
    announceText: "",
  };
}

function clampIntensity(intensity, expressiveness) {
  const n = Math.max(1, Math.min(3, Math.round(Number(intensity) || 1)));
  if (expressiveness === "minimal") return 1;
  if (expressiveness === "gentle") return Math.min(2, n);
  return n;
}

function scaleDuration(baseMs, intensity, expressiveness) {
  if (!baseMs || baseMs <= 0) return 0;
  const factor = intensity === 3 ? 1.25 : intensity === 2 ? 1.1 : 1.0;
  const exprFactor = expressiveness === "minimal" ? 0.75 : 1.0;
  return Math.round(baseMs * factor * exprFactor);
}

/**
 * Pure transition: request a specific emotion directly (singaari.feel).
 */
export function applyFeel(
  state,
  rawEmotion,
  {
    intensity = 1,
    reason = "manual",
    duration = null,
    action = null,
    followUp = null,
    proactive = false,
    force = false,
    now = Date.now(),
    hour = 12,
    offerHint = false,
    offerGentleGoal = false,
    soundHint = null,
    shouldHaptic = false,
  } = {}
) {
  const cfg = personality.anti_annoyance;
  let emotion = normalizeEmotion(rawEmotion);

  // Late-night rule: after midnight (00:00-04:59), never celebrate all-nighters harshly.
  if (hour >= 0 && hour < 5 && (emotion === "cheering" || emotion === "celebrating")) {
    emotion = "concerned";
    reason = "late_night_care";
  }

  // Snooze or Focus mode blocks proactive reactions
  if (!force && (state.snoozed || (state.focusMode && emotion !== "focused"))) {
    return { state, accepted: false, blockedBy: state.snoozed ? "snoozed" : "focus_mode" };
  }

  // Typing in editor suppresses everything except the quiet listening pose
  if (!force && state.isTypingInEditor && emotion !== "listening") {
    return { state, accepted: false, blockedBy: "editor_typing" };
  }

  // Quiet 30-min inactivity rejects proactive nudges until user returns
  if (!force && proactive && state.inactivityStage === "quiet") {
    return { state, accepted: false, blockedBy: "inactive_quiet" };
  }

  const nextIntensity = clampIntensity(intensity, state.expressiveness);

  // Cooldown: same emotion cannot fire twice within 20 seconds (unless forced)
  const lastSame = state.lastFiredByEmotion[emotion];
  if (!force && typeof lastSame === "number" && now - lastSame < cfg.same_emotion_cooldown_ms) {
    return { state, accepted: false, blockedBy: "emotion_cooldown" };
  }

  // Big reaction cap: intensity 3 at most once per 5 minutes (unless forced)
  let effectiveIntensity = nextIntensity;
  if (!force && effectiveIntensity === 3 && now - state.lastBigReactionAt < cfg.big_reaction_cooldown_ms) {
    effectiveIntensity = 2;
  }

  // Proactive hourly cap: max 3 proactive emotional reactions per hour
  const recentProactive = state.proactiveTimestamps.filter((ts) => now - ts < 3600000);
  if (!force && proactive && recentProactive.length >= cfg.max_proactive_per_hour) {
    return { state, accepted: false, blockedBy: "hourly_proactive_cap" };
  }

  // Priority check against currently active non-expired emotion
  const stillActive = state.expiresAt > now;
  if (!force && stillActive) {
    const curPrio = priorityForEmotion(state.currentEmotion, state.intensity);
    const nextPrio = priorityForEmotion(emotion, effectiveIntensity);
    if (nextPrio < curPrio) {
      return { state, accepted: false, blockedBy: "lower_priority" };
    }
  }

  const baseDuration = duration !== null ? duration : emotion === "surprised" ? 950 : 3400;
  const finalDuration = scaleDuration(baseDuration, effectiveIntensity, state.expressiveness);

  const shouldBridge = !force && needsNeutralBridge(state.currentEmotion, emotion);
  const resolvedAction = state.expressiveness === "minimal" ? null : action || AVATAR_STATES[emotion]?.defaultAction || null;
  const nextHistory = [...state.lastEmotions, emotion].slice(-3);

  const nextState = {
    ...state,
    currentEmotion: shouldBridge ? "neutral" : emotion,
    intensity: effectiveIntensity,
    activeAction: resolvedAction,
    reason,
    startedAt: now,
    expiresAt: finalDuration > 0 ? now + finalDuration : 0,
    bridgeTo: shouldBridge
      ? {
          emotion,
          intensity: effectiveIntensity,
          action: resolvedAction,
          at: now + cfg.continuity_neutral_ms,
        }
      : null,
    followUp: followUp || (emotion === "surprised" ? "proud" : null),
    followUpAt: followUp || emotion === "surprised" ? now + Math.min(finalDuration || 950, 950) : 0,
    lastEmotions: nextHistory,
    lastFiredByEmotion: {
      ...state.lastFiredByEmotion,
      [emotion]: now,
    },
    lastBigReactionAt: effectiveIntensity === 3 ? now : state.lastBigReactionAt,
    proactiveTimestamps: proactive ? [...recentProactive, now] : recentProactive,
    offerHint: Boolean(offerHint),
    offerGentleGoal: Boolean(offerGentleGoal),
    soundHint: state.expressiveness === "minimal" ? null : soundHint,
    shouldHaptic: Boolean(shouldHaptic && state.expressiveness !== "minimal"),
    announceText: emotion !== state.currentEmotion ? `Singaari is ${AVATAR_STATES[emotion]?.label.toLowerCase() || emotion}` : "",
  };

  return { state: nextState, accepted: true, blockedBy: null, bridged: shouldBridge };
}

/**
 * Pure transition: translate a semantic event name from emotionMap.json into an emotion state.
 */
export function applyEmotionEvent(state, eventName, payload = {}, { now = Date.now(), hour = 12 } = {}) {
  const rule = emotionMap[eventName];
  if (!rule) {
    return { state, accepted: false, blockedBy: "unknown_event" };
  }

  // Update consecutive error/success memory
  let nextState = { ...state };
  const isErrorEvent =
    eventName === "code_compile_error" ||
    eventName === "sql_syntax_error" ||
    eventName === "tests_failed";
  const isSolveEvent =
    eventName === "solved_first_attempt" ||
    eventName === "solved_after_many_attempts" ||
    eventName === "goal_completed" ||
    eventName === "code_run_success";

  if (isErrorEvent) {
    nextState.consecutiveErrors = (state.consecutiveErrors || 0) + 1;
    nextState.consecutiveSuccesses = 0;
  } else if (isSolveEvent) {
    nextState.consecutiveSuccesses = (state.consecutiveSuccesses || 0) + 1;
    nextState.consecutiveErrors = 0;
  }

  // Handle focus mode toggling
  if (eventName === "focus_mode_start") {
    nextState.focusMode = true;
  } else if (eventName === "focus_mode_end") {
    nextState.focusMode = false;
  }

  // Resolve emotion/intensity/action using rule + time of day + error ladder
  let emotion = rule.emotion;
  let intensity = payload.intensity || rule.intensity || 1;
  let action = payload.action || rule.action || null;
  let offerHint = Boolean(rule.offer_hint);
  let offerGentleGoal = Boolean(rule.offer_gentle_goal);
  let followUp = rule.follow_up || null;

  if (eventName === "daily_first_visit" && rule.by_time_of_day) {
    const bucket = getTimeBucket(hour);
    const chosen = rule.by_time_of_day[bucket];
    if (chosen) {
      emotion = chosen.emotion;
      intensity = chosen.intensity;
    }
  }

  if (rule.error_ladder && Array.isArray(rule.error_ladder)) {
    const idx = Math.min(rule.error_ladder.length - 1, Math.max(0, nextState.consecutiveErrors - 1));
    const step = rule.error_ladder[idx];
    emotion = step.emotion;
    intensity = step.intensity;
    action = step.action || action;
    offerHint = Boolean(step.offer_hint);
  }

  if (eventName === "focus_mode_end") {
    const minutes = Number(payload.minutes || 0);
    emotion = minutes >= 20 ? "proud" : "relieved";
    intensity = minutes >= 20 ? 2 : 1;
  }

  if (eventName === "goal_unit_completed" && typeof payload.remaining === "number") {
    intensity = payload.remaining <= 1 ? 2 : 1;
  }

  // Never play error sounds (Part 8 rule)
  const soundHint = isErrorEvent ? null : rule.sound || null;

  const escalatedErrorHint = Boolean(rule.error_ladder && offerHint && !state.offerHint);

  return applyFeel(nextState, emotion, {
    intensity,
    reason: eventName,
    duration: payload.duration ?? rule.duration_ms ?? null,
    action,
    followUp,
    proactive: Boolean(rule.proactive),
    force: Boolean(
      payload.force ||
        eventName === "focus_mode_start" ||
        eventName === "focus_mode_end" ||
        escalatedErrorHint
    ),
    now,
    hour,
    offerHint,
    offerGentleGoal,
    soundHint,
    shouldHaptic: Boolean(rule.haptic),
  });
}

/**
 * Pure tick handler: completes neutral continuity bridges, follow-up poses,
 * returns expired emotions to base mood, and advances the inactivity ladder.
 */
export function tickEmotionEngine(state, now = Date.now()) {
  const cfg = personality.anti_annoyance;
  let next = state;

  // Complete neutral bridge
  if (state.bridgeTo && now >= state.bridgeTo.at) {
    next = {
      ...next,
      currentEmotion: state.bridgeTo.emotion,
      intensity: state.bridgeTo.intensity,
      activeAction: state.bridgeTo.action,
      bridgeTo: null,
    };
  } else if (state.followUp && state.followUpAt > 0 && now >= state.followUpAt) {
    next = {
      ...next,
      currentEmotion: state.followUp,
      intensity: 1,
      activeAction: AVATAR_STATES[state.followUp]?.defaultAction || null,
      followUp: null,
      followUpAt: 0,
    };
  } else if (state.expiresAt > 0 && now >= state.expiresAt && !state.focusMode) {
    const baseEmotion = baseMoodToEmotion(state.baseMood);
    if (state.currentEmotion !== baseEmotion || state.activeAction) {
      next = {
        ...next,
        currentEmotion: baseEmotion,
        intensity: 1,
        activeAction: null,
        expiresAt: 0,
      };
    }
  }

  // Inactivity ladder (2m relaxed, 10m sleepy, 30m quiet)
  const idleMs = Math.max(0, now - (next.lastActivityAt ?? now));
  let stage = "active";
  if (idleMs >= cfg.inactivity_quiet_ms) stage = "quiet";
  else if (idleMs >= cfg.inactivity_sleepy_ms) stage = "sleepy";
  else if (idleMs >= cfg.inactivity_relaxed_ms) stage = "relaxed";

  if (stage !== next.inactivityStage && !next.focusMode) {
    next = {
      ...next,
      inactivityStage: stage,
      ...(stage === "sleepy"
        ? { currentEmotion: "sleepy", intensity: 1, activeAction: "yawn" }
        : stage === "relaxed" && next.expiresAt === 0
        ? { currentEmotion: "neutral", intensity: 1, activeAction: null }
        : {}),
    };
  }

  return next;
}

/**
 * Pure check for the cold-tea running gag (allowed at most once per calendar day).
 */
export function canUseColdTeaGag(state, todayDateKey) {
  if (!todayDateKey) return false;
  if (state.coldTeaDate === todayDateKey) return false;
  return personality.running_gag.preferred_emotions.includes(state.currentEmotion);
}

export function markColdTeaGagUsed(state, todayDateKey) {
  return { ...state, coldTeaDate: todayDateKey };
}
