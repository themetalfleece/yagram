import type { TourStep } from "yagram";

/** Follows a developer who has to understand a shop that somebody else built. */
export const TOUR: TourStep[] = [
  {
    title: "You take over a shop's code",
    text: "Say you didn't write it. A coding agent did most of it, and the person who asked for it has left. You can read what each file does, but not why it is there, or what happens to an order when a payment fails.",
    adds: ["code"],
  },
  {
    title: "You ask your own agent for a map",
    text: "You type `/yagram` in Claude Code, or `$yagram` in Codex. Your agent reads the code and the documents, and asks you about what they don't say. Then it writes a map of the shop: its parts, what they are for, and what happens in it.",
    adds: ["agent", "files"],
    flow: "first-map",
  },
  {
    title: "A skill tells the agent how",
    text: "On its own, an agent would write a long document. yagram comes with a skill, which is a file of instructions for agents. It says which parts to draw, how to find what can go wrong, and how to put it in words you can follow.",
    adds: ["skill"],
    flow: "install",
  },
  {
    title: "yagram adds the names from the code",
    text: "The map's files say what a background job is for. The job's name, and the lines of code that the map shows, come from the code itself. yagram's map builder reads them again each time, so they are never an old copy.",
    adds: ["reader"],
  },
  {
    title: "You open the map in your browser",
    text: "A small server on your computer gives you a page like this one. You pick “A buyer orders”, and the drawing lights up step by step to show where the order goes.",
    adds: ["server", "page", "you"],
    flow: "serve",
  },
  {
    title: "You ask what the map doesn't say",
    text: "You type “Do we lose the sale when a payment fails?”. Your agent looks it up in the code, and the answer plays on the same drawing.",
    adds: ["desk"],
    flow: "question",
  },
  {
    title: "The check finds what is out of date",
    text: "Later, somebody deletes a background job, but the sentence your agent wrote about it is still in the map's files. The check compares the map with the code, finds that the job is gone, and says what to change.",
    adds: ["check"],
    flow: "check/differs",
  },
  {
    title: "The check runs on every change",
    text: "When it sets the map up, your agent also adds `yagram check` to your CI, if you have one: the service that tests every change. It takes seconds and needs no agent. About once a month, you ask your agent to read what changed and correct the map.",
    adds: ["command"],
    flow: "check",
  },
  {
    title: "It knows which sentence to doubt",
    text: "The map also says that orders expire after a week. Now somebody makes it a day. No name changed, so the check passes. But each sentence is tied to the code that decides it. yagram compares that code before and after, and points at this one: read it again.",
    adds: ["comparison"],
    flow: "sentence",
  },
  {
    title: "You see what a change does before you accept it",
    text: "Your agent now builds a feature. yagram compares the map from before that work with the map after it, and marks the parts that are new or work differently.",
    signals: ["changes"],
    flow: "pull-request/drawn",
  },
];
