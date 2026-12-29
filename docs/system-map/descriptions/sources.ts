import type { Descriptions } from "yagram";

export const SOURCES: Descriptions = {
  namedCalls:
    "What a function defines by a literal name, such as jobs, events or commands.",
  numberedItems:
    "The numbered items of each Markdown file, such as what a spec asks for.",
  documents: "The Markdown files of a folder.",
  codeFolders: "Things with a folder each, and which of the others each uses.",
  cargoWorkspaces:
    "The crates of a Rust project, and which others each depends on.",
  goModules: "The modules of a Go project, and whose code each imports.",
  goFolders:
    "The packages of a Go project, and which of the others each imports.",
  indexedFolders:
    "Things with a folder each in any language, and which of the others each uses, by what an indexer found.",
  npmWorkspaces: "The packages of a monorepo, and what each imports.",
};
