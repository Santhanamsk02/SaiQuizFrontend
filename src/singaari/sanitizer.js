/**
 * Strict emoji, pictograph, emoticon, and robotic-phrase sanitizer.
 * Enforces the zero-emoji rule on every static and dynamic Singaari message.
 */
const EMOJI_REGEX =
  /[\u{1F1E6}-\u{1F1FF}\u{1F300}-\u{1F5FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1F700}-\u{1F77F}\u{1F780}-\u{1F7FF}\u{1F800}-\u{1F8FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{FE0E}-\u{FE0F}\u{200D}\u{20E3}]+/gu;

const EMOTICON_REGEX =
  /(?:(?<=\s)|^)(?:[:;=8][\-^']?[)D(\]pPoO/\\|]+|<3+|\^\^|\^_\^)(?=\s|[.,!?]|$)/g;

const ROBOTIC_REGEX =
  /\b(?:as an ai(?: language model)?[, ]*|i am an ai(?: language model| assistant)?[, .]*|i'm an ai(?: language model| assistant)?[, .]*|i am here to assist you[, .]*|as a large language model[, ]*|as an artificial intelligence[, ]*)/gi;

export function containsEmoji(text) {
  if (!text) return false;
  EMOJI_REGEX.lastIndex = 0;
  return EMOJI_REGEX.test(String(text));
}

export function stripEmojis(text) {
  if (!text) return "";
  return String(text)
    .replace(EMOJI_REGEX, "")
    .replace(/[^\S\n]{2,}/g, " ");
}

function stripEmoticonsOutsideCode(text) {
  const parts = String(text).split(/(```[\s\S]*?```)/g);
  return parts
    .map((part, idx) => {
      if (idx % 2 === 1) return part;
      const inline = part.split(/(`[^`\n]*`)/g);
      return inline
        .map((seg, j) => (j % 2 === 1 ? seg : seg.replace(EMOTICON_REGEX, "")))
        .join("");
    })
    .join("");
}

export function sanitizeSingaariText(text, maxLength = 2000) {
  if (!text) return "";
  let cleaned = stripEmojis(text);
  cleaned = stripEmoticonsOutsideCode(cleaned);
  cleaned = cleaned.replace(ROBOTIC_REGEX, "");
  cleaned = cleaned.replace(/[ \t]+([.,!?])/g, "$1");
  cleaned = cleaned.replace(/[^\S\n]{2,}/g, " ").trim();
  if (maxLength && cleaned.length > maxLength) {
    const cut = cleaned.slice(0, maxLength);
    const lastSpace = cut.lastIndexOf(" ");
    cleaned = (lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim();
  }
  return cleaned;
}

/**
 * Lighter chunk-safe sanitizer preserving single boundary spaces during SSE streaming.
 */
export function sanitizeStreamChunk(chunk) {
  if (!chunk) return "";
  const leading = /^\s/.test(chunk) ? " " : "";
  const trailing = /\s$/.test(chunk) ? " " : "";
  const body = stripEmojis(chunk).replace(ROBOTIC_REGEX, "");
  if (!body.trim()) return leading || trailing ? " " : "";
  return `${leading}${body.trim()}${trailing}`;
}
