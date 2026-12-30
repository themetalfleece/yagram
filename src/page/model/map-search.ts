import { itemAddress, partAddress } from "#config/addresses.ts";
import type {
  PageDiagram,
  PageFlowGroup,
  PageMap,
  PageNode,
  PagePart,
} from "#config/page-map.types.ts";
import { KIND_WORDS } from "#page/components/Drawing/Drawing.constants.ts";
import {
  type Found,
  hashOf,
  rankOf,
  searchFlows,
  wordsOf,
} from "./flow-finder.ts";
import { tourStepAddress, VIEW_NAMES } from "./map-state.ts";
import { itemsOf } from "./part-items.ts";

/** Something a search leads to that is no flow: a box, a part of the map, or a thing in one. */
export type Place = {
  /** Its own, since the boxes that one step of the tour adds have one address. */
  id: string;
  title: string;
  /** What it is found in, for a reader who sees its name alone. */
  within: string;
  address: string;
  /** What else it says. */
  text: string;
};

/** The most that show at once. A letter or two fits nearly all there is. */
export const MOST_FOUND = 40;

function textOfNode(node: PageNode): string {
  const { title, kind, summary, rows, details, technical } = node;
  const called = kind === undefined ? "" : KIND_WORDS[kind];
  return [title, called, ...summary, ...rows, ...details, ...technical].join(
    " "
  );
}

function textOfDiagram(diagram: PageDiagram): string {
  if (diagram.kind === "sequence") {
    const { label, actors, messages } = diagram.sequence;
    return [
      label,
      ...actors.flatMap(({ title, summary }) => [title, ...summary]),
      ...messages.map(({ text }) => text),
    ].join(" ");
  }
  return [
    diagram.drawing.label,
    ...Object.values(diagram.drawing.nodes).map(textOfNode),
    ...diagram.steps.map(({ text }) => text),
  ].join(" ");
}

function placesOfPart({
  part,
  within,
}: {
  part: PagePart;
  within: string;
}): Place[] {
  const own = [part.text ?? ""];
  if (part.kind === "diagram") {
    own.push(textOfDiagram(part.diagram));
  }
  if (part.kind === "facts") {
    own.push(...part.facts.flatMap((fact) => [fact.value, fact.description]));
  }
  return [
    {
      id: partAddress(part),
      title: part.title,
      within,
      address: partAddress(part),
      text: own.join(" "),
    },
    ...itemsOf(part).map(({ name, title, text }) => ({
      id: itemAddress({ part, name }),
      title,
      within: part.title,
      address: itemAddress({ part, name }),
      text,
    })),
  ];
}

/** All a map has but its flows, each with where it shows. A box shows in the step that adds it. */
export function placesIn({
  system,
  codebase,
}: Pick<PageMap, "system" | "codebase">): Place[] {
  const boxes = Object.entries(system?.nodes ?? {}).map(([id, node]) => {
    const step = system?.tour.findIndex(({ adds }) => adds.includes(id)) ?? -1;
    return {
      id: `box/${id}`,
      title: node.title,
      within: VIEW_NAMES.system,
      // The step after the last has the whole system.
      address: tourStepAddress(step === -1 ? (system?.tour.length ?? 0) : step),
      text: textOfNode(node),
    };
  });
  return [
    ...boxes,
    ...(system?.parts ?? []).flatMap((part) =>
      placesOfPart({ part, within: VIEW_NAMES.system })
    ),
    ...codebase.flatMap((part) =>
      placesOfPart({ part, within: VIEW_NAMES.codebase })
    ),
  ];
}

/** What a search leads to. A flow or a case is here itself too, for a view that opens it in place. */
type Result = { place: Place; flow: Found | undefined; rank: number };

/**
 * All of a map that holds the words of `query`, the best fit first. Of what fits as well, a flow comes
 * last: its name is a sentence, which holds more words by chance.
 */
export function searchAll({
  groups,
  places,
  query,
}: {
  groups: PageFlowGroup[];
  places: Place[];
  query: string;
}): Result[] {
  const words = wordsOf(query);
  if (words.length === 0) {
    return [];
  }
  const found = places.flatMap((place): Result[] => {
    const { title: name, within, text } = place;
    const rank = rankOf({ words, name, within, text });
    return rank === undefined ? [] : [{ place, flow: undefined, rank }];
  });
  const flows = searchFlows({ groups, query }).map(({ rank, ...each }) => ({
    rank,
    flow: each,
    place: {
      id: hashOf(each),
      title: each.flowCase?.when ?? each.flow.title,
      within: each.flowCase === undefined ? "Flows" : each.flow.title,
      address: hashOf(each),
      text: "",
    },
  }));
  return [...found, ...flows].toSorted(
    (first, second) => first.rank - second.rank
  );
}
