import type { Diagram } from "yagram";

export const ANSWER_CHECK: Diagram = {
  kind: "graph",
  label:
    "yagram compares the agent's answer with the code. It leaves out lines that aren't there, and the agent corrects what else is wrong, up to twice",
  nodes: {
    reply: { title: "Your agent answers", shape: "start" },
    readable: {
      title: "Is it complete?",
      shape: "decision",
      code: { file: "src/ask/ask.ts", from: "function readJson<Value>" },
    },
    tidy: {
      title: "Leave out what isn't there",
      summary: ["lines not in the code,", "and it says so"],
      code: {
        file: "src/code/tidy-answer.ts",
        from: "function placedCode(",
        lines: 13,
      },
    },
    true: {
      title: "Does the rest match?",
      shape: "decision",
      code: { file: "src/code/answers.ts", from: "function checkPanel" },
    },
    again: {
      title: "Agent corrects it",
      summary: ["twice at most"],
      code: { file: "src/ask/ask.ts", from: "const MOST_REPLIES" },
    },
    shown: {
      title: "You see the answer",
      summary: ["or why there is none"],
      shape: "end",
    },
  },
  arrows: [
    { from: "reply", to: "readable" },
    { from: "readable", to: "tidy", text: "yes" },
    { from: "readable", to: "again", text: "no" },
    { from: "tidy", to: "true" },
    { from: "true", to: "shown", text: "yes" },
    { from: "true", to: "again", text: "no" },
    { from: "again", to: "readable", text: "a new answer", isLater: true },
    { from: "again", to: "shown", text: "still wrong, with a note" },
  ],
};

export const QUESTION_GATE: Diagram = {
  kind: "graph",
  label:
    "Your agent starts only when the question comes from your computer, from the server's own page, and with the key that page was given",
  nodes: {
    request: { title: "A question arrives", shape: "start" },
    sender: { title: "From this computer?", shape: "decision" },
    origin: { title: "From its own page?", shape: "decision" },
    token: {
      title: "With the page's key?",
      shape: "decision",
      code: {
        file: "src/vite/live.ts",
        from: "export function newToken",
        lines: 3,
      },
    },
    refused: { title: "Refused", summary: ["no agent starts"] },
    agent: { title: "Your agent starts", shape: "end" },
  },
  arrows: [
    { from: "request", to: "sender" },
    { from: "sender", to: "origin", text: "yes" },
    { from: "sender", to: "refused", text: "no" },
    { from: "origin", to: "token", text: "yes" },
    { from: "origin", to: "refused", text: "no" },
    { from: "token", to: "agent", text: "yes" },
    { from: "token", to: "refused", text: "no" },
  ],
};

export const NOTICED: Diagram = {
  kind: "graph",
  label:
    "When the code changes, yagram first compares names, then the code behind each sentence. What is left can't have made the map wrong, as far as it can tell",
  nodes: {
    change: { title: "The code changes", shape: "start" },
    names: {
      title: "Did a name come or go?",
      summary: ["a job, a page, a state"],
      shape: "decision",
      code: {
        file: "src/code/describe-map.ts",
        from: "export function describeMap(",
      },
    },
    fails: {
      title: "The check fails",
      summary: ["and says what to change"],
      code: {
        file: "src/cli/cli.ts",
        from: "The map and the code differ. See",
        lines: 3,
      },
    },
    behind: {
      title: "Did a sentence's code change?",
      summary: ["the function it is tied to"],
      shape: "decision",
      code: {
        file: "src/changes/claims-to-reread.ts",
        from: "export function claimsToReread(",
        lines: 20,
      },
    },
    named: {
      title: "The sentence is named",
      summary: ["read it again"],
    },
    quiet: { title: "The map stays as it is", shape: "end" },
  },
  arrows: [
    { from: "change", to: "names" },
    { from: "names", to: "fails", text: "yes" },
    { from: "names", to: "behind", text: "no" },
    { from: "behind", to: "named", text: "yes" },
    { from: "behind", to: "quiet", text: "no" },
  ],
};
