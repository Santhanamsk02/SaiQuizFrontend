/**
 * Curated motivational speeches and quotes displayed while the Java 17 JVM loads.
 * Zero emojis; organized across coding, career, comeback, happiness, and discipline.
 */

export const MOTIVATION_CATEGORIES = [
  { id: "all", label: "All" },
  { id: "coding", label: "Coding" },
  { id: "career", label: "Dream Job" },
  { id: "comeback", label: "Comeback" },
  { id: "happiness", label: "Happy Life" },
  { id: "discipline", label: "Discipline" },
];

export const JVM_MOTIVATION_QUOTES = [
  // Coding & Mastery (10)
  {
    id: "c1",
    category: "coding",
    title: "Bugs Are Teachers",
    speech:
      "Every error message you read today is training your brain to spot the exact same trap in seconds tomorrow. Great engineers are not the ones who never break code — they are the ones who stay calm and fix it.",
    tag: "Coding Mindset",
  },
  {
    id: "c2",
    category: "coding",
    title: "Think Before You Type",
    speech:
      "Slow down for two minutes and trace one small example on paper. Clear thinking turns a 60-line mess into a clean 12-line solution you can explain with total confidence.",
    tag: "Problem Solving",
  },
  {
    id: "c3",
    category: "coding",
    title: "One Concept Compounds",
    speech:
      "Today you struggle with a HashMap or a loop boundary. Next month you will use it without even thinking. That quiet shift from confusion to clarity is real growth.",
    tag: "Skill Building",
  },
  {
    id: "c4",
    category: "coding",
    title: "Write It Ugly, Then Make It Clean",
    speech:
      "Do not wait for the perfect optimal idea before writing your first line. Get a working brute-force solution running, see the pattern, and then refine it step by step.",
    tag: "Craftsmanship",
  },
  {
    id: "c5",
    category: "coding",
    title: "Every Senior Was Once Stuck",
    speech:
      "The developers you admire most once stared at a blank editor wondering why their loop never stopped. The only difference is they kept coming back the next day.",
    tag: "Perspective",
  },
  {
    id: "c6",
    category: "coding",
    title: "Edge Cases Build Trust",
    speech:
      "Empty arrays, duplicates, negative numbers, and single elements separate a guess from engineering. Checking edge cases is how you write code people can depend on.",
    tag: "Engineering",
  },
  {
    id: "c7",
    category: "coding",
    title: "Read Your Code Out Loud",
    speech:
      "When logic feels tangled, explain your own function line by line like you are teaching a friend. Your brain will catch the missing condition almost immediately.",
    tag: "Debugging",
  },
  {
    id: "c8",
    category: "coding",
    title: "Confusion Means You Are Learning",
    speech:
      "If every problem felt easy, your mind would not be stretching. That slight discomfort right before the answer clicks is the exact feeling of getting stronger.",
    tag: "Growth",
  },
  {
    id: "c9",
    category: "coding",
    title: "Master the Fundamentals",
    speech:
      "Frameworks change every few years, but arrays, maps, recursion, SQL joins, and clean logic stay timeless. Every minute spent here pays dividends for your entire career.",
    tag: "Foundations",
  },
  {
    id: "c10",
    category: "coding",
    title: "Small Wins Create Momentum",
    speech:
      "Solve one problem cleanly today. That single green Accepted badge proves to your mind that you can sit down, focus, and finish hard things.",
    tag: "Momentum",
  },

  // Dream Job & Career (10)
  {
    id: "j1",
    category: "career",
    title: "Build for the Interview Room Now",
    speech:
      "Every time you solve a problem honestly without rushing to the answer, you are practicing the exact calm focus that earns offers in technical interviews.",
    tag: "Career Prep",
  },
  {
    id: "j2",
    category: "career",
    title: "One Yes Changes Everything",
    speech:
      "You might hear ten silences and five rejections along the way. Do not carry them as a verdict on your worth. In this industry, it takes only one right room and one strong yes to change your life.",
    tag: "Job Search",
  },
  {
    id: "j3",
    category: "career",
    title: "Skills Speak Louder Than Noise",
    speech:
      "Degrees and fancy titles open doors, but real problem-solving keeps them wide open. Keep sharpening your Java and SQL until your work speaks for itself.",
    tag: "Career Growth",
  },
  {
    id: "j4",
    category: "career",
    title: "Invest in Your Future Salary",
    speech:
      "The quiet hour you spend practicing today while others scroll is an investment that compounds into better opportunities, financial freedom, and pride for your family.",
    tag: "Future You",
  },
  {
    id: "j5",
    category: "career",
    title: "Confidence Comes From Proof",
    speech:
      "You do not need to fake confidence before an interview. Earn it by stacking solved problems until walking into a coding round feels like just another practice session.",
    tag: "Confidence",
  },
  {
    id: "j6",
    category: "career",
    title: "Be Ready Before Opportunity Knocks",
    speech:
      "Luck is what happens when preparation meets timing. Keep your fundamentals sharp today so when the right interview call arrives next week, you are calm and ready.",
    tag: "Readiness",
  },
  {
    id: "j7",
    category: "career",
    title: "Your Background Is Not Your Ceiling",
    speech:
      "It does not matter which college you started at or who doubted your path. A laptop, steady effort, and strong code can rewrite your entire career story.",
    tag: "Ambition",
  },
  {
    id: "j8",
    category: "career",
    title: "Rejection Is Redirection",
    speech:
      "Every missed offer either teaches you a gap to close or saves you from a place that was not meant for your best work. Keep upgrading and keep applying.",
    tag: "Resilience",
  },
  {
    id: "j9",
    category: "career",
    title: "Make Your Family Proud — And Yourself Too",
    speech:
      "Picture the day you open that offer letter and share the good news at home. Keep that picture gentle and alive in your mind every time a problem feels heavy.",
    tag: "Purpose",
  },
  {
    id: "j10",
    category: "career",
    title: "Consistency Beats Talent",
    speech:
      "A brilliant student who practices once a month will fall behind a steady learner who practices every single day. Show up right here, and let compounding win the race for you.",
    tag: "Long Game",
  },

  // Comeback Stories (10)
  {
    id: "r1",
    category: "comeback",
    title: "Your Comeback Starts Today",
    speech:
      "Yesterday is already written, and you do not owe it a single extra minute of regret. Open a fresh slate right now and let your next six months surprise everyone who underestimated you.",
    tag: "Fresh Start",
  },
  {
    id: "r2",
    category: "comeback",
    title: "Silence the Noise With Results",
    speech:
      "You never have to argue with people who doubted you or laugh along when someone jokes about your goals. Work quietly, stay kind, and let your growth do the talking.",
    tag: "Quiet Strength",
  },
  {
    id: "r3",
    category: "comeback",
    title: "Restarting Is Not Failing",
    speech:
      "Taking a break or falling behind does not erase how capable you are. Real failure is only refusing to begin again. Welcome back — the comeback is always stronger than the setback.",
    tag: "Comeback",
  },
  {
    id: "r4",
    category: "comeback",
    title: "You Survived Harder Days",
    speech:
      "Think back to a problem or season you once thought would break you. You are still standing, still learning, and wiser because of it. You will clear this hurdle too.",
    tag: "Grit",
  },
  {
    id: "r5",
    category: "comeback",
    title: "Late Bloomers Still Bloom Bright",
    speech:
      "Success is not a 100-meter sprint where everyone leaves the starting line together. Run your own lane, learn at your own depth, and never panic because someone else moved first.",
    tag: "Own Pace",
  },
  {
    id: "r6",
    category: "comeback",
    title: "Turn Doubt Into Fuel",
    speech:
      "Use every awkward silence, every failed test case, and every moment of self-doubt as quiet energy to study one more concept cleanly. Prove yourself right.",
    tag: "Determination",
  },
  {
    id: "r7",
    category: "comeback",
    title: "A Rough Chapter Is Not the Whole Book",
    speech:
      "One bad semester, one tough interview, or one low streak cannot define a lifetime of potential. Turn the page calmly and write a chapter you will be proud to read.",
    tag: "Perspective",
  },
  {
    id: "r8",
    category: "comeback",
    title: "Rise Gently, Rise Surely",
    speech:
      "A comeback does not have to be loud or dramatic. Sometimes it is simply drinking a glass of water, opening your laptop, and solving the very next easy problem.",
    tag: "Steady Rise",
  },
  {
    id: "r9",
    category: "comeback",
    title: "Forgive Your Past Mistakes",
    speech:
      "Wasted weeks cannot be rewound, so stop dragging that weight into today. Take the lesson, keep the humility, and pour all that energy into right now.",
    tag: "Self-Compassion",
  },
  {
    id: "r10",
    category: "comeback",
    title: "The Best Version of You Is Ahead",
    speech:
      "You have not peaked yet. Your sharpest skills, your happiest days, and the wins you will smile about years from now are still waiting for you to walk toward them.",
    tag: "Hope",
  },

  // Happy Life & Mindset (10)
  {
    id: "h1",
    category: "happiness",
    title: "Protect Your Peace While You Chase Goals",
    speech:
      "A successful life is also a peaceful one. Work hard during your study hour, then close the laptop proudly and enjoy your meals, your friends, and good sleep.",
    tag: "Balance",
  },
  {
    id: "h2",
    category: "happiness",
    title: "Rest Is Part of the Algorithm",
    speech:
      "Even the fastest computer overheats without cooling. A calm walk, a stretch, and a proper night of rest often solve bugs faster than staring at a screen for three extra hours.",
    tag: "Wellbeing",
  },
  {
    id: "h3",
    category: "happiness",
    title: "Smile at How Far You Have Come",
    speech:
      "Pause for three seconds and remember the version of you who did not know a single line of Java. You have already climbed higher than you usually give yourself credit for.",
    tag: "Gratitude",
  },
  {
    id: "h4",
    category: "happiness",
    title: "Happiness Lives in Progress",
    speech:
      "Do not postpone joy until you get the dream job or the perfect score. Learn to enjoy the warmth of a good cup of tea, a clean solution, and the simple pride of trying.",
    tag: "Joy",
  },
  {
    id: "h5",
    category: "happiness",
    title: "Be Kind to Yourself Today",
    speech:
      "Talk to yourself the way you would encourage your closest friend. Encouragement builds courage and creativity far faster than harsh criticism ever will.",
    tag: "Kindness",
  },
  {
    id: "h6",
    category: "happiness",
    title: "Live a Life You Actually Love",
    speech:
      "Your career is a vehicle to fund a happy, healthy, generous life — not a cage. Build great skills so you gain freedom, peace of mind, and time for the people you love.",
    tag: "Life Design",
  },
  {
    id: "h7",
    category: "happiness",
    title: "Comparison Steals Calmness",
    speech:
      "You only see someone else's highlight reel, never their midnight errors or private doubts. Measure yourself against who you were last month, and celebrate every inch forward.",
    tag: "Clarity",
  },
  {
    id: "h8",
    category: "happiness",
    title: "Good Energy Attracts Good People",
    speech:
      "Stay humble, stay curious, and celebrate other learners when they win too. A warm heart paired with sharp skills opens doors no resume ever could.",
    tag: "Character",
  },
  {
    id: "h9",
    category: "happiness",
    title: "Breathe Deeply and Begin",
    speech:
      "Drop your shoulders, unclench your jaw, take one slow breath, and smile. Everything you need to solve this next problem is already inside your calm mind.",
    tag: "Calm Focus",
  },
  {
    id: "h10",
    category: "happiness",
    title: "Small Joys Keep You Going",
    speech:
      "Celebrate tiny victories — a passing sample test, a neat query, a good laugh with family. Joyful learners last longer and build better lives.",
    tag: "Positivity",
  },

  // Daily Discipline (10)
  {
    id: "d1",
    category: "discipline",
    title: "Show Up Even on Low-Energy Days",
    speech:
      "Motivation gets you started, but gentle discipline keeps your streak alive. On tired days, even twenty honest minutes beats zero and protects your rhythm.",
    tag: "Consistency",
  },
  {
    id: "d2",
    category: "discipline",
    title: "One Brick at a Time",
    speech:
      "Nobody builds a solid house in a single afternoon. Lay one clean brick of knowledge today — straight, patient, and honest — and before long you will stand inside something strong.",
    tag: "Patience",
  },
  {
    id: "d3",
    category: "discipline",
    title: "Guard Your First Hour",
    speech:
      "How you spend your focus time shapes your entire day. Give your best attention to building your future before giving it away to endless notifications.",
    tag: "Focus",
  },
  {
    id: "d4",
    category: "discipline",
    title: "Hard Choices Now, Easy Life Later",
    speech:
      "Choosing practice over distraction feels small in the moment, yet six months later it creates choices, comfort, and freedom that feel priceless.",
    tag: "Discipline",
  },
  {
    id: "d5",
    category: "discipline",
    title: "Trust the Boring Days",
    speech:
      "Breakthroughs rarely happen on exciting days. They are built quietly on ordinary afternoons when you sat down, opened Java, and kept practicing anyway.",
    tag: "Daily Habit",
  },
  {
    id: "d6",
    category: "discipline",
    title: "Done Beats Perfect",
    speech:
      "A finished solution you test and improve today beats a perfect plan living only in your head. Hit run, read the output, learn, and adjust.",
    tag: "Action",
  },
  {
    id: "d7",
    category: "discipline",
    title: "Future You Is Watching With Gratitude",
    speech:
      "A year from now, you will look back at this exact moment and thank yourself for not quitting when the road felt slow.",
    tag: "Vision",
  },
  {
    id: "d8",
    category: "discipline",
    title: "Protect the Chain",
    speech:
      "Every streak day is a promise you kept to yourself. Keeping small promises builds unshakeable self-respect that carries into every corner of your life.",
    tag: "Self-Respect",
  },
  {
    id: "d9",
    category: "discipline",
    title: "Focus Beats Hours",
    speech:
      "Forty-five minutes of deep, distraction-free coding teaches you more than four hours with your phone buzzing beside you. Be fully present here.",
    tag: "Deep Work",
  },
  {
    id: "d10",
    category: "discipline",
    title: "Finish Strong",
    speech:
      "Give this problem your cleanest effort, learn one real takeaway from it, and step away knowing you genuinely moved forward today.",
    tag: "Commitment",
  },
];
