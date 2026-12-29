import type { Found } from "#page/model/flow-finder.ts";

export function labelOf({ flow, flowCase }: Found): string {
  return flowCase === undefined
    ? flow.title
    : `${flow.title}: ${flowCase.when}`;
}
