import { useEffect, useRef, useState } from "react";
import "./emotionAnimations.css";
import { getAvatarState } from "./avatarStates";
import { SINGAARI_ACTIONS } from "./actions";
import {
  OUTFIT_STYLES,
  renderBunAccessory,
  renderEyeAccessory,
  renderHeadTopAccessory,
  renderOutfitOverlay,
} from "./avatarWardrobe";

const TALK_SHAPES = ["talk_a", "talk_e", "talk_o", "talk_rest"];

function renderBrows(shape) {
  const s = { stroke: "#2B1B30", strokeWidth: 1.85, strokeLinecap: "round", fill: "none" };
  if (shape === "raised") {
    return (
      <g {...s}>
        <path d="M35.4 41.2 Q40 38.4 44.6 41.2" />
        <path d="M55.4 41.2 Q60 38.4 64.6 41.2" />
      </g>
    );
  }
  if (shape === "soft_concerned") {
    return (
      <g {...s}>
        <path d="M35.8 43.8 Q40.2 41 44.4 44.4" />
        <path d="M55.6 44.4 Q59.8 41 64.2 43.8" />
      </g>
    );
  }
  if (shape === "focused") {
    return (
      <g {...s} strokeWidth={2}>
        <path d="M35.8 42.6 L44.2 43.8" />
        <path d="M55.8 43.8 L64.2 42.6" />
      </g>
    );
  }
  if (shape === "playful") {
    return (
      <g {...s}>
        <path d="M35.8 43 Q40 41.4 44.2 43" />
        <path d="M55.6 40.4 Q60 38.1 64.4 41" />
      </g>
    );
  }
  return (
    <g {...s}>
      <path d="M35.8 43 Q40 41 44.2 43" />
      <path d="M55.8 43 Q60 41 64.2 43" />
    </g>
  );
}

function renderMouth(shape) {
  if (shape === "open_smile") {
    return <path d="M43.8 58.2 Q50 66.2 56.2 58.2 Z" fill="#E11D48" stroke="#9F1239" strokeWidth="1" strokeLinejoin="round" />;
  }
  if (shape === "small_o" || shape === "talk_o") {
    return <ellipse cx="50" cy="60.4" rx="2.7" ry="3.1" fill="#E11D48" stroke="#9F1239" strokeWidth="0.9" />;
  }
  if (shape === "talk_a") {
    return <ellipse cx="50" cy="60.2" rx="4.2" ry="2.8" fill="#E11D48" stroke="#9F1239" strokeWidth="0.9" />;
  }
  if (shape === "talk_e") {
    return <path d="M44.8 59.8 Q50 63 55.2 59.8 Q50 58.6 44.8 59.8 Z" fill="#E11D48" stroke="#9F1239" strokeWidth="0.9" />;
  }
  if (shape === "neutral" || shape === "talk_rest") {
    return <path d="M46 60.2 Q50 60.9 54 60.2" stroke="#9F1239" strokeWidth="1.8" strokeLinecap="round" fill="none" />;
  }
  if (shape === "soft_frown") {
    return <path d="M45.2 61.5 Q50 59 54.8 61.5" stroke="#9F1239" strokeWidth="1.85" strokeLinecap="round" fill="none" />;
  }
  if (shape === "yawn") {
    return <ellipse cx="50" cy="60.6" rx="3.4" ry="4" fill="#E11D48" opacity="0.82" stroke="#9F1239" strokeWidth="0.9" />;
  }
  return <path d="M44.5 58.8 Q50 63.6 55.5 58.8" stroke="#9F1239" strokeWidth="2" strokeLinecap="round" fill="none" />;
}

/**
 * Layered, soft-shaded SVG character avatar for Singaari, your study buddy.
 * Supports all 21 emotions, intensity scaling (1-3), reusable actions, gaze tracking,
 * blinking, talking lip-flap, unlockable outfits/accessories, and reduced-motion mode.
 */
export default function SingaariAvatar({
  expression = "happy",
  intensity = 1,
  action = null,
  outfit = "classic_hoodie",
  accessory = "pencil_bun",
  size = 56,
  waving = false,
  speaking = false,
  gazeTarget = null,
  expressiveness = "full",
  reducedMotion = false,
  progressPct = null,
  showRing = false,
  announce = "",
  className = "",
}) {
  const [blinking, setBlinking] = useState(false);
  const [talkIdx, setTalkIdx] = useState(0);
  const [pointerGaze, setPointerGaze] = useState({ x: 0, y: 0 });
  const [tabHidden, setTabHidden] = useState(false);
  const rootRef = useRef(null);

  const state = getAvatarState(expression);
  const safeIntensity = Math.max(1, Math.min(3, Number(intensity) || 1));
  const isMinimal = expressiveness === "minimal";
  const motionOff = Boolean(
    reducedMotion ||
      tabHidden ||
      (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches)
  );

  // Pause all animations cleanly when tab is hidden
  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const onVis = () => setTabHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // Random blinking (3-5s; faster when excited, slower when sleepy; occasional double blink)
  useEffect(() => {
    if (motionOff || state.eyes === "curved") return undefined;
    let t1;
    let t2;
    let t3;
    const [minMs, maxMs] = state.blinkMs || [3300, 5000];
    const schedule = () => {
      t1 = window.setTimeout(() => {
        setBlinking(true);
        t2 = window.setTimeout(() => {
          setBlinking(false);
          if (Math.random() < 0.16) {
            t3 = window.setTimeout(() => {
              setBlinking(true);
              t2 = window.setTimeout(() => {
                setBlinking(false);
                schedule();
              }, 115);
            }, 120);
          } else {
            schedule();
          }
        }, 145);
      }, minMs + Math.random() * Math.max(200, maxMs - minMs));
    };
    schedule();
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [motionOff, state.id, state.eyes, state.blinkMs]);

  // Talking lip-flap cycle while streaming replies (pauses during code blocks)
  useEffect(() => {
    if (!speaking || motionOff) {
      setTalkIdx(3);
      return undefined;
    }
    const id = window.setInterval(() => {
      setTalkIdx((i) => (i + 1) % TALK_SHAPES.length);
    }, 175);
    return () => window.clearInterval(id);
  }, [speaking, motionOff]);

  // Clamped eye tracking toward cursor (disabled in reduced-motion or minimal expressiveness)
  useEffect(() => {
    if (motionOff || isMinimal || gazeTarget || size < 44 || typeof window === "undefined") {
      setPointerGaze({ x: 0, y: 0 });
      return undefined;
    }
    let raf = null;
    const onMove = (e) => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = null;
        const el = rootRef.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        const dist = Math.hypot(dx, dy) || 1;
        const mag = Math.min(2, dist / 90);
        setPointerGaze({ x: (dx / dist) * mag, y: (dy / dist) * mag });
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [motionOff, isMinimal, gazeTarget, size]);

  const outfitMeta = OUTFIT_STYLES[outfit] || OUTFIT_STYLES.classic_hoodie;
  const uid = `sg_${outfit}_${state.id}_${size}`;
  const ringRadius = 46.5;
  const circumference = 2 * Math.PI * ringRadius;
  const clampedPct = Math.max(0, Math.min(100, Number(progressPct ?? 0)));
  const dashOffset = circumference - (clampedPct / 100) * circumference;

  const isNight = state.tone === "night";
  const isBright = state.tone === "bright";
  const isMuted = state.tone === "muted";
  const resolvedAction = waving ? "wave" : isMinimal ? null : action;
  const actionMeta = resolvedAction ? SINGAARI_ACTIONS[resolvedAction] : null;
  const actionClass = !motionOff && actionMeta ? actionMeta.className : "";

  const activeProp =
    resolvedAction === "write_in_notebook" || resolvedAction === "hide_behind_notebook"
      ? "notebook"
      : resolvedAction === "type_on_laptop"
      ? "laptop"
      : resolvedAction === "sip_tea"
      ? "tea_cup"
      : resolvedAction === "spin_pencil"
      ? "pencil"
      : state.prop !== "none"
      ? state.prop
      : accessory === "cup"
      ? "tea_cup"
      : "none";

  const activeArms =
    resolvedAction === "point_left" ||
    resolvedAction === "point_right" ||
    resolvedAction === "point_up" ||
    resolvedAction === "point_down"
      ? resolvedAction
      : resolvedAction === "wave"
      ? "wave"
      : resolvedAction === "arms_up"
      ? "arms_up"
      : resolvedAction === "thumbs_up" || resolvedAction === "fist_pump_small"
      ? "thumbs_up"
      : resolvedAction === "hand_on_chin"
      ? "hand_on_chin"
      : resolvedAction === "hand_on_heart"
      ? "hand_on_heart"
      : resolvedAction === "palm_down_calm"
      ? "palm_down"
      : resolvedAction === "hand_behind_neck"
      ? "hand_behind_neck"
      : resolvedAction === "yawn"
      ? "yawn_cover"
      : state.arms;

  const gazeX = gazeTarget ? gazeTarget.x : state.gaze.x + pointerGaze.x * 0.45;
  const gazeY = gazeTarget ? gazeTarget.y : state.gaze.y + pointerGaze.y * 0.45;
  const mouthShape = speaking && !motionOff ? TALK_SHAPES[talkIdx] : state.mouth;
  const tiltDeg = isMinimal ? 0 : state.headTilt * (safeIntensity === 3 ? 1.2 : 1);
  const breatheClass = motionOff
    ? ""
    : isMuted || isNight
    ? "singaari-breathe-slow"
    : "singaari-breathe";

  return (
    <div
      ref={rootRef}
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${
        motionOff ? "sg-reduced-motion" : ""
      } ${className}`}
      style={{ width: size, height: size }}
    >
      {announce && (
        <span className="sr-only" aria-live="polite" aria-atomic="true">
          {announce}
        </span>
      )}

      <svg
        viewBox="0 0 100 100"
        width={size}
        height={size}
        className={`overflow-visible sg-pose-crossfade ${breatheClass} ${tabHidden ? "singaari-paused" : ""}`}
        role="img"
        aria-label={`Singaari, your study buddy (${state.label})`}
      >
        <defs>
          <radialGradient id={`${uid}_bg`} cx="35%" cy="28%" r="72%">
            <stop offset="0%" stopColor={isNight ? "#312E81" : isBright ? "#FFFBEB" : isMuted ? "#EEF2FF" : "#F0F9FF"} />
            <stop offset="58%" stopColor={isNight ? "#1E1B4B" : isBright ? "#FCE7F3" : isMuted ? "#E2E8F0" : "#E0E7FF"} />
            <stop offset="100%" stopColor={isNight ? "#0F172A" : isBright ? "#DDD6FE" : isMuted ? "#CBD5E1" : "#BAE6FD"} />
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

        {/* Layer: halo and progress ring */}
        <g data-layer="bg-ring">
          <circle cx="50" cy="50" r="43" fill="none" stroke={isBright ? "#F59E0B" : "#C7D2FE"} strokeWidth="1" opacity="0.45" />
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
          <circle cx="50" cy="50" r="41" fill={`url(#${uid}_bg)`} stroke="#FFFFFF" strokeWidth="2.6" />
        </g>

        {/* Subtle geometric night/celebration accents */}
        {isNight && (
          <g data-layer="night-sky">
            <circle cx="24" cy="24" r="1.6" fill="#FDE68A" opacity="0.88" />
            <circle cx="77" cy="22" r="1.1" fill="#FEF08A" opacity="0.8" />
            <path d="M72 23 A5.8 5.8 0 1 0 78.6 29.8 A4.6 4.6 0 1 1 72 23 Z" fill="#FDE68A" />
          </g>
        )}
        {isBright && safeIntensity >= 3 && (
          <g data-layer="soft-confetti" className="sg-soft-confetti">
            <circle cx="20" cy="22" r="2.2" fill="#F59E0B" />
            <rect x="75" y="16" width="3.5" height="3.5" rx="0.8" transform="rotate(24 76 18)" fill="#EC4899" />
            <circle cx="80" cy="27" r="2" fill="#0EA5E9" />
          </g>
        )}

        <g clipPath={`url(#${uid}_clip)`} className={actionClass}>
          {/* Layer: arms behind body */}
          <g data-layer="arms-back">
            {activeArms === "arms_up" && (
              <>
                <path d="M25 80 C19 67, 19 55, 22 49" stroke="#F4BE9A" strokeWidth="6.2" strokeLinecap="round" fill="none" />
                <path d="M75 80 C81 67, 81 55, 78 49" stroke="#F4BE9A" strokeWidth="6.2" strokeLinecap="round" fill="none" />
              </>
            )}
          </g>

          {/* Layer: back hair */}
          <g data-layer="hair-back">
            <path
              d="M22 50 C18 72, 22 92, 28 96 L72 96 C78 92, 82 72, 78 50 C78 28, 66 17, 50 17 C34 17, 22 28, 22 50 Z"
              fill={`url(#${uid}_hair)`}
            />
          </g>

          {/* Layer: body and outfit */}
          <g data-layer="body">
            <path d="M23 95 C26 75, 36 70, 50 70 C64 70, 74 75, 77 95 Z" fill={`url(#${uid}_top)`} />
            {renderOutfitOverlay(outfitMeta)}
            {(accessory === "headphones" || state.id === "focused") && (
              <g data-layer="headphones">
                <path d="M35 72.5 Q50 84 65 72.5" stroke="#1E293B" strokeWidth="3" fill="none" strokeLinecap="round" />
                <rect x="31.5" y="68.5" width="6.5" height="9" rx="2.8" fill="#0F172A" />
                <rect x="62" y="68.5" width="6.5" height="9" rx="2.8" fill="#0F172A" />
                <rect x="33" y="70.5" width="1.6" height="5" rx="0.8" fill="#38BDF8" />
                <rect x="63.5" y="70.5" width="1.6" height="5" rx="0.8" fill="#38BDF8" />
              </g>
            )}
          </g>

          {/* Neck */}
          <rect x="44" y="62.5" width="12" height="11" rx="5" fill="#EDB089" />

          {/* Layer: head group */}
          <g
            data-layer="head"
            style={{
              transform: `rotate(${tiltDeg}deg)`,
              transformOrigin: "50px 54px",
              transition: motionOff ? "opacity 150ms ease" : "transform 260ms ease",
            }}
          >
            {/* Side bun */}
            <circle cx="72" cy="28.5" r="8.8" fill="#180F1E" />
            {renderBunAccessory(accessory)}

            {/* Ears and studs */}
            <circle cx="28.2" cy="50.5" r="4.6" fill="#EDB089" />
            <circle cx="71.8" cy="50.5" r="4.6" fill="#EDB089" />
            <circle cx="28.2" cy="53.6" r="1.4" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="0.4" />
            <circle cx="71.8" cy="53.6" r="1.4" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="0.4" />

            {/* Face */}
            <ellipse cx="50" cy="49.5" rx="21.6" ry="20.6" fill={`url(#${uid}_skin)`} />

            {/* Layer: blush */}
            <g data-layer="blush" opacity={state.blushOpacity} style={{ transition: "opacity 240ms ease" }}>
              <ellipse cx="36" cy="55" rx="4.4" ry="2.5" fill="#FB7185" />
              <ellipse cx="64" cy="55" rx="4.4" ry="2.5" fill="#FB7185" />
            </g>

            {/* Hair bangs and bindi */}
            <path
              d="M27 46.5 C27 28.5, 38 20.5, 50 20.5 C62 20.5, 73 28.5, 73 46.5 C68 37, 61 33, 54.5 34.5 C51.5 37.5, 48.5 38.2, 45.2 35.2 C38.5 35, 33 38.5, 27 46.5 Z"
              fill={`url(#${uid}_hair)`}
            />
            <path d="M35 27 Q46 21.5 58 26.5" fill="none" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" opacity="0.2" />
            {renderHeadTopAccessory(accessory)}
            <circle cx="50" cy="41.2" r="1.25" fill="#E11D48" />

            {/* Layer: brows (5 shapes) */}
            <g data-layer="brows">{renderBrows(state.brows)}</g>

            {/* Layer: eyes and tracked pupils */}
            <g data-layer="eyes">
              {state.eyes === "half_closed" || blinking ? (
                <g stroke="#2B1B30" strokeWidth="2.2" strokeLinecap="round" fill="none">
                  <path d="M36 49.5 Q40 53 44 49.5" />
                  <path d="M56 49.5 Q60 53 64 49.5" />
                </g>
              ) : state.eyes === "curved" ? (
                <g stroke="#2B1B30" strokeWidth="2.35" strokeLinecap="round" fill="none">
                  <path d="M36 51 Q40 45.8 44 51" />
                  <path d="M56 51 Q60 45.8 64 51" />
                </g>
              ) : (
                <g>
                  <ellipse cx="40" cy="49.2" rx={state.eyes === "wide" ? 4.1 : 3.5} ry={state.eyes === "wide" ? 4.5 : 3.9} fill="#FFFFFF" stroke="#231429" strokeWidth="0.9" />
                  <ellipse cx="60" cy="49.2" rx={state.eyes === "wide" ? 4.1 : 3.5} ry={state.eyes === "wide" ? 4.5 : 3.9} fill="#FFFFFF" stroke="#231429" strokeWidth="0.9" />
                  <g
                    data-layer="eyes-pupils"
                    style={{
                      transform: `translate(${gazeX.toFixed(2)}px, ${gazeY.toFixed(2)}px)`,
                      transition: motionOff ? "none" : "transform 160ms ease-out",
                    }}
                  >
                    <circle cx="40" cy="49.3" r={state.eyes === "wide" ? 2.6 : 2.3} fill="#231429" />
                    <circle cx="60" cy="49.3" r={state.eyes === "wide" ? 2.6 : 2.3} fill="#231429" />
                    <circle cx="39" cy="48.2" r="0.9" fill="#FFFFFF" />
                    <circle cx="59" cy="48.2" r="0.9" fill="#FFFFFF" />
                  </g>
                  <path d="M35.8 47.4 Q40 44.5 44.2 47.4" stroke="#231429" strokeWidth="1.25" fill="none" strokeLinecap="round" />
                  <path d="M55.8 47.4 Q60 44.5 64.2 47.4" stroke="#231429" strokeWidth="1.25" fill="none" strokeLinecap="round" />
                </g>
              )}
            </g>

            {renderEyeAccessory(accessory)}

            {/* Nose */}
            <path d="M49.4 53.2 Q50 54.6 51.2 54.1" stroke="#CE8E6E" strokeWidth="1.3" strokeLinecap="round" fill="none" />

            {/* Layer: mouth */}
            <g data-layer="mouth">{renderMouth(mouthShape)}</g>

            {/* Layer: head-adjacent arms */}
            {activeArms === "hand_on_chin" && (
              <ellipse data-layer="arm-left" cx="44" cy="65.6" rx="4.5" ry="3.1" fill="#F8C8A8" stroke="#C98A68" strokeWidth="1.1" />
            )}
            {activeArms === "yawn_cover" && (
              <ellipse data-layer="arm-left" cx="50" cy="61.5" rx="5.2" ry="4" fill="#F8C8A8" stroke="#C98A68" strokeWidth="1.1" />
            )}
            {activeArms === "hand_behind_neck" && (
              <ellipse data-layer="arm-right" cx="65" cy="62.5" rx="4" ry="3" fill="#F8C8A8" stroke="#C98A68" strokeWidth="1.1" />
            )}
          </g>

          {/* Layer: chest/front arms */}
          {activeArms === "hand_on_heart" && (
            <ellipse data-layer="arm-right" cx="50" cy="79" rx="5.4" ry="3.8" fill="#F8C8A8" stroke="#C98A68" strokeWidth="1.1" />
          )}
          {activeArms === "hands_clasped" && (
            <g data-layer="arms-front">
              <ellipse cx="47.5" cy="82" rx="4.6" ry="3.2" fill="#F8C8A8" stroke="#C98A68" strokeWidth="1" />
              <ellipse cx="52.5" cy="82" rx="4.6" ry="3.2" fill="#F8C8A8" stroke="#C98A68" strokeWidth="1" />
            </g>
          )}
          {activeArms === "palm_down" && (
            <path
              data-layer="arm-right"
              d="M62 79 Q69 75 76 79"
              stroke="#F8C8A8"
              strokeWidth="4.4"
              strokeLinecap="round"
              fill="none"
            />
          )}

          {/* Layer: props */}
          <g data-layer="props">
            {activeProp === "tea_cup" && (
              <g transform="translate(56.5 76.5)">
                <rect x="0" y="3" width="11.5" height="10.5" rx="2.2" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.2" />
                <path d="M11.5 5.5 C14.5 5.5, 14.5 10.5, 11.5 10.5" fill="none" stroke="#94A3B8" strokeWidth="1.2" />
                <path className="sg-steam" d="M3 1 Q4 -1 3 -2.5" fill="none" stroke="#CBD5E1" strokeWidth="1.1" strokeLinecap="round" />
                <path className="sg-steam" d="M7.5 1 Q8.5 -1 7.5 -2.5" fill="none" stroke="#CBD5E1" strokeWidth="1.1" strokeLinecap="round" />
              </g>
            )}
            {activeProp === "notebook" && (
              <g transform="translate(36 78)">
                <rect x="0" y="0" width="20" height="14" rx="2" fill="#E0E7FF" stroke="#4F46E5" strokeWidth="1.2" />
                <line x1="4" y1="0" x2="4" y2="14" stroke="#4F46E5" strokeWidth="1" />
                <line x1="7" y1="4.5" x2="16" y2="4.5" stroke="#818CF8" strokeWidth="1" />
                <line x1="7" y1="8" x2="14" y2="8" stroke="#818CF8" strokeWidth="1" />
              </g>
            )}
            {activeProp === "laptop" && (
              <g transform="translate(33 77)">
                <rect x="3" y="0" width="28" height="15" rx="2" fill="#1E293B" stroke="#64748B" strokeWidth="1" />
                <rect x="0" y="14" width="34" height="3" rx="1.2" fill="#94A3B8" />
                <line x1="8" y1="5" x2="21" y2="5" stroke="#38BDF8" strokeWidth="1.3" strokeLinecap="round" />
                <line x1="8" y1="9" x2="17" y2="9" stroke="#34D399" strokeWidth="1.3" strokeLinecap="round" />
              </g>
            )}
            {activeProp === "pencil" && (
              <g transform="translate(60 76) rotate(-25)">
                <rect x="0" y="0" width="14" height="2.8" rx="1" fill="#F59E0B" />
                <polygon points="14,0 17.5,1.4 14,2.8" fill="#FDE68A" />
              </g>
            )}
          </g>
        </g>

        {/* Outer hand gestures (wave, thumbs up, pointing, badge slide-in) */}
        {activeArms === "wave" && (
          <g data-layer="arm-right" className={!motionOff ? "sg-act-wave" : ""} style={{ transformOrigin: "82px 76px" }}>
            <path
              d="M78 73 C78 65, 81 62, 83 62 C85 62, 85 67, 85 70 L87 63 C88 61, 90.5 62, 90 65 L88 73 C90 71, 92.5 72, 91 75 L85 81 C81 84, 77 80, 78 73 Z"
              fill="#F8C8A8"
              stroke="#C98A68"
              strokeWidth="1.2"
            />
          </g>
        )}
        {activeArms === "thumbs_up" && (
          <g data-layer="arm-right" transform="translate(74 68)">
            <circle cx="9" cy="9" r="9" fill="#10B981" stroke="#FFFFFF" strokeWidth="2" />
            <path d="M6.5 9.5 L6.5 13 L12.2 13 C12.8 13 13.2 12.6 13.2 12 L13.6 9 C13.6 8.4 13.2 8 12.6 8 L10.2 8 L10.6 5.6 C10.6 5 10.1 4.6 9.6 4.8 L6.5 9.5 Z" fill="#FFFFFF" />
          </g>
        )}
        {activeProp === "badge" && (
          <g data-layer="badge" className="sg-badge-slide" transform="translate(74 66)">
            <circle cx="9" cy="9" r="9" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="2" />
            <polygon points="9,4 10.5,7.3 14,7.6 11.4,10 12.2,13.5 9,11.6 5.8,13.5 6.6,10 4,7.6 7.5,7.3" fill="#FFFFFF" />
          </g>
        )}
        {(activeArms === "point_left" || activeArms === "point_right" || activeArms === "point_up" || activeArms === "point_down") && (
          <g
            data-layer="pointer"
            transform={
              activeArms === "point_left"
                ? "translate(6 44) rotate(180 6 6)"
                : activeArms === "point_up"
                ? "translate(44 2) rotate(-90 6 6)"
                : activeArms === "point_down"
                ? "translate(44 84) rotate(90 6 6)"
                : "translate(82 44)"
            }
          >
            <circle cx="6" cy="6" r="7.5" fill="#4F46E5" stroke="#FFFFFF" strokeWidth="1.6" />
            <path d="M3 6 H9 M6.5 3.5 L9 6 L6.5 8.5" stroke="#FFFFFF" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </g>
        )}
      </svg>
    </div>
  );
}
