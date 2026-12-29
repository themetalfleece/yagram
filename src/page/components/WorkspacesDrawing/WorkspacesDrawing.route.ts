/** The way of an arrow between two boxes, around the ones that stand in between. */
import type { Box } from "#config/map.types.ts";

type Point = { x: number; y: number };

/** The way of an arrow, and how far across it is at its first turn and its last. */
type Route = { path: string; leavesFor: number; comesFrom: number };

/** How far from a box's side an arrow passes it. */
const BESIDE = 12;
/** The least room between an arrow and a box it passes. */
const LEAST_ROOM = 4;
/** What keeps arrows through one gap apart. */
const LANES = [0, 5, -5];
/** At how many points a curve is held against the boxes. */
const SAMPLES = 40;

/** A curve that leaves one point and reaches the other upright. */
function curveTo({ from, to }: { from: Point; to: Point }): string {
  const bend = (to.y - from.y) / 2;
  return `C${from.x} ${from.y + bend} ${to.x} ${to.y - bend} ${to.x} ${to.y}`;
}

/** Whether that curve stays clear of every box. */
function isClear({
  from,
  to,
  boxes,
}: {
  from: Point;
  to: Point;
  boxes: Box[];
}): boolean {
  return Array.from({ length: SAMPLES }, (_, index) => {
    const at = (index + 0.5) / SAMPLES;
    const rest = 1 - at;
    // Both bends are halfway down, over the first point and over the second.
    const near = rest ** 3 + 3 * rest ** 2 * at;
    const middle = (from.y + to.y) / 2;
    const between = 3 * rest ** 2 * at + 3 * rest * at ** 2;
    return {
      x: from.x * near + to.x * (1 - near),
      y: from.y * rest ** 3 + middle * between + to.y * at ** 3,
    };
  }).every(({ x, y }) =>
    boxes.every(
      (box) =>
        y < box.y || y > box.y + box.height || !isBehind({ x, boxes: [box] })
    )
  );
}

function isBehind({ x, boxes }: { x: number; boxes: Box[] }): boolean {
  return boxes.some(
    (box) => x > box.x - LEAST_ROOM && x < box.x + box.width + LEAST_ROOM
  );
}

/** The boxes in rows from the top: those that share some height are one. */
function rowsOf(boxes: Box[]): { top: number; bottom: number; boxes: Box[] }[] {
  const rows: ReturnType<typeof rowsOf> = [];
  for (const box of boxes.toSorted((first, second) => first.y - second.y)) {
    const row = rows.at(-1);
    if (row === undefined || box.y >= row.bottom) {
      rows.push({ top: box.y, bottom: box.y + box.height, boxes: [box] });
    } else {
      row.bottom = Math.max(row.bottom, box.y + box.height);
      row.boxes.push(box);
    }
  }
  return rows;
}

/** Finds the ways of a drawing's arrows, one after the other, so that no two take one lane. */
export function routesAround(boxes: Box[]) {
  const right = Math.max(...boxes.map(({ x, width }) => x + width)) + BESIDE;
  const taken = new Map<string, number>();

  return function pathBetween({ from, to }: { from: Point; to: Point }): Route {
    const start = `M${from.x} ${from.y}`;
    const [top, bottom] = [Math.min(from.y, to.y), Math.max(from.y, to.y)];
    const between = boxes.filter(
      ({ y, height }) => y > top && y + height < bottom
    );
    if (isClear({ from, to, boxes: between })) {
      return {
        path: `${start}${curveTo({ from, to })}`,
        leavesFor: to.x,
        comesFrom: from.x,
      };
    }

    const isDown = to.y > from.y;
    const rows = rowsOf(between);
    let path = start;
    let last = from;
    let leavesFor: number | undefined;
    for (const row of isDown ? rows : rows.toReversed()) {
      const middle = (row.top + row.bottom) / 2;
      const straight =
        from.x + ((to.x - from.x) * (middle - from.y)) / (to.y - from.y);
      const [gap] = row.boxes
        .flatMap(({ x, width }) => [x - BESIDE, x + width + BESIDE])
        .filter(
          (x) => x >= 0 && x <= right && !isBehind({ x, boxes: row.boxes })
        )
        .toSorted(
          (first, second) =>
            Math.abs(first - straight) - Math.abs(second - straight)
        );
      let x = straight;
      if (isBehind({ x, boxes: row.boxes }) && gap !== undefined) {
        const key = `${row.top} ${gap}`;
        const lane = taken.get(key) ?? 0;
        taken.set(key, lane + 1);
        x = gap + (LANES[lane % LANES.length] ?? 0);
      }
      const enter = { x, y: isDown ? row.top : row.bottom };
      const leave = { x, y: isDown ? row.bottom : row.top };
      path += `${curveTo({ from: last, to: enter })}V${leave.y}`;
      last = leave;
      leavesFor ??= x;
    }
    return {
      path: `${path}${curveTo({ from: last, to })}`,
      leavesFor: leavesFor ?? to.x,
      comesFrom: last.x,
    };
  };
}
