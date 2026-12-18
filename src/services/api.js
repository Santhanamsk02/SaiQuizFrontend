const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
const TOKEN_KEY = "quizportal_token";

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (response.status === 204) {
    return null;
  }

  let data = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await response.json();
  } else {
    const text = await response.text();
    data = text ? { detail: text } : null;
  }

  if (!response.ok) {
    let message = "An unexpected error occurred.";
    if (data?.detail) {
      if (typeof data.detail === "string") {
        message = data.detail;
      } else if (Array.isArray(data.detail)) {
        message = data.detail.map((err) => err.msg || JSON.stringify(err)).join("; ");
      }
    }
    const error = new Error(message);
    error.status = response.status;
    error.payload = data;
    throw error;
  }

  return data;
}

async function downloadFile(path, fallbackFilename) {
  const token = getStoredToken();
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_BASE}${path}`, { headers });
  if (!response.ok) {
    throw new Error("Failed to download template file.");
  }
  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fallbackFilename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export const authApi = {
  login: (payload) =>
    request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  me: () => request("/api/auth/me"),
  changePassword: (payload) =>
    request("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

export const adminApi = {
  getOverview: () => request("/api/admin/overview"),

  downloadTemplate: (format = "xlsx") =>
    downloadFile(
      `/api/admin/templates/questions.${format}`,
      `quizportal_questions_template.${format}`
    ),

  listQuestionBank: (params = {}) => {
    const query = new URLSearchParams();
    if (params.subject) query.set("subject", params.subject);
    if (params.topic) query.set("topic", params.topic);
    if (Array.isArray(params.topics)) {
      params.topics.forEach((t) => {
        if (t && String(t).trim()) query.append("topics", String(t).trim());
      });
    }
    if (params.questionType) query.set("question_type", params.questionType);
    if (params.difficulty) query.set("difficulty", params.difficulty);
    if (params.sortBy) query.set("sort_by", params.sortBy);
    if (params.isPractice === "true" || params.isPractice === "false") {
      query.set("is_practice", params.isPractice);
    } else if (typeof params.isPractice === "boolean") {
      query.set("is_practice", String(params.isPractice));
    }
    if (params.search && params.search.trim()) query.set("search", params.search.trim());
    if (params.page != null) query.set("page", String(params.page));
    if (params.pageSize != null) query.set("page_size", String(params.pageSize));
    const qs = query.toString() ? `?${query.toString()}` : "";
    return request(`/api/admin/question-bank${qs}`);
  },
  createBankItem: (payload) =>
    request("/api/admin/question-bank", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getBankItem: (itemId) => request(`/api/admin/question-bank/${itemId}`),
  updateBankItem: (itemId, payload) =>
    request(`/api/admin/question-bank/${itemId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteBankItem: (itemId) =>
    request(`/api/admin/question-bank/${itemId}`, {
      method: "DELETE",
    }),
  bulkDeleteBankItems: (itemIds) =>
    request("/api/admin/question-bank/bulk-delete", {
      method: "POST",
      body: JSON.stringify({ item_ids: itemIds }),
    }),
  updatePracticeOrder: (orderedIds) =>
    request("/api/admin/question-bank/practice-order", {
      method: "POST",
      body: JSON.stringify({ ordered_ids: orderedIds }),
    }),
  getPracticeTopicOrders: () => request("/api/admin/question-bank/practice-topic-order"),
  updatePracticeTopicOrder: (questionType, orderedTopics) =>
    request("/api/admin/question-bank/practice-topic-order", {
      method: "POST",
      body: JSON.stringify({ question_type: questionType, ordered_topics: orderedTopics }),
    }),
  uploadBankFile: (
    file,
    defaultSubject = "General",
    defaultTopic = "General",
    defaultIsPractice = true
  ) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("default_subject", defaultSubject || "General");
    fd.append("default_topic", defaultTopic || "General");
    fd.append("default_is_practice", String(Boolean(defaultIsPractice)));
    return request("/api/admin/question-bank/upload", {
      method: "POST",
      body: fd,
    });
  },
  parseUploadQuestions: (
    file,
    defaultSubject = "General",
    defaultTopic = "General",
    saveToBank = false,
    autoSaveCoding = true,
    defaultIsPractice = true
  ) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("default_subject", defaultSubject || "General");
    fd.append("default_topic", defaultTopic || "General");
    fd.append("save_to_bank", String(Boolean(saveToBank)));
    fd.append("auto_save_coding", String(Boolean(autoSaveCoding)));
    fd.append("default_is_practice", String(Boolean(defaultIsPractice)));
    return request("/api/admin/questions/parse-upload", {
      method: "POST",
      body: fd,
    });
  },

  listStudents: (search = "") => {
    const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
    return request(`/api/admin/students${qs}`);
  },
  createStudent: (payload) =>
    request("/api/admin/students", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateStudent: (studentId, payload) =>
    request(`/api/admin/students/${studentId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  resetStudentPassword: (studentId) =>
    request(`/api/admin/students/${studentId}/reset-password`, {
      method: "POST",
    }),
  deleteStudent: (studentId) =>
    request(`/api/admin/students/${studentId}`, {
      method: "DELETE",
    }),

  listQuizzes: () => request("/api/admin/quizzes"),
  getQuiz: (quizId) => request(`/api/admin/quizzes/${quizId}`),
  createQuiz: (payload) =>
    request("/api/admin/quizzes", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateQuiz: (quizId, payload) =>
    request(`/api/admin/quizzes/${quizId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteQuiz: (quizId) =>
    request(`/api/admin/quizzes/${quizId}`, {
      method: "DELETE",
    }),

  assignQuiz: (quizId, payload) =>
    request(`/api/admin/quizzes/${quizId}/assign`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listAssignments: (params = {}) => {
    const query = new URLSearchParams();
    if (params.quizId) query.set("quiz_id", String(params.quizId));
    if (params.studentId) query.set("student_id", String(params.studentId));
    const qs = query.toString() ? `?${query.toString()}` : "";
    return request(`/api/admin/assignments${qs}`);
  },
  deleteAssignment: (assignmentId) =>
    request(`/api/admin/assignments/${assignmentId}`, {
      method: "DELETE",
    }),

  getQuizResults: (quizId) => request(`/api/admin/results/quiz/${quizId}`),
  getStudentResults: (studentId) => request(`/api/admin/results/student/${studentId}`),
  getAttemptDetail: (attemptId) => request(`/api/admin/results/attempt/${attemptId}`),
};

export const studentApi = {
  listAssignments: () => request("/api/student/assignments"),
  getAssignment: (assignmentId) => request(`/api/student/assignments/${assignmentId}`),
  getAllResults: () => request("/api/student/results"),
  startAttempt: (assignmentId) =>
    request(`/api/student/assignments/${assignmentId}/start`, {
      method: "POST",
    }),
  saveDraftAnswers: (attemptId, answers) =>
    request(`/api/student/attempts/${attemptId}/answers`, {
      method: "PATCH",
      body: JSON.stringify({ answers }),
    }),
  checkAnswer: (attemptId, questionId, answer, partial = false) =>
    request(`/api/student/attempts/${attemptId}/check-answer`, {
      method: "POST",
      body: JSON.stringify({ question_id: questionId, answer, partial }),
    }),
  recordViolation: (attemptId, violation_type, details = "") =>
    request(`/api/student/attempts/${attemptId}/violation`, {
      method: "POST",
      body: JSON.stringify({ violation_type, details }),
    }),
  setTimerPaused: (attemptId, paused) =>
    request(`/api/student/attempts/${attemptId}/timer-pause`, {
      method: "POST",
      body: JSON.stringify({ paused: Boolean(paused) }),
    }),
  submitAttempt: (attemptId, answers) =>
    request(`/api/student/attempts/${attemptId}/submit`, {
      method: "POST",
      body: JSON.stringify({ answers }),
    }),
  getAttemptResult: (attemptId) => request(`/api/student/attempts/${attemptId}/result`),
  listPracticeQuestions: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.question_type && params.question_type !== "all") qs.set("question_type", params.question_type);
    if (params.database_key && params.database_key !== "all") qs.set("database_key", params.database_key);
    if (params.difficulty && params.difficulty !== "all") qs.set("difficulty", params.difficulty);
    if (params.topic && params.topic !== "all") qs.set("topic", params.topic);
    if (params.subtopic && params.subtopic !== "all") qs.set("subtopic", params.subtopic);
    if (params.status_filter && params.status_filter !== "all") qs.set("status_filter", params.status_filter);
    if (params.search?.trim()) qs.set("search", params.search.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/api/student/practice/questions${suffix}`);
  },
  getPracticeQuestion: (bankItemId) => request(`/api/student/practice/questions/${bankItemId}`),
  savePracticeDraft: (bankItemId, code, elapsed_seconds = 0) =>
    request(`/api/student/practice/questions/${bankItemId}/save`, {
      method: "POST",
      body: JSON.stringify({ code, elapsed_seconds }),
    }),
  submitPracticeAttempt: (bankItemId, payload) =>
    request(`/api/student/practice/questions/${bankItemId}/submit`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updatePracticeStatus: (bankItemId, status) =>
    request(`/api/student/practice/questions/${bankItemId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  listMcqPracticeQuestions: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.question_type && params.question_type !== "all") qs.set("question_type", params.question_type);
    if (params.subject && params.subject !== "all") qs.set("subject", params.subject);
    if (params.topic && params.topic !== "all") qs.set("topic", params.topic);
    if (params.status_filter && params.status_filter !== "all") qs.set("status_filter", params.status_filter);
    if (params.search?.trim()) qs.set("search", params.search.trim());
    if (params.page != null) qs.set("page", String(params.page));
    if (params.pageSize != null) qs.set("page_size", String(params.pageSize));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/api/student/mcq-practice/questions${suffix}`);
  },
  checkMcqPracticeQuestion: (bankItemId, answer) =>
    request(`/api/student/mcq-practice/questions/${bankItemId}/check`, {
      method: "POST",
      body: JSON.stringify({ answer }),
    }),
  updateMcqPracticeStatus: (bankItemId, status) =>
    request(`/api/student/mcq-practice/questions/${bankItemId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  getMyProfile: () => request("/api/student/profile"),
  updateMyProfile: (payload) =>
    request("/api/student/profile", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getLeaderboard: ({ search = "", sort_by = "rank" } = {}) => {
    const qs = new URLSearchParams();
    if (search) qs.set("search", search);
    if (sort_by) qs.set("sort_by", sort_by);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/api/student/leaderboard${suffix}`);
  },
  getPeerProfile: (studentId) => request(`/api/student/leaderboard/${studentId}/profile`),
  getPeerSubmissionDetail: (studentId, bankItemId) =>
    request(`/api/student/leaderboard/${studentId}/submissions/${bankItemId}`),
};

let _predefinedDbListPromise = null;
const _predefinedDbDetailPromises = new Map();

export const sqlApi = {
  listDatabases: () => {
    if (!_predefinedDbListPromise) {
      _predefinedDbListPromise = request("/api/sql/databases").catch((err) => {
        _predefinedDbListPromise = null;
        throw err;
      });
    }
    return _predefinedDbListPromise;
  },
  getDatabase: (dbKey) => {
    const cleanKey = String(dbKey || "").trim().toLowerCase();
    if (!cleanKey) return Promise.resolve(null);
    if (!_predefinedDbDetailPromises.has(cleanKey)) {
      const promise = request(`/api/sql/databases/${encodeURIComponent(cleanKey)}`).catch(
        (err) => {
          _predefinedDbDetailPromises.delete(cleanKey);
          throw err;
        }
      );
      _predefinedDbDetailPromises.set(cleanKey, promise);
    }
    return _predefinedDbDetailPromises.get(cleanKey);
  },
};

export const coursesAdminApi = {
  downloadBlocksTemplate: () =>
    downloadFile(
      "/api/admin/courses/templates/content-blocks.docx",
      "quizportal_content_blocks_template.docx"
    ),
  parseBlocksDoc: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return request("/api/admin/courses/parse-blocks-doc", {
      method: "POST",
      body: fd,
    });
  },
  listCourses: () => request("/api/admin/courses"),
  getCourse: (courseId) => request(`/api/admin/courses/${courseId}`),
  createCourse: (payload) =>
    request("/api/admin/courses", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateCourse: (courseId, payload) =>
    request(`/api/admin/courses/${courseId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  reorderCourse: (courseId, payload) =>
    request(`/api/admin/courses/${courseId}/reorder`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteCourse: (courseId) =>
    request(`/api/admin/courses/${courseId}`, {
      method: "DELETE",
    }),
  createTopic: (courseId, payload) =>
    request(`/api/admin/courses/${courseId}/topics`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateTopic: (topicId, payload) =>
    request(`/api/admin/courses/topics/${topicId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteTopic: (topicId) =>
    request(`/api/admin/courses/topics/${topicId}`, {
      method: "DELETE",
    }),
  createSubtopic: (topicId, payload) =>
    request(`/api/admin/courses/topics/${topicId}/subtopics`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateSubtopic: (subtopicId, payload) =>
    request(`/api/admin/courses/subtopics/${subtopicId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteSubtopic: (subtopicId) =>
    request(`/api/admin/courses/subtopics/${subtopicId}`, {
      method: "DELETE",
    }),
};

export const coursesStudentApi = {
  listCourses: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.category && params.category !== "All") qs.set("category", params.category);
    if (params.search) qs.set("search", params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/api/student/courses${suffix}`);
  },
  getCourse: (courseId) => request(`/api/student/courses/${courseId}`),
  toggleUnitProgress: (courseId, payload) =>
    request(`/api/student/courses/${courseId}/progress`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  toggleCourseCompletion: (courseId, is_completed) =>
    request(`/api/student/courses/${courseId}/complete`, {
      method: "POST",
      body: JSON.stringify({ is_completed }),
    }),
  openUnitQuiz: (courseId, unitType, unitId) =>
    request(`/api/student/courses/${courseId}/units/${unitType}/${unitId}/quiz/open`, {
      method: "POST",
    }),
};

export const roadmapApi = {
  adminGet: (track) => request(`/api/admin/roadmaps/${track}`),
  adminSave: (track, payload) =>
    request(`/api/admin/roadmaps/${track}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  adminSeedTopics: (track) =>
    request(`/api/admin/roadmaps/${track}/seed-topics`, {
      method: "POST",
    }),
  studentGet: (track) => request(`/api/student/roadmaps/${track}`),
};

export const friendlyMatchApi = {
  meta: () => request("/api/student/friendly-matches/meta"),
  presence: () =>
    request("/api/student/friendly-matches/presence", {
      method: "POST",
    }),
  listOnlinePlayers: ({ search = "", onlineOnly = false } = {}) => {
    const qs = new URLSearchParams();
    if (search.trim()) qs.set("search", search.trim());
    if (onlineOnly) qs.set("online_only", "true");
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/api/student/friendly-matches/online-players${suffix}`);
  },
  createMatch: (payload) =>
    request("/api/student/friendly-matches", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  joinByCode: (matchCode) =>
    request("/api/student/friendly-matches/join-by-code", {
      method: "POST",
      body: JSON.stringify({ match_code: matchCode }),
    }),
  getMatch: (matchId) => request(`/api/student/friendly-matches/${matchId}`),
  invitePlayers: (matchId, studentIds) =>
    request(`/api/student/friendly-matches/${matchId}/invite`, {
      method: "POST",
      body: JSON.stringify({ student_ids: studentIds }),
    }),
  respondInvite: (matchId, action) =>
    request(`/api/student/friendly-matches/${matchId}/respond`, {
      method: "POST",
      body: JSON.stringify({ action }),
    }),
  startMatch: (matchId) =>
    request(`/api/student/friendly-matches/${matchId}/start`, {
      method: "POST",
    }),
  cancelMatch: (matchId) =>
    request(`/api/student/friendly-matches/${matchId}/cancel`, {
      method: "POST",
    }),
  leaveMatch: (matchId) =>
    request(`/api/student/friendly-matches/${matchId}/leave`, {
      method: "POST",
    }),
  submitQuestion: (matchId, bankItemId, payload) =>
    request(`/api/student/friendly-matches/${matchId}/questions/${bankItemId}/submit`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  history: () => request("/api/student/friendly-matches/history"),
  getChat: (matchId) => request(`/api/student/friendly-matches/${matchId}/chat`),
  sendChat: (matchId, content) =>
    request(`/api/student/friendly-matches/${matchId}/chat`, {
      method: "POST",
      body: JSON.stringify({ content }),
    }),
  setTyping: (matchId, scope, isTyping) =>
    request(`/api/student/friendly-matches/${matchId}/typing`, {
      method: "POST",
      body: JSON.stringify({ scope, is_typing: isTyping }),
    }),
  getWebSocketUrl: (matchId) => {
    const token = getStoredToken() || "";
    const apiBase = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
    let baseWs;
    if (apiBase && /^https?:\/\//i.test(apiBase)) {
      baseWs = apiBase.replace(/^http/i, "ws");
    } else if (typeof window !== "undefined") {
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      baseWs = `${proto}//${window.location.host}`;
    } else {
      baseWs = "ws://127.0.0.1:8000";
    }
    return `${baseWs}/api/student/friendly-matches/${matchId}/ws?token=${encodeURIComponent(token)}`;
  },
};

export const singaariApi = {
  getState: (dateKey, tzOffset) =>
    request(`/api/student/singaari/state?date_key=${encodeURIComponent(dateKey)}&tz_offset=${encodeURIComponent(tzOffset)}`),
  setGoals: (payload, tzOffset) =>
    request(`/api/student/singaari/goals?tz_offset=${encodeURIComponent(tzOffset)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  resetGoals: (dateKey, tzOffset) =>
    request(`/api/student/singaari/goals/reset?tz_offset=${encodeURIComponent(tzOffset)}`, {
      method: "POST",
      body: JSON.stringify({ date_key: dateKey }),
    }),
  setMood: (dateKey, mood, tzOffset) =>
    request(`/api/student/singaari/mood?tz_offset=${encodeURIComponent(tzOffset)}`, {
      method: "POST",
      body: JSON.stringify({ date_key: dateKey, mood }),
    }),
  updateSettings: (payload) =>
    request("/api/student/singaari/settings", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  useStreakFreeze: (dateKey, tzOffset) =>
    request(`/api/student/singaari/streak-freeze?tz_offset=${encodeURIComponent(tzOffset)}`, {
      method: "POST",
      body: JSON.stringify({ date_key: dateKey }),
    }),
  recordEvent: (payload) =>
    request("/api/student/singaari/event", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  clearChatHistory: () =>
    request("/api/student/singaari/chat/history", {
      method: "DELETE",
    }),
  getWeeklySummaryMessage: (dateKey, tzOffset, language = "en") =>
    request(
      `/api/student/singaari/weekly-summary/message?date_key=${encodeURIComponent(dateKey)}&tz_offset=${encodeURIComponent(tzOffset)}&language=${encodeURIComponent(language)}`
    ),
  adminGetLlmStatus: () => request("/api/admin/singaari/llm-status"),
  // Part 7: Everyday titled chat sessions
  listSessions: () => request("/api/student/singaari/sessions"),
  createSession: (payload) =>
    request("/api/student/singaari/sessions", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getSession: (sessionId) => request(`/api/student/singaari/sessions/${sessionId}`),
  renameSession: (sessionId, title) =>
    request(`/api/student/singaari/sessions/${sessionId}`, {
      method: "PATCH",
      body: JSON.stringify({ title }),
    }),
  deleteSession: (sessionId) =>
    request(`/api/student/singaari/sessions/${sessionId}`, {
      method: "DELETE",
    }),
  // Learning support
  explainError: (payload) =>
    request("/api/student/singaari/explain-error", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  codeReview: (payload) =>
    request("/api/student/singaari/code-review", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  explainSimply: (payload) =>
    request("/api/student/singaari/explain-simply", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getHints: (bankItemId) => request(`/api/student/singaari/hints/${bankItemId}`),
  unlockHint: (bankItemId, replyLanguage = "en") =>
    request(`/api/student/singaari/hints/${bankItemId}/unlock`, {
      method: "POST",
      body: JSON.stringify({ reply_language: replyLanguage }),
    }),
  revealSolution: (bankItemId) =>
    request(`/api/student/singaari/hints/${bankItemId}/reveal-solution`, {
      method: "POST",
    }),
  // Revision cards & spaced repetition
  listRevisionCards: (dateKey) =>
    request(`/api/student/singaari/revision-cards?date_key=${encodeURIComponent(dateKey)}`),
  generateRevisionCards: (payload) =>
    request("/api/student/singaari/revision-cards/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  reviewRevisionCard: (queueId, remembered, todayDate) =>
    request(`/api/student/singaari/revision-cards/${queueId}/review`, {
      method: "POST",
      body: JSON.stringify({ remembered, today_date: todayDate }),
    }),
  // Social: Match recap
  getMatchRecap: (matchId, replyLanguage = "en") =>
    request(`/api/student/singaari/match-recap/${matchId}?reply_language=${encodeURIComponent(replyLanguage)}`),
  // Wardrobe, study plans, reflections, feedback, custom milestones
  getWardrobe: () => request("/api/student/singaari/wardrobe"),
  listStudyPlans: () => request("/api/student/singaari/study-plans"),
  createStudyPlan: (payload) =>
    request("/api/student/singaari/study-plans", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteStudyPlan: (id) =>
    request(`/api/student/singaari/study-plans/${id}`, {
      method: "DELETE",
    }),
  listReflections: () => request("/api/student/singaari/reflections"),
  addReflection: (payload) =>
    request("/api/student/singaari/reflections", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  submitFeedback: (payload) =>
    request("/api/student/singaari/feedback", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listMilestones: () => request("/api/student/singaari/milestones"),
  createMilestone: (payload) =>
    request("/api/student/singaari/milestones", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteMilestone: (id) =>
    request(`/api/student/singaari/milestones/${id}`, {
      method: "DELETE",
    }),
};
