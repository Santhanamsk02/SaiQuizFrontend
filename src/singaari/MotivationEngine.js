import messagesEn from "./messages.en.json";
import messagesTa from "./messages.tanglish.json";
import { sanitizeSingaariText } from "./sanitizer";
import { answerSingaariQuestion } from "./IntentRouter";

export { answerSingaariQuestion };

const LAST_PICK_KEY = "singaari_last_pick_v2";

function getPack(tanglishEnabled) {
  return tanglishEnabled ? messagesTa : messagesEn;
}

function loadLastPicks() {
  try {
    return JSON.parse(window.sessionStorage.getItem(LAST_PICK_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveLastPick(category, index) {
  try {
    const map = loadLastPicks();
    map[category] = index;
    window.sessionStorage.setItem(LAST_PICK_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage issues
  }
}

function pickNonRepeating(category, list, vars = {}) {
  if (!Array.isArray(list) || list.length === 0) return "";
  const lastMap = loadLastPicks();
  const prevIdx = lastMap[category];
  let idx = Math.floor(Math.random() * list.length);
  if (list.length > 1 && idx === prevIdx) {
    idx = (idx + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
  }
  saveLastPick(category, idx);
  let text = list[idx];
  for (const [k, v] of Object.entries(vars)) {
    text = text.replaceAll(`{${k}}`, String(v));
  }
  return sanitizeSingaariText(text);
}

export function getTimePeriod(date = new Date()) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  if (hour >= 21 && hour <= 23) return "late_night";
  return "very_late";
}

export function getExpressionForPeriod(period) {
  if (period === "very_late" || period === "late_night") return "sleepy";
  return "happy";
}

export function getLanguageKey(tanglishEnabled) {
  return tanglishEnabled ? "ta" : "en";
}

export function getIntroText(tanglishEnabled) {
  return sanitizeSingaariText(getPack(tanglishEnabled).intro);
}

export function getFallbackText(tanglishEnabled) {
  return sanitizeSingaariText(getPack(tanglishEnabled).fallback);
}

export function getGreetingMessage(tanglishEnabled, date = new Date()) {
  const period = getTimePeriod(date);
  const lang = getLanguageKey(tanglishEnabled);
  const pool = getPack(tanglishEnabled).greetings[period] || messagesEn.greetings.morning;
  return {
    text: pickNonRepeating(`greeting_${period}_${lang}`, pool),
    expression: getExpressionForPeriod(period),
    period,
  };
}

export function getGoalNudge(state, tanglishEnabled, date = new Date()) {
  const lang = getLanguageKey(tanglishEnabled);
  const pack = getPack(tanglishEnabled);
  const period = getTimePeriod(date);
  const { goal, progress, streak } = state || {};
  const jDone = (progress?.java_solved || 0) >= (goal?.java_target ?? 2);
  const sDone = (progress?.sql_solved || 0) >= (goal?.sql_target ?? 2);
  const hasGoal = Boolean(goal?.is_set);
  const isEveningOrNight = period === "evening" || period === "late_night";

  if (period === "very_late") {
    return {
      text: pickNonRepeating(`greeting_very_late_${lang}`, pack.greetings.very_late),
      expression: "sleepy",
    };
  }

  if (streak?.missed_yesterday && !streak?.active_today) {
    return {
      text: pickNonRepeating(`nudge_missed_${lang}`, pack.goal_nudges.missed_yesterday),
      expression: "concerned",
    };
  }

  if (isEveningOrNight && !streak?.active_today && (streak?.current_streak || 0) > 0) {
    return {
      text: pickNonRepeating(`nudge_risk_${lang}`, pack.goal_nudges.streak_at_risk),
      expression: "concerned",
    };
  }

  if (hasGoal && jDone && sDone) {
    return {
      text: pickNonRepeating(`nudge_done_${lang}`, pack.goal_nudges.both_complete),
      expression: "cheering",
    };
  }

  if (hasGoal && !jDone && sDone) {
    return {
      text: pickNonRepeating(`nudge_java_${lang}`, pack.goal_nudges.java_pending_sql_done),
      expression: "encouraging",
    };
  }

  if (hasGoal && jDone && !sDone) {
    return {
      text: pickNonRepeating(`nudge_sql_${lang}`, pack.goal_nudges.sql_pending_java_done),
      expression: "encouraging",
    };
  }

  return {
    text: pickNonRepeating(`nudge_both_${lang}`, pack.goal_nudges.both_incomplete),
    expression: getExpressionForPeriod(period),
  };
}

export function getReactionMessage(category, tanglishEnabled, vars = {}) {
  const lang = getLanguageKey(tanglishEnabled);
  const pack = getPack(tanglishEnabled);
  const pool = pack.reactions[category] || messagesEn.reactions[category] || [];
  let expression = "happy";
  if (category === "error") expression = "thinking";
  else if (category === "tests_failed" || category === "progress_step" || category === "progress_halfway") expression = "encouraging";
  else if (category === "solved_first_try" || category === "solved_persistent" || category === "match_win") expression = "cheering";
  else if (category === "goal_complete" || category === "milestone") expression = "celebrating";
  else if (category === "match_loss" || category === "mood_tired") expression = "concerned";
  return {
    text: pickNonRepeating(`react_${category}_${lang}`, pool, vars),
    expression,
  };
}

export function getGoalRemainingSummary(state) {
  const g = state?.goal || {};
  const p = state?.progress || {};
  const hasGoal = Boolean(g.is_set);
  const javaTarget = Number(g.java_target || 0);
  const sqlTarget = Number(g.sql_target || 0);
  const mcqTarget = Number(g.mcq_target || 0);
  const javaDone = Number(p.java_solved || 0);
  const sqlDone = Number(p.sql_solved || 0);
  const mcqDone = Number(p.mcq_solved || 0);
  const targetTotal = javaTarget + sqlTarget + mcqTarget;
  const doneTotal =
    Math.min(javaDone, javaTarget) +
    Math.min(sqlDone, sqlTarget) +
    Math.min(mcqDone, mcqTarget);
  const leftTotal = Math.max(0, targetTotal - doneTotal);
  const pct = targetTotal > 0 ? Math.min(100, Math.round((doneTotal / targetTotal) * 100)) : 0;

  let nextTrack = null;
  let nextLabel = "Java";
  let nextRoute = "/student/practice";
  if (hasGoal) {
    if (javaDone < javaTarget) {
      nextTrack = "java";
      nextLabel = "Java";
      nextRoute = "/student/practice";
    } else if (sqlDone < sqlTarget) {
      nextTrack = "sql";
      nextLabel = "SQL";
      nextRoute = "/student/sql-practice";
    } else if (mcqDone < mcqTarget) {
      nextTrack = "mcq";
      nextLabel = "MCQ";
      nextRoute = "/student/mcq-practice";
    }
  }

  return {
    hasGoal,
    javaDone,
    javaTarget,
    sqlDone,
    sqlTarget,
    mcqDone,
    mcqTarget,
    targetTotal,
    doneTotal,
    leftTotal,
    pct,
    isComplete: hasGoal && (Boolean(p.is_goal_complete) || (targetTotal > 0 && leftTotal === 0)),
    nextTrack,
    nextLabel,
    nextRoute,
  };
}

export function getHookMessage(category, tanglishEnabled, vars = {}) {
  const lang = getLanguageKey(tanglishEnabled);
  const pack = getPack(tanglishEnabled);
  const pool = pack.hooks?.[category] || messagesEn.hooks?.[category] || [];
  let expression = "happy";
  if (category === "visit_no_goal" || category === "visit_pending_goal") expression = "encouraging";
  else if (category === "after_solve_goal_pending" || category === "after_solve_no_goal") expression = "cheering";
  else if (category === "after_solve_goal_complete") expression = "celebrating";
  return {
    text: pickNonRepeating(`hook_${category}_${lang}`, pool, vars),
    expression,
  };
}

/**
 * Pick an emotion-synced line matching intensity (1, 2, or 3) from editable message files.
 * Never mixes a cheerful line with a concerned face.
 */
export function getEmotionLine(emotion, intensity = 1, tanglishEnabled = false, vars = {}) {
  const lang = getLanguageKey(tanglishEnabled);
  const pack = getPack(tanglishEnabled);
  const entries = pack.emotions?.[emotion] || messagesEn.emotions?.[emotion] || [];
  if (entries.length === 0) {
    return { text: "", emotion, intensity };
  }
  const exact = entries.filter((item) => item.intensity === intensity);
  const pool = (exact.length >= 2 ? exact : entries).map((item) => item.text);
  return {
    text: pickNonRepeating(`emo_${emotion}_${intensity}_${lang}`, pool, vars),
    emotion,
    intensity,
  };
}

export function getDailyTip(dateKey, tanglishEnabled = false) {
  const tips = getPack(tanglishEnabled).tips || [];
  if (tips.length === 0) return "";
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  return sanitizeSingaariText(tips[hash % tips.length]);
}

export function getMinNudgeIntervalMinutes(frequency = "normal") {
  if (frequency === "off") return Infinity;
  if (frequency === "high") return 15;
  if (frequency === "low") return 90;
  return 30;
}

export function canSendProactiveNudge(settings, todayDateKey) {
  if (!settings) return false;
  if (settings.nudge_frequency === "off") return false;
  if (settings.avatar_hidden) return false;
  if (settings.snoozed_date === todayDateKey) return false;
  const minIntervalMin = getMinNudgeIntervalMinutes(settings.nudge_frequency);
  if (!Number.isFinite(minIntervalMin)) return false;
  if (!settings.last_nudge_at) return true;
  const elapsedMs = Date.now() - new Date(settings.last_nudge_at).getTime();
  return elapsedMs >= minIntervalMin * 60 * 1000;
}
