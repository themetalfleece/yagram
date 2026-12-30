/** Where a map was before its folder was moved or renamed. */
import { realpathSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { findRoot, git } from "../code/repository.ts";
import { configIn, hasConfig } from "../config/load-map.ts";

/** A commit that moved a map, and the folder it was in before. */
type Move = { commit: string; from: string };

/** The parts of what git ends with a NUL each. */
function partsOf(said: string): string[] {
  return said.split("\0").map((part) => part.trim());
}

/** The moves of a map, the last one first. A folder that still has a map is another's. */
function movesOf(named: string): Move[] {
  const folder = realpathSync(named);
  const config = configIn(folder);
  if (config === undefined) {
    return [];
  }
  const root = realpathSync(findRoot(folder));
  const parts = partsOf(
    git({
      folder: root,
      args: [
        ...["log", "--follow", "--format=%H", "--name-status", "-z"],
        ...["--no-show-signature", "--diff-filter=R", "HEAD"],
        ...["--", relative(root, config)],
      ],
    })
  );
  const moves: Move[] = [];
  let commit = "";
  for (const [index, part] of parts.entries()) {
    if (/^[\da-f]{40,}$/.test(part)) {
      commit = part;
    } else if (/^R\d+$/.test(part)) {
      // It has how alike the two are, and is followed by the old name and the new one.
      moves.push({ commit, from: join(root, dirname(parts[index + 1] ?? "")) });
    }
  }
  return moves.filter(({ from }) => from !== folder && !hasConfig(from));
}

/** The folders a map was in at earlier commits, the last one first. */
export function earlierFolders(folder: string): string[] {
  return [...new Set(movesOf(folder).map(({ from }) => from))];
}

/**
 * Where the files of a map were before it moved, from `root`, given what they are now. Only what git
 * says moved to them, since the earlier folder can hold an app or its documents too.
 */
export function earlierPaths({
  root,
  folder,
  mapPaths,
}: {
  root: string;
  folder: string;
  mapPaths: string[];
}): string[] {
  const top = realpathSync(findRoot(folder));
  const own = mapPaths.map((path) => join(root, path));
  const earlier = new Set<string>();
  for (const { commit } of movesOf(folder)) {
    const parts = partsOf(
      git({
        folder: top,
        args: ["diff-tree", "-r", "-M", "-z", "--name-status", commit],
      })
    );
    const moved = parts.flatMap((part, index) => {
      const [from, to] = parts.slice(index + 1, index + 3);
      return /^R\d+$/.test(part) && from !== undefined && to !== undefined
        ? [{ from: join(top, from), to: join(top, to) }]
        : [];
    });
    for (const { from, to } of moved) {
      const isOwn =
        earlier.has(to) ||
        own.some((path) => to === path || to.startsWith(path + sep));
      if (isOwn) {
        earlier.add(from);
      }
    }
  }
  return [...earlier].map((path) => relative(root, path).split(sep).join("/"));
}
