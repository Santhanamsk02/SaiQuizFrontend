/**
 * Unique SVG outfit and accessory library for Singaari, your study buddy.
 * Coordinates match SingaariAvatar's 100x100 viewBox. Zero emojis.
 */

export const OUTFIT_STYLES = {
  classic_hoodie: { c1: "#4F46E5", c2: "#0EA5E9", trim: "#E0E7FF", accent: "#38BDF8", style: "hoodie" },
  sage_kurta: { c1: "#047857", c2: "#0D9488", trim: "#FDE68A", accent: "#FEF3C7", style: "kurta" },
  coral_cardigan: { c1: "#EA580C", c2: "#FB7185", trim: "#FFF7ED", accent: "#7C2D12", style: "cardigan" },
  sky_sweater: { c1: "#0284C7", c2: "#38BDF8", trim: "#F0F9FF", accent: "#BAE6FD", style: "sweater" },
  midnight_jacket: { c1: "#0F172A", c2: "#312E81", trim: "#38BDF8", accent: "#F8FAFC", style: "jacket" },
  royal_coder: { c1: "#6D28D9", c2: "#BE185D", trim: "#FDE68A", accent: "#FFFFFF", style: "blazer" },
  mint_labcoat: { c1: "#ECFEFF", c2: "#CCFBF1", trim: "#0F766E", accent: "#14B8A6", style: "labcoat" },
  kanjeevaram_saree: { c1: "#881337", c2: "#BE123C", trim: "#FBBF24", accent: "#FEF08A", style: "saree" },
  sunset_hanbok: { c1: "#F97316", c2: "#EC4899", trim: "#FFFBEB", accent: "#A855F7", style: "hanbok" },
  starlight_cape: { c1: "#1E1B4B", c2: "#4C1D95", trim: "#FDE047", accent: "#C4B5FD", style: "cape" },
};

export function renderOutfitOverlay(outfitMeta) {
  const { style, trim, accent } = outfitMeta;

  if (style === "hoodie") {
    return (
      <>
        <path d="M38 71 Q50 82 62 71 L57 69 Q50 75.5 43 69 Z" fill="#FFFFFF" opacity="0.93" />
        <line x1="44.8" y1="77" x2="44.8" y2="85.5" stroke={trim} strokeWidth="1.5" strokeLinecap="round" />
        <line x1="55.2" y1="77" x2="55.2" y2="85.5" stroke={trim} strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="44.8" cy="86" r="1.2" fill={trim} />
        <circle cx="55.2" cy="86" r="1.2" fill={trim} />
        <path d="M36 93 Q50 88 64 93" fill="none" stroke={accent} strokeWidth="1.2" opacity="0.55" />
      </>
    );
  }

  if (style === "kurta") {
    return (
      <>
        {/* Draped ivory dupatta edge */}
        <path d="M27 89 C31 79, 36 74, 41 72 L44 74 C39 78, 36 85, 34 95 Z" fill={accent} opacity="0.88" />
        <path d="M43 70 L50 84.5 L57 70" fill="none" stroke={trim} strokeWidth="2.1" strokeLinejoin="round" />
        <line x1="50" y1="84" x2="50" y2="95" stroke={trim} strokeWidth="1.5" />
        <circle cx="50" cy="81" r="1.4" fill={trim} />
        <circle cx="50" cy="87.5" r="1.1" fill={trim} />
        <circle cx="50" cy="91.5" r="1.1" fill={trim} />
        <path d="M58 84 L60 82 L62 84 L60 86 Z" fill={trim} opacity="0.7" />
        <path d="M39 87 L40.6 85.4 L42.2 87 L40.6 88.6 Z" fill={trim} opacity="0.65" />
      </>
    );
  }

  if (style === "cardigan") {
    return (
      <>
        {/* Cream inner tee */}
        <path d="M41.5 70 L50 95 L58.5 70 Z" fill={trim} />
        {/* Knit neckline & soft lapels */}
        <path d="M39 71 Q44 79 45.5 95 M61 71 Q56 79 54.5 95" fill="none" stroke="#FED7AA" strokeWidth="1.8" strokeLinecap="round" />
        {/* Tortoiseshell buttons */}
        <circle cx="43.5" cy="80" r="1.2" fill={accent} />
        <circle cx="44" cy="85.5" r="1.2" fill={accent} />
        <circle cx="44.5" cy="91" r="1.2" fill={accent} />
        <path d="M34 86 L40 86" stroke="#FFEDD5" strokeWidth="1.2" strokeLinecap="round" opacity="0.8" />
      </>
    );
  }

  if (style === "sweater") {
    return (
      <>
        {/* Ribbed crew collar */}
        <path d="M38 71.5 Q50 79.5 62 71.5" fill="none" stroke={trim} strokeWidth="2.8" strokeLinecap="round" />
        {/* Fair-isle diamond chest stripe */}
        <path d="M27.5 83.5 L72.5 83.5" stroke={trim} strokeWidth="1.4" opacity="0.75" />
        <path d="M26.5 89 L73.5 89" stroke={trim} strokeWidth="1.4" opacity="0.75" />
        {[34, 42, 50, 58, 66].map((x) => (
          <polygon
            key={x}
            points={`${x},84.2 ${x + 2.4},86.2 ${x},88.2 ${x - 2.4},86.2`}
            fill={accent}
            opacity="0.92"
          />
        ))}
      </>
    );
  }

  if (style === "jacket") {
    return (
      <>
        {/* Crisp white varsity tee */}
        <path d="M42.5 70 L50 90 L57.5 70 Z" fill={accent} opacity="0.96" />
        {/* Racing stripe lapels */}
        <path d="M41.5 70 L45.5 86 M58.5 70 L54.5 86" stroke={trim} strokeWidth="1.8" strokeLinecap="round" />
        {/* Varsity sleeves accent */}
        <path d="M27 89 C29 81, 33 75, 37 72.5" fill="none" stroke="#FFFFFF" strokeWidth="2.2" opacity="0.35" strokeLinecap="round" />
        <path d="M73 89 C71 81, 67 75, 63 72.5" fill="none" stroke="#FFFFFF" strokeWidth="2.2" opacity="0.35" strokeLinecap="round" />
        {/* Snap buttons & subtle pocket emblem */}
        <circle cx="44" cy="79" r="1" fill="#FDE047" />
        <circle cx="56" cy="79" r="1" fill="#FDE047" />
        <circle cx="62" cy="84" r="2.2" fill={trim} opacity="0.85" />
      </>
    );
  }

  if (style === "blazer") {
    return (
      <>
        <path d="M42.5 70 L50 88 L57.5 70 Z" fill={accent} opacity="0.96" />
        {/* Notched tailored lapels */}
        <path d="M38.5 71 L46 80 L43 81 L49 90 M61.5 71 L54 80 L57 81 L51 90" fill="none" stroke={trim} strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" />
        {/* Golden crest pin */}
        <circle cx="61" cy="82.5" r="2.1" fill={trim} />
        <circle cx="61" cy="82.5" r="0.9" fill="#6D28D9" />
      </>
    );
  }

  if (style === "labcoat") {
    return (
      <>
        {/* Dark inner turtleneck */}
        <path d="M41.5 70 L50 89 L58.5 70 Z" fill="#0F172A" />
        {/* Crisp coat lapels */}
        <path d="M38 71.5 L45 81 L42 82.5 L49.5 92 M62 71.5 L55 81 L58 82.5 L50.5 92" fill="none" stroke={trim} strokeWidth="1.7" strokeLinejoin="round" />
        {/* Pocket & teal pen */}
        <rect x="57" y="83" width="11" height="7" rx="1.2" fill="#FFFFFF" stroke={accent} strokeWidth="1" />
        <line x1="60" y1="80" x2="60" y2="85.5" stroke="#0EA5E9" strokeWidth="1.6" strokeLinecap="round" />
        <line x1="63" y1="81" x2="63" y2="85.5" stroke="#6366F1" strokeWidth="1.6" strokeLinecap="round" />
      </>
    );
  }

  if (style === "saree") {
    return (
      <>
        {/* Rich gold zari diagonal temple pallu */}
        <path d="M24 95 C29 79, 41 72, 57 70.5 L67 74 C53 77, 43 84, 38 95 Z" fill="#9F1239" />
        <path d="M25 94 C31 79, 42 73, 57 71" fill="none" stroke={trim} strokeWidth="2.4" />
        <path d="M37 95 C42 84, 52 78, 66 74.5" fill="none" stroke={trim} strokeWidth="2" />
        {/* Delicate zari stripes */}
        <path d="M30 94 C36 82, 46 76, 61 72.5" fill="none" stroke={accent} strokeWidth="0.9" strokeDasharray="2 2.2" />
        {/* Small gold blouse border & necklace */}
        <path d="M40.5 70.5 Q50 77.5 59.5 70.5" fill="none" stroke={trim} strokeWidth="1.7" />
        <circle cx="50" cy="75.2" r="1.4" fill={accent} />
      </>
    );
  }

  if (style === "hanbok") {
    return (
      <>
        {/* Crisp cream crossover collar */}
        <path d="M41.5 70 L53 84 L58.5 70" fill="none" stroke={trim} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M39.5 71.5 L50 84" fill="none" stroke={trim} strokeWidth="2.2" strokeLinecap="round" />
        {/* Signature orchid ribbon bow */}
        <ellipse cx="47.5" cy="83.5" rx="3.8" ry="2.2" transform="rotate(-15 47.5 83.5)" fill={accent} />
        <ellipse cx="53.5" cy="84" rx="3.8" ry="2.2" transform="rotate(14 53.5 84)" fill={accent} />
        <path d="M49.8 84 L46.8 94.5 M51.2 84 L54.6 94.5" stroke={accent} strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="50.5" cy="83.6" r="1.6" fill="#FDE68A" />
      </>
    );
  }

  // starlight_cape
  return (
    <>
      {/* Scalloped velvet capelet edge */}
      <path d="M26 88 Q34 83 42 88 Q50 83 58 88 Q66 83 74 88" fill="none" stroke={trim} strokeWidth="1.4" opacity="0.85" />
      {/* Gold moon clasp & bow tie */}
      <path d="M42 71.5 Q50 76.5 58 71.5" fill="none" stroke={trim} strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="50" cy="74.2" r="2.6" fill={trim} />
      <circle cx="51" cy="73.6" r="1.7" fill="#312E81" />
      {/* Tiny twinkling constellation dots */}
      <circle cx="35" cy="80" r="1" fill={accent} />
      <circle cx="65" cy="79" r="1.1" fill={trim} />
      <circle cx="44" cy="91.5" r="0.9" fill={accent} opacity="0.9" />
      <circle cx="59" cy="91" r="1" fill={trim} opacity="0.85" />
    </>
  );
}

export function renderBunAccessory(accessory) {
  if (accessory === "pencil_bun") {
    return (
      <g transform="translate(65 24.5) rotate(-32)">
        <rect x="0" y="0" width="17" height="3.2" rx="1" fill="#F59E0B" />
        <polygon points="17,0 21,1.6 17,3.2" fill="#FDE68A" />
        <rect x="-2" y="0" width="2.5" height="3.2" rx="0.5" fill="#F43F5E" />
      </g>
    );
  }
  if (accessory === "sparkle_clip") {
    return (
      <polygon
        transform="translate(65 30) rotate(-12)"
        points="0,-5 1.4,-1.4 5,0 1.4,1.4 0,5 -1.4,1.4 -5,0 -1.4,-1.4"
        fill="#FDE047"
        stroke="#F59E0B"
        strokeWidth="0.6"
      />
    );
  }
  if (accessory === "jasmine_gajra") {
    return (
      <g data-layer="gajra">
        <path d="M62 28.5 Q69 36 77.5 34.5" fill="none" stroke="#15803D" strokeWidth="2.1" strokeLinecap="round" />
        {[
          [63.2, 29.2],
          [65.8, 32.1],
          [68.8, 34.1],
          [72.1, 35.1],
          [75.4, 34.9],
          [78, 33.4],
        ].map(([cx, cy], i) => (
          <circle key={i} cx={cx} cy={cy} r="2.1" fill="#FFFDF7" stroke="#E2E8F0" strokeWidth="0.4" />
        ))}
        <circle cx="67.2" cy="31.3" r="0.9" fill="#F43F5E" />
        <circle cx="74" cy="33.6" r="0.9" fill="#F43F5E" />
      </g>
    );
  }
  if (accessory === "ribbon_bow") {
    return (
      <g data-layer="ribbon-bow" transform="translate(66.5 29) rotate(14)">
        <path d="M0 0 L-3.8 7.5 L0 5.6 L2 7.5 Z" fill="#E11D48" />
        <path d="M0 0 L3.6 7.5 L1.4 5.6 L-0.4 7.5 Z" fill="#BE123C" />
        <ellipse cx="-4.4" cy="-0.6" rx="4.6" ry="3" fill="#FB7185" stroke="#BE123C" strokeWidth="0.6" />
        <ellipse cx="4.4" cy="-0.6" rx="4.6" ry="3" fill="#FB7185" stroke="#BE123C" strokeWidth="0.6" />
        <circle cx="0" cy="-0.5" r="2" fill="#FDA4AF" stroke="#BE123C" strokeWidth="0.6" />
      </g>
    );
  }
  return null;
}

export function renderHeadTopAccessory(accessory) {
  if (accessory === "beret_cap") {
    return (
      <g data-layer="beret" transform="rotate(-10 49 23)">
        <ellipse cx="49" cy="22.8" rx="22" ry="7.8" fill="#881337" stroke="#4C0519" strokeWidth="0.8" />
        <ellipse cx="46" cy="21" rx="14" ry="3.2" fill="#BE123C" opacity="0.45" />
        <path d="M49 15.2 L50.5 11.8" stroke="#4C0519" strokeWidth="1.9" strokeLinecap="round" />
      </g>
    );
  }
  if (accessory === "gold_crown") {
    return (
      <g data-layer="tiara">
        <path
          d="M34 25 L37.5 17.5 L44.5 22 L50 13.5 L55.5 22 L62.5 17.5 L66 25 Z"
          fill="#FBBF24"
          stroke="#B45309"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
        <circle cx="50" cy="19.5" r="1.8" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="0.4" />
        <circle cx="40.5" cy="22" r="1.2" fill="#FB7185" />
        <circle cx="59.5" cy="22" r="1.2" fill="#FB7185" />
      </g>
    );
  }
  return null;
}

export function renderEyeAccessory(accessory) {
  if (accessory === "glasses") {
    return (
      <g data-layer="glasses" fill="none" stroke="#312E81" strokeWidth="1.5">
        <rect x="33.5" y="44.5" width="13" height="9.4" rx="3.6" fill="rgba(224,242,254,0.22)" />
        <rect x="53.5" y="44.5" width="13" height="9.4" rx="3.6" fill="rgba(224,242,254,0.22)" />
        <line x1="46.5" y1="49" x2="53.5" y2="49" />
      </g>
    );
  }
  if (accessory === "round_gold_specs") {
    return (
      <g data-layer="glasses" fill="none" stroke="#B45309" strokeWidth="1.3">
        <circle cx="40" cy="49.2" r="5.9" fill="rgba(254,243,199,0.2)" />
        <circle cx="60" cy="49.2" r="5.9" fill="rgba(254,243,199,0.2)" />
        <path d="M45.9 49 Q50 47.2 54.1 49" />
        <path d="M36.5 46.8 L39 45.8" stroke="#FFFFFF" strokeWidth="0.9" strokeLinecap="round" opacity="0.8" />
        <path d="M56.5 46.8 L59 45.8" stroke="#FFFFFF" strokeWidth="0.9" strokeLinecap="round" opacity="0.8" />
      </g>
    );
  }
  return null;
}
