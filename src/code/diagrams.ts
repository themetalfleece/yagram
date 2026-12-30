import { posix } from "node:path";
import { checkStep, repeated } from "../check/flows.ts";
import type {
  CodeList,
  Diagram,
  FlowStep,
  GraphDiagram,
  NodeShape,
  SequenceDiagram,
} from "../config/map.types.ts";
import type {
  PageDiagram,
  PageDrawing,
  PageSequence,
} from "../config/page-map.types.ts";
import { folderPath } from "../sources/folder-path.ts";
import type { Repository, SourceItem } from "../sources/source.types.ts";
import { excerptReader } from "./excerpts.ts";
import { groupsById, layoutGraph } from "./graph-layout.ts";
import {
  databaseNameOf,
  isMadeInSql,
  isMigrated,
  namesListed,
} from "./listed-names.ts";
import { whyMissing } from "./repository.ts";

/** What a diagram is read with. */
type DiagramContext = {
  /** Starts each problem: `The diagram order-states`. */
  place: string;
  repository: Repository;
  /** What the map's lists hold, by their ids. */
  items: Map<string, SourceItem[]>;
};

const CATALOG_WAY =
  'have a catalog\'s source read the names, and match that: { catalog: "its id" }.';

/**
 * The migration that changes an enum another one made. Migrations stand in one folder, or have a
 * folder each. The schema that is dumped from them stands elsewhere, and is whole.
 */
function migrationOf({
  file: named,
  list,
  names,
  repository: { files, read },
}: {
  file: string;
  list: string;
  /** What it has there. */
  names: string[];
  repository: Repository;
}): string | undefined {
  const file = folderPath(named);
  const ending = posix.extname(file).toLowerCase();
  const text = read(file);
  const isSql = ending === ".sql" || isMadeInSql({ file, text, list });
  const made = isSql ? list : databaseNameOf({ text, list });
  if (made === undefined) {
    return undefined;
  }
  const folder = posix.dirname(file);
  const name = posix.basename(file);
  return files.find((other) => {
    const itsFolder = posix.dirname(other);
    const isMigration =
      itsFolder === folder ||
      (/^(?:migration|up)\.sql$/.test(name) &&
        posix.basename(other) === name &&
        posix.dirname(itsFolder) === posix.dirname(folder));
    return (
      other !== file &&
      posix.extname(other).toLowerCase() === ending &&
      isMigration &&
      isMigrated({ file: other, text: read(other), list: made, names })
    );
  });
}

/** The files whose lists these diagrams are held to, which `loadGrammars` makes ready. */
export function matchedFiles(diagrams: Diagram[]): string[] {
  return diagrams.flatMap((diagram) =>
    diagram.kind === "graph" &&
    diagram.matches !== undefined &&
    "file" in diagram.matches
      ? [diagram.matches.file]
      : []
  );
}

/** The names a diagram's parts are held to, or why they cannot be read. */
export function namesOf({
  matches,
  repository,
  items,
}: Omit<DiagramContext, "place"> & { matches: CodeList }): string[] | string {
  if ("catalog" in matches) {
    const found = items.get(matches.catalog);
    return found === undefined
      ? `matches "${matches.catalog}", which is no catalog of the map.`
      : found.map(({ name }) => name);
  }
  const { file, list } = matches;
  if (!repository.files.includes(folderPath(file))) {
    return `matches a list of ${file}, ${whyMissing({ file: folderPath(file), repository })}`;
  }
  const listed = namesListed({ file, text: repository.read(file), list });
  if ("names" in listed) {
    const migration = migrationOf({
      file,
      list,
      names: listed.names,
      repository,
    });
    return migration === undefined
      ? listed.names
      : `matches ${list} of ${file}, which ${migration} changes. Name a list that is whole in one file, such as one of the code or of a schema, or ${CATALOG_WAY}`;
  }
  if (listed.problem === "several") {
    const way = list.includes(".")
      ? "Give each a name of its own"
      : `Say what it stands in, such as Order.${list} for the one of a class Order`;
    return `matches ${list} of ${file}, which has more than one of that name. ${way}, or ${CATALOG_WAY}`;
  }
  // Named with its namespace or package, which many languages write at the top of the file.
  const [last = list, holder = ""] = list.split(/[.\\]|::/).reverse();
  // A type of the file is no namespace, and the list found would be another's.
  const isInType = new RegExp(
    `\\b(?:class|enum|interface|object|record|struct|trait)\\s+${RegExp.escape(holder)}\\b`
  ).test(repository.read(file));
  if (
    listed.problem === "none" &&
    last !== list &&
    !isInType &&
    "names" in namesListed({ file, text: repository.read(file), list: last })
  ) {
    return `matches ${list} of ${file}, where no list of that name is found, though ${last} is. Name it without its namespace: \`list: "${last}"\`.`;
  }
  const what =
    listed.problem === "none"
      ? "where no list of names is found that yagram can read"
      : "which cannot be read whole: it is made from others, a line of the file seems to change it, or it is written in a way yagram does not read";
  return `matches ${list} of ${file}, ${what}. Name a list that spells out every name as a string, or an enum. Without one, ${CATALOG_WAY}`;
}

/** Shapes of what a diagram has besides the names of its list, such as where it begins. */
const NOT_LISTED: NodeShape[] = ["start", "end", "decision"];

/** What the code's list has and the diagram has not, and the other way round. */
function checkMatches({
  diagram: { nodes, matches },
  place,
  ...context
}: DiagramContext & { diagram: GraphDiagram }): string[] {
  if (matches === undefined) {
    return [];
  }
  const names = namesOf({ ...context, matches });
  if (typeof names === "string") {
    return [`${place} ${names}`];
  }
  const where =
    "catalog" in matches ? `the map's ${matches.catalog}` : matches.list;
  return [
    ...names
      .filter((name) => !Object.hasOwn(nodes, name))
      .map((name) => `${place} lacks "${name}", which ${where} has.`),
    // The day the code drops such a name, nothing would tell.
    ...Object.entries(nodes)
      .filter(
        ([id, { shape = "box" }]) =>
          NOT_LISTED.includes(shape) && names.includes(id)
      )
      .map(
        ([id, { shape }]) =>
          `${place} draws "${id}", which ${where} has, with the shape "${shape}". Give it another shape, such as "round": a start, an end or a decision is not held to the list.`
      ),
    ...Object.entries(nodes)
      .filter(
        ([id, { shape = "box" }]) =>
          !(NOT_LISTED.includes(shape) || names.includes(id))
      )
      .map(([id]) => `${place} has "${id}", which ${where} has not.`),
  ];
}

/** How many more arrows than parts a graph can have. Twice as many take the layout many seconds. */
const MOST_ARROWS_OVER_PARTS = 400;

function describeGraph({
  diagram,
  ...context
}: DiagramContext & { diagram: GraphDiagram }): {
  drawing: PageDrawing;
  problems: string[];
} {
  const { place, items } = context;
  const { label, direction = "down", nodes, arrows } = diagram;
  const parts = Object.entries(nodes);
  const problems = checkMatches({ diagram, ...context });
  const excerptOf = excerptReader({ ...context, problems });
  if (parts.length === 0) {
    problems.push(`${place} has no parts.`);
  }
  for (const { from, to } of arrows) {
    for (const id of [from, to]) {
      if (!Object.hasOwn(nodes, id)) {
        problems.push(`${place} has an arrow at "${id}", which is no part.`);
      }
    }
  }
  for (const [id, { names = {} }] of parts) {
    for (const [list, named] of Object.entries(names)) {
      const known = items.get(list);
      if (known === undefined) {
        problems.push(`${place} names "${list}", which is no list of the map.`);
      }
      problems.push(
        ...named
          .filter((name) => known?.every((item) => item.name !== name))
          .map((name) => `${place} says "${id}" is ${name}, which is gone.`)
      );
    }
  }

  // Beyond what joins the parts once, each arrow makes the others harder to place, and to follow.
  const isTangle = arrows.length - parts.length > MOST_ARROWS_OVER_PARTS;
  if (isTangle) {
    problems.push(
      `${place} has ${arrows.length} arrows between ${parts.length} parts, which is too many to arrange or to read. Split it into several, or draw the folders or groups in place of what is in them.`
    );
  }

  const laid = layoutGraph({
    direction,
    nodes: parts.map(
      ([id, { title, summary = [], rows = [], shape = "box", group }]) => ({
        id,
        title,
        summary,
        rows,
        shape,
        group,
      })
    ),
    arrows: isTangle
      ? []
      : arrows.map(({ from, to, text }) => ({ from, to, text })),
  });
  return {
    problems,
    drawing: {
      label,
      size: laid.size,
      zones: laid.zones,
      arranged: { direction, groups: groupsById(parts) },
      nodes: Object.fromEntries(
        parts.map(([id, node]) => [
          id,
          {
            title: node.title,
            summary: node.summary ?? [],
            rows: node.rows ?? [],
            details: node.details ?? [],
            shape: node.shape ?? "box",
            technical: [],
            kind: undefined,
            box: laid.boxes.get(id) ?? { x: 0, y: 0, width: 0, height: 0 },
            code: excerptOf(node.code),
          },
        ])
      ),
      connections: arrows.map(
        ({ from, to, text, signal, isLater = false, code }, index) => ({
          signal: signal ?? text ?? `${from} to ${to}`,
          from,
          to,
          path: laid.arrows[index]?.path ?? "",
          label: laid.arrows[index]?.label,
          isLater,
          code: excerptOf(code),
        })
      ),
    },
  };
}

function describeSequence({
  diagram: { label, actors, messages },
  ...context
}: DiagramContext & { diagram: SequenceDiagram }): {
  sequence: PageSequence;
  problems: string[];
} {
  const { place } = context;
  const problems = messages
    .flatMap(({ from, to }) => [from, to])
    .filter((id) => !Object.hasOwn(actors, id))
    .map((id) => `${place} has a message of "${id}", who is not in it.`);
  if (messages.length === 0) {
    problems.push(`${place} has no messages.`);
  }
  const excerptOf = excerptReader({ ...context, problems });
  return {
    problems,
    sequence: {
      label,
      actors: Object.entries(actors).map(([id, { title, summary = [] }]) => ({
        id,
        title,
        summary,
      })),
      messages: messages
        .filter(
          ({ from, to }) =>
            Object.hasOwn(actors, from) && Object.hasOwn(actors, to)
        )
        .map(({ from, to, text, isReply = false, code }) => ({
          from,
          to,
          text,
          isReply,
          code: excerptOf(code),
        })),
    },
  };
}

/** A diagram with every part in its place, and what in it is not true of the code. */
export function describeDiagram({
  diagram,
  steps = [],
  ...context
}: DiagramContext & { diagram: Diagram; steps?: FlowStep[] | undefined }): {
  diagram: PageDiagram;
  problems: string[];
} {
  const { place } = context;
  if (diagram.kind === "sequence") {
    const { sequence, problems } = describeSequence({ diagram, ...context });
    if (steps.length > 0) {
      problems.push(
        `${place} is a sequence, whose messages are its steps. Take its \`steps\` out.`
      );
    }
    return { diagram: { kind: "sequence", sequence }, problems };
  }
  if (diagram.kind === "graph") {
    const { drawing, problems } = describeGraph({ diagram, ...context });
    const excerptOf = excerptReader({ ...context, problems });
    const signals = new Set(drawing.connections.map(({ signal }) => signal));
    const boxes = new Set(Object.keys(drawing.nodes));
    const shared = repeated(
      diagram.arrows.flatMap(({ text, signal }) =>
        signal === undefined && text !== undefined ? [text] : []
      )
    );
    const moving = new Set(steps.flatMap((step) => step.signals ?? []));
    problems.push(
      ...steps.flatMap((step) => checkStep({ place, step, signals, boxes })),
      ...shared
        .filter((text) => moving.has(text))
        .map(
          (text) =>
            `${place} has several arrows with the text "${text}", and a step that names it lights them all. Give each a \`signal\` of its own and name that in the step, or give them one \`signal\` if they move together.`
        ),
      ...repeated(steps.map(({ text }) => text)).map(
        (text) => `${place} says the same in two steps: "${text}"`
      )
    );
    return {
      diagram: {
        kind: "graph",
        drawing,
        steps: steps.map((step) => ({ ...step, code: excerptOf(step.code) })),
      },
      problems,
    };
  }
  const unknown: never = diagram;
  throw new Error(`Unknown diagram: ${JSON.stringify(unknown)}`);
}
