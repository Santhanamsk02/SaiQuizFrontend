import fs from "node:fs";
import path from "node:path";

const EMOJI_RE =
  /[\u{1F1E6}-\u{1F1FF}\u{1F300}-\u{1F5FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1F700}-\u{1F77F}\u{1F780}-\u{1F7FF}\u{1F800}-\u{1F8FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{FE0E}-\u{FE0F}\u{200D}\u{20E3}]/u;

const TARGETS = [
  "c:/Users/santh/Music/QuizPortal/frontend/src/singaari",
  "c:/Users/santh/Music/QuizPortal/frontend/src/pages/student/StudentSingaariPage.jsx",
  "c:/Users/santh/Music/QuizPortal/backend/app/services/singaari_system_prompt.txt",
  "c:/Users/santh/Music/QuizPortal/backend/app/services/singaari_prompt.py",
  "c:/Users/santh/Music/QuizPortal/backend/app/api/routes/singaari.py",
  "c:/Users/santh/Music/QuizPortal/backend/app/api/routes/singaari_extras.py",
];

function collectFiles(target) {
  const stat = fs.statSync(target);
  if (stat.isFile()) return [target];
  return fs
    .readdirSync(target)
    .map((f) => path.join(target, f))
    .filter((p) => fs.statSync(p).isFile());
}

const violations = [];
for (const target of TARGETS) {
  for (const file of collectFiles(target)) {
    const content = fs.readFileSync(file, "utf8");
    const lines = content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (EMOJI_RE.test(line)) {
        violations.push(`${file}:${idx + 1}: ${line.trim().slice(0, 120)}`);
      }
    });
  }
}

// Verify >= 8 variations per category in both messages.en.json & messages.tanglish.json
const countErrors = [];
for (const langFile of ["messages.en.json", "messages.tanglish.json"]) {
  const p = path.join("c:/Users/santh/Music/QuizPortal/frontend/src/singaari", langFile);
  const data = JSON.parse(fs.readFileSync(p, "utf8"));
  for (const grp of ["greetings", "goal_nudges", "reactions", "hooks"]) {
    for (const [k, arr] of Object.entries(data[grp] || {})) {
      if (!Array.isArray(arr) || arr.length < 8) {
        countErrors.push(`${langFile}:${grp}.${k}=${arr?.length ?? 0}`);
      }
    }
  }
}

if (violations.length > 0 || countErrors.length > 0) {
  console.error("EMOJI_VIOLATIONS:", violations);
  console.error("COUNT_ERRORS:", countErrors);
  process.exit(1);
}

console.log("NO_EMOJI_CHECK_PASSED: 0 emoji/pictograph violations; all EN/Tanglish categories >= 8.");
