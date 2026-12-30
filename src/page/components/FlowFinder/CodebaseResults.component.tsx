import { MOST_FOUND, searchAll } from "#page/model/map-search.ts";
import { countOf } from "./FlowFinder.data.ts";
import type { CodebaseResultsProps } from "./FlowFinder.types.ts";
import { PlaceLink } from "./PlaceLink.component.tsx";
import styles from "./FlowFinder.module.css";

/** What the search on the view of the codebase finds in all of the map, a link each. */
export function CodebaseResults({
  groups,
  places,
  query,
}: CodebaseResultsProps) {
  const found = searchAll({ groups, places, query });

  return (
    <div className={styles.results}>
      <p className={styles.count} id="codebase-count" aria-live="polite">
        {countOf({ query, found: found.length })}
      </p>
      {found.length > 0 && (
        <div className={styles.found} id="found-in-codebase">
          {found.slice(0, MOST_FOUND).map(({ place }) => (
            <PlaceLink key={place.id} place={place} />
          ))}
        </div>
      )}
    </div>
  );
}
