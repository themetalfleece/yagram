import { useComponents } from "#page/components.hooks.ts";
import { idOf, searchFlows } from "#page/model/flow-finder.ts";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import { labelOf } from "./FlowFinder.data.ts";
import { useFoundFlow } from "./FlowFinder.hooks.ts";
import type { FlowResultsProps } from "./FlowFinder.types.ts";
import styles from "./FlowFinder.module.css";

/** What the search finds, in every kind of flow. */
export function FlowResults({
  groups,
  shown,
  query,
  onOpen,
}: FlowResultsProps) {
  const { Button } = useComponents();
  const handleFound = useFoundFlow({ groups, onOpen });
  const isSearching = query.trim() !== "";
  const found = isSearching ? searchFlows({ groups, query }) : [];

  return (
    <div className={styles.results}>
      <p className={styles.count} id="flow-count" aria-live="polite">
        {isSearching ? `${found.length} found` : ""}
      </p>
      {found.length > 0 && (
        <div className={styles.found} id="found-flows">
          {found.map((item) => (
            <Button
              key={idOf(item)}
              appearance="secondary"
              size="sm"
              value={idOf(item)}
              aria-pressed={idOf(item) === idOf(shown)}
              onClick={handleFound}
              className={styles.result}
            >
              <span>
                <FormattedText>{labelOf(item)}</FormattedText>
              </span>
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
