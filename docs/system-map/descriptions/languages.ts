import type { Descriptions } from "yagram";

const BY_ITSELF =
  "yagram reads the imports itself. There is nothing to install.";
const BY_INDEX =
  "The language's own SCIP indexer finds it, and `yagram index` takes it into the map.";

export const LANGUAGES: Descriptions = {
  typescript: BY_ITSELF,
  tsx: BY_ITSELF,
  javascript: BY_ITSELF,
  python: "`scip-python` finds it, and `yagram index` takes it into the map.",
  go: BY_ITSELF,
  rust: "yagram reads the crates itself. Inside a crate, `rust-analyzer` finds it, and `yagram index` takes it into the map.",
  java: BY_INDEX,
  "c-sharp": BY_INDEX,
  cpp: BY_INDEX,
  php: BY_INDEX,
  ruby: BY_INDEX,
  bash: "It does not. The grammar only tells where a part of a script ends.",
};
