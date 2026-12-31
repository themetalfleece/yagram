/** The addresses of what a map shows, for the page's links and for where an answer goes. */
import type { PageMap, PagePart } from "./page-map.types.ts";

/** The page of an answer that is added to no other. */
export function answerAddress(id: string): string {
  return `#answer/${id}`;
}

function diagramAddress(id: string): string {
  return `#diagram/${id}`;
}

/** The address of a part of a view: a diagram's own, or one made from the title. */
export function partAddress(part: PagePart): string {
  if (part.kind === "diagram") {
    return diagramAddress(part.id);
  }
  const words = part.title.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return `#part/${words.join("-")}`;
}

/** The address of one thing in a part, such as a row of its table. The part opens at it. */
export function itemAddress({
  part,
  name,
}: {
  part: PagePart;
  name: string;
}): string {
  return `${partAddress(part)}:${encodeURIComponent(name)}`;
}

export function flowAddress(id: string): string {
  return `#flow/${id}`;
}

/** Whether an address is a flow's, or a case's. */
export function isFlowAddress(address: string): boolean {
  return address.startsWith(flowAddress(""));
}

/** What a branch changes, on a page that compares. */
export const CHANGES_ADDRESS = "#changes";

/** A workflow that an agent tells of a branch. */
export function workflowAddress(id: string): string {
  return `${CHANGES_ADDRESS}/${id}`;
}

/** The tour that builds the system up. A step of it follows after a colon, by its number. */
export const TOUR_ADDRESS = "#tour";

/** Every page an answer can be added to, by its address, with its title. */
export function placesOf({
  system,
  codebase,
}: Pick<PageMap, "system" | "codebase">): Map<string, string> {
  const flows = (system?.flows ?? []).flatMap((group) => group.flows);
  const parts: PagePart[] = [...(system?.parts ?? []), ...codebase];
  return new Map([
    ...(system === undefined
      ? []
      : [[TOUR_ADDRESS, "The guided tour"] satisfies [string, string]]),
    ...flows.flatMap(({ id, title, cases }): [string, string][] => [
      [flowAddress(id), title],
      ...cases.map((flowCase): [string, string] => [
        flowAddress(`${id}/${flowCase.id}`),
        `${title}: ${flowCase.when}`,
      ]),
    ]),
    ...parts.map((part): [string, string] => [partAddress(part), part.title]),
  ]);
}
