# Singaari, your study buddy

Self-contained student study buddy module integrated across Quiz Portal for Sai (hidden during `/student/exam/*` proctored exams and the Admin Console).

Absolute rule: no emojis and no emoticons anywhere in UI text, message libraries, prompts, replies, or docs. Never call her an "AI assistant" or "chatbot".

## Module Layout

### Frontend (`frontend/src/singaari/` and `frontend/src/pages/student/`)
- `messages.en.json` / `messages.tanglish.json` — Separate English and Tanglish message libraries (minimum 8 variations per category, zero emojis, zero emoticons).
- `sanitizer.js` — Unicode emoji, pictograph, emoticon, and robotic-phrase stripper enforced on every rendered message and streamed reply.
- `IntentRouter.js` — Deterministic keyword/regex router running before the LLM for instant navigation (`Take me there`) and single-step tour launches (`Show me`), working offline.
- `MotivationEngine.js` — Local time-of-day greetings, goal-status nudges, contextual reactions, non-repeating rotation, and 30-minute proactive cap.
- `SingaariAvatar.jsx` — Original soft-shaded SVG illustrated avatar with 9 expressions (`neutral`, `happy`, `cheering`, `thinking`, `listening`, `encouraging`, `concerned`, `sleepy`, `celebrating`), 5 unlockable outfits (`classic_hoodie`, `sage_kurta`, `sky_sweater`, `midnight_jacket`, `royal_coder`), 5 unlockable accessories (`pencil_bun`, `glasses`, `headphones`, `sparkle_clip`, `cup`), idle blinking and breathing, and `prefers-reduced-motion` support.
- `ChatPanel.jsx` — Streaming SSE chat drawer with live English/Tanglish toggle, `Simple | Normal | Interview` explanation-level toggle, typing indicator, Stop button, code blocks, optional `Ask about my code` snapshot sharing, and `StudyTimer.jsx` (25/5 Pomodoro).
- `HintLadderPanel.jsx` — Progressive 3-level Hint Ladder (`Level 1: Nudge`, `Level 2: Stronger Hint`, `Level 3: Step-by-Step Outline`) on every Java and SQL practice problem. The full solution unlocks only after Level 3 and records `solution_viewed`.
- `TourEngine.jsx` / `tourSteps.js` — 10-step interactive spotlight tour with saved progress and graceful missing-element skipping.
- `GoalTracker.jsx` — Conversational daily goal setup modal and dashboard `SingaariGoalCard`.
- `SingaariPanel.jsx` / `SingaariWidget.jsx` / `SingaariContext.jsx` / `storage.js` / `sound.js`.
- `../pages/student/StudentSingaariPage.jsx` (`/student/singaari`) — Dedicated full-page Singaari study hub with 3 tabs:
  1. `Daily Chats`: everyday chat sessions grouped by date with auto-titling, inline rename, delete, new chat, SSE streaming, and explanation-level controls.
  2. `Revision Deck`: spaced-repetition flashcards generated after solved problems (1, 3, and 7 day intervals) plus `Quick revisit` cards from failed problems and wrong MCQs.
  3. `Wardrobe & Growth`: equip unlockable SVG outfits and accessories, manage study plans, daily reflections, custom milestones, and feedback.

### Workspace Integrations (Part 7)
- `CodingExamWorkspace.jsx` and `SqlExamWorkspace.jsx`:
  - `Explain my error` button on compile and runtime/PostgreSQL errors (cause in simple words + hint before fix).
  - `HintLadderPanel` in practice mode.
  - Friendly `Singaari Code Review Tip` after an accepted submission (naming, edge cases, or complexity).
  - Auto-generated revision cards on accepted submissions and `Quick revisit` entries on failed practice submissions.
- `StudentMcqPracticePage.jsx`: wrong MCQ answers automatically queue a `Quick revisit` card in the spaced-repetition deck.
- `StudentFriendlyMatchRoomPage.jsx`: `Singaari Match Recap` card shown on the podium view summarizing each player's missed topics and next practice focus.

### Backend (`backend/app/`)
- `services/singaari_sanitizer.py` — Server-side sanitizer applied to every LLM reply and summary.
- `services/singaari_system_prompt.txt` / `services/singaari_prompt.py` — Editable system prompt template.
- `services/llm_gateway/` — Provider-agnostic multi-key failover gateway (`base.py`, `openai_compat_adapter.py`, `gemini_adapter.py`, `anthropic_adapter.py`, `key_manager.py`, `gateway.py`).
- `api/routes/singaari.py` — Student state, goals, mood log, tour progress, streaming chat (with `explain_level`), weekly summary, and protected admin LLM status endpoint (`/api/admin/singaari/llm-status`).
- `api/routes/singaari_extras.py` — Part 7 endpoints under `/api/student/singaari/*` for titled chat sessions, explain-error, code-review, explain-simply, hint ladder, revision cards, match recap, wardrobe, study plans, reflections, feedback, and custom milestones.

### Database Tables
Core tables: `singaari_settings` (includes `equipped_outfit` and `equipped_accessory`), `user_goals`, `daily_progress`, `streaks`, `xp_badges`, `tour_progress`, `chat_summary`, `mood_log`.

Part 7 tables (created via `init_db()`): `singaari_chat_sessions`, `singaari_chat_messages`, `revision_cards`, `spaced_repetition_queue`, `hint_ladder_progress`, `study_plans`, `reflections`, `singaari_feedback`, `custom_milestones`.

## How to Add or Rotate API Keys
1. Copy `backend/.env.example` to `backend/.env` (never commit `.env`).
2. Add keys using numbered slots (`LLM_KEY_1`, `LLM_KEY_2`, ... up to 20):
   - `LLM_PROVIDER_N`: `openai_compat` (covers Groq, Cerebras, Mistral, OpenRouter, Together), `gemini`, or `anthropic`.
   - `LLM_BASE_URL_N`: provider base URL.
   - `LLM_MODEL_N`: model identifier.
   - `LLM_LABEL_N`: display label shown in Admin Overview.
3. Choose routing with `LLM_STRATEGY=priority` or `LLM_STRATEGY=round_robin`.
4. Restart the FastAPI server after rotating keys. Disabled `401`/`403` keys stay disabled until restart.

## How to Add a New Provider Adapter
1. Create a file in `backend/app/services/llm_gateway/` extending `BaseLLMAdapter` and implementing `complete()` (and optionally `stream()`).
2. Register the adapter name inside `LLMGateway._adapters` in `gateway.py` (or call `gateway.register_adapter()`).

## How to Edit Messages and System Prompt
- Edit `frontend/src/singaari/messages.en.json` and `frontend/src/singaari/messages.tanglish.json`. Keep at least 8 items in each array and never add emojis or emoticons.
- Edit `backend/app/services/singaari_system_prompt.txt`. Keep the `{{LANGUAGE_INSTRUCTION}}`, `{{CONTEXT_BLOCK}}`, and `{{MEMORY_SUMMARY}}` placeholders intact.

## How to Add a Tour Step
1. Add `data-singaari-tour="my-step"` on the target element.
2. Append a step object to `SINGAARI_TOUR_STEPS` in `frontend/src/singaari/tourSteps.js`.

## How to Change Goal, XP, or Wardrobe Logic
- XP amounts, `XP_PER_LEVEL`, badge catalog, and the 1-edit-per-day goal rule live in `backend/app/api/routes/singaari.py`.
- Unlockable outfits and accessories (`OUTFIT_CATALOG`, `ACCESSORY_CATALOG`) live in `backend/app/api/routes/singaari_extras.py` and render inside `SingaariAvatar.jsx`.
- Proactive nudge intervals (`high`: 15m, `normal`: 30m, `low`: 90m, `off`: disabled) live in `frontend/src/singaari/MotivationEngine.js`.

## Verify the No-Emoji Rule and Failover
Run both automated checks:
```powershell
node frontend/scripts/check_no_emoji.mjs
cd backend; .\.venv\Scripts\python.exe -m pytest tests/test_llm_failover.py -v
```

## Manual Test Checklist
1. First-time user: welcome modal appears, language selection saves, spotlight tour completes and unlocks `Tour Completed`.
2. Returning user: daily goal prompt appears once per day with smart defaults from the last 7 days.
3. Language switch: switching English / Tanglish updates UI text, next chat reply, and `Explain my error` / `Code Review` responses immediately.
4. Goal complete vs. incomplete at night: completion triggers celebration; incomplete late-night greeting stays gentle with no guilt.
5. Error in code: compile error in Java or PostgreSQL error in SQL shows `Explain my error` and returns a plain-word explanation + hint before any fix.
6. Hint ladder: unlock Level 1, Level 2, and Level 3 in order; confirm full solution button stays locked until Level 3 and records `solution_viewed`.
7. Code review buddy: accepted Java or SQL submission displays one short improvement tip.
8. Revision cards and spaced repetition: solve a practice problem to generate flashcards; fail a practice problem or MCQ to queue a `Quick revisit` card; review on `/student/singaari` Revision Deck.
9. Everyday titled chats (`/student/singaari`): start a new chat, send a message, verify auto-title generation, rename the chat, group by date, and delete a test chat.
10. Match recap: finish a Friendly Match and confirm `Singaari Match Recap` shows each player's missed topics and suggestion.
11. Wardrobe: open `Wardrobe & Growth`, verify locked items show XP/streak requirements, equip an unlocked outfit/accessory, and confirm the floating avatar updates everywhere.
12. LLM failover: simulate key 1 returning 429, key 2 returning 401, and key 3 succeeding via pytest; verify all keys are masked in Admin Overview.
13. All keys down: verify Singaari stays responsive with rule-based fallback text and offline IntentRouter navigation.
