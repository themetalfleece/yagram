import type { PageFlowGroup } from "#config/page-map.types.ts";
import type { Found } from "#page/model/flow-finder.ts";

export interface FlowResultsProps {
  groups: PageFlowGroup[];
  shown: Found;
  /** What is typed in the search. */
  query: string;
  onOpen: (found: Found) => void;
}

export interface FlowFinderProps extends FlowResultsProps {
  /** Words to suggest. */
  hint: string | undefined;
  onQueryChange: (query: string) => void;
}
