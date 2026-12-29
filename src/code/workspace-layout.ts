import { basename } from "node:path/posix";
import { lettersIn } from "../config/letters.ts";
import type { Size } from "../config/map.types.ts";
import type { Workspace } from "../config/page-map.types.ts";
import type { FoundWorkspace } from "../sources/source.types.ts";
import { areInOneCycle, reachByImports } from "./import-cycles.ts";
import { orderRows } from "./row-order.ts";

const WIDTH = 1320;
const MARGIN = 20;
const GAP = 24;
const BOX_HEIGHT = 78;
const ROW_GAP = 90;
/** Two rows of one level hold no arrows between them. */
const WRAP_GAP = 30;
const MOST_IN_ROW = 6;
/** How wide a box gets, unless a name needs more. */
const WIDEST = 300;
/** A letter of a name as it is drawn, and the room on both its sides. */
const LETTER = 9;
const PADDING = 24;

/**
 * The row of each workspace, from the top: under everything that imports it. The members of a circle
 * of imports take a row each, and what the circle imports comes under them all.
 */
function levelsOf(workspaces: FoundWorkspace[]): Map<string, number> {
  const reach = reachByImports(workspaces);
  const levels = new Map<string, number>();

  function levelOf(workspace: FoundWorkspace): number {
    const known = levels.get(workspace.path);
    if (known !== undefined) {
      return known;
    }
    const circle = workspaces.filter(
      ({ path }) =>
        path === workspace.path ||
        areInOneCycle({ reach, paths: [path, workspace.path] })
    );
    const importers = workspaces.filter(
      (other) =>
        !circle.includes(other) &&
        circle.some(({ path }) => other.imports.includes(path))
    );
    const top = Math.max(-1, ...importers.map(levelOf)) + 1;
    for (const [index, { path }] of circle.entries()) {
      levels.set(path, top + index);
    }
    return top + circle.indexOf(workspace);
  }

  for (const workspace of workspaces) {
    levelOf(workspace);
  }
  return levels;
}

/** What the page calls a workspace: the name of its folder, unless its source says another. */
export function titleOf({ path, title }: FoundWorkspace): string {
  return title ?? basename(path);
}

/** The width that the longest name of a row needs. */
function widthFor(members: FoundWorkspace[]): number {
  const longest = Math.max(...members.map((each) => lettersIn(titleOf(each))));
  return longest * LETTER + PADDING;
}

/** How many fit in one row with their names inside their boxes. */
function mostInRow(members: FoundWorkspace[]): number {
  const fitting = Math.floor(
    (WIDTH - 2 * MARGIN + GAP) / (widthFor(members) + GAP)
  );
  return Math.min(MOST_IN_ROW, Math.max(1, fitting));
}

/** The rows from the top: a level is one, or more when it is long. */
function rowsOf(
  workspaces: FoundWorkspace[]
): { isLevelEnd: boolean; members: FoundWorkspace[] }[] {
  const levels = levelsOf(workspaces);
  return [...new Set(levels.values())]
    .toSorted((first, second) => first - second)
    .flatMap((level) => {
      const members = workspaces.filter(
        ({ path }) => levels.get(path) === level
      );
      const most = mostInRow(members);
      const count = Math.ceil(members.length / most);
      return Array.from({ length: count }, (_, index) => ({
        isLevelEnd: index === count - 1,
        members: members.slice(index * most, (index + 1) * most),
      }));
    });
}

/** Puts every workspace in a row under the ones that import it, and says how large that is. */
export function arrangeWorkspaces(workspaces: FoundWorkspace[]): {
  arranged: Workspace[];
  size: Size;
} {
  const rows = rowsOf(workspaces);
  const ordered = orderRows(rows.map(({ members }) => members));
  const arranged: Workspace[] = [];
  let y = MARGIN;

  for (const [index, row] of ordered.entries()) {
    const room = (WIDTH - 2 * MARGIN - GAP * (row.length - 1)) / row.length;
    const width = Math.min(room, Math.max(WIDEST, widthFor(row)));
    const left = (WIDTH - width * row.length - GAP * (row.length - 1)) / 2;
    for (const [position, workspace] of row.entries()) {
      const { path, description, imports, libraries } = workspace;
      arranged.push({
        path,
        title: titleOf(workspace),
        summary: [],
        box: {
          x: Math.round(left + position * (width + GAP)),
          y,
          width: Math.floor(width),
          height: BOX_HEIGHT,
        },
        description: description ?? "",
        imports: imports.toSorted(),
        libraries: libraries.toSorted(),
      });
    }
    y += BOX_HEIGHT + (rows[index]?.isLevelEnd === true ? ROW_GAP : WRAP_GAP);
  }
  return {
    arranged,
    size: { width: WIDTH, height: Math.max(y - ROW_GAP + MARGIN, BOX_HEIGHT) },
  };
}
