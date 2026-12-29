import type {
  ChangedSection,
  PageFlow,
  PageFlowGroup,
} from "../config/page-map.types.ts";
import { type Compared, listChanges } from "./list-changes.ts";

function tellsOf({
  tells = {},
}: Pick<PageFlow, "tells">): [string, string[]][] {
  return Object.entries(tells).map(([list, names]) => [`Tells ${list}`, names]);
}

/** Every flow, and every case as a thing of its own. */
function compared(groups: PageFlowGroup[]): Compared[] {
  return groups.flatMap(({ title: group, flows }) =>
    flows.flatMap((flow) => [
      {
        id: flow.id,
        title: flow.title,
        facts: new Map<string, string | string[]>([
          ["Title", flow.title],
          ["Group", group],
          ["Started by", flow.startedBy],
          ...tellsOf(flow),
        ]),
        path: { steps: flow.steps },
        address: `#flow/${flow.id}`,
      },
      ...flow.cases.map((flowCase) => ({
        id: `${flow.id}/${flowCase.id}`,
        title: `${flow.title}: ${flowCase.when}`,
        facts: new Map<string, string | string[]>([
          ["When", flowCase.when],
          ["Leaves after step", String(flowCase.after)],
          ...tellsOf(flowCase),
        ]),
        path: { steps: flowCase.steps, numbersFrom: flowCase.after + 1 },
        address: `#flow/${flow.id}/${flowCase.id}`,
      })),
    ])
  );
}

/** What changed in the flows and their cases. */
export function flowChanges({
  before,
  after,
}: {
  before: PageFlowGroup[];
  after: PageFlowGroup[];
}): ChangedSection {
  return listChanges({
    title: "Flows and cases",
    before: compared(before),
    after: compared(after),
  });
}
