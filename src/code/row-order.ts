/** The order of the workspaces in each row, so that few of the arrows between them cross. */
import type { FoundWorkspace } from "../sources/source.types.ts";

/** Times the rows are gone through. The order hardly gets better after a few. */
const PASSES = 8;

type Place = { row: number; x: number };
type Arrow = { from: Place; to: Place };

/** Where each stands across the drawing, from 0 to 1, since rows differ in length. */
function placesIn(rows: FoundWorkspace[][]): Map<string, Place> {
  return new Map(
    rows.flatMap((row, index) =>
      row.map(({ path }, position) => [
        path,
        { row: index, x: (position + 0.5) / row.length },
      ])
    )
  );
}

/** Each import, from the upper of the two rows it joins. */
function arrowsIn(rows: FoundWorkspace[][]): Arrow[] {
  const places = placesIn(rows);
  return rows.flat().flatMap(({ path, imports }) =>
    imports.flatMap((imported) => {
      const [from, to] = [places.get(path), places.get(imported)];
      if (from === undefined || to === undefined || from.row === to.row) {
        return [];
      }
      return [from.row < to.row ? { from, to } : { from: to, to: from }];
    })
  );
}

function across({ arrow, row }: { arrow: Arrow; row: number }): number {
  const { from, to } = arrow;
  return from.x + ((to.x - from.x) * (row - from.row)) / (to.row - from.row);
}

/** How many pairs of arrows change sides within the rows that both pass. */
function countCrossings(rows: FoundWorkspace[][]): number {
  const arrows = arrowsIn(rows);
  return arrows.reduce(
    (count, arrow, index) =>
      count +
      arrows.slice(index + 1).filter((other) => {
        const top = Math.max(arrow.from.row, other.from.row);
        const bottom = Math.min(arrow.to.row, other.to.row);
        if (top >= bottom) {
          return false;
        }
        const [above, below] = [top, bottom].map(
          (row) => across({ arrow, row }) - across({ arrow: other, row })
        );
        return (above ?? 0) * (below ?? 0) < 0;
      }).length,
    0
  );
}

/** The row, each member at the middle of what it is joined to in the rows already gone through. */
function orderRow({
  row,
  places,
  neighbours,
}: {
  row: FoundWorkspace[];
  places: Map<string, Place>;
  neighbours: (workspace: FoundWorkspace) => string[];
}): FoundWorkspace[] {
  const middles = new Map(
    row.map((workspace) => {
      const joined = neighbours(workspace).flatMap(
        (path) => places.get(path)?.x ?? []
      );
      const own = places.get(workspace.path)?.x ?? 0;
      const sum = joined.reduce((total, x) => total + x, 0);
      return [workspace.path, joined.length === 0 ? own : sum / joined.length];
    })
  );
  return row.toSorted(
    (first, second) =>
      (middles.get(first.path) ?? 0) - (middles.get(second.path) ?? 0)
  );
}

/** The same rows, each in the order with the fewest crossings that a few passes find. */
export function orderRows(rows: FoundWorkspace[][]): FoundWorkspace[][] {
  const all = rows.flat();
  let current = rows;
  let best = { rows, crossings: countCrossings(rows) };

  for (let pass = 0; pass < PASSES && best.crossings > 0; pass += 1) {
    const isDown = pass % 2 === 0;
    const indexes = rows.map((_, index) => index);
    for (const index of isDown ? indexes : indexes.toReversed()) {
      const places = placesIn(current);
      current = current.map((row, each) =>
        each === index
          ? orderRow({
              row,
              places,
              neighbours: ({ path, imports }) =>
                isDown
                  ? all
                      .filter((other) => other.imports.includes(path))
                      .map((other) => other.path)
                  : imports,
            })
          : row
      );
    }
    const crossings = countCrossings(current);
    if (crossings < best.crossings) {
      best = { rows: current, crossings };
    }
  }
  return best.rows;
}
