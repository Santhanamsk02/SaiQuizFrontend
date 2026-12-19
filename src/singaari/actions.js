/**
 * Reusable, composable body-motion action library for Singaari.
 * Every action defines transform/opacity-only SVG layers, duration, easing,
 * and a calm reduced-motion fallback.
 */
export const SINGAARI_ACTIONS = {
  wave: {
    id: "wave",
    label: "Wave",
    durationMs: 1200,
    easing: "ease-in-out",
    layers: ["arm_right", "head"],
    className: "sg-act-wave",
    reducedMotion: "crossfade",
  },
  nod: {
    id: "nod",
    label: "Gentle Nod",
    durationMs: 650,
    easing: "ease-in-out",
    layers: ["head"],
    className: "sg-act-nod",
    reducedMotion: "crossfade",
  },
  shake_head_gently: {
    id: "shake_head_gently",
    label: "Soft Head Shake",
    durationMs: 750,
    easing: "ease-in-out",
    layers: ["head"],
    className: "sg-act-shake-head",
    reducedMotion: "crossfade",
  },
  head_tilt: {
    id: "head_tilt",
    label: "Head Tilt",
    durationMs: 900,
    easing: "ease-out",
    layers: ["head"],
    className: "sg-act-head-tilt",
    reducedMotion: "static_pose",
  },
  lean_in: {
    id: "lean_in",
    label: "Lean In",
    durationMs: 600,
    easing: "ease-out",
    layers: ["body", "head"],
    className: "sg-act-lean-in",
    reducedMotion: "crossfade",
  },
  lean_back: {
    id: "lean_back",
    label: "Lean Back",
    durationMs: 520,
    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    layers: ["body", "head"],
    className: "sg-act-lean-back",
    reducedMotion: "crossfade",
  },
  shrug_soft: {
    id: "shrug_soft",
    label: "Soft Shrug",
    durationMs: 850,
    easing: "ease-in-out",
    layers: ["body", "arm_left", "arm_right"],
    className: "sg-act-shrug",
    reducedMotion: "crossfade",
  },
  thumbs_up: {
    id: "thumbs_up",
    label: "Thumbs Up",
    durationMs: 1100,
    easing: "ease-out",
    layers: ["arm_right"],
    className: "sg-act-thumbs-up",
    reducedMotion: "static_pose",
  },
  fist_pump_small: {
    id: "fist_pump_small",
    label: "Small Fist Pump",
    durationMs: 820,
    easing: "ease-out",
    layers: ["arm_right", "body"],
    className: "sg-act-fist-pump",
    reducedMotion: "static_pose",
  },
  arms_up: {
    id: "arms_up",
    label: "Arms Up",
    durationMs: 1400,
    easing: "ease-in-out",
    layers: ["arm_left", "arm_right", "body"],
    className: "sg-act-arms-up",
    reducedMotion: "static_pose",
  },
  clap_soft: {
    id: "clap_soft",
    label: "Soft Clap",
    durationMs: 1000,
    easing: "ease-in-out",
    layers: ["arm_left", "arm_right"],
    className: "sg-act-clap",
    reducedMotion: "static_pose",
  },
  hand_on_chin: {
    id: "hand_on_chin",
    label: "Hand on Chin",
    durationMs: 1200,
    easing: "ease-in-out",
    layers: ["arm_left", "head"],
    className: "sg-act-chin",
    reducedMotion: "static_pose",
  },
  hand_on_heart: {
    id: "hand_on_heart",
    label: "Hand on Heart",
    durationMs: 1200,
    easing: "ease-in-out",
    layers: ["arm_right", "head"],
    className: "sg-act-heart",
    reducedMotion: "static_pose",
  },
  palm_down_calm: {
    id: "palm_down_calm",
    label: "Calm Palm Down",
    durationMs: 1100,
    easing: "ease-in-out",
    layers: ["arm_right"],
    className: "sg-act-palm-down",
    reducedMotion: "static_pose",
  },
  write_in_notebook: {
    id: "write_in_notebook",
    label: "Write in Notebook",
    durationMs: 1600,
    easing: "ease-in-out",
    layers: ["arm_right", "prop_notebook"],
    className: "sg-act-write",
    reducedMotion: "static_pose",
  },
  type_on_laptop: {
    id: "type_on_laptop",
    label: "Type on Laptop",
    durationMs: 1400,
    easing: "ease-in-out",
    layers: ["arm_left", "arm_right", "prop_laptop"],
    className: "sg-act-type",
    reducedMotion: "static_pose",
  },
  sip_tea: {
    id: "sip_tea",
    label: "Sip Tea",
    durationMs: 1800,
    easing: "ease-in-out",
    layers: ["arm_right", "prop_cup", "head"],
    className: "sg-act-sip",
    reducedMotion: "static_pose",
  },
  adjust_hair: {
    id: "adjust_hair",
    label: "Adjust Hair",
    durationMs: 1300,
    easing: "ease-in-out",
    layers: ["arm_right", "head"],
    className: "sg-act-hair",
    reducedMotion: "static_pose",
  },
  spin_pencil: {
    id: "spin_pencil",
    label: "Spin Pencil",
    durationMs: 1100,
    easing: "ease-in-out",
    layers: ["arm_right", "prop_pencil"],
    className: "sg-act-pencil",
    reducedMotion: "static_pose",
  },
  stretch: {
    id: "stretch",
    label: "Gentle Stretch",
    durationMs: 1600,
    easing: "ease-in-out",
    layers: ["body", "arm_left", "arm_right"],
    className: "sg-act-stretch",
    reducedMotion: "static_pose",
  },
  yawn: {
    id: "yawn",
    label: "Small Yawn",
    durationMs: 1800,
    easing: "ease-in-out",
    layers: ["head", "arm_left", "mouth"],
    className: "sg-act-yawn",
    reducedMotion: "static_pose",
  },
  point_left: {
    id: "point_left",
    label: "Point Left",
    durationMs: 1200,
    easing: "ease-out",
    layers: ["arm_left", "eyes"],
    className: "sg-act-point-left",
    reducedMotion: "static_pose",
  },
  point_right: {
    id: "point_right",
    label: "Point Right",
    durationMs: 1200,
    easing: "ease-out",
    layers: ["arm_right", "eyes"],
    className: "sg-act-point-right",
    reducedMotion: "static_pose",
  },
  point_up: {
    id: "point_up",
    label: "Point Up",
    durationMs: 1200,
    easing: "ease-out",
    layers: ["arm_right", "eyes"],
    className: "sg-act-point-up",
    reducedMotion: "static_pose",
  },
  point_down: {
    id: "point_down",
    label: "Point Down",
    durationMs: 1200,
    easing: "ease-out",
    layers: ["arm_right", "eyes"],
    className: "sg-act-point-down",
    reducedMotion: "static_pose",
  },
  peek: {
    id: "peek",
    label: "Peek",
    durationMs: 900,
    easing: "ease-out",
    layers: ["body", "head"],
    className: "sg-act-peek",
    reducedMotion: "crossfade",
  },
  hide_behind_notebook: {
    id: "hide_behind_notebook",
    label: "Hide Behind Notebook",
    durationMs: 1400,
    easing: "ease-in-out",
    layers: ["prop_notebook", "head"],
    className: "sg-act-hide-notebook",
    reducedMotion: "static_pose",
  },
  look_at: {
    id: "look_at",
    label: "Look At Target",
    durationMs: 220,
    easing: "ease-out",
    layers: ["eyes_pupils"],
    className: "sg-act-look-at",
    reducedMotion: "static_pose",
  },
};

export const ACTION_IDS = Object.keys(SINGAARI_ACTIONS);

/**
 * Shared single-timer timeline helper to sequence reusable actions without heavy libs.
 * Pauses cleanly when tab is hidden.
 */
export function runActionSequence(sequence = [], onAction, onDone) {
  if (!Array.isArray(sequence) || sequence.length === 0) {
    onDone?.();
    return () => {};
  }
  let idx = 0;
  let timer = null;
  let stopped = false;

  const step = () => {
    if (stopped) return;
    if (typeof document !== "undefined" && document.hidden) {
      timer = window.setTimeout(step, 500);
      return;
    }
    const actionId = sequence[idx];
    const meta = SINGAARI_ACTIONS[actionId];
    onAction?.(actionId, meta || null);
    idx += 1;
    if (idx < sequence.length) {
      const wait = meta?.durationMs || 800;
      timer = window.setTimeout(step, wait);
    } else {
      const wait = meta?.durationMs || 800;
      timer = window.setTimeout(() => {
        if (!stopped) onDone?.();
      }, wait);
    }
  };

  step();
  return () => {
    stopped = true;
    if (timer !== null && typeof window !== "undefined") {
      window.clearTimeout(timer);
    }
  };
}
