import { useComponents } from "#page/components.hooks.ts";
import { idOf } from "#page/model/flow-finder.ts";
import { MOST_FOUND, searchAll } from "#page/model/map-search.ts";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import { countOf, labelOf } from "./FlowFinder.data.ts";
import { useFoundFlow } from "./FlowFinder.hooks.ts";
import type { FlowResultsProps } from "./FlowFinder.types.ts";
import { PlaceLink } from "./PlaceLink.component.tsx";
import styles from "./FlowFinder.module.css";

/** What the search finds: flows of every kind, which open in place, and links to all the rest. */
export function FlowResults({
  groups,
  places,
  shown,
  query,
  onOpen,
}: FlowResultsProps) {
  const { Button } = useComponents();
  const handleFound = useFoundFlow({ groups, onOpen });
  const found = searchAll({ groups, places, query });

  return (
    <div className={styles.results}>
      <p className={styles.count} id="flow-count" aria-live="polite">
        {countOf({ query, found: found.length })}
      </p>
      {found.length > 0 && (
        <div className={styles.found} id="found-flows">
          {found.slice(0, MOST_FOUND).map(({ flow, place }) =>
            flow === undefined ? (
              <PlaceLink key={place.id} place={place} />
            ) : (
              <Button
                key={place.id}
                appearance="secondary"
                size="sm"
                value={idOf(flow)}
                aria-pressed={idOf(flow) === idOf(shown)}
                onClick={handleFound}
                className={styles.result}
              >
                <span>
                  <FormattedText>{labelOf(flow)}</FormattedText>
                </span>
              </Button>
            )
          )}
        </div>
      )}
    </div>
  );
}
