import { basename, dirname, join } from "node:path/posix";
import { isTestFile } from "../code/code-files.ts";
import { withoutComments } from "../code/comments.ts";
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

function depthOf({ path }: Module): number {
  return path === "." ? 0 : path.length;
}

/** The folder a file is of, among those that have a module of their own, or nothing. */
function moduleOf({
  file,
  modules,
}: {
  file: string;
  modules: Module[];
}): Module | undefined {
  return modules
    .filter(({ path }) => path === "." || file.startsWith(`${path}/`))
    .toSorted((first, second) => depthOf(second) - depthOf(first))[0];
}

/** Go's own rule: it builds no folder that starts with `_` or `.`, and no `testdata` or `vendor`. */
function isBuilt(file: string): boolean {
  return !(isTestFile(file) || IS_LEFT_OUT.test(file));
}

/** What a file imports, which stands before all else in it. A script that Go is told to ignore has none. */
function importsIn(text: string): string[] {
  if (/^\/\/go:build ignore\s*$/m.test(text)) {
    return [];
  }
  const code = withoutComments({ text, hasHashComments: false });
  const [head = ""] = code.split(
    /^(?:func|type|var|const|templ|css|script)\b/m,
    1
  );
  return [...head.matchAll(/^import\s*(?:\(([^)]*)\)|(.+))/gm)].flatMap(
    ([, group, single = ""]) =>
      [...(group ?? single).matchAll(/["`]([^"`\n]+)["`]/g)].map(
        ([, path = ""]) => path
      )
  );
}

/** The folder that an import is of, in the repository's own modules, or nothing for another's. */
function folderOf({
  imported,
  modules,
}: {
  imported: string;
  modules: Module[];
}): string | undefined {
  const home = modules
    .filter(
      ({ name }) =>
        name !== "" && (imported === name || imported.startsWith(`${name}/`))
    )
    .toSorted((first, second) => second.name.length - first.name.length)[0];
  return home === undefined
    ? undefined
    : join(home.path, imported.slice(home.name.length + 1));
}

/**
 * The files Go builds, each with its module and what it imports. A page of templ is one, since the
 * code that is made of it is often left out of git.
 */
function builtFiles({
  repository: { files, read },
  modules,
}: {
  repository: Repository;
  modules: Module[];
}): { file: string; module: Module; imports: string[] }[] {
  return files
    .filter((file) => /\.(?:go|templ)$/.test(file) && isBuilt(file))
    .flatMap((file) => {
      const module = moduleOf({ file, modules });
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
      const built = builtFiles({ repository, modules: all });
      return modules.map(({ path, file, name, text }) => {
        const own = built.filter(({ module }) => module.path === path);
        const imported = new Set(own.flatMap(({ imports }) => imports));
        const others = [...imported].flatMap((each) => {
          const folder = folderOf({ imported: each, modules: all });
          const other =
            folder === undefined
              ? undefined
              : moduleOf({ file: `${folder}/`, modules: all });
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
            (library) => !all.some((module) => module.name === library)
          ),
          manifest: file,
        };
      });
    },
  };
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
      const modules = modulesIn(repository);
      const usesByName = new Map<string, Set<string>>();
      for (const { file, imports } of builtFiles({ repository, modules })) {
        const name = nameIn(file);
        if (name === undefined) {
          continue;
        }
        const uses = usesByName.get(name) ?? new Set();
        usesByName.set(name, uses);
        for (const imported of imports) {
          const place = folderOf({ imported, modules });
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
