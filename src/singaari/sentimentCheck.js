/**
 * Lightweight deterministic sentiment pre-check in English and Tanglish.
 * Reacts on the avatar face immediately before the LLM reply arrives.
 */
const SENTIMENT_RULES = [
  {
    emotion: "concerned",
    intensity: 2,
    action: "hand_on_heart",
    patterns: [
      /\bi\s+give\s+up\b/i,
      /\bgive\s+up\b/i,
      /\bcan'?t\s+do\s+this\b/i,
      /\bso\s+frustrated\b/i,
      /\bfrustrated\b/i,
      /\bmudiyala\b/i,
      /\bmudiyadhu\b/i,
      /\bkashtama\s+irukku\b/i,
      /\bromba\s+kashtam\b/i,
      /\bveruthu\s+pochu\b/i,
      /\bhate\s+this\b/i,
      /\bi'?m\s+stuck\b/i,
      /\bburned\s+out\b/i,
      /\bstressed\b/i,
      /\boverwhelmed\b/i,
    ],
  },
  {
    emotion: "comforting",
    intensity: 1,
    action: "sip_tea",
    patterns: [
      /\btired\b/i,
      /\bexhausted\b/i,
      /\bsleepy\b/i,
      /\bsad\b/i,
      /\bbad\s+day\b/i,
      /\bhard\s+day\b/i,
      /\bsorva\s+irukku\b/i,
      /\bthookkam\b/i,
      /\btired-?a\b/i,
      /\bboring\b/i,
      /\bheadache\b/i,
    ],
  },
  {
    emotion: "shy",
    intensity: 2,
    followUp: "happy",
    action: "hide_behind_notebook",
    patterns: [
      /\bthank\s+you\b/i,
      /\bthanks\b/i,
      /\bthx\b/i,
      /\bnandri\b/i,
      /\byou'?re\s+(the\s+)?best\b/i,
      /\byou'?re\s+so\s+(sweet|kind|helpful|good)\b/i,
      /\bawesome\s+singaari\b/i,
      /\blove\s+you\b/i,
      /\bsuper\s+singaari\b/i,
      /\bsemma\s+singaari\b/i,
    ],
  },
  {
    emotion: "cheering",
    intensity: 2,
    action: "fist_pump_small",
    patterns: [
      /\bi\s+solved\s+it\b/i,
      /\bit\s+passed\b/i,
      /\ball\s+tests\s+passed\b/i,
      /\bi\s+did\s+it\b/i,
      /\baccepted\b/i,
      /\bmudichitten\b/i,
      /\bpass\s+aayiduchu\b/i,
      /\bso\s+happy\b/i,
      /\bexcited\b/i,
      /\bfinally\s+got\s+it\b/i,
    ],
  },
  {
    emotion: "curious",
    intensity: 1,
    action: "lean_in",
    patterns: [
      /\bwhat\s+is\b/i,
      /\bhow\s+does\b/i,
      /\bwhy\s+does\b/i,
      /\bexplain\b/i,
      /\bdifference\s+between\b/i,
      /\bepdi\b/i,
      /\benna\s+meaning\b/i,
      /\bpuriyala\b/i,
    ],
  },
];

export function detectUserSentiment(text) {
  const input = String(text || "").trim();
  if (!input) return null;
  for (const rule of SENTIMENT_RULES) {
    if (rule.patterns.some((re) => re.test(input))) {
      return {
        emotion: rule.emotion,
        intensity: rule.intensity,
        followUp: rule.followUp || null,
        action: rule.action || null,
      };
    }
  }
  return null;
}
