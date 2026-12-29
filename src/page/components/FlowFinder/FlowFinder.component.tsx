import { useComponents } from "#page/components.hooks.ts";
import { FlowMenu } from "../FlowMenu/FlowMenu.component.tsx";
import { useFlowPick, useFlowSearch } from "./FlowFinder.hooks.ts";
import type { FlowFinderProps } from "./FlowFinder.types.ts";
import styles from "./FlowFinder.module.css";

/** Picks a flow from a menu of them all, by kind, or searches for one. */
export function FlowFinder({
  groups,
  hint,
  shown,
  query,
  onQueryChange,
  onOpen,
}: FlowFinderProps) {
  const { TextInput } = useComponents();
  const handleSearch = useFlowSearch(onQueryChange);
  const handleFlow = useFlowPick({
    groups,
    onQueryChange,
    onOpen,
  });

  return (
    <div className={styles.finder}>
      <FlowMenu
        groups={groups}
        value={shown.flow.id}
        onPick={handleFlow}
        className={styles.flow}
      />
      <div className={styles.search}>
        <TextInput
          id="flow-search"
          type="search"
          label="Search every flow and case"
          placeholder={hint}
          autoComplete="off"
          value={query}
          onChange={handleSearch}
        />
      </div>
    </div>
  );
}
