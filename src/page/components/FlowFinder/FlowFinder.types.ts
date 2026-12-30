import type { PageFlowGroup } from "#config/page-map.types.ts";
import type { Found } from "#page/model/flow-finder.ts";
import type { Place } from "#page/model/map-search.ts";

interface FlowSearchProps {
  groups: PageFlowGroup[];
  shown: Found;
  /** What is typed in the search. */
  query: string;
  onOpen: (found: Found) => void;
}

export interface FlowResultsProps extends FlowSearchProps {
  /** Where else on the map a search can lead. */
  places: Place[];
}

export interface PlaceLinkProps {
  place: Place;
}

export interface CodebaseResultsProps
  extends Pick<FlowResultsProps, "groups" | "places" | "query"> {}

export interface CodebaseFinderProps
  extends Pick<FlowFinderProps, "query" | "onQueryChange"> {}

export interface FlowFinderProps extends FlowSearchProps {
  /** Words to suggest. */
  hint: string | undefined;
  onQueryChange: (query: string) => void;
}
