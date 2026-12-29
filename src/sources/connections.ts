/**
 * The file that says which file of the repository uses which. `yagram index` writes it from what the
 * indexers of the languages found, and it is committed with the map: then the check needs none of
 * them, a pull request shows what changed in it, and an earlier version of the map has its own.
 */
import type { IndexedFile } from "./scip-index.ts";

/** Where it is unless named, from the repository's root. */
export const CONNECTIONS = "docs/system-map/connections.txt";

const HEAD =
  "# Which file uses which, each under the one that uses it. Written by `yagram index`, not by hand.";

/** The files each one uses. */
export type Connections = Map<string, string[]>;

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

/** Which file uses which, by the symbols they share, of indexes whose paths are from the root. */
export function connectionsIn(indexes: IndexedFile[][]): Connections {
  const inAny = definersIn(indexes.flat());
  const all = new Map<string, Set<string>>();
  for (const files of indexes) {
    const inOwn = definersIn(files);
    for (const { path, uses } of files) {
      // One file can be in the indexes of two languages, or of two parts of a repository.
      const found = all.get(path) ?? new Set();
      all.set(path, found);
      for (const symbol of uses) {
        // Two parts can have files of the same names, and then each means its own. What several
        // files define, such as a namespace, says of none that it is the one used.
        const [file, ...others] = inOwn.get(symbol) ?? inAny.get(symbol) ?? [];
        if (file !== undefined && others.length === 0 && file !== path) {
          found.add(file);
        }
      }
    }
  }
  return new Map(
    [...all]
      .toSorted(([first], [second]) => (first < second ? -1 : 1))
      .map(([path, uses]) => [path, [...uses].toSorted()])
  );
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
