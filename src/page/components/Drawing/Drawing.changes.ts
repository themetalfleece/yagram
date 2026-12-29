import type { Box, NodeKind } from "#config/map.types.ts";

/** About how wide and high the word over a box that changed is. */
const WORD = { width: 66, height: 26 };

/** Where the word over a box starts: beside the badge that says what kind of box it is. */
export function changeStart({
  x,
  kind,
}: {
  x: number;
  kind: NodeKind | undefined;
}): number {
  return kind === undefined ? x + 12 : x + 30;
}

/** Where a path of a drawing ends, which is where its arrow has its head. */
function endOf(path: string): { x: number; y: number } {
  let x = 0;
  let y = 0;
  for (const [, command, rest = ""] of path.matchAll(/([A-Z])([^A-Z]*)/g)) {
    const numbers = (rest.match(/-?[\d.]+/g) ?? []).map(Number);
    const last = numbers.at(-1);
    if (last === undefined) {
      continue;
    }
    if (command === "H") {
      x = last;
    } else if (command === "V") {
      y = last;
    } else {
      x = numbers.at(-2) ?? x;
      y = last;
    }
  }
  return { x, y };
}

/** Whether the word over a box goes to its right corner: an arrow's head is at the left one alone. */
export function isWordAtEnd({
  box: { x, y, width },
  kind,
  paths,
}: {
  box: Box;
  kind: NodeKind | undefined;
  paths: string[];
}): boolean {
  const ends = paths.map(endOf);
  function isTaken(start: number): boolean {
    return ends.some(
      (end) =>
        end.x > start - 12 &&
        end.x < start + WORD.width + 12 &&
        end.y > y - WORD.height &&
        end.y < y + 6
    );
  }
  return (
    isTaken(changeStart({ x, kind })) && !isTaken(x + width - 12 - WORD.width)
  );
}
