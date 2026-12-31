import type { Descriptions } from "yagram";

export const COMMANDS: Descriptions = {
  init: "Writes a small working map to edit by hand, and installs the skill. It overwrites no map.",
  check:
    "Fails when the map and the code differ, with a sentence for each thing to put right.",
  due: "Lists what changed since the map was last read, with the sentences whose code that was, and fails when that is over a month ago.",
  dev: "Serves the page on this computer, following every edit, with the bar for questions.",
  build:
    "Writes the page as files to publish, or as a single one that opens without a server.",
  diff: "Prints what a branch changed in the map and in the structure of the code, and which sentences to read again, as Markdown for a pull request.",
  story:
    "Compares what your agent tells of a branch with the code before and after it, and prints it as a hidden comment for the pull request's description.",
  index:
    "Writes which file uses which, in any language, from what the language's own indexer found.",
  skill:
    "Copies the skill of this version into the repository, over an earlier one.",
};
