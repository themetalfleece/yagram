import type { Connection, SystemNode } from "yagram";

/** The parts of the running system. The package finds their places. */
export const SYSTEM_NODES: Record<string, SystemNode> = {
  browser: {
    title: "Browser",
    summary: ["what a user sees"],
    kind: "browser",
    details: ["Shows the pages, and asks the app for more."],
  },
  app: {
    title: "App",
    summary: ["answers every request"],
    kind: "app",
    details: ["Replace this box with the parts of your own system."],
  },
};

/** What moves between them. A flow's step lights up the arrows whose `signal` it names. */
export const CONNECTIONS: Connection[] = [
  {
    signal: "request",
    from: "browser",
    to: "app",
    label: "requests",
  },
  {
    signal: "answer",
    from: "app",
    to: "browser",
    label: "answers",
  },
];
