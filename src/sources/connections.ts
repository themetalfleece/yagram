/**
 * The file that says which file of the repository uses which. `yagram index` writes it from what the
 * indexers of the languages found, and it is committed with the map: then the check needs none of
 * them, a pull request shows what changed in it, and an earlier version of the map has its own.
 */
import { dirname } from "node:path/posix";
import { pathIn } from "./folder-path.ts";
import type { IndexedFile } from "./scip-index.ts";

/** Where it is unless named, from the repository's root. */
export const CONNECTIONS = "docs/system-map/connections.txt";

const HEAD =
  "# Which file uses which, each under the one that uses it. Written by `yagram index`, not by hand.";

/** The files each one uses. Where only the folder of one is known, it is that, with a slash at its end. */
export type Connections = Map<string, string[]>;

/** A use of what several files define, where neither one of them nor a folder of them all is certain. */
export type Unsettled = { path: string; symbol: string; definers: string[] };

/** The files that define each symbol. */
function definersIn(files: IndexedFile[]): Map<string, Set<string>> {
  const definedIn = new Map<string, Set<string>>();
  for (const { path, defines } of files) {
    for (const symbol of defines) {
      definedIn.set(symbol, (definedIn.get(symbol) ?? new Set()).add(path));
    }
  }
  return definedIn;
}

/** The deepest folder that holds all of these files, or nothing when that is the root. */
function sharedFolder([first = "", ...others]: string[]): string | undefined {
  let folder = dirname(first);
  while (
    folder !== "." &&
    others.some((path) => pathIn({ folder, path }) === undefined)
  ) {
    folder = dirname(folder);
  }
  return folder === "." ? undefined : folder;
}

/** Whether a symbol is a package or a namespace, which SCIP ends with a slash. */
function isNamespace(symbol: string): boolean {
  return symbol.endsWith("/");
}

/**
 * Which file uses which, by the symbols they share, of indexes whose paths are from the root. What
 * several files define, such as a package, says of none that it is the one used, but the folder they
 * are all in is certain. Where they are in several, the use is unsettled.
 */
export function connectionsIn(indexes: IndexedFile[][]): {
  connections: Connections;
  unsettled: Unsettled[];
} {
  const inAny = definersIn(indexes.flat());
  const all = new Map<string, Set<string>>();
  const shared: Unsettled[] = [];
  for (const files of indexes) {
    const inOwn = definersIn(files);
    for (const { path, uses } of files) {
      // One file can be in the indexes of two languages, or of two parts of a repository.
      const found = all.get(path) ?? new Set();
      all.set(path, found);
      for (const symbol of uses) {
        // Two parts can have files of the same names, and then each means its own.
        const definers = [...(inOwn.get(symbol) ?? inAny.get(symbol) ?? [])];
        const [file, ...others] = definers;
        if (others.length > 0) {
          shared.push({ path, symbol, definers });
        } else if (file !== undefined && file !== path) {
          found.add(file);
        }
      }
    }
  }
  const unsettled: Unsettled[] = [];
  const folders: { path: string; folder: string }[] = [];
  for (const use of shared) {
    const { path, symbol, definers } = use;
    const uses = all.get(path);
    const isBeside = definers.every((each) => dirname(each) === dirname(path));
    // Whoever uses a thing of a package mentions the package too, which adds nothing.
    const isKnown =
      isNamespace(symbol) && definers.some((each) => uses?.has(each));
    if (isBeside || isKnown) {
      continue;
    }
    const folder = sharedFolder(definers);
    if (folder === undefined || pathIn({ folder, path }) !== undefined) {
      unsettled.push(use);
    } else {
      folders.push({ path, folder });
    }
  }
  for (const { path, folder } of folders) {
    const uses = all.get(path) ?? new Set();
    if (![...uses].some((used) => used.startsWith(`${folder}/`))) {
      uses.add(`${folder}/`);
    }
  }
  return {
    connections: new Map(
      [...all]
        .toSorted(([first], [second]) => (first < second ? -1 : 1))
        .map(([path, uses]) => [path, [...uses].toSorted()])
    ),
    unsettled,
  };
}

/** Whether a file is one that `yagram index` wrote. */
export function isConnections(text: string): boolean {
  return text.startsWith(HEAD);
}

export function writeConnections(connections: Connections): string {
  const lines = [...connections].flatMap(([path, uses]) => [
    path,
    ...uses.map((used) => `  ${used}`),
  ]);
  return `${[HEAD, ...lines].join("\n")}\n`;
}

export function parseConnections(text: string): Connections {
  const connections: Connections = new Map();
  let uses: string[] = [];
  for (const line of text.split("\n")) {
    if (line.startsWith("  ")) {
      uses.push(line.slice(2));
    } else if (line !== "" && !line.startsWith("#")) {
      uses = [];
      connections.set(line, uses);
    }
  }
  return connections;
}
