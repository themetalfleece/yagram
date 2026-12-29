import { defineMap } from "yagram";
import { COMMANDS } from "./descriptions/commands.js";
import { COMPONENTS, FOLDERS } from "./descriptions/folders.js";
import { LANGUAGES } from "./descriptions/languages.js";
import { SOURCES } from "./descriptions/sources.js";
import { ANSWER_CHECK, NOTICED, QUESTION_GATE } from "./diagrams.js";
import { KEEPING } from "./flows/keeping.js";
import { MAKING } from "./flows/making.js";
import { READING } from "./flows/reading.js";
import * as sources from "./sources.js";
import { CONNECTIONS, SYSTEM_NODES, ZONES } from "./system.js";
import { TOUR } from "./tour.js";

export default defineMap({
  title: "How yagram works",
  intro:
    "yagram draws a map of any software project, and explains what happens in it. This is its map of itself. Take the tour to see what it does and why. Then pick something that happens, and watch it step by step.",
  reviewed: "2026-12-26",
  icon: "../logo.svg",
  theme: "theme.css",

  system: {
    label:
      "Your agent writes the map's files. yagram joins them with your code, checks that the two match, and shows the page. A question on the page goes back to your agent",
    size: { width: 1330, height: 634 },
    nodes: SYSTEM_NODES,
    connections: CONNECTIONS,
    zones: ZONES,
    flows: [READING, MAKING, KEEPING],
    tour: TOUR,
    searchHint: "share, wrong, Stop…",
    sections: [
      {
        kind: "diagram",
        id: "noticed",
        title: "What notices a change",
        text: "The check asks the first question on every change, and needs no agent. The second gives a list to read, because a sentence whose code changed may still be right.",
        diagram: NOTICED,
      },
      {
        kind: "diagram",
        id: "answer-check",
        title: "How an answer is checked",
        diagram: ANSWER_CHECK,
      },
      {
        kind: "diagram",
        id: "question-gate",
        title: "Who can ask",
        text: "A question starts your agent, on your computer and your account. So the server refuses questions from other websites and other computers. Another program on your computer can still ask, so don't run it on one you share with people you don't trust.",
        diagram: QUESTION_GATE,
      },
      {
        kind: "catalog",
        id: "commands",
        noun: "command",
        title: "Commands",
        source: sources.COMMANDS,
        isTold: true,
        descriptions: COMMANDS,
        show: { as: "table", columns: ["Command", "What it does"] },
      },
      {
        kind: "facts",
        title: "Limits",
        facts: [
          {
            value: "15 minutes",
            description: "for each reply of your agent, before it is stopped",
            proof: [
              { file: "src/ask/agent.ts", from: "const TIMEOUT_MILLISECONDS" },
            ],
          },
          {
            value: "2 corrections",
            description: "by your agent, before you see the answer as it is",
            proof: [{ file: "src/ask/ask.ts", from: "const MOST_REPLIES" }],
          },
          {
            value: "40 lines",
            description: "of code shown at once",
            proof: [
              { file: "src/code/excerpts.ts", from: "export const MOST_LINES" },
            ],
          },
          {
            value: "10,000 characters",
            description: "in a question",
            proof: [{ file: "src/vite/live.ts", from: ".max(10_000," }],
          },
        ],
      },
    ],
  },

  codebase: {
    sections: [
      {
        kind: "catalog",
        id: "folders",
        noun: "folder",
        title: "Inside the source",
        source: sources.FOLDERS,
        descriptions: FOLDERS,
        show: {
          as: "links",
          first: "ask",
          hint: "Pick a folder to see what it imports and what imports it.",
          words: { uses: "Imports", usedBy: "Imported by" },
        },
      },
      {
        kind: "catalog",
        id: "components",
        noun: "component",
        title: "What the page is made of",
        source: sources.COMPONENTS,
        descriptions: COMPONENTS,
        show: {
          as: "links",
          first: "MapPage",
          hint: "Pick a component to see what it uses and what uses it. Those that a repository can replace, such as Button, don't list who uses them.",
          words: { uses: "Uses", usedBy: "Used by" },
        },
      },
      {
        kind: "catalog",
        id: "sources",
        noun: "source",
        title: "What it can find in your code",
        text: "Each of these finds one kind of thing, so the map can list it and the check can compare it. You can write one for anything else.",
        source: sources.SOURCES,
        descriptions: SOURCES,
        show: { as: "table", columns: ["Source", "What it finds"] },
      },
      {
        kind: "catalog",
        id: "languages",
        noun: "language",
        title: "The languages it reads",
        text: "In these, yagram finds the end of a function with the language's own grammar, and lists of states too, but for scripts of a shell. In any other language it goes by the text and its indentation.",
        source: sources.LANGUAGES,
        descriptions: LANGUAGES,
        show: {
          as: "table",
          columns: ["Language", "How it finds who uses whom"],
        },
      },
      {
        kind: "places",
        title: "The rest",
        places: [
          { path: "skills/yagram", description: "The skill, as installed" },
          { path: "template", description: "The map that `init` starts" },
          {
            path: "examples/shop",
            description:
              "A shop in TypeScript, with a map in a look of its own",
          },
          {
            path: "examples/python-service",
            description: "A Python service with a source of its own",
          },
          {
            path: "examples/rust-service",
            description: "A Rust service, whose crates are its workspaces",
          },
          { path: "bin", description: "What `npx yagram` runs" },
          {
            path: "scripts",
            description:
              "The checks of a real browser and of the packed package, and the steps of a release",
          },
          {
            path: ".github/workflows",
            description:
              "What runs on each pull request, what publishes a version or this map, and the reminder to read the map again",
          },
        ],
      },
    ],
  },
});
