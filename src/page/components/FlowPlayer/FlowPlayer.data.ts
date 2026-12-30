import type { PageCase } from "#config/page-map.types.ts";
import type { Found } from "#page/model/flow-finder.ts";
import type { CitedDocument } from "./FlowPlayer.types.ts";

export function inOrder(cases: PageCase[]): PageCase[] {
  return cases.toSorted((first, second) => first.after - second.after);
}

/** Where a case leaves the usual path, in words. */
export function placeOf({ after, isAnswer }: PageCase): string {
  if (isAnswer === true) {
    return "Your question";
  }
  return after === 0 ? "From the start" : `After step ${after}`;
}

/** Where a document is. A name can be a path, and have what an address reads otherwise, such as `#`. */
export function documentAddress({
  address,
  name,
}: {
  address: string;
  name: string;
}): string {
  const path = name.split("/").map(encodeURIComponent).join("/");
  return address.replaceAll("{name}", () => path);
}

/** What a flow and its case tell of one list, by document, in the order they are written, each once. */
export function citedIn({
  shown: { flow, flowCase },
  list,
}: {
  shown: Found;
  list: string;
}): CitedDocument[] {
  const numbersByName = new Map<string, string[]>();
  const references = new Set([
    ...(flow.tells?.[list] ?? []),
    ...(flowCase?.tells?.[list] ?? []),
  ]);
  for (const reference of references) {
    const [, name = reference, number] =
      /^(.+) (\d\w*(?:[.-]\d+)*)$/.exec(reference) ?? [];
    const numbers = numbersByName.get(name) ?? [];
    numbersByName.set(
      name,
      number === undefined ? numbers : [...numbers, number]
    );
  }
  return [...numbersByName].map(([name, numbers]) => ({ name, numbers }));
}
