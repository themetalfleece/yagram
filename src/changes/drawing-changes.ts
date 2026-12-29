import { isDeepStrictEqual } from "node:util";
import { doOverlap } from "../check/boxes.ts";
import { arrangeAgain } from "../code/graph-layout.ts";
import type {
  Change,
  ChangedSection,
  MapChanges,
  PageConnection,
  PageDrawing,
  PageNode,
  PageSystem,
} from "../config/page-map.types.ts";
import { CARRIES, type Compared, listChanges } from "./list-changes.ts";

/** What identifies an arrow: what it carries and between which boxes, wherever it is drawn. */
function arrowId({ signal, from, to, label, isLater }: PageConnection): string {
  // Several can go with one signal, each with words of its own.
  return JSON.stringify([signal, from, to, label?.text, isLater === true]);
}

export function comparedBoxes({ nodes, arranged }: PageDrawing): Compared[] {
  return Object.entries(nodes).map(
    ([id, { title, summary, rows, details, technical, kind, shape }]) => ({
      id,
      title,
      facts: new Map<string, string | string[]>([
        ["Title", title],
        ["Kind", kind ?? ""],
        ["Group", arranged?.groups[id] ?? ""],
        ["Shape", shape === "box" ? "" : shape],
        ["Summary", summary.join(" ")],
        ["Made of", rows],
        ["Details", details],
        ["Technical details", technical],
      ]),
    })
  );
}

export function comparedArrows({
  nodes,
  connections,
}: PageDrawing): Compared[] {
  return connections.map((connection) => {
    const { signal, from, to, label, isLater } = connection;
    return {
      id: arrowId(connection),
      kin: [`${signal}: ${from} to ${to}`, `${from} to ${to}`],
      title: `${nodes[from]?.title ?? from} → ${nodes[to]?.title ?? to}`,
      facts: new Map([
        [CARRIES, label?.text ?? ""],
        ["When", isLater ? "later" : ""],
      ]),
    };
  });
}

function changeById({ items }: ChangedSection): Map<string, Change> {
  return new Map(items.map(({ id, change }) => [id, change]));
}

/**
 * The later drawing with what was removed. One the package arranged is arranged again with that in
 * it. In one with places, a removed box stays where it was, unless another box is there now, and
 * a removed arrow while the boxes at its ends stand where it was drawn to.
 */
function joinedDrawing({
  before,
  after,
  removedBoxes,
  removedArrows,
}: {
  before: PageSystem;
  after: PageSystem;
  removedBoxes: [string, PageNode][];
  removedArrows: PageConnection[];
}): PageSystem {
  const { arranged } = after;
  const kept = removedBoxes.filter(
    ([, { box }]) =>
      arranged !== undefined ||
      !Object.values(after.nodes).some((node) =>
        doOverlap({ first: node.box, second: box })
      )
  );
  const nodes = { ...after.nodes, ...Object.fromEntries(kept) };
  const paths = new Set(after.connections.map(({ path }) => path));

  function isInPlace(id: string): boolean {
    return isDeepStrictEqual(before.nodes[id]?.box, nodes[id]?.box);
  }

  const drawing = {
    ...after,
    nodes,
    connections: [
      ...after.connections,
      ...removedArrows.filter(
        ({ from, to, path }) =>
          Object.hasOwn(nodes, from) &&
          Object.hasOwn(nodes, to) &&
          (arranged !== undefined ||
            (!paths.has(path) && isInPlace(from) && isInPlace(to)))
      ),
    ],
  };
  if (arranged !== undefined) {
    const groups = { ...before.arranged?.groups, ...arranged.groups };
    return arrangeAgain({ drawing, arranged: { ...arranged, groups } });
  }
  return {
    ...drawing,
    size: {
      width: Math.max(before.size.width, after.size.width),
      height: Math.max(before.size.height, after.size.height),
    },
  };
}

/**
 * What changed in the drawing, and one drawing of both versions. A box or an arrow that only moved
 * did not change.
 */
export function drawingChanges({
  before,
  after,
}: {
  before: PageSystem;
  after: PageSystem;
}): { sections: ChangedSection[]; drawing: MapChanges["drawing"] } {
  const boxes = listChanges({
    title: "Boxes",
    before: comparedBoxes(before),
    after: comparedBoxes(after),
  });
  const arrows = listChanges({
    title: "Arrows",
    before: comparedArrows(before),
    after: comparedArrows(after),
  });
  const sections = [boxes, arrows];
  if (sections.every(({ items }) => items.length === 0)) {
    return { sections, drawing: undefined };
  }

  const boxChange = changeById(boxes);
  const arrowChange = changeById(arrows);
  const isRemoved = (connection: PageConnection) =>
    arrowChange.get(arrowId(connection)) === "removed";
  const system = joinedDrawing({
    before,
    after,
    removedBoxes: Object.entries(before.nodes).filter(
      ([id]) => boxChange.get(id) === "removed"
    ),
    removedArrows: before.connections.filter(isRemoved),
  });
  return {
    sections,
    drawing: {
      system,
      nodes: Object.fromEntries(boxChange),
      arrows: Object.fromEntries(
        system.connections.flatMap((connection) => {
          const change = arrowChange.get(arrowId(connection));
          return change === undefined ? [] : [[connection.path, change]];
        })
      ),
    },
  };
}
