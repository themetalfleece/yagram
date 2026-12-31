import type { Connection, SystemNode, Zone } from "yagram";

export const SYSTEM_NODES: Record<string, SystemNode> = {
  agent: {
    title: "Your agent",
    kind: "app",
    summary: ["writes the map,", "answers questions"],
    details: [
      "Claude Code, Codex or another coding agent that you already use. It writes the map, brings it up to date when you ask, about once a month, and answers what you ask on the page.",
      "It runs on your computer, under your own account. As always when you use it, the company behind it may receive the code it reads. yagram itself sends nothing anywhere.",
    ],
    technical: [
      "yagram starts `claude` or `codex` with the limits each has for only reading. An MCP server you gave `codex` isn't held by them. `--agent` names another command.",
      "`/yagram`, or `$yagram` in Codex, runs in the agent you have open, with the tools you gave it.",
    ],
    box: { x: 30, y: 254, width: 190, height: 96 },
    proof: [
      { file: "src/ask/agent.ts", from: "const KNOWN_AGENTS" },
      { file: "src/ask/agent.ts", from: "export function findAgent(" },
    ],
  },
  skill: {
    title: "The skill",
    kind: "files",
    summary: ["instructions", "for your agent"],
    details: [
      "One file that teaches an agent how to make a map: what to draw, how to look for what can happen, and how to explain it clearly.",
      "It lives in your repository, where agents look for such files. The check tells you when it is older than your yagram.",
    ],
    technical: [
      "`SKILL.md`, a Markdown file, in each folder that the config's `skills` names, such as `.agents/skills`.",
      "The check compares it with the one in the installed package.",
    ],
    box: { x: 280, y: 84, width: 190, height: 96 },
    code: { file: "skills/yagram/SKILL.md", from: "# The system map" },
    proof: [{ file: "src/cli/skill.ts", from: "export function checkSkill(" }],
  },
  files: {
    title: "The map's files",
    kind: "files",
    summary: ["what each part is for,", "and what happens"],
    details: [
      "What your agent writes: the drawing, the flows, the tour and a sentence on each part. This is what the code can't say by itself.",
      "They are plain text files in your repository, so you review them like any other change.",
    ],
    technical: [
      "TypeScript modules in `docs/system-map`, with `map.config.ts` first. Zod checks their shape.",
      "The types and what each field does are in `src/config/map.types.ts`.",
    ],
    box: { x: 280, y: 254, width: 190, height: 96 },
    proof: [
      {
        file: "src/config/load-map.ts",
        from: "export async function loadConfig(",
      },
      { file: "src/config/load-map.ts", from: "export const DEFAULT_FOLDER" },
    ],
  },
  code: {
    title: "Your code",
    kind: "files",
    summary: ["any language,", "never changed"],
    details: [
      "yagram only reads it. You add no comments or markers for the map.",
      "It asks git which files there are, so a file that git ignores is not on the map.",
    ],
    technical: [
      "Listed with `git ls-files`, then read as text. Only the config is run, with what it imports, such as your descriptions. Your own buttons run in the page.",
    ],
    box: { x: 280, y: 434, width: 190, height: 96 },
    proof: [
      {
        file: "src/code/repository.ts",
        from: "export function openRepository(",
      },
      {
        file: "src/config/load-map.ts",
        from: "export async function loadConfig(",
      },
    ],
  },
  comparison: {
    title: "Compare",
    kind: "app",
    summary: ["your branch", "with main"],
    details: [
      "Finds out what a branch changes in the map. It reads the map as it was where the branch started, and compares it with the one on the branch now.",
      "It draws the files that are new, moved or gone, and compares the workflows your agent tells of with the code of both versions.",
      "It also names each sentence of the map whose code changed while its words stayed. `yagram due` asks it for those since the map was last read.",
      "It works on a temporary copy, so the files you are working on stay as they are.",
    ],
    technical: [
      "`git merge-base` finds the commit, and `git checkout-index` writes its files to a temporary folder, with an index of its own.",
      "Code: `src/changes`.",
    ],
    box: { x: 570, y: 84, width: 190, height: 96 },
    code: {
      file: "src/changes/snapshot.ts",
      from: "export async function withSnapshot",
    },
    proof: [
      {
        file: "src/changes/compare-maps.ts",
        from: "export function compareMaps(",
      },
      {
        file: "src/changes/claims-to-reread.ts",
        from: "export function claimsToReread(",
      },
    ],
  },
  reader: {
    title: "Map builder",
    kind: "app",
    summary: ["joins the map's files", "with your code"],
    details: [
      "Puts the map together. The explanations come from the map's files. The names, links and lines of code come from your code.",
      "It knows {count:sources} general ways to find things, such as taking each folder as one thing. For your framework or library, your agent writes one in the map.",
      "It reads everything again each time, so it never shows an old copy.",
    ],
    technical: [
      "Runs in Node, without a database or a cache. What it makes is one JSON value, `PageMap`.",
      "Dagre arranges the drawings that have no places.",
      "Tree-sitter parses the files whose lists the diagrams must match, and finds where the code behind a sentence ends.",
      "Code: `src/config`, `src/code` and `src/sources`.",
    ],
    box: { x: 570, y: 254, width: 190, height: 96 },
    code: {
      file: "src/config/load-map.ts",
      from: "export async function loadMap",
    },
  },
  check: {
    title: "The check",
    kind: "app",
    summary: ["does the map still", "match the code?"],
    details: [
      "Looks for everything on the map that the code doesn't have, and for what the code has and the map lacks.",
      "For each difference it writes a sentence that says what to change.",
    ],
    technical: [
      "Plain functions that return sentences. `yagram check` exits with 1 when there is one.",
      "Code: `src/check`, and `src/code` for what it compares with your code.",
    ],
    box: { x: 570, y: 434, width: 190, height: 96 },
    proof: [
      {
        file: "src/code/describe-map.ts",
        from: "export function describeMap(",
      },
      { file: "src/cli/cli.ts", from: "async function check(" },
    ],
  },
  command: {
    title: "yagram command",
    kind: "app",
    summary: ["what you type:", "{count:commands} commands"],
    details: ["What you type in a terminal, and what your CI runs."],
    technical: [
      "A Node program: `bin/yagram.js` starts what is compiled from `src/cli`.",
    ],
    box: { x: 840, y: 84, width: 190, height: 96 },
    code: { file: "src/cli/cli.ts", from: "const HELP", lines: 14 },
    proof: [{ file: "bin/yagram.js" }],
  },
  server: {
    title: "The server",
    kind: "app",
    summary: ["shows the page", "on your computer"],
    details: [
      "Runs while you read the map, and updates the page when a file changes. It can also write the page to a folder, to publish it.",
      "It refuses questions from other websites and other computers.",
    ],
    technical: [
      "Vite, with a plugin that gives the page the map as the module `virtual:yagram`.",
      "A question must come from the page's own origin.",
      "Code: `src/vite`.",
    ],
    box: { x: 840, y: 254, width: 190, height: 96 },
    code: {
      file: "src/vite/live.ts",
      from: "export function isFromPage",
      lines: 20,
    },
    proof: [
      {
        file: "src/vite/page-server.ts",
        from: "export async function servePage(",
      },
    ],
  },
  desk: {
    title: "Questions",
    kind: "app",
    summary: ["asks your agent,", "checks its answer"],
    details: [
      "Gives your agent the question, the map and what you are looking at.",
      "Before you see the answer, it checks every part and line of code in it. Your agent corrects wrong parts, and lines that aren't there are left out.",
    ],
    technical: [
      "Keeps nothing on disk: an answer lives in the browser's tab.",
      "The agent answers in JSON, checked with Zod and then against the code.",
      "Code: `src/ask`.",
    ],
    box: { x: 840, y: 434, width: 190, height: 96 },
    code: { file: "src/ask/ask.ts", from: "export async function ask" },
    proof: [
      {
        file: "src/page/answers.hooks.ts",
        from: "export function useAnswersState(",
      },
    ],
  },
  you: {
    title: "You",
    kind: "person",
    summary: ["a developer,", "or a founder"],
    details: [
      "Whoever wants to understand the system. You don't need to read code to follow the map.",
      "Your CI, the service that tests every change, can run the same commands as you.",
    ],
    box: { x: 1110, y: 84, width: 190, height: 96 },
  },
  page: {
    title: "The page",
    kind: "browser",
    summary: ["the tour, the flows", "and the answers"],
    details: [
      "What you are looking at now. It draws the system, and plays what happens in it one step at a time.",
      "It takes the colours and fonts of your own app. Once it is built, any web host can show it.",
    ],
    technical: [
      "React and SVG, styled with CSS modules and `--map-` properties.",
      "A build is static files, or one HTML file with `--single-file`.",
      "Code: `src/page`.",
    ],
    box: { x: 1110, y: 254, width: 190, height: 96 },
    proof: [
      {
        file: "src/page/components/MapPage/SystemView.component.tsx",
        from: "export function SystemView(",
      },
      { file: "src/vite/plugin.ts", from: "function lookModule(" },
    ],
  },
};

export const CONNECTIONS: Connection[] = [
  {
    signal: "command",
    from: "you",
    to: "command",
    path: "M1110 116 H1034",
    label: { text: "runs", x: 1072, y: 106 },
  },
  {
    signal: "result",
    from: "command",
    to: "you",
    path: "M1030 150 H1106",
    label: { text: "tells", x: 1068, y: 170 },
  },
  {
    signal: "look",
    from: "you",
    to: "page",
    path: "M1205 180 V250",
    label: { text: "reads, asks", x: 1217, y: 220, align: "start" },
  },
  {
    signal: "install",
    from: "command",
    to: "skill",
    path: "M935 84 V20 H375 V80",
    label: { text: "installs", x: 520, y: 12 },
  },
  {
    signal: "instructions",
    from: "skill",
    to: "agent",
    path: "M280 132 H125 V250",
    label: { text: "teaches", x: 190, y: 122 },
  },
  {
    signal: "study",
    from: "code",
    to: "agent",
    path: "M280 464 H165 V354",
    label: { text: "reads", x: 214, y: 454 },
  },
  {
    signal: "write",
    from: "agent",
    to: "files",
    path: "M220 302 H276",
    label: { text: "writes", x: 246, y: 292 },
  },
  {
    signal: "words",
    from: "files",
    to: "reader",
    path: "M470 284 H566",
    label: { text: "text", x: 535, y: 274 },
  },
  {
    signal: "facts",
    from: "code",
    to: "reader",
    path: "M470 502 H535 V324 H566",
    label: { text: "names", x: 543, y: 396, align: "start" },
  },
  {
    signal: "history",
    from: "code",
    to: "comparison",
    path: "M470 464 H510 V132 H566",
    label: { text: "history", x: 502, y: 416 },
  },
  {
    signal: "earlier",
    from: "comparison",
    to: "reader",
    path: "M610 180 V250",
    label: {
      text: "earlier map",
      x: 622,
      y: 206,
      align: "start",
      isOnTint: true,
    },
  },
  {
    signal: "compare",
    from: "command",
    to: "comparison",
    path: "M840 116 H764",
    label: { text: "asks", x: 802, y: 106, isOnTint: true },
  },
  {
    signal: "changes",
    from: "comparison",
    to: "command",
    path: "M760 150 H836",
    label: { text: "changes", x: 800, y: 170, isOnTint: true },
  },
  {
    signal: "load",
    from: "command",
    to: "reader",
    path: "M866 180 V210 H716 V250",
    label: { text: "asks", x: 800, y: 202, isOnTint: true },
  },
  {
    signal: "problems",
    from: "reader",
    to: "command",
    path: "M744 254 V232 H896 V184",
    label: { text: "result", x: 804, y: 248, isOnTint: true },
  },
  {
    signal: "serve",
    from: "command",
    to: "server",
    path: "M960 180 V250",
    label: {
      text: "starts",
      x: 972,
      y: 220,
      align: "start",
      isOnTint: true,
    },
  },
  {
    signal: "map",
    from: "reader",
    to: "server",
    path: "M760 302 H836",
    label: { text: "the map", x: 799, y: 292, isOnTint: true },
  },
  {
    signal: "claims",
    from: "reader",
    to: "check",
    path: "M630 350 V430",
    label: { text: "to check", x: 618, y: 406, isOnTint: true },
  },
  {
    signal: "verdict",
    from: "check",
    to: "reader",
    path: "M700 434 V354",
    label: { text: "result", x: 712, y: 396, align: "start", isOnTint: true },
  },
  {
    signal: "page",
    from: "server",
    to: "page",
    path: "M1030 278 H1106",
    label: { text: "page", x: 1066, y: 270 },
  },
  {
    signal: "question",
    from: "page",
    to: "server",
    path: "M1110 306 H1034",
    label: { text: "question", x: 1074, y: 298 },
  },
  {
    signal: "answer",
    from: "server",
    to: "page",
    path: "M1030 334 H1106",
    label: { text: "answer", x: 1068, y: 326 },
  },
  {
    signal: "ask-desk",
    from: "server",
    to: "desk",
    path: "M900 350 V430",
    label: { text: "question", x: 888, y: 396, isOnTint: true },
  },
  {
    signal: "checked",
    from: "desk",
    to: "server",
    path: "M970 434 V354",
    label: { text: "answer", x: 982, y: 396, align: "start", isOnTint: true },
  },
  {
    signal: "draft",
    from: "desk",
    to: "check",
    path: "M840 466 H764",
    label: { text: "to check", x: 802, y: 456, isOnTint: true },
  },
  {
    signal: "slips",
    from: "check",
    to: "desk",
    path: "M760 500 H836",
    label: { text: "mistakes", x: 798, y: 520, isOnTint: true },
  },
  {
    signal: "prompt",
    from: "desk",
    to: "agent",
    path: "M960 530 V610 H70 V354",
    label: { text: "your question", x: 660, y: 600 },
  },
  {
    signal: "reply",
    from: "agent",
    to: "desk",
    path: "M115 350 V576 H910 V534",
    label: { text: "its answer", x: 660, y: 566 },
  },
];

export const ZONES: Zone[] = [
  {
    title: "Your repository",
    box: { x: 256, y: 34, width: 238, height: 514 },
  },
  { title: "yagram", box: { x: 548, y: 34, width: 506, height: 514 } },
];
