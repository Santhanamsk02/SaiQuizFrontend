/**
 * Spotlight tour step definitions for Singaari.
 * Add new steps here with optional `selector` (matching `data-singaari-tour="..."`)
 * and `route` (auto-navigates when needed). Missing elements are skipped gracefully.
 * Zero emojis or emoticons allowed.
 */
export const SINGAARI_TOUR_STEPS = [
  {
    id: "dashboard",
    title: "Your Study Dashboard",
    route: "/student",
    selector: '[data-singaari-tour="dashboard"]',
    expression: "happy",
    body: {
      en: "This is your home base. Check allotted quizzes, launch any practice arena, and keep an eye on today's daily goal card right here.",
      ta: "Idhu unga home base. Assigned quizzes, practice arenas, and daily goal card ellam inga dhaan irukkum.",
    },
  },
  {
    id: "java_compiler",
    title: "Java Compiler Workspace",
    route: "/student",
    selector: '[data-singaari-tour="nav-java"]',
    expression: "thinking",
    body: {
      en: "Open Coding Practice and pick any problem to launch the in-browser Java compiler. Write code, press Ctrl+' to run samples, read output and errors, and press Ctrl+Enter to submit.",
      ta: "Coding Practice open panni oru problem edu. Browser-laye Java compiler run aagum. Ctrl+' run sample, output/errors paathu Ctrl+Enter submit pannunga.",
    },
  },
  {
    id: "sql_editor",
    title: "SQL Query Editor",
    route: "/student",
    selector: '[data-singaari-tour="nav-sql"]',
    expression: "happy",
    body: {
      en: "Inside SQL Practice, every problem loads its sample database and interactive ER diagram. Write your PostgreSQL query, format it cleanly, run it, and read the result table.",
      ta: "SQL Practice-la sample DB and ER diagram automatic-a load aagum. Query ezhudhi Format, Run, and result table compare pannunga.",
    },
  },
  {
    id: "friendly_match",
    title: "Friendly Match Arena",
    route: "/student",
    selector: '[data-singaari-tour="nav-match"]',
    expression: "cheering",
    body: {
      en: "Race up to four friends live. Create a match by choosing topic and difficulty, invite online friends by link or code, and start. You can also join one with a match code.",
      ta: "Max four friends kooda live race. Topic and difficulty choose panni match create pannunga, link illa code share panni start pannunga.",
    },
  },
  {
    id: "mcq_practice",
    title: "MCQ Practice Bank",
    route: "/student",
    selector: '[data-singaari-tour="nav-mcq"]',
    expression: "happy",
    body: {
      en: "Choose a topic or type, check your answers with clear explanations, watch your progress score climb, and mark tricky questions for Revisit.",
      ta: "Topic illa type choose pannunga, clear explanation-oda answers check pannunga, tricky questions Revisit-la save pannunga.",
    },
  },
  {
    id: "java_practice",
    title: "Java Practice Flow",
    route: "/student",
    selector: '[data-singaari-tour="nav-java"]',
    expression: "encouraging",
    body: {
      en: "Problems are ordered by topic and difficulty from Easy to Hard. Pick one, write your solution, run all test cases, and hit Submit to earn XP.",
      ta: "Problems Easy-la irundhu Hard varaikum order-a irukkum. Solution ezhudhi test cases pass pannitu Submit pannunga.",
    },
  },
  {
    id: "sql_practice",
    title: "SQL Practice Flow",
    route: "/student",
    selector: '[data-singaari-tour="nav-sql"]',
    expression: "encouraging",
    body: {
      en: "Same smooth flow for SQL. Browse sample rows, write your query, inspect highlighted row or column mismatches, and submit once everything matches.",
      ta: "SQL-kum adhe smooth flow. Sample rows paarunga, diff highlight check pannunga, match aana udaney submit pannunga.",
    },
  },
  {
    id: "roadmap",
    title: "Visual Learning Roadmap",
    route: "/student",
    selector: '[data-singaari-tour="nav-roadmap"]',
    expression: "thinking",
    body: {
      en: "Unsure what to study next? The Roadmap displays Java and SQL topics visually grouped by difficulty so you can follow your path and mark progress.",
      ta: "Next enna padikkalaam nu doubt-a? Roadmap-la Java and SQL path difficulty-wise visual diagram-a irukkum.",
    },
  },
  {
    id: "courses",
    title: "Structured Courses",
    route: "/student",
    selector: '[data-singaari-tour="nav-courses"]',
    expression: "happy",
    body: {
      en: "Browse interactive courses with notes, code examples, diagrams, and built-in unit quizzes. Track your lessons and mark courses complete.",
      ta: "Courses-la notes, code examples, diagrams, and unit quizzes irukkum. Padichu mudichu mark complete pannunga.",
    },
  },
  {
    id: "profile",
    title: "Profile, Streaks and Chat",
    route: "/student",
    selector: '[data-singaari-tour="nav-profile"]',
    expression: "celebrating",
    body: {
      en: "View your activity heatmap, streaks, Friendly Match trophies, and past solved code here. Click my floating avatar in the bottom-right corner anytime to chat or adjust settings.",
      ta: "Heatmap, streaks, trophies, solved code ellam inga paarkalaam. Chat illa settings-ku bottom-right corner-la irukkura avatar click pannunga.",
    },
  },
];
