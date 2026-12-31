import { basename, dirname, join } from "node:path/posix";
import { isTestFile } from "../code/code-files.ts";
import { folderPath, pathIn } from "./folder-path.ts";
import { pathsByName } from "./paths-by-name.ts";
import type {
  FoundWorkspace,
  Repository,
  Source,
  WorkspaceSource,
} from "./source.types.ts";

type Module = {
  path: string;
  file: string;
  /** Empty for one that only keeps a folder out of the module around it, as `web/go.mod` can. */
  name: string;
  text: string;
};

/** Folders in which Go looks for nothing. */
const IS_LEFT_OUT = /(?:^|\/)(?:[_.][^/]*|testdata|vendor)\//;

/** The modules of a repository, by their `go.mod`. */
function modulesIn({ files, read }: Repository): Module[] {
  return files
    .filter((file) => /(?:^|\/)go\.mod$/.test(file))
    .map((file) => {
      const text = read(file);
      const name = /^module\s+["`]?([^\s"`]+)/m.exec(text)?.[1] ?? "";
      // Go takes an empty one, and looks for none where it builds nothing.
      const isEmpty = /^(?:\s|\/\/.*)*$/.test(text);
      if (name === "" && !isEmpty && !IS_LEFT_OUT.test(file)) {
        throw new Error(
          `${file} names no module. Its first line is \`module\` and a name.`
        );
      }
      return { path: dirname(file), file, name, text };
    });
}

/** The modules by their folders, and by their names. */
type Known = { byPath: Map<string, Module>; byName: Map<string, Module> };

function knownIn(modules: Module[]): Known {
  return {
    byPath: new Map(modules.map((module) => [module.path, module])),
    // Of two with one name, the first.
    byName: new Map(
      modules
        .filter(({ name }) => name !== "")
        .toReversed()
        .map((module) => [module.name, module])
    ),
  };
}

/** The module a file is of, whose folder is the nearest over it, or nothing. */
function moduleOf({
  file,
  known: { byPath },
}: {
  file: string;
  known: Known;
}): Module | undefined {
  let folder = dirname(file);
  while (folder !== "." && !byPath.has(folder)) {
    folder = dirname(folder);
  }
  return byPath.get(folder);
}

/**
 * The modules of the repository that a `go.mod` puts in the place of others, by the names it imports
 * them by. Such a one can call itself otherwise, as a copy of another's code does.
 */
function replacedIn({
  module: { path, text },
  known: { byPath },
}: {
  module: Module;
  known: Known;
}): Map<string, Module> {
  const lines = text.matchAll(
    /^[ \t]*(?:replace[ \t]+)?["`]?([^\s/"`(][^\s"`]*)["`]?(?:[ \t]+v\S+)?[ \t]*=>[ \t]*["`]?(\.\.?(?:\/[^\s"`]*)?)/gm
  );
  return new Map(
    [...lines].flatMap(([, name = "", place = ""]): [string, Module][] => {
      const module = byPath.get(join(path, place).replace(/(?<=.)\/$/, ""));
      return module === undefined ? [] : [[name, module]];
    })
  );
}

/** Go's own rule: it builds no folder that starts with `_` or `.`, and no `testdata` or `vendor`. */
function isBuilt(file: string): boolean {
  return !(isTestFile(file) || IS_LEFT_OUT.test(file));
}

/** The parts of Go's code before its first declaration: a comment, a string, a word or a sign. */
const PARTS =
  /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"([^"\n]*)"|`([^`]*)`|([\w\p{L}]+)|[()]/gu;

/** What starts a declaration, also in a page of templ. */
const DECLARES = new Set([
  "func",
  "type",
  "var",
  "const",
  "templ",
  "css",
  "script",
]);

/**
 * What a file imports, which stands before all else in it. No more of it is read, since what follows
 * can be a string of many megabytes. A script that Go is told to ignore has none.
 */
function importsIn(text: string): string[] {
  if (/^\/\/go:build ignore\s*$/m.test(text)) {
    return [];
  }
  const imported: string[] = [];
  let place: "outside" | "import" | "group" = "outside";
  let last = "";
  for (const [part, quoted, raw, word] of text.matchAll(PARTS)) {
    const path = quoted ?? raw;
    if (path !== undefined && place !== "outside") {
      imported.push(path);
      place = place === "group" ? "group" : "outside";
    } else if (part === "(" && place === "import") {
      place = "group";
    } else if (part === ")") {
      place = "outside";
    } else if (word !== undefined && place === "outside") {
      // A package can be called `css`.
      if (DECLARES.has(word) && last !== "package") {
        break;
      }
      place = word === "import" ? "import" : "outside";
      last = word;
    }
  }
  return imported;
}

/** The folder that an import is of, in the repository's own modules, or nothing for another's. */
function folderOf({
  imported,
  replaced,
  known: { byName },
}: {
  imported: string;
  /** What stands in the place of others for the module that imports it. */
  replaced: Map<string, Module>;
  known: Known;
}): string | undefined {
  // The longest name that fits, as Go takes it.
  for (let name = imported; name !== "."; name = dirname(name)) {
    const home = replaced.get(name) ?? byName.get(name);
    if (home !== undefined) {
      return join(home.path, imported.slice(name.length + 1));
    }
    if (name === dirname(name)) {
      break;
    }
  }
  return undefined;
}

/**
 * The files Go builds, each with its module and what it imports. A page of templ is one, since the
 * code that is made of it is often left out of git.
 */
function builtFiles({
  repository: { files, read },
  known,
}: {
  repository: Repository;
  known: Known;
}): { file: string; module: Module; imports: string[] }[] {
  return files
    .filter((file) => /\.(?:go|templ)$/.test(file) && isBuilt(file))
    .flatMap((file) => {
      const module = moduleOf({ file, known });
      return module === undefined
        ? []
        : [{ file, module, imports: importsIn(read(file)) }];
    });
}

/** The modules a `go.mod` requires for its own code, and not for that of another it requires. */
function requiredIn(text: string): string[] {
  const blocks = text.matchAll(/^require\s*(?:\(([\s\S]*?)^\s*\)|(.+))/gm);
  return [...blocks]
    .flatMap(([, group, single = ""]) => (group ?? single).split("\n"))
    .filter((line) => !line.includes("// indirect"))
    .flatMap((line) => /^\s*([^\s/][^\s]*)\s+v\d/.exec(line)?.[1] ?? []);
}

/** The comment right above a line of Go, without its slashes, up to its first empty line. */
function commentAbove({
  text,
  line,
}: {
  text: string;
  line: RegExp;
}): string | undefined {
  const lines = text.split("\n");
  const at = lines.findIndex((each) => line.test(each));
  const above = lines.slice(0, Math.max(at, 0));
  const start = above.findLastIndex((each) => !each.startsWith("//")) + 1;
  const words = above
    .slice(start)
    .map((each) => each.replace(/^\/\/ ?/, "").trim());
  const end = words.indexOf("");
  return words.slice(0, end === -1 ? undefined : end).join(" ") || undefined;
}

/**
 * Every module of a repository of Go, and which others the code of each imports. It is described by
 * the comment above `module` in its `go.mod`, or by that of its package. A module at the repository's
 * root is one of them. `isShown` leaves some out, such as one that holds tools.
 */
export function goModules({
  isShown = () => true,
}: {
  isShown?: ((path: string) => boolean) | undefined;
} = {}): WorkspaceSource {
  return {
    find(repository): FoundWorkspace[] {
      const all = modulesIn(repository);
      const modules = all.filter(
        ({ path, file, name }) =>
          name !== "" && !IS_LEFT_OUT.test(file) && isShown(path)
      );
      const shown = new Set(modules.map(({ path }) => path));
      pathsByName(modules);
      const known = knownIn(all);
      const built = Map.groupBy(
        builtFiles({ repository, known }),
        ({ module }) => module.path
      );
      return modules.map((module) => {
        const { path, file, name, text } = module;
        const own = built.get(path) ?? [];
        const replaced = replacedIn({ module, known });
        const imported = new Set(own.flatMap(({ imports }) => imports));
        const others = [...imported].flatMap((each) => {
          const folder = folderOf({ imported: each, replaced, known });
          const other =
            folder === undefined
              ? undefined
              : moduleOf({ file: `${folder}/.`, known });
          return other === undefined ||
            other.path === path ||
            !shown.has(other.path)
            ? []
            : [other.path];
        });
        const packages = own
          .filter((each) => dirname(each.file) === path)
          .map((each) =>
            commentAbove({
              text: repository.read(each.file),
              line: /^package\s/,
            })
          );
        return {
          path,
          // The end of a name can be the module's major version.
          title:
            path === "." ? basename(name.replace(/\/v\d+$/, "")) : undefined,
          description:
            commentAbove({ text, line: /^module\s/ }) ??
            packages.find((each) => each !== undefined),
          imports: [...new Set(others)],
          libraries: requiredIn(text).filter(
            (library) => !(known.byName.has(library) || replaced.has(library))
          ),
          manifest: file,
        };
      });
    },
  };
}

/** The folders of the repository that each of these files of Go imports, tests and all else left out. */
export function goImportsOf({
  repository,
  of,
}: {
  repository: Repository;
  of: string[];
}): Map<string, string[]> {
  const asked = new Set(of.filter((file) => /\.(?:go|templ)$/.test(file)));
  if (asked.size === 0) {
    return new Map();
  }
  const { files, read } = repository;
  const known = knownIn(modulesIn(repository));
  const built = builtFiles({
    repository: {
      ...repository,
      files: files.filter((file) => asked.has(file)),
      read,
    },
    known,
  });
  return new Map(
    built.map(({ file, module, imports }) => {
      const replaced = replacedIn({ module, known });
      const folders = imports.flatMap(
        (imported) => folderOf({ imported, replaced, known }) ?? []
      );
      return [file, folders.filter((folder) => folder !== dirname(file))];
    })
  );
}

/**
 * Things that are a folder each in Go, such as the packages under `internal`, each using the ones its
 * files import. `folder` holds them, and `.` is the whole repository. A package whose files stand
 * beside those folders, such as the one at the root, is none of them, and neither are the folders
 * further in. The name of an import is where it is, so nothing has to be installed. Tests do not
 * count, and code for any system does. One that is imported is there also when git has none of its
 * files, as with code that a tool makes.
 */
export function goFolders({ folder: named }: { folder: string }): Source {
  const folder = folderPath(named);

  /** The thing a path is in. A file beside the folders is in none, as is the package at the root. */
  function nameIn(path: string): string | undefined {
    const [name, ...rest] = pathIn({ folder, path })?.split("/") ?? [];
    return rest.length === 0 || name === "." ? undefined : name;
  }

  return {
    find(repository) {
      const known = knownIn(modulesIn(repository));
      const replacedBy = new Map(
        [...known.byPath.values()].map((module) => [
          module,
          replacedIn({ module, known }),
        ])
      );
      const usesByName = new Map<string, Set<string>>();
      for (const { file, module, imports } of builtFiles({
        repository,
        known,
      })) {
        const replaced = replacedBy.get(module) ?? new Map();
        const name = nameIn(file);
        if (name === undefined) {
          continue;
        }
        const uses = usesByName.get(name) ?? new Set();
        usesByName.set(name, uses);
        for (const imported of imports) {
          const place = folderOf({ imported, replaced, known });
          const other = place === undefined ? undefined : nameIn(`${place}/`);
          if (other !== undefined && other !== name) {
            uses.add(other);
          }
        }
      }
      const imported = [...usesByName.values()].flatMap((uses) => [...uses]);
      return [...new Set([...usesByName.keys(), ...imported])].map((name) => ({
        name,
        uses: [...(usesByName.get(name) ?? [])],
      }));
    },
  };
}
