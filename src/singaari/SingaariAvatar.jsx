import { useEffect, useState } from "react";

const OUTFIT_STYLES = {
  classic_hoodie: { c1: "#4F46E5", c2: "#0EA5E9", trim: "#E0E7FF", style: "hoodie" },
  sage_kurta: { c1: "#059669", c2: "#14B8A6", trim: "#FEF3C7", style: "kurta" },
  sky_sweater: { c1: "#0284C7", c2: "#38BDF8", trim: "#F0F9FF", style: "sweater" },
  midnight_jacket: { c1: "#1E293B", c2: "#4338CA", trim: "#38BDF8", style: "jacket" },
  royal_coder: { c1: "#6D28D9", c2: "#DB2777", trim: "#FDE68A", style: "blazer" },
};

/**
 * Modern, soft-shaded illustrated SVG avatar for Singaari, your study buddy.
 * Expressions:
 *   "neutral" | "happy" | "cheering" | "thinking" | "listening" |
 *   "encouraging" | "concerned" | "sleepy" | "celebrating"
 * Unlockable outfits:
 *   "classic_hoodie" | "sage_kurta" | "sky_sweater" | "midnight_jacket" | "royal_coder"
 * Unlockable accessories:
 *   "pencil_bun" | "glasses" | "headphones" | "sparkle_clip" | "cup" | "none"
 */
export default function SingaariAvatar({
  expression = "happy",
  outfit = "classic_hoodie",
  accessory = "pencil_bun",
  size = 56,
  waving = false,
  progressPct = null,
  showRing = false,
  className = "",
}) {
  const [blinking, setBlinking] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (reduced || expression === "sleepy" || expression === "cheering" || expression === "celebrating") {
      return undefined;
    }
    let blinkTimeout;
    let nextTimer;
    const schedule = () => {
      const delay = 3300 + Math.random() * 1900;
      nextTimer = window.setTimeout(() => {
        setBlinking(true);
        blinkTimeout = window.setTimeout(() => {
          setBlinking(false);
          schedule();
        }, 150);
      }, delay);
    };
    schedule();
    return () => {
      window.clearTimeout(nextTimer);
      window.clearTimeout(blinkTimeout);
    };
  }, [expression]);

  const outfitMeta = OUTFIT_STYLES[outfit] || OUTFIT_STYLES.classic_hoodie;
  const uid = `sg_${outfit}_${expression}`;
  const ringRadius = 46.5;
  const circumference = 2 * Math.PI * ringRadius;
  const clampedPct = Math.max(0, Math.min(100, Number(progressPct ?? 0)));
  const dashOffset = circumference - (clampedPct / 100) * circumference;

  const isSleepy = expression === "sleepy";
  const isCheering = expression === "cheering";
  const isCelebrating = expression === "celebrating";
  const isThinking = expression === "thinking";
  const isListening = expression === "listening";
  const isEncouraging = expression === "encouraging";
  const isConcerned = expression === "concerned";
  const isArmsUp = isCheering || isCelebrating;

  const headTransform = isListening
    ? "rotate(-6 50 54)"
    : isThinking
    ? "rotate(4 50 54)"
    : undefined;

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 100 100"
        width={size}
        height={size}
        className="overflow-visible singaari-breathe"
        role="img"
        aria-label="Singaari, your study buddy"
      >
        <defs>
          <radialGradient id={`${uid}_bg`} cx="35%" cy="28%" r="72%">
            <stop offset="0%" stopColor={isSleepy ? "#312E81" : isCelebrating ? "#FFFBEB" : "#F0F9FF"} />
            <stop offset="58%" stopColor={isSleepy ? "#1E1B4B" : isCelebrating ? "#FCE7F3" : "#E0E7FF"} />
            <stop offset="100%" stopColor={isSleepy ? "#0F172A" : isCelebrating ? "#DDD6FE" : "#BAE6FD"} />
          </radialGradient>
          <linearGradient id={`${uid}_hair`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#3B2547" />
            <stop offset="55%" stopColor="#24162C" />
            <stop offset="100%" stopColor="#140D19" />
          </linearGradient>
          <radialGradient id={`${uid}_skin`} cx="45%" cy="40%" r="60%">
            <stop offset="0%" stopColor="#FCD9C0" />
            <stop offset="100%" stopColor="#F2B996" />
          </radialGradient>
          <linearGradient id={`${uid}_top`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={outfitMeta.c1} />
            <stop offset="100%" stopColor={outfitMeta.c2} />
          </linearGradient>
          <clipPath id={`${uid}_clip`}>
            <circle cx="50" cy="50" r="41" />
          </clipPath>
        </defs>

        {/* Soft ambient halo behind portrait */}
        <circle
          cx="50"
          cy="50"
          r="43"
          fill="none"
          stroke={isCelebrating ? "#F59E0B" : "#C7D2FE"}
          strokeWidth="1"
          opacity="0.45"
        />

        {/* Circular daily goal progress ring */}
        {showRing && (
          <>
            <circle cx="50" cy="50" r={ringRadius} fill="none" stroke="#E2E8F0" strokeWidth="4.6" />
            <circle
              cx="50"
              cy="50"
              r={ringRadius}
              fill="none"
              stroke={clampedPct >= 100 ? "#10B981" : "#4F46E5"}
              strokeWidth="4.6"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 50 50)"
              style={{ transition: "stroke-dashoffset 450ms ease" }}
            />
          </>
        )}

        {/* Portrait circle */}
        <circle cx="50" cy="50" r="41" fill={`url(#${uid}_bg)`} stroke="#FFFFFF" strokeWidth="2.6" />

        {/* Subtle geometric night/celebration accents */}
        {isSleepy && (
          <g>
            <circle cx="24" cy="24" r="1.7" fill="#FDE68A" opacity="0.9" />
            <circle cx="77" cy="22" r="1.2" fill="#FEF08A" opacity="0.85" />
            <path d="M72 23 A5.8 5.8 0 1 0 78.6 29.8 A4.6 4.6 0 1 1 72 23 Z" fill="#FDE68A" />
          </g>
        )}
        {isCelebrating && (
          <g>
            <polygon points="22,19 23.6,23.8 28.6,23.8 24.5,26.6 26,31.2 22,28.4 18,31.2 19.5,26.6 15.4,23.8 20.4,23.8" fill="#F59E0B" opacity="0.9" />
            <circle cx="78" cy="22" r="2.2" fill="#0EA5E9" />
            <rect x="73" y="15" width="3.4" height="3.4" rx="0.8" transform="rotate(24 74 17)" fill="#EC4899" />
          </g>
        )}

        <g clipPath={`url(#${uid}_clip)`}>
          {/* Cheering / Celebrating arms */}
          {isArmsUp && (
            <g>
              <path d="M25 80 C19 67, 19 55, 22 49" stroke="#F4BE9A" strokeWidth="6.4" strokeLinecap="round" fill="none" />
              <path d="M75 80 C81 67, 81 55, 78 49" stroke="#F4BE9A" strokeWidth="6.4" strokeLinecap="round" fill="none" />
            </g>
          )}

          {/* Back hair */}
          <path
            d="M22 50 C18 72, 22 92, 28 96 L72 96 C78 92, 82 72, 78 50 C78 28, 66 17, 50 17 C34 17, 22 28, 22 50 Z"
            fill={`url(#${uid}_hair)`}
          />

          {/* Outfit body */}
          <path d="M23 95 C26 75, 36 70, 50 70 C64 70, 74 75, 77 95 Z" fill={`url(#${uid}_top)`} />

          {/* Outfit-specific details */}
          {outfitMeta.style === "hoodie" && (
            <g>
              <path d="M40 71 Q50 81 60 71 L56 69 Q50 75 44 69 Z" fill="#FFFFFF" opacity="0.92" />
              <line x1="45" y1="77" x2="45" y2="85" stroke={outfitMeta.trim} strokeWidth="1.5" strokeLinecap="round" />
              <line x1="55" y1="77" x2="55" y2="85" stroke={outfitMeta.trim} strokeWidth="1.5" strokeLinecap="round" />
            </g>
          )}
          {outfitMeta.style === "kurta" && (
            <g>
              <path d="M43 70 L50 84 L57 70" fill="none" stroke={outfitMeta.trim} strokeWidth="2.1" strokeLinejoin="round" />
              <circle cx="50" cy="81" r="1.2" fill={outfitMeta.trim} />
              <circle cx="50" cy="85.5" r="1.2" fill={outfitMeta.trim} />
            </g>
          )}
          {outfitMeta.style === "sweater" && (
            <g>
              <path d="M38 72 Q50 79 62 72" fill="none" stroke={outfitMeta.trim} strokeWidth="2.4" strokeLinecap="round" />
              <path d="M32 82 Q50 86 68 82" fill="none" stroke="#FFFFFF" strokeWidth="1.2" opacity="0.4" />
            </g>
          )}
          {outfitMeta.style === "jacket" && (
            <g>
              <path d="M42 70 L50 89 L58 70" fill="#E2E8F0" opacity="0.95" />
              <path d="M42 70 L46 84" stroke={outfitMeta.trim} strokeWidth="1.8" strokeLinecap="round" />
              <path d="M58 70 L54 84" stroke={outfitMeta.trim} strokeWidth="1.8" strokeLinecap="round" />
            </g>
          )}
          {outfitMeta.style === "blazer" && (
            <g>
              <path d="M43 70 L50 87 L57 70" fill="#FFFFFF" opacity="0.96" />
              <path d="M39 71 L48 86 M61 71 L52 86" stroke={outfitMeta.trim} strokeWidth="1.6" strokeLinecap="round" />
              <circle cx="43" cy="82" r="1.3" fill={outfitMeta.trim} />
            </g>
          )}

          {/* Headphones accessory around neck */}
          {accessory === "headphones" && (
            <g>
              <path d="M35 72.5 Q50 84 65 72.5" stroke="#1E293B" strokeWidth="3" fill="none" strokeLinecap="round" />
              <rect x="31.5" y="68.5" width="6.5" height="9" rx="2.8" fill="#0F172A" />
              <rect x="62" y="68.5" width="6.5" height="9" rx="2.8" fill="#0F172A" />
              <rect x="33" y="70.5" width="1.6" height="5" rx="0.8" fill="#38BDF8" />
              <rect x="63.5" y="70.5" width="1.6" height="5" rx="0.8" fill="#38BDF8" />
            </g>
          )}

          {/* Neck */}
          <rect x="44" y="62.5" width="12" height="11" rx="5" fill="#EDB089" />
          <ellipse cx="50" cy="65" rx="5.5" ry="2.5" fill="#DC9872" opacity="0.35" />

          {/* Head (tilts gently on listening / thinking) */}
          <g transform={headTransform} style={{ transition: "transform 280ms ease" }}>
            {/* Side bun */}
            <circle cx="72" cy="28.5" r="8.8" fill="#180F1E" />
            <circle cx="69" cy="26" r="2.2" fill="#FFFFFF" opacity="0.12" />

            {/* Study Pencil tucked in bun */}
            {(accessory === "pencil_bun" || accessory === "none") && accessory === "pencil_bun" && (
              <g transform="translate(65 24.5) rotate(-32)">
                <rect x="0" y="0" width="17" height="3.2" rx="1" fill="#F59E0B" />
                <polygon points="17,0 21,1.6 17,3.2" fill="#FDE68A" />
                <polygon points="19.6,1.05 21,1.6 19.6,2.15" fill="#1E293B" />
                <rect x="-2" y="0" width="2.5" height="3.2" rx="0.5" fill="#F43F5E" />
              </g>
            )}

            {/* Starlight Clip accessory */}
            {accessory === "sparkle_clip" && (
              <g transform="translate(65 30) rotate(-12)">
                <polygon points="0,-5 1.4,-1.4 5,0 1.4,1.4 0,5 -1.4,1.4 -5,0 -1.4,-1.4" fill="#FDE047" stroke="#F59E0B" strokeWidth="0.6" />
              </g>
            )}

            {/* Ears & pearl studs */}
            <circle cx="28.2" cy="50.5" r="4.6" fill="#EDB089" />
            <circle cx="71.8" cy="50.5" r="4.6" fill="#EDB089" />
            <circle cx="28.2" cy="53.6" r="1.5" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="0.4" />
            <circle cx="71.8" cy="53.6" r="1.5" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="0.4" />

            {/* Soft rounded face */}
            <ellipse cx="50" cy="49.5" rx="21.6" ry="20.6" fill={`url(#${uid}_skin)`} />

            {/* Warm blush */}
            <ellipse cx="36" cy="55" rx="4.4" ry="2.5" fill="#FB7185" opacity={isArmsUp ? "0.42" : "0.24"} />
            <ellipse cx="64" cy="55" rx="4.4" ry="2.5" fill="#FB7185" opacity={isArmsUp ? "0.42" : "0.24"} />

            {/* Hair bangs with glossy arc */}
            <path
              d="M27 46.5 C27 28.5, 38 20.5, 50 20.5 C62 20.5, 73 28.5, 73 46.5 C68 37, 61 33, 54.5 34.5 C51.5 37.5, 48.5 38.2, 45.2 35.2 C38.5 35, 33 38.5, 27 46.5 Z"
              fill={`url(#${uid}_hair)`}
            />
            <path d="M35 27 Q46 21.5 58 26.5" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" opacity="0.22" />

            {/* Small bindi */}
            <circle cx="50" cy="41.2" r="1.3" fill="#E11D48" />

            {/* Eyebrows */}
            {isConcerned ? (
              <g stroke="#2B1B30" strokeWidth="1.9" strokeLinecap="round" fill="none">
                <path d="M35.8 43.6 Q40 41.2 44.2 44.5" />
                <path d="M55.8 44.5 Q60 41.2 64.2 43.6" />
              </g>
            ) : isThinking ? (
              <g stroke="#2B1B30" strokeWidth="1.9" strokeLinecap="round" fill="none">
                <path d="M35.8 42.8 Q40 40.8 44.2 42.8" />
                <path d="M55.8 40.6 Q60 38.6 64.2 41.2" />
              </g>
            ) : (
              <g stroke="#2B1B30" strokeWidth="1.8" strokeLinecap="round" fill="none">
                <path d="M35.8 43 Q40 40.8 44.2 43" />
                <path d="M55.8 43 Q60 40.8 64.2 43" />
              </g>
            )}

            {/* Eyes */}
            {isSleepy || blinking ? (
              <g stroke="#2B1B30" strokeWidth="2.2" strokeLinecap="round" fill="none">
                <path d="M36 49.5 Q40 53 44 49.5" />
                <path d="M56 49.5 Q60 53 64 49.5" />
              </g>
            ) : isArmsUp ? (
              <g stroke="#2B1B30" strokeWidth="2.4" strokeLinecap="round" fill="none">
                <path d="M36 51 Q40 45.6 44 51" />
                <path d="M56 51 Q60 45.6 64 51" />
              </g>
            ) : (
              <g>
                <ellipse cx="40" cy="49.2" rx="3.5" ry="3.9" fill="#231429" />
                <ellipse cx="60" cy="49.2" rx="3.5" ry="3.9" fill="#231429" />
                <circle cx={isThinking ? "41" : "38.8"} cy={isThinking ? "47.6" : "47.7"} r="1.35" fill="#FFFFFF" />
                <circle cx={isThinking ? "61" : "58.8"} cy={isThinking ? "47.6" : "47.7"} r="1.35" fill="#FFFFFF" />
                <circle cx="41.2" cy="50.8" r="0.65" fill="#FFFFFF" opacity="0.7" />
                <circle cx="61.2" cy="50.8" r="0.65" fill="#FFFFFF" opacity="0.7" />
                <path d="M35.8 47.6 Q40 44.5 44.2 47.6" stroke="#231429" strokeWidth="1.25" fill="none" strokeLinecap="round" />
                <path d="M55.8 47.6 Q60 44.5 64.2 47.6" stroke="#231429" strokeWidth="1.25" fill="none" strokeLinecap="round" />
              </g>
            )}

            {/* Glasses accessory */}
            {accessory === "glasses" && (
              <g fill="none" stroke="#312E81" strokeWidth="1.5">
                <rect x="33.5" y="44.5" width="13" height="9.4" rx="3.6" fill="rgba(224,242,254,0.22)" />
                <rect x="53.5" y="44.5" width="13" height="9.4" rx="3.6" fill="rgba(224,242,254,0.22)" />
                <line x1="46.5" y1="49" x2="53.5" y2="49" />
              </g>
            )}

            {/* Nose */}
            <path d="M49.4 53.2 Q50 54.6 51.2 54.1" stroke="#CE8E6E" strokeWidth="1.3" strokeLinecap="round" fill="none" />

            {/* Mouth */}
            {isArmsUp ? (
              <path d="M43.8 58.5 Q50 66.2 56.2 58.5 Z" fill="#E11D48" stroke="#9F1239" strokeWidth="1" strokeLinejoin="round" />
            ) : isConcerned ? (
              <path d="M45 61.3 Q50 58.9 55 61.3" stroke="#9F1239" strokeWidth="1.9" strokeLinecap="round" fill="none" />
            ) : isThinking ? (
              <path d="M46.5 60.2 Q50.5 60.8 53.8 59.3" stroke="#9F1239" strokeWidth="1.8" strokeLinecap="round" fill="none" />
            ) : isSleepy ? (
              <ellipse cx="50" cy="60.4" rx="2.5" ry="2" fill="#E11D48" opacity="0.7" />
            ) : isEncouraging ? (
              <path d="M43.8 58.7 Q50 64.6 56.2 58.5" stroke="#9F1239" strokeWidth="2.1" strokeLinecap="round" fill="none" />
            ) : (
              <path d="M44.5 58.8 Q50 63.6 55.5 58.8" stroke="#9F1239" strokeWidth="2" strokeLinecap="round" fill="none" />
            )}

            {/* Hand on chin when thinking */}
            {isThinking && (
              <ellipse cx="44" cy="65.6" rx="4.5" ry="3.2" fill="#F8C8A8" stroke="#C98A68" strokeWidth="1.1" />
            )}
          </g>

          {/* Warm tea cup accessory */}
          {accessory === "cup" && (
            <g transform="translate(56.5 76.5)">
              <rect x="0" y="3" width="11.5" height="10.5" rx="2.2" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.2" />
              <path d="M11.5 5.5 C14.5 5.5, 14.5 10.5, 11.5 10.5" fill="none" stroke="#94A3B8" strokeWidth="1.2" />
              <path d="M3 1 Q4 -1 3 -2.5" fill="none" stroke="#CBD5E1" strokeWidth="1.1" strokeLinecap="round" />
              <path d="M7.5 1 Q8.5 -1 7.5 -2.5" fill="none" stroke="#CBD5E1" strokeWidth="1.1" strokeLinecap="round" />
            </g>
          )}
        </g>

        {/* Waving hand */}
        {waving && (
          <g className="singaari-wave" style={{ transformOrigin: "82px 76px" }}>
            <path
              d="M78 73 C78 65, 81 62, 83 62 C85 62, 85 67, 85 70 L87 63 C88 61, 90.5 62, 90 65 L88 73 C90 71, 92.5 72, 91 75 L85 81 C81 84, 77 80, 78 73 Z"
              fill="#F8C8A8"
              stroke="#C98A68"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* Encouraging badge */}
        {isEncouraging && !waving && (
          <g transform="translate(74 68)">
            <circle cx="9" cy="9" r="9" fill="#10B981" stroke="#FFFFFF" strokeWidth="2" />
            <path d="M6.5 9.5 L6.5 13 L12.2 13 C12.8 13 13.2 12.6 13.2 12 L13.6 9 C13.6 8.4 13.2 8 12.6 8 L10.2 8 L10.6 5.6 C10.6 5 10.1 4.6 9.6 4.8 L6.5 9.5 Z" fill="#FFFFFF" />
          </g>
        )}
      </svg>

      <style>{`
        @keyframes sgWave {
          0%, 100% { transform: rotate(0deg); }
          25% { transform: rotate(15deg); }
          50% { transform: rotate(-7deg); }
          75% { transform: rotate(13deg); }
        }
        @keyframes sgBreathe {
          0%, 100% { transform: translateY(0px) scale(1); }
          50% { transform: translateY(-1.2px) scale(1.012); }
        }
        .singaari-wave { animation: sgWave 1.2s ease-in-out infinite; }
        .singaari-breathe { animation: sgBreathe 4.2s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .singaari-wave, .singaari-breathe { animation: none; }
        }
      `}</style>
    </div>
  );
}
