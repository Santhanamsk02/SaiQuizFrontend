import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

// Allow importing Vite-style bare JSON modules inside Node 24 tests without modifying app code.
registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".json")) {
      const data = fs.readFileSync(fileURLToPath(url), "utf8");
      return {
        format: "module",
        shortCircuit: true,
        source: `export default ${data};`,
      };
    }
    return nextLoad(url, context);
  },
});

const {
  applyEmotionEvent,
  applyFeel,
  canUseColdTeaGag,
  computeBaseMood,
  createEmotionEngineState,
  markColdTeaGagUsed,
  tickEmotionEngine,
} = await import("../src/singaari/emotionEngine.js");
const { detectUserSentiment } = await import("../src/singaari/sentimentCheck.js");
const { EMOTION_IDS } = await import("../src/singaari/avatarStates.js");

test("emotion catalogue contains 21 distinct emotions", () => {
  assert.equal(EMOTION_IDS.length, 21);
  assert.equal(new Set(EMOTION_IDS).size, 21);
});

test("typing in editor suppresses everything except listening", () => {
  let state = createEmotionEngineState({ now: 1000, hour: 10 });
  state.isTypingInEditor = true;

  const blocked = applyFeel(state, "happy", { intensity: 2, now: 2000, hour: 10 });
  assert.equal(blocked.accepted, false);
  assert.equal(blocked.blockedBy, "editor_typing");

  const allowed = applyFeel(state, "listening", { intensity: 1, now: 2000, hour: 10 });
  assert.equal(allowed.accepted, true);
  assert.equal(allowed.state.currentEmotion, "listening");
});

test("celebration outranks active encouragement", () => {
  let state = createEmotionEngineState({ now: 0, hour: 14 });
  const r1 = applyFeel(state, "encouraging", { intensity: 1, now: 1000, hour: 14 });
  assert.equal(r1.accepted, true);

  const lower = applyFeel(r1.state, "happy", { intensity: 1, now: 1500, hour: 14 });
  assert.equal(lower.accepted, false);
  assert.equal(lower.blockedBy, "lower_priority");

  const higher = applyFeel(r1.state, "celebrating", { intensity: 3, now: 1600, hour: 14 });
  assert.equal(higher.accepted, true);
  assert.equal(higher.state.intensity, 3);
});

test("same emotion obeys 20 second cooldown", () => {
  const state = createEmotionEngineState({ now: 0, hour: 11 });
  const first = applyFeel(state, "happy", { intensity: 1, now: 1000, hour: 11 });
  assert.equal(first.accepted, true);

  const tooSoon = applyFeel(first.state, "happy", { intensity: 1, now: 10000, hour: 11 });
  assert.equal(tooSoon.accepted, false);
  assert.equal(tooSoon.blockedBy, "emotion_cooldown");

  const afterCooldown = applyFeel(first.state, "happy", { intensity: 1, now: 22000, hour: 11 });
  assert.equal(afterCooldown.accepted, true);
});

test("big intensity-3 reactions are capped to once per 5 minutes", () => {
  const state = createEmotionEngineState({ now: 0, hour: 11 });
  const first = applyFeel(state, "celebrating", { intensity: 3, now: 1000, hour: 11 });
  assert.equal(first.state.intensity, 3);

  const second = applyFeel(first.state, "cheering", { intensity: 3, now: 60000, hour: 11 });
  assert.equal(second.accepted, true);
  assert.equal(second.state.intensity, 2);

  const third = applyFeel(second.state, "proud", { intensity: 3, now: 302000, hour: 11 });
  assert.equal(third.state.intensity, 3);
});

test("proactive reactions are capped at 3 per hour", () => {
  let state = createEmotionEngineState({ now: 0, hour: 10 });
  const r1 = applyFeel(state, "happy", { proactive: true, now: 1000, hour: 10 });
  const r2 = applyFeel(r1.state, "curious", { proactive: true, now: 30000, hour: 10 });
  const r3 = applyFeel(r2.state, "playful", { proactive: true, now: 60000, hour: 10 });
  assert.equal(r1.accepted, true);
  assert.equal(r2.accepted, true);
  assert.equal(r3.accepted, true);

  const r4 = applyFeel(r3.state, "encouraging", { proactive: true, now: 90000, hour: 10 });
  assert.equal(r4.accepted, false);
  assert.equal(r4.blockedBy, "hourly_proactive_cap");
});

test("distant emotions pass through neutral continuity bridge", () => {
  const start = {
    ...createEmotionEngineState({ now: 0, hour: 12 }),
    currentEmotion: "concerned",
    expiresAt: 0,
  };
  const jump = applyFeel(start, "celebrating", { intensity: 3, now: 1000, hour: 12 });
  assert.equal(jump.accepted, true);
  assert.equal(jump.bridged, true);
  assert.equal(jump.state.currentEmotion, "neutral");

  const settled = tickEmotionEngine(jump.state, 1300);
  assert.equal(settled.currentEmotion, "celebrating");
});

test("three consecutive errors climb the ladder and offer a hint with no error sound", () => {
  let state = createEmotionEngineState({ now: 0, hour: 12 });

  const e1 = applyEmotionEvent(state, "code_compile_error", {}, { now: 1000, hour: 12 });
  assert.equal(e1.state.currentEmotion, "reassuring");
  assert.equal(e1.state.consecutiveErrors, 1);
  assert.equal(e1.state.soundHint, null);

  const e2 = applyEmotionEvent(e1.state, "code_compile_error", {}, { now: 3000, hour: 12 });
  assert.equal(e2.state.currentEmotion, "concerned");
  assert.equal(e2.state.consecutiveErrors, 2);
  assert.equal(e2.state.soundHint, null);

  const e3 = applyEmotionEvent(e2.state, "code_compile_error", {}, { now: 5000, hour: 12 });
  assert.equal(e3.accepted, true);
  assert.equal(e3.state.currentEmotion, "concerned");
  assert.equal(e3.state.consecutiveErrors, 3);
  assert.equal(e3.state.offerHint, true);
  assert.equal(e3.state.soundHint, null);
});

test("surprised converts cleanly to proud follow-up", () => {
  const state = createEmotionEngineState({ now: 0, hour: 12 });
  const r = applyFeel(state, "surprised", { intensity: 2, now: 1000, hour: 12 });
  assert.equal(r.accepted, true);
  assert.equal(r.state.currentEmotion, "surprised");
  assert.equal(r.state.followUp, "proud");

  const next = tickEmotionEngine(r.state, 2200);
  assert.equal(next.currentEmotion, "proud");
});

test("very late night (hour 1) overrides cheering to concerned", () => {
  const state = createEmotionEngineState({ now: 0, hour: 1 });
  assert.equal(computeBaseMood({ hour: 1 }), "sleepy");

  const res = applyFeel(state, "cheering", { intensity: 3, now: 1000, hour: 1 });
  assert.equal(res.accepted, true);
  assert.equal(res.state.currentEmotion, "concerned");
});

test("inactivity ladder transitions relaxed (2m), sleepy (10m), quiet (30m)", () => {
  let state = createEmotionEngineState({ now: 0, hour: 12 });

  const s2 = tickEmotionEngine(state, 2 * 60 * 1000 + 10);
  assert.equal(s2.inactivityStage, "relaxed");

  const s10 = tickEmotionEngine(s2, 10 * 60 * 1000 + 10);
  assert.equal(s10.inactivityStage, "sleepy");
  assert.equal(s10.currentEmotion, "sleepy");

  const s30 = tickEmotionEngine(s10, 30 * 60 * 1000 + 10);
  assert.equal(s30.inactivityStage, "quiet");
});

test("cold-tea gag is limited to once per day", () => {
  let state = {
    ...createEmotionEngineState({ now: 0, hour: 12 }),
    currentEmotion: "cheering",
  };
  assert.equal(canUseColdTeaGag(state, "2026-12-19"), true);
  state = markColdTeaGagUsed(state, "2026-12-19");
  assert.equal(canUseColdTeaGag(state, "2026-12-19"), false);
  assert.equal(canUseColdTeaGag(state, "2026-12-20"), true);
});

test("minimal expressiveness clamps intensity to 1 and disables body actions/sounds", () => {
  const state = {
    ...createEmotionEngineState({ now: 0, hour: 12 }),
    expressiveness: "minimal",
  };
  const res = applyFeel(state, "celebrating", {
    intensity: 3,
    soundHint: "celebrate",
    shouldHaptic: true,
    now: 1000,
    hour: 12,
  });
  assert.equal(res.state.intensity, 1);
  assert.equal(res.state.activeAction, null);
  assert.equal(res.state.soundHint, null);
  assert.equal(res.state.shouldHaptic, false);
});

test("sentiment pre-check catches English and Tanglish frustration/thanks", () => {
  const tired = detectUserSentiment("I give up, mudiyala today");
  assert.ok(tired);
  assert.equal(tired.emotion, "concerned");

  const thanks = detectUserSentiment("Thank you so much Singaari");
  assert.ok(thanks);
  assert.equal(thanks.emotion, "shy");
});
