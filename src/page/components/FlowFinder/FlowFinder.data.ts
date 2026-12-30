import type { Found } from "#page/model/flow-finder.ts";
import { MOST_FOUND } from "#page/model/map-search.ts";

export function labelOf({ flow, flowCase }: Found): string {
  return flowCase === undefined
    ? flow.title
    : `${flow.title}: ${flowCase.when}`;
}

/** How much a search found, and whether all of it shows. */
export function countOf({
  query,
  found,
}: {
  query: string;
  found: number;
}): string {
  if (query.trim() === "") {
    return "";
  }
  return found > MOST_FOUND
    ? `${found} found. These are the first ${MOST_FOUND}.`
    : `${found} found`;
}
