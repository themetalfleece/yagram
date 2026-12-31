import type { Claim, TextNow } from "../code/claims.ts";
import type { ItemsById } from "../code/describe-map.ts";
import { PLACES_ID } from "../code/describe-map.ts";
import { TOUR_ADDRESS } from "../config/addresses.ts";
import type {
  ChangedSection,
  MapChanges,
  PageDiagram,
  PageMap,
  PagePart,
  PageSystem,
} from "../config/page-map.types.ts";
import { claimsToReread, listedClaims } from "./claims-to-reread.ts";
import {
  comparedArrows,
  comparedBoxes,
  drawingChanges,
} from "./drawing-changes.ts";
import { flowChanges } from "./flow-changes.ts";
import { flowsToReread } from "./flows-to-reread.ts";
import { type Compared, listChanges } from "./list-changes.ts";

/** A version of a map, with what its sources found and the code its sentences stand on. */
export type MapVersion = {
  map: PageMap;
  items: ItemsById;
  claims: Claim[];
  textNow: TextNow;
};

/** The parts, arrows or messages of a diagram. */
function comparedDiagram(diagram: PageDiagram): Compared[] {
  if (diagram.kind === "graph") {
    return [
      ...comparedBoxes(diagram.drawing),
      ...comparedArrows(diagram.drawing).map((arrow) => ({
        ...arrow,
        id: `arrow ${arrow.id}`,
      })),
      ...(diagram.steps.length === 0
        ? []
        : [
            {
              // A box can be called `steps`.
              id: "the steps of the drawing",
              title: "Its steps",
              facts: new Map(),
              path: { steps: diagram.steps },
            },
          ]),
    ];
  }
  const { actors, messages } = diagram.sequence;
  const titles = new Map(actors.map(({ id, title }) => [id, title]));
  return [
    {
      id: "sequence",
      title: "The sequence",
      facts: new Map([
        [
          "Who takes part",
          actors.map(({ title, summary }) =>
            summary.length === 0 ? title : `${title} (${summary.join(" ")})`
          ),
        ],
      ]),
      path: {
        word: "Message",
        steps: messages.map(({ from, to, text, isReply }) => ({
          text: `${titles.get(from) ?? from} → ${titles.get(to) ?? to}: ${text}${isReply ? " (a reply)" : ""}`,
        })),
      },
    },
  ];
}

/** What a part of a view holds, each with what is said of it. */
function comparedIn(part: PagePart): Compared[] {
  if (part.kind === "links") {
    return part.entries.map(({ name, group, description, uses }) => ({
      id: name,
      title: name,
      facts: new Map<string, string | string[]>([
        ["What it is for", description],
        ["Group", group],
        [part.words.uses, uses],
      ]),
    }));
  }
  if (part.kind === "diagram") {
    return comparedDiagram(part.diagram);
  }
  if (part.kind === "table") {
    return part.rows.map(({ name, id = name, facts }) => ({
      id,
      title: part.rows.some(
        (row) => row.name === name && (row.id ?? name) !== id
      )
        ? `${name} (${id})`
        : name,
      facts: new Map([
        // What a source calls an item can change while the item stays the same.
        ...(id === name ? [] : [["Name", name] satisfies [string, string]]),
        ...facts.map((fact, index): [string, string] => [
          part.columns[index + 1] ?? "",
          fact,
        ]),
      ]),
    }));
  }
  if (part.kind === "facts") {
    return part.facts.map(({ value, description }, index) => ({
      // Two facts may say the same of two values.
      id: `${description} ${part.facts.slice(0, index).filter((fact) => fact.description === description).length}`,
      title: description,
      facts: new Map([["Value", value]]),
    }));
  }
  if (part.kind === "workspaces") {
    return part.workspaces.map(
      ({ path, title, summary, description, imports, libraries }) => ({
        id: path,
        title: path,
        facts: new Map<string, string | string[]>([
          ["What it is for", description],
          ["On its box", [title, ...summary].join(" ")],
          ["Imports", imports],
          ["Built on", libraries],
        ]),
      })
    );
  }
  const unknown: never = part;
  throw new Error(`Unknown part: ${JSON.stringify(unknown)}`);
}

type KnownPart = { id: string; kin: string; part: PagePart };

/** The parts of both views by what they are known by: a catalog by its id, the others by title. */
function partsOf({ system, codebase }: PageMap): KnownPart[] {
  function known({ view, parts }: { view: string; parts: PagePart[] }) {
    return parts.map((part) => {
      const kin = `${view} ${part.kind}`;
      const isCatalog = "id" in part && part.id !== PLACES_ID;
      return { id: isCatalog ? part.id : `${kin} ${part.title}`, kin, part };
    });
  }
  return [
    ...known({ view: "system", parts: system?.parts ?? [] }),
    ...known({ view: "codebase", parts: codebase }),
  ];
}

/** Whether a part known by another name is the same one: it has the title, or things of the other. */
function isSamePart({ was, is }: { was: PagePart; is: PagePart }): boolean {
  // Every sequence has one and the same thing in it.
  const hasOwnId = "id" in is && is.id !== PLACES_ID;
  const things = new Set(comparedIn(was).map(({ id }) => id));
  return (
    was.title === is.title ||
    (!hasOwnId && comparedIn(is).some(({ id }) => things.has(id)))
  );
}

/** A part in both versions, or in the one that has it. */
type PartPair = {
  title: string;
  was: PagePart | undefined;
  is: PagePart | undefined;
};

/** The parts of both versions, where a single one of its kind that came is the one that went. */
function pairedParts({
  before,
  after,
}: {
  before: PageMap;
  after: PageMap;
}): PartPair[] {
  const earlier = partsOf(before);
  const later = partsOf(after);
  const gone = earlier.filter(
    ({ id }) => !later.some((other) => other.id === id)
  );
  const come = later.filter(
    ({ id }) => !earlier.some((other) => other.id === id)
  );
  function renamedFrom({ id, kin }: KnownPart): KnownPart | undefined {
    const [was, ...others] = gone.filter((other) => other.kin === kin);
    const [is, ...more] = come.filter((other) => other.kin === kin);
    return was !== undefined &&
      is?.id === id &&
      others.length + more.length === 0 &&
      isSamePart({ was: was.part, is: is.part })
      ? was
      : undefined;
  }
  const pairs = later.map((known) => ({
    title: known.part.title,
    was: earlier.find(({ id }) => id === known.id) ?? renamedFrom(known),
    is: known.part,
  }));
  return [
    ...pairs.map((pair) => ({ ...pair, was: pair.was?.part })),
    ...gone
      .filter((known) => !pairs.some(({ was }) => was === known))
      .map(({ part }) => ({ title: part.title, was: part, is: undefined })),
  ];
}

function partChanges(parts: PartPair[]): ChangedSection[] {
  return parts.map(({ title, was, is }) =>
    listChanges({
      title,
      before: was === undefined ? [] : comparedIn(was),
      after: is === undefined ? [] : comparedIn(is),
    })
  );
}

/** What the page says around a part. Its heading is told only where both versions have it. */
function aroundPart({
  pair: { title, was, is },
  part,
}: {
  pair: PartPair;
  part: PagePart | undefined;
}): [string, string][] {
  const isInBoth = was !== undefined && is !== undefined;
  const drawn = part?.kind === "diagram" ? part.diagram : undefined;
  const label =
    drawn?.kind === "graph" ? drawn.drawing.label : drawn?.sequence.label;
  const [firstColumn = ""] = part?.kind === "table" ? part.columns : [];
  return [
    [`Under "${title}"`, part?.text ?? ""],
    ...(isInBoth && part !== undefined
      ? ([
          [`The heading of "${title}"`, part.title],
          [`What "${title}" shows`, label ?? ""],
          [`The first column of "${title}"`, firstColumn],
        ] satisfies [string, string][])
      : []),
  ];
}

/** What the page says around its lists and its boxes. */
function comparedPage({
  map: { title, intro = "", system },
  parts,
  side,
}: {
  map: PageMap;
  parts: PartPair[];
  side: "was" | "is";
}): Compared[] {
  const around = parts.flatMap((pair) =>
    aroundPart({ pair, part: pair[side] })
  );
  const facts = new Map<string, string | string[]>([
    ["Title", title],
    ["Introduction", intro],
    ["What the drawing shows", system?.label ?? ""],
    ["Zones", (system?.zones ?? []).map((zone) => zone.title)],
    // Two sections can have one title, and each has words of its own.
    ...around.map(([name, value], index): [string, string] => {
      const nth = around.slice(0, index).filter(([other]) => other === name);
      return [nth.length === 0 ? name : `${name} (${nth.length + 1})`, value];
    }),
  ]);
  return [{ id: "page", title: "Its words", facts }];
}

/** The tour's steps by their titles. One made from the boxes changes with them, which is said there. */
function comparedTour({ system }: PageMap): Compared[] {
  return system?.hasOwnTour === true
    ? system.tour.map(({ title, texts, adds, flow }, index) => ({
        id: title,
        title,
        facts: new Map<string, string | string[]>([
          ["Says", texts],
          ["Adds", adds.map((id) => system.nodes[id]?.title ?? id)],
          ["Leads to", flow === undefined ? [] : [flow.id]],
        ]),
        address: index === 0 ? TOUR_ADDRESS : `${TOUR_ADDRESS}:${index + 1}`,
      }))
    : [];
}

/** The order of the steps that both tours have. One that came or went is told by itself. */
function comparedTourOrder({
  of,
  other,
}: {
  of: Compared[];
  other: Compared[];
}): Compared[] {
  const shared = of.filter(({ id }) => other.some((step) => step.id === id));
  return shared.length === 0
    ? []
    : [
        {
          id: "the order of the steps",
          title: "The order of its steps",
          facts: new Map([
            ["Steps", shared.map(({ title }) => title).join(" → ")],
          ]),
          address: TOUR_ADDRESS,
        },
      ];
}

/** What a map without a running system is compared as. */
const NO_SYSTEM: PageSystem = {
  label: "",
  size: { width: 0, height: 0 },
  nodes: {},
  connections: [],
  zones: [],
  arranged: undefined,
  flows: [],
  tour: [],
  hasOwnTour: false,
  citations: [],
  searchHint: undefined,
  parts: [],
};

/** What differs between two versions of a map. Without an earlier one, this is the first. */
export function compareMaps({
  base,
  before,
  after,
}: {
  base: MapChanges["base"];
  before: MapVersion | undefined;
  after: MapVersion;
}): MapChanges {
  if (before === undefined) {
    return {
      base,
      isFirst: true,
      sections: [],
      claims: [],
      reread: [],
      drawing: undefined,
      structure: undefined,
      story: undefined,
    };
  }

  const parts = pairedParts({ before: before.map, after: after.map });
  const flows = flowChanges({
    before: before.map.system?.flows ?? [],
    after: after.map.system?.flows ?? [],
  });
  const drawn = drawingChanges({
    before: before.map.system ?? NO_SYSTEM,
    after: after.map.system ?? NO_SYSTEM,
  });
  const tour = {
    before: comparedTour(before.map),
    after: comparedTour(after.map),
  };
  const sections = [
    flows,
    ...drawn.sections,
    ...partChanges(parts),
    listChanges({
      title: "Guided tour",
      before: [
        ...tour.before,
        ...comparedTourOrder({ of: tour.before, other: tour.after }),
      ],
      after: [
        ...tour.after,
        ...comparedTourOrder({ of: tour.after, other: tour.before }),
      ],
    }),
    listChanges({
      title: "The page",
      before: comparedPage({ map: before.map, parts, side: "was" }),
      after: comparedPage({ map: after.map, parts, side: "is" }),
    }),
  ];
  return {
    base,
    isFirst: false,
    sections: sections.filter(({ items }) => items.length > 0),
    claims: listedClaims(
      claimsToReread({
        before: before.claims,
        after: after.claims,
        textNow: after.textNow,
      })
    ),
    reread: flowsToReread({ before, after }),
    drawing: drawn.drawing,
    structure: undefined,
    story: undefined,
  };
}
