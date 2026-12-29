import type { Descriptions } from "yagram";

export const FOLDERS: Descriptions = {
  cli: "The commands, and what puts the skill and a first map in a repository.",
  vite: "Serves and builds the page, and takes its questions.",
  ask: "Runs the reader's agent, and has it correct what differs from the code.",
  changes:
    "Compares the map and its code with an earlier commit: where a branch started, or the last review.",
  code: "Reads the repository and joins it with the config: names, links, excerpts, places.",
  check:
    "What is wrong with a drawing or a flow, whatever the code says of it. Also tells when the map is to be read again.",
  config: "The types of a config and of what the page draws, and the loader.",
  sources: "What finds the things of one kind in a repository.",
  page: "The React page. It takes the map as data and knows nothing of files.",
};

export const COMPONENTS: Descriptions = {
  AnswerView:
    "An answer to a question: a note beside a drawing, or a page of its own.",
};
