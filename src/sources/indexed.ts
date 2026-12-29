import { isTestFile } from "../code/code-files.ts";
import { CONNECTIONS, parseConnections } from "./connections.ts";
import { folderPath, pathIn } from "./folder-path.ts";
import { rustTestFiles } from "./rust-tests.ts";
import type { Source } from "./source.types.ts";

/** The languages in which a file is a module by itself. In Go or Java that is a folder. */
const IS_MODULE = /\.(?:rs|py|rb|exs?|dart|php|[cm]?[jt]sx?)$/;
/** The files that stand for the folder they are in. */
const IS_FOLDER = /^(?:lib|mod)\.rs$|^__\w+__\.py$|^index\.\w+$/;

/**
 * Things that are a folder each, in any language, each using the ones its files use, by the file
 * that `yagram index` writes. `folder` holds them, and `.` is the whole repository. Where a file is a
 * module by itself, as in Rust and Python, one beside the folders is such a thing too, together with
 * the folder of its name. A folder that no index knew is found too, using none.
 */
export function indexedFolders({
  folder: named,
  connections: file = CONNECTIONS,
  isCode: isCodeGiven,
}: {
  folder: string;
  /** The file `yagram index` wrote, from the map's root. The command prints it when it is not the usual one. */
  connections?: string | undefined;
  /** Whose uses count: every file but tests, by the names each language gives them, unless given. */
  isCode?: ((file: string) => boolean) | undefined;
}): Source {
  const folder = folderPath(named);

  /** The thing a file is in. One beside the folders is one only where a file is a module. */
  function nameOf(path: string): string | undefined {
    const [first = "", ...rest] = pathIn({ folder, path })?.split("/") ?? [];
    if (rest.length > 0) {
      return first;
    }
    return IS_MODULE.test(first) && !IS_FOLDER.test(first)
      ? first.replace(/\.[^.]+$/, "")
      : undefined;
  }

  return {
    find(repository) {
      const { files, read } = repository;
      if (!files.includes(file)) {
        throw new Error(
          `There is no ${file}. Have the indexer of each language write an index, and run \`yagram index\`. It says so when its file is somewhere else, which \`connections\` then names.`
        );
      }
      const connections = parseConnections(read(file));
      const there = new Set(files);
      const gone = [...connections.keys()].filter((path) => !there.has(path));
      if (gone.length > 0) {
        throw new Error(
          `${file} is of an earlier version of the code: it has ${gone.slice(0, 3).join(", ")}, which ${gone.length === 1 ? "is" : "are"} gone. Make the indexes anew, and run \`yagram index\`.`
        );
      }
      // Of the kinds of files that are indexed. A folder of pictures is no such thing.
      const kinds = new Set([...connections.keys()].map(endingOf));
      const ofTests =
        isCodeGiven === undefined ? rustTestFiles(repository) : undefined;
      const isCode =
        isCodeGiven ?? ((path) => !(isTestFile(path) || ofTests?.has(path)));
      const usesByName = new Map<string, Set<string>>();
      for (const path of files) {
        const name = nameOf(path);
        if (name === undefined || !kinds.has(endingOf(path)) || !isCode(path)) {
          continue;
        }
        const uses = usesByName.get(name) ?? new Set();
        usesByName.set(name, uses);
        for (const used of connections.get(path) ?? []) {
          const other = nameOf(used);
          if (other !== undefined && other !== name) {
            uses.add(other);
          }
        }
      }
      return [...usesByName].map(([name, uses]) => ({
        name,
        uses: [...uses].filter((other) => usesByName.has(other)),
      }));
    },
  };
}

function endingOf(path: string): string {
  return /\.[^./]+$/.exec(path)?.[0] ?? "";
}
