import { clsx } from "clsx";
import { useComponents } from "#page/components.hooks.ts";
import { useFlowSearch } from "./FlowFinder.hooks.ts";
import type { CodebaseFinderProps } from "./FlowFinder.types.ts";
import styles from "./FlowFinder.module.css";

/** The search on the view of the codebase, which leads to all of the map too. */
export function CodebaseFinder({ query, onQueryChange }: CodebaseFinderProps) {
  const { TextInput } = useComponents();
  const handleSearch = useFlowSearch(onQueryChange);
  return (
    <div className={clsx(styles.finder, styles.alone)}>
      <div className={styles.search}>
        <TextInput
          id="codebase-search"
          type="search"
          label="Search the whole map"
          autoComplete="off"
          value={query}
          onChange={handleSearch}
        />
      </div>
    </div>
  );
}
