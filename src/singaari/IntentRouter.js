import messagesEn from "./messages.en.json";
import messagesTa from "./messages.tanglish.json";
import { sanitizeSingaariText } from "./sanitizer";
import { SINGAARI_TOUR_STEPS } from "./tourSteps";

const NAV_RULES = [
  {
    patterns: [/\b(how|where|open|go|take|show)\b.*\b(sql)\b/i, /\brun\s+sql\b/i, /\bsql\s+(editor|practice|query|database)\b/i],
    faqIdx: 0,
  },
  {
    patterns: [/\b(how|where|open|go|take|show)\b.*\b(java|compiler)\b/i, /\brun\s+java\b/i, /\bjava\s+(practice|compiler)\b/i],
    faqIdx: 1,
  },
  {
    patterns: [/\b(how|where|create|join|open|go|take|show)\b.*\b(match|friendly)\b/i, /\bfriendly\s+match\b/i],
    faqIdx: 2,
  },
  {
    patterns: [/\b(how|where|open|go|take|show)\b.*\b(mcq|objective|fillup|true.?false)\b/i],
    faqIdx: 3,
  },
  {
    patterns: [/\b(how|where|open|go|take|show)\b.*\b(roadmap)\b/i],
    faqIdx: 4,
  },
  {
    patterns: [/\b(how|where|open|go|take|show|enroll)\b.*\b(course|courses|lesson)\b/i],
    faqIdx: 5,
  },
  {
    patterns: [/\b(where|open|go|take|show)\b.*\b(profile|heatmap|streak)\b/i],
    faqIdx: 6,
  },
  {
    patterns: [/\b(where|open|go|take|show)\b.*\b(leaderboard|ranking|top students)\b/i],
    faqIdx: 7,
  },
  {
    patterns: [/\b(where|open|go|take|show)\b.*\b(result|results|allotted|assigned)\b/i],
    faqIdx: 8,
  },
  {
    patterns: [/\b(start|replay|take|show)\b.*\btour\b/i],
    faqIdx: 9,
  },
];

/**
 * Deterministic keyword/regex intent router that runs before the LLM.
 * Enables instant "Take me there" navigation and "Show me" single-step tour launches offline.
 */
export function matchIntent(query, tanglishEnabled = false) {
  const q = String(query || "").trim();
  if (!q) return null;

  // Never hijack hint, debugging, concept, or problem-solving questions.
  const isExplicitNav = /\b(take me|open|go to|navigate|tour|walkthrough)\b/i.test(q);
  const isHintOrHelpQuery = /\b(hint|hints|clue|stuck|debug|fix|error|wrong|why|explain|approach|logic|solve|help with|this problem|this question|this query|my code|my query|solution|code review|difference between|how do i find|how to find|how to solve)\b/i.test(q);
  if (isHintOrHelpQuery && !isExplicitNav) {
    return null;
  }

  const pack = tanglishEnabled ? messagesTa : messagesEn;
  const wantsShowMe = /\bshow\s+me\b|\bwalk\s+me\b|\btour\b/i.test(q);

  for (const rule of NAV_RULES) {
    if (rule.patterns.some((re) => re.test(q))) {
      const faq = pack.faq?.[rule.faqIdx];
      if (!faq) continue;
      const tourIdx = faq.tourStepId
        ? SINGAARI_TOUR_STEPS.findIndex((s) => s.id === faq.tourStepId)
        : -1;
      return {
        text: sanitizeSingaariText(faq.answer),
        label: sanitizeSingaariText(faq.label),
        to: faq.to,
        tourStepIndex: tourIdx >= 0 ? tourIdx : null,
        showTourButton: Boolean(tourIdx >= 0 && (wantsShowMe || rule.faqIdx <= 9)),
      };
    }
  }

  return null;
}

/**
 * Keyword fallback matcher for the offline Ask helper.
 */
export function answerSingaariQuestion(query, tanglishEnabled = false) {
  const direct = matchIntent(query, tanglishEnabled);
  if (direct) return direct;

  const q = String(query || "").trim().toLowerCase();
  const pack = tanglishEnabled ? messagesTa : messagesEn;
  if (!q) {
    return {
      text: tanglishEnabled
        ? "Java, SQL, Friendly Match, MCQ, Roadmap, Courses illa Profile pathi edhaavadhu kelunga."
        : "Try asking about running SQL, Java practice, Friendly Match, MCQ, Roadmap, or Courses.",
      label: null,
      to: null,
      tourStepIndex: null,
    };
  }

  let best = null;
  let bestScore = 0;
  for (const item of pack.faq || []) {
    let score = 0;
    for (const kw of item.keywords || []) {
      if (q.includes(kw)) score += kw.includes(" ") ? 3 : 2;
      else {
        for (const p of kw.split(" ")) {
          if (p.length >= 3 && q.includes(p)) score += 1;
        }
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }

  if (best && bestScore > 0) {
    const tourIdx = best.tourStepId
      ? SINGAARI_TOUR_STEPS.findIndex((s) => s.id === best.tourStepId)
      : -1;
    return {
      text: sanitizeSingaariText(best.answer),
      label: sanitizeSingaariText(best.label),
      to: best.to,
      tourStepIndex: tourIdx >= 0 ? tourIdx : null,
    };
  }

  return {
    text: sanitizeSingaariText(pack.fallback),
    label: "Go to Dashboard",
    to: "/student",
    tourStepIndex: null,
  };
}
