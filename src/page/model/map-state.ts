import {
  answerAddress,
  CHANGES_ADDRESS,
  partAddress,
  TOUR_ADDRESS,
  workflowAddress,
} from "#config/addresses.ts";
import type { PageMap } from "#config/page-map.types.ts";
import type { AskedMap } from "./asked-map.ts";
import { type Found, findByHash, hashOf } from "./flow-finder.ts";
import { itemsOf } from "./part-items.ts";
import { pathOf } from "./relations.ts";

/** The addresses of the views but the running system's, which any other address shows. */
export const CODEBASE_HASH = "#codebase";
export const CHANGES_HASH = CHANGES_ADDRESS;

export type View = "system" | "codebase" | "changes";

export const VIEW_NAMES: Record<View, string> = {
  system: "Running system",
  codebase: "Codebase",
  changes: "Changes",
};

/** A thing in a part, by its name there. */
export type Item = { name: string };

/** What the page shows. */
export type MapState = {
  view: View;
  /** None on a map without a running system. */
  shown: Found | undefined;
  stepIndex: number;
  /** The step of the tour it is on, by its index. The one after the last has the whole system. */
  tourIndex: number;
  /** What is typed in the search. */
  query: string;
  /**
   * The thing that the address names in the part that shows. Each address makes one anew, so that a
   * link leads to it also when the reader has picked another meanwhile.
   */
  item: Item | undefined;
  /**
   * The address of the part each view is on: none for the flows, or the codebase's first. The
   * tour's has no step. An answer's own page is a part of the first view.
   */
  parts: { system: string | undefined; codebase: string | undefined };
};

/** The views a map has something for, in the order of their buttons. */
export function viewsOf({ system, codebase, changes }: PageMap): View[] {
  return [
    ...(system === undefined ? [] : (["system"] as const)),
    ...(codebase.length === 0 ? [] : (["codebase"] as const)),
    ...(changes === undefined ? [] : (["changes"] as const)),
  ];
}

export function tourStepAddress(tourIndex: number): string {
  return tourIndex === 0 ? TOUR_ADDRESS : `${TOUR_ADDRESS}:${tourIndex + 1}`;
}

/** The step of the tour an address names, by its index: the first one unless it names another. */
function tourIndexOf({
  map,
  hash,
}: {
  map: PageMap;
  hash: string;
}): number | undefined {
  const [address, step = "1"] = hash.split(":");
  const steps = map.system?.tour.length ?? 0;
  if (address !== TOUR_ADDRESS || steps === 0) {
    return undefined;
  }
  const index = Number(step) - 1;
  return Number.isInteger(index) && index >= 0 && index <= steps ? index : 0;
}

function readable(hash: string): string {
  try {
    return decodeURIComponent(hash);
  } catch {
    return hash;
  }
}

/** Shows a flow from its first step, or a case from where it leaves the usual path. */
export function openFlow({
  state,
  found,
}: {
  state: MapState;
  found: Found;
}): MapState {
  return { ...state, shown: found, stepIndex: found.flowCase?.after ?? 0 };
}

/**
 * Shows what an address names. One that names no flow leaves the flow and its step as they are, and
 * one of the flow already shown, as the way back from the codebase, leaves the search.
 */
export function openAddress({
  map,
  state: last,
  hash: given,
}: {
  map: AskedMap;
  state: MapState;
  hash: string;
}): MapState {
  // Without one, the page shows what it was made to open on, also after the way back to it.
  const hash = given.length > 1 ? given : (map.opensOn ?? given);
  const state = { ...last, item: undefined };
  const views = viewsOf(map);
  if (hash === CODEBASE_HASH && views.includes("codebase")) {
    return {
      ...state,
      view: "codebase",
      parts: { ...state.parts, codebase: undefined },
    };
  }
  if (
    (hash === CHANGES_HASH || hash.startsWith(workflowAddress(""))) &&
    views.includes("changes")
  ) {
    const name = hash.slice(workflowAddress("").length);
    const isThere = map.changes?.story?.flows.some(({ id }) => id === name);
    return {
      ...state,
      view: "changes",
      item: isThere === true ? { name } : undefined,
    };
  }
  const tourIndex = tourIndexOf({ map, hash });
  if (tourIndex !== undefined) {
    return {
      ...state,
      view: "system",
      parts: { ...state.parts, system: TOUR_ADDRESS },
      tourIndex,
    };
  }
  if (
    map.answers.some(
      ({ id, address }) => hash === address && hash === answerAddress(id)
    )
  ) {
    const view = map.system === undefined ? "codebase" : "system";
    return { ...state, view, parts: { ...state.parts, [view]: hash } };
  }

  for (const view of ["system", "codebase"] as const) {
    const parts = view === "system" ? map.system?.parts : map.codebase;
    // An address the visitor pasted may have its letters escaped.
    const address = readable(hash);
    for (const part of parts ?? []) {
      const own = partAddress(part);
      if (address === own || address.startsWith(`${own}:`)) {
        const name = address.slice(own.length + 1);
        const isThere = itemsOf(part).some((item) => item.name === name);
        return {
          ...state,
          view,
          parts: { ...state.parts, [view]: own },
          item: isThere ? { name } : undefined,
        };
      }
    }
  }

  const [firstView = "system"] = views;
  const systemState = {
    ...state,
    view: firstView,
    // Its first part, on the view that such an address shows.
    parts: { ...state.parts, [firstView]: undefined },
  };
  const flows = (map.system?.flows ?? []).flatMap((group) => group.flows);
  const named = findByHash({ flows, hash });
  if (named === undefined) {
    return systemState;
  }
  const { found, step } = named;
  const isShown =
    state.shown !== undefined && hashOf(found) === hashOf(state.shown);
  const opened = openFlow({
    state: isShown ? systemState : { ...systemState, query: "" },
    found,
  });
  return step === undefined || step < 1 || step > pathOf(found).length
    ? opened
    : { ...opened, stepIndex: step - 1 };
}

/** What the page shows when it opens at `hash`: the first flow, unless the address names one. */
export function firstState({
  map,
  hash,
}: {
  map: AskedMap;
  hash: string;
}): MapState {
  const flow = map.system?.flows[0]?.flows[0];
  return openAddress({
    map,
    state: {
      view: "system",
      shown: flow === undefined ? undefined : { flow, flowCase: undefined },
      stepIndex: 0,
      tourIndex: 0,
      query: "",
      item: undefined,
      parts: { system: undefined, codebase: undefined },
    },
    hash,
  });
}
