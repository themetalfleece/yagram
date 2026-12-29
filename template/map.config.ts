/** The system map. The `yagram` skill says how to write it, and how to keep it true. */
import { defineMap } from "yagram";
import { FLOW_GROUPS } from "./flows.js";
import { CONNECTIONS, SYSTEM_NODES } from "./system.js";

export default defineMap({
  title: "How it fits together",
  intro:
    "Click any box to see what it does. Pick what happens, step through it to watch the data move, then see what can go differently.",
  skills: ["SKILLS_FOLDERS"],
  // The day the map was last read against the code. `yagram due` lists what changed since.
  reviewed: "REVIEWED",

  system: {
    label: "A user's browser asks the app, which answers",
    nodes: SYSTEM_NODES,
    connections: CONNECTIONS,
    flows: FLOW_GROUPS,
  },
});
