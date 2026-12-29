import type {
  CatalogSection,
  Description,
  Descriptions,
} from "../config/map.types.ts";
import type {
  DiagramPart,
  LinksPart,
  TablePart,
} from "../config/page-map.types.ts";
import type { Repository, SourceItem } from "../sources/source.types.ts";
import { describeDiagram } from "./diagrams.ts";

type Described = {
  item: SourceItem;
  group: string;
  description: string;
  /** The values of the catalog's fields, in its order. */
  values: string[];
};

/** A description in the map's files, with the group it is in. */
type Written = { name: string; group: string; description: Description };

function writtenIn({
  group,
  descriptions,
}: {
  group: string;
  descriptions: Descriptions;
}): Written[] {
  return Object.entries(descriptions).map(([name, description]) => ({
    name,
    group,
    description,
  }));
}

/** Every description of a catalog, in the order it is written. */
export function descriptionsOf({ groups, descriptions = {} }: CatalogSection) {
  return groups === undefined
    ? writtenIn({ group: "", descriptions })
    : groups.flatMap(({ title, descriptions: grouped }) =>
        writtenIn({ group: title, descriptions: grouped })
      );
}

/** An item with what is said of it, or what is missing. */
function describeItem({
  catalog,
  item,
  written,
}: {
  catalog: CatalogSection;
  item: SourceItem;
  written: Written[];
}): Described | string {
  const { id, noun, groups, fields = [] } = catalog;
  const [first, second] = written;
  if (
    second !== undefined ||
    // A group has to name each thing, so there it may say more than the source does.
    (groups === undefined &&
      first !== undefined &&
      item.description !== undefined)
  ) {
    return `The ${noun} ${item.name} is described twice. Keep one description.`;
  }
  if (first === undefined && groups !== undefined) {
    return `The ${noun} ${item.name} is in no group of the map's ${id}. Describe it in one.`;
  }

  const said = first?.description ?? item.description ?? "";
  // A config is often written without a type check, so an object can lack its text.
  const text: string | undefined = typeof said === "string" ? said : said.text;
  if (text === undefined || text === "") {
    return `The ${noun} ${item.name} has no description. Add it to the map's ${id}.`;
  }
  const given = typeof said === "string" ? item.fields : said;
  const values: string[] = [];
  for (const { name, says } of fields) {
    const value = given?.[name];
    if (value === undefined || value === "") {
      return `The description of the ${noun} ${item.name} has no "${name}". Say ${says}.`;
    }
    values.push(value);
  }
  return { item, group: first?.group ?? "", description: text, values };
}

function describeItems({
  catalog,
  items,
}: {
  catalog: CatalogSection;
  items: SourceItem[];
}): { described: Described[]; problems: string[] } {
  const written = descriptionsOf(catalog);
  const described: Described[] = [];
  const problems = written
    .filter(({ name }) => !items.some((item) => item.name === name))
    .map(
      ({ name }) =>
        `The map describes the ${catalog.noun} ${name}, which is gone.`
    );
  for (const item of items) {
    const result = describeItem({
      catalog,
      item,
      written: written.filter(({ name }) => name === item.name),
    });
    if (typeof result === "string") {
      problems.push(result);
    } else {
      described.push(result);
    }
  }
  if (catalog.groups === undefined) {
    return { described, problems };
  }
  const order = written.map(({ name }) => name);
  return {
    described: described.toSorted(
      (first, second) =>
        order.indexOf(first.item.name) - order.indexOf(second.item.name)
    ),
    problems,
  };
}

/** A catalog as the page shows it, and what its entries lack. */
export function describeCatalog({
  catalog,
  items,
  repository,
}: {
  catalog: CatalogSection;
  items: SourceItem[];
  repository: Repository;
}): { part: DiagramPart | LinksPart | TablePart; problems: string[] } {
  const { described, problems } = describeItems({ catalog, items });
  const { id, title, text, groups, fields = [], show } = catalog;
  if (groups !== undefined && catalog.descriptions !== undefined) {
    problems.push(
      `The map's ${id} have descriptions beside their groups, which are not shown. Move them into a group.`
    );
  }
  if (show.as !== "table") {
    const known = new Set(items.map(({ name }) => name));
    problems.push(
      ...items.flatMap(({ name, uses = [] }) =>
        uses
          .filter((used) => !known.has(used))
          .map(
            (used) =>
              `The source of the map's ${id} says that ${name} uses ${used}, which is the name of none. Have it give the name of one, or leave it out.`
          )
      )
    );
  }

  if (show.as === "links") {
    const names = described.map(({ item }) => item.name);
    const [firstName = ""] = names;
    const first = show.first ?? firstName;
    if (show.first !== undefined && !items.some(({ name }) => name === first)) {
      problems.push(`The map's ${id} open on ${first}, which is gone.`);
    }
    return {
      problems,
      part: {
        kind: "links",
        id,
        title,
        text,
        entries: described.map(({ item, group, description }) => ({
          name: item.name,
          group,
          description,
          uses: (item.uses ?? []).toSorted(),
        })),
        first,
        hint: show.hint,
        words: show.words,
      },
    };
  }

  if (show.as === "diagram") {
    const names = new Set(described.map(({ item }) => item.name));
    const { diagram, problems: undrawn } = describeDiagram({
      place: `The diagram of the map's ${id}`,
      repository,
      items: new Map(),
      diagram: {
        kind: "graph",
        label: title,
        direction: show.direction,
        nodes: Object.fromEntries(
          described.map(({ item, group, description, values }) => [
            item.name,
            {
              title: item.label ?? item.name,
              rows: item.rows,
              group: group === "" ? undefined : group,
              details: [description, ...values],
            },
          ])
        ),
        arrows: described.flatMap(({ item }) =>
          (item.uses ?? [])
            .filter((used) => names.has(used))
            .toSorted()
            .map((used) => ({ from: item.name, to: used }))
        ),
      },
    });
    return {
      problems: [...problems, ...undrawn],
      part: { kind: "diagram", id, title, text, diagram },
    };
  }

  const width = 2 + (groups === undefined ? 0 : 1) + fields.length;
  if (show.columns.length !== width) {
    problems.push(
      `The map's ${id} need ${width} columns, one each for the name, ${groups === undefined ? "" : "the group, "}each field and the text, and have ${show.columns.length}.`
    );
  }
  return {
    problems,
    part: {
      kind: "table",
      id,
      title,
      text,
      columns: show.columns,
      rows: described.map(({ item, group, values, description }) => ({
        id: item.label === undefined ? undefined : item.name,
        name: item.label ?? item.name,
        facts: [
          ...(groups === undefined ? [] : [group]),
          ...values,
          description,
        ],
      })),
    },
  };
}
