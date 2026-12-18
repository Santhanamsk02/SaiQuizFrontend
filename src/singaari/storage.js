import { singaariApi } from "../services/api";

const STORAGE_PREFIX = "singaari_state_v1";

export function getLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getTzOffsetMinutes() {
  return new Date().getTimezoneOffset();
}

function cacheKey(userId) {
  return `${STORAGE_PREFIX}_${userId || "anon"}`;
}

function createEmptyLocalState(dateKey) {
  return {
    goal: {
      date_key: dateKey,
      java_target: 2,
      sql_target: 2,
      mcq_target: 0,
      study_minutes_target: 0,
      edit_count: 0,
      can_edit: true,
      mood: null,
      is_set: false,
    },
    progress: {
      date_key: dateKey,
      java_solved: 0,
      sql_solved: 0,
      mcq_solved: 0,
      study_minutes: 0,
      java_attempts: 0,
      sql_attempts: 0,
      mcq_attempts: 0,
      mcq_correct: 0,
      errors_count: 0,
      matches_won: 0,
      matches_lost: 0,
      goal_completed_celebrated: false,
      is_goal_complete: false,
      completion_pct: 0,
    },
    streak: {
      current_streak: 0,
      longest_streak: 0,
      last_active_date: null,
      freeze_available: true,
      freeze_used_dates: [],
      missed_yesterday: false,
      active_today: false,
    },
    xp: {
      total_xp: 0,
      level: 1,
      xp_in_level: 0,
      xp_for_next_level: 150,
      total_problems_solved: 0,
      badges: [],
    },
    settings: {
      nickname: null,
      tanglish_enabled: false,
      nudge_frequency: "normal",
      chat_enabled: true,
      sound_enabled: false,
      avatar_hidden: false,
      browser_notifications: false,
      snoozed_date: null,
      tour_status: "not_started",
      tour_step: 0,
      welcome_seen: false,
      last_goal_prompt_date: null,
      last_weekly_summary_week: null,
      last_nudge_at: null,
    },
    smart_defaults: {
      java_suggested: 2,
      sql_suggested: 2,
      mcq_suggested: 5,
      avg_java_7d: 0,
      avg_sql_7d: 0,
      avg_mcq_7d: 0,
    },
    recommendations: [],
    weekly_summary: {
      week_key: "",
      start_date: dateKey,
      end_date: dateKey,
      total_solved: 0,
      java_solved: 0,
      sql_solved: 0,
      mcq_solved: 0,
      accuracy_pct: 0,
      best_day: null,
      best_day_count: 0,
      current_streak: 0,
      focus_area: "Start with one easy Java or SQL problem today!",
    },
  };
}

function readLocalCache(userId, dateKey) {
  try {
    const raw = window.localStorage.getItem(cacheKey(userId));
    if (!raw) return createEmptyLocalState(dateKey);
    const parsed = JSON.parse(raw);
    if (parsed?.goal?.date_key !== dateKey) {
      return {
        ...parsed,
        goal: { ...createEmptyLocalState(dateKey).goal, is_set: false },
        progress: createEmptyLocalState(dateKey).progress,
      };
    }
    return parsed;
  } catch {
    return createEmptyLocalState(dateKey);
  }
}

function writeLocalCache(userId, state) {
  try {
    window.localStorage.setItem(cacheKey(userId), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Storage abstraction backed by FastAPI + DB with transparent localStorage fallback.
 */
export function createSingaariStorage(userId) {
  return {
    async loadState(dateKey = getLocalDateKey()) {
      const tzOffset = getTzOffsetMinutes();
      try {
        const state = await singaariApi.getState(dateKey, tzOffset);
        writeLocalCache(userId, state);
        return state;
      } catch {
        return readLocalCache(userId, dateKey);
      }
    },

    async saveGoals(payload) {
      const tzOffset = getTzOffsetMinutes();
      try {
        const state = await singaariApi.setGoals(payload, tzOffset);
        writeLocalCache(userId, state);
        return state;
      } catch (err) {
        if (err?.status === 400) throw err;
        const cached = readLocalCache(userId, payload.date_key);
        const next = {
          ...cached,
          goal: {
            ...cached.goal,
            ...payload,
            edit_count: cached.goal.is_set ? (cached.goal.edit_count || 0) + 1 : 0,
            can_edit: !cached.goal.is_set,
            is_set: true,
          },
          settings: {
            ...cached.settings,
            last_goal_prompt_date: payload.date_key,
          },
        };
        writeLocalCache(userId, next);
        return next;
      }
    },

    async resetGoals(dateKey = getLocalDateKey()) {
      const tzOffset = getTzOffsetMinutes();
      try {
        const state = await singaariApi.resetGoals(dateKey, tzOffset);
        writeLocalCache(userId, state);
        return state;
      } catch {
        const cached = readLocalCache(userId, dateKey);
        const next = {
          ...cached,
          goal: createEmptyLocalState(dateKey).goal,
          settings: { ...cached.settings, last_goal_prompt_date: null },
        };
        writeLocalCache(userId, next);
        return next;
      }
    },

    async saveMood(mood, dateKey = getLocalDateKey()) {
      const tzOffset = getTzOffsetMinutes();
      try {
        const state = await singaariApi.setMood(dateKey, mood, tzOffset);
        writeLocalCache(userId, state);
        return state;
      } catch {
        const cached = readLocalCache(userId, dateKey);
        const next = { ...cached, goal: { ...cached.goal, mood } };
        writeLocalCache(userId, next);
        return next;
      }
    },

    async patchSettings(patch) {
      try {
        const settings = await singaariApi.updateSettings(patch);
        const cached = readLocalCache(userId, getLocalDateKey());
        writeLocalCache(userId, { ...cached, settings });
        return settings;
      } catch {
        const cached = readLocalCache(userId, getLocalDateKey());
        const settings = { ...cached.settings, ...patch };
        writeLocalCache(userId, { ...cached, settings });
        return settings;
      }
    },

    async useStreakFreeze(dateKey = getLocalDateKey()) {
      const tzOffset = getTzOffsetMinutes();
      try {
        const state = await singaariApi.useStreakFreeze(dateKey, tzOffset);
        writeLocalCache(userId, state);
        return state;
      } catch (err) {
        if (err?.status === 400) throw err;
        return readLocalCache(userId, dateKey);
      }
    },

    async recordEvent(eventType, { attemptsCount = 1, isCorrect = true, meta = {} } = {}) {
      const dateKey = getLocalDateKey();
      const tzOffset = getTzOffsetMinutes();
      try {
        const res = await singaariApi.recordEvent({
          date_key: dateKey,
          tz_offset: tzOffset,
          event_type: eventType,
          attempts_count: attemptsCount,
          is_correct: isCorrect,
          meta,
        });
        if (res?.state) writeLocalCache(userId, res.state);
        return res;
      } catch {
        const cached = readLocalCache(userId, dateKey);
        return {
          xp_awarded: 0,
          newly_unlocked_badges: [],
          goal_just_completed: false,
          state: cached,
        };
      }
    },

    async clearChatHistory() {
      try {
        await singaariApi.clearChatHistory();
      } catch {
        // Ignore offline errors
      }
    },

    async getWeeklySummaryMessage(language = "en") {
      try {
        return await singaariApi.getWeeklySummaryMessage(
          getLocalDateKey(),
          getTzOffsetMinutes(),
          language
        );
      } catch {
        return null;
      }
    },
  };
}
