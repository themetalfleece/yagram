import { isBuiltin } from "node:module";
import { posix } from "node:path";
import { z } from "zod";
import { canImport, isCodeFile, isUnderTests } from "../code/code-files.ts";
import {
  type Alias,
  aliasesOf,
  aliasOf,
  exportsOf,
  longestFirst,
} from "./aliases.ts";
import { folderPath, pathIn } from "./folder-path.ts";
import {
  candidatesOf,
  configuredFile,
  importedFile,
  importsIn,
  isRelative,
  NO_PACKAGE,
  packageOf,
} from "./imports.ts";
import { isOfNuxt, nuxtFoldersIn } from "./nuxt.ts";
import { type IsThere, type Places, placesOf } from "./places.ts";
import type { Repository, Source } from "./source.types.ts";
import {
  componentFor,
  componentsIn,
  NUXT_COMPONENTS,
  namedComponentsIn,
  tagsIn,
} from "./templates.ts";

/** A module of Node that its code has under other names since long, and an ordinary name for a folder. */
const RETIRED = new Set(["constants"]);

/**
 * What an alias stands for: a folder, from the repository's root, or `null` for none of them. With
 * several, each module takes the nearest to it, as where two applications have an alias of one name.
 */
type Given = Record<string, string | string[] | null>;

/** An alias without what stands for the rest of an import: `@` for `@/*`. */
function startOf(alias: string): string {
  return alias.replace(/\/*\*?$/, "");
}

/** The aliases of a call, of which each stands for a folder and what is under it. */
function given({
  aliases,
  isThere,
}: {
  aliases: Given;
  isThere: IsThere;
}): Alias[] {
  return Object.entries(aliases).flatMap(([alias, targets]) => {
    const start = startOf(alias);
    return [targets ?? []].flat().flatMap((target) => {
      const folder = folderPath(target.replace(/\*$/, "")) || ".";
      if (!isThere(folder)) {
        throw new Error(
          `codeFolders is told that ${alias} stands for ${target}, which is not in the repository. Write the folder's path from the repository's root, as in "apps/web/src".`
        );
      }
      return [
        ...aliasOf({ alias: start, target: folder }),
        ...aliasOf({ alias: `${start}/*`, target: `${folder}/*` }),
      ];
    });
  });
}

/** How many folders two paths have in common, from the root on. */
function sharedDepth({ path, other }: { path: string; other: string }): number {
  const names = other.split("/");
  const parts = path.split("/");
  const apart = parts.findIndex((part, index) => part !== names[index]);
  return apart === -1 ? parts.length : apart;
}

/** The given aliases as a module takes them: the longest first, and of one name the nearest to it. */
function nearestFirst({
  told,
  from,
}: {
  told: Alias[];
  from: string;
}): Alias[] {
  return longestFirst(
    told.toSorted(
      (first, second) =>
        sharedDepth({ path: from, other: second.before }) -
        sharedDepth({ path: from, other: first.before })
    )
  );
}

const packageSchema = z.object({
  name: z.string().optional(),
  dependencies: z.record(z.string(), z.unknown()).optional(),
  devDependencies: z.record(z.string(), z.unknown()).optional(),
  optionalDependencies: z.record(z.string(), z.unknown()).optional(),
  peerDependencies: z.record(z.string(), z.unknown()).optional(),
});

/** The package that one with types alone describes: `@acme/ui` for `@types/acme__ui`. */
function typedBy(name: string): string[] {
  const typed = /^@types\/(?:(.+)__)?(.+)$/.exec(name);
  if (typed === null) {
    return [];
  }
  const [, scope, bare = ""] = typed;
  return [scope === undefined ? bare : `@${scope}/${bare}`];
}

type Imported = { path: string; from: string };

/** What the manifests of a repository say of packages. */
type Packages = {
  /** The ones it uses, so that imports of them are of no folder. */
  used: Set<string>;
  /** Where its own are, by their names. */
  homes: Map<string, string>;
  /** What each lets others import, by its name. */
  exports: Map<string, Alias[]>;
};

export function packagesIn(repository: Repository): Packages {
  const { files, read } = repository;
  const exports = new Map<string, Alias[]>();
  const used = new Set<string>();
  const homes = new Map<string, string>();
  for (const file of files) {
    if (posix.basename(file) !== "package.json") {
      continue;
    }
    try {
      const { name, ...lists } = packageSchema.parse(JSON.parse(read(file)));
      if (name !== undefined && !homes.has(name)) {
        homes.set(name, posix.dirname(file));
        exports.set(name, longestFirst(exportsOf({ file, repository })));
      }
      for (const list of Object.values(lists)) {
        for (const dependency of Object.keys(list ?? {})) {
          used.add(dependency);
          for (const typed of typedBy(dependency)) {
            used.add(typed);
          }
        }
      }
    } catch {
      // Whoever reads manifests says what is wrong with one.
    }
  }
  return { used, homes, exports };
}

/** Where an import of a package of the repository leads: to a file of it, or to its folder. */
export function placeInPackage({
  path,
  from,
  packages: { homes, exports },
  places,
}: Imported & { packages: Packages; places: Places }): string | undefined {
  const name = packageOf(path);
  const home = homes.get(name);
  if (home === undefined) {
    return undefined;
  }
  const exported = importedFile({
    path,
    from,
    aliases: exports.get(name) ?? [],
    places,
  });
  if (exported?.isFound === true) {
    return exported.file;
  }
  const rest = path.slice(name.length + 1);
  return (
    [posix.join(home, rest), posix.join(home, "src", rest)].find(
      places.isThere
    ) ?? home
  );
}

/** Whether one of two folders is in the other. */
function isNested([first, second]: [string, string]): boolean {
  return (
    pathIn({ folder: folderPath(first), path: second }) !== undefined ||
    pathIn({ folder: folderPath(second), path: first }) !== undefined
  );
}

/**
 * The folders that explain most of an alias's imports. A single import can fit a folder by chance:
 * `@/components` also fits a part that has `components` of its own.
 */
function guessPlaces({
  imports,
  isThere,
}: {
  imports: Imported[];
  isThere: IsThere;
}): string[] {
  const all = imports.map((each) => candidatesOf({ ...each, isThere }));
  const counts = new Map<string, number>();
  for (const place of all.flat()) {
    counts.set(place, (counts.get(place) ?? 0) + 1);
  }
  function weightOf(place: string): number {
    const isSource = posix.basename(place) === "src";
    return (counts.get(place) ?? 0) + (isSource ? 0.5 : 0);
  }
  // The sort keeps the order of equals, so the farthest goes first.
  const best = all.flatMap((places) =>
    places
      .toReversed()
      .toSorted((first, second) => weightOf(second) - weightOf(first))
      .slice(0, 1)
  );
  return [...new Set(best)].filter(
    (place, _, places) =>
      !places.some(
        (other) =>
          other !== place &&
          isNested([place, other]) &&
          weightOf(other) > weightOf(place)
      )
  );
}

/** Says all of them at once, with what to write: their arrows would be missing without a word. */
function unknownProblem({
  unknown,
  missing,
  isThere,
}: {
  unknown: Map<string, Imported[]>;
  missing: Set<string>;
  isThere: IsThere;
}): string {
  const all = [...unknown].map(([alias, imports]) => {
    const places = guessPlaces({ imports, isThere });
    // An alias can be of a folder with any name. What is under it is then found by all of its path.
    const deep = imports.flatMap(({ path, from }) => {
      const [, ...rest] = path.split("/");
      return rest.length > 1 ? [{ path: ["@", ...rest].join("/"), from }] : [];
    });
    return {
      alias,
      first: imports[0],
      places:
        places.length > 0 ? places : guessPlaces({ imports: deep, isThere }),
    };
  });
  const examples = all.map(({ first }) => `${first?.path} in ${first?.from}`);
  const lacking =
    missing.size > 0 ? ` Git does not have ${[...missing].join(" or ")}.` : "";
  const aliases = all.map(({ alias, places: [place = null, ...others] }) => {
    const value = others.length === 0 ? place : [place, ...others];
    return `"${alias}": ${JSON.stringify(value)}`;
  });
  return `These imports start with an alias that no tsconfig.json or package.json explains, or lead to no file by what it says: ${examples.join(", ")}.${lacking} Tell codeFolders what each stands for, from the repository's root: aliases: { ${aliases.join(", ")} }. That is a guess from which files are there, so compare it with the config of the bundler or the framework. null is for one that stands for no folder of the repository, such as a module of the framework, or a package that no package.json lists.`;
}

/** Counts whether the imports of each given alias lead to something. */
type Tally = Map<string, { found: number; lost: Imported | undefined }>;

function lostProblem({ tally, own }: { tally: Tally; own: Given }) {
  const lost = [...tally].find(([, { found }]) => found === 0);
  if (lost === undefined) {
    return undefined;
  }
  const [alias, { lost: example }] = lost;
  const [written, place] =
    Object.entries(own).find(([each]) => startOf(each) === alias) ?? [];
  return `codeFolders is told that ${written} stands for ${[place ?? ""].flat().join(" or ")}, where none of its imports lead to anything, such as ${example?.path} in ${example?.from}. Give the folder that has them.`;
}

/**
 * Things that are a folder each, such as components, each using the ones its modules import. It
 * reads JavaScript and TypeScript, also in `.vue`, `.svelte` and `.astro` files.
 * `folder` holds them, and `.` is the whole repository. Relative imports are read, those of a package
 * of the repository, and those through an alias of the nearest `tsconfig.json` or `jsconfig.json`, or
 * of the `imports` in a `package.json`. A component that a template of Vue uses with no import, as
 * Nuxt allows, is found by its name; any other thing that a framework imports by itself is not. An
 * import through an index of `folder` itself names no thing, so it is not seen.
 */
export function codeFolders({
  folder: named,
  aliases: own = {},
}: {
  folder: string;
  /**
   * What the aliases of imports stand for, from the repository's root, when none of those files says:
   * `{ "@": "web/src" }`. One that stands for none of its folders, such as a module of the
   * framework, is `null`, and one that several applications have is a list with the folder of each.
   * It fails on an alias that nothing explains.
   */
  aliases?: Given | undefined;
}): Source {
  const folder = folderPath(named);

  /** The thing a path is in, or is. */
  function nameAt(path: string): string | undefined {
    return pathIn({ folder, path })?.split("/")[0];
  }

  return {
    find(repository) {
      const { files, read } = repository;
      const places = placesOf(files);
      const { isThere, isModule } = places;
      const aliasesIn = aliasesOf(repository);
      const told = given({ aliases: own, isThere });
      const starts = Object.keys(own).map(startOf);
      const packages = packagesIn(repository);
      const { used } = packages;
      const unknown = new Map<string, Imported[]>();
      const lacking = new Set<string>();
      const tally: Tally = new Map();

      function startIn(path: string): string | undefined {
        return starts.find(
          (start) => path === start || path.startsWith(`${start}/`)
        );
      }

      /** Whether an import that leads nowhere is of an alias and not of a package. */
      function isAlias({ path, from }: Imported): boolean {
        const isKnown =
          isBuiltin(path) ||
          // As in `virtual:icons`, `astro:content` or an address.
          path.includes(":") ||
          used.has(packageOf(path)) ||
          // As in `import type { Node } from "estree"`.
          used.has(`@types/${packageOf(path)}`) ||
          startIn(path) !== undefined;
        return (
          !isKnown &&
          (NO_PACKAGE.test(path) ||
            // A package that no manifest has, where there are some. It can be an alias with a name
            // like any other, as `ui`.
            (/^[@\w]/.test(path) && used.size > 0) ||
            candidatesOf({ path, from, isThere }).length > 0)
        );
      }

      /** Notes whether a given alias led to a file, by the start it was given with. */
      function count({ path, from, isFound }: Imported & { isFound: boolean }) {
        const start = startIn(path) ?? "";
        const { found = 0, lost } = tally.get(start) ?? {};
        tally.set(start, {
          found: found + (isFound ? 1 : 0),
          lost: isFound ? lost : { path, from },
        });
      }

      /** Where an import leads: by a config, by what the call says, or by a package's name. */
      function placeOf({
        path,
        from,
        aliases,
        nearest,
      }: Imported & { aliases: Alias[]; nearest: Alias[] }) {
        // It wins over a folder of its name, as `events`, that the call does not name.
        const isNamed =
          starts.includes(packageOf(path)) ||
          aliases.some(({ start }) => start === path);
        if (isBuiltin(path) && !RETIRED.has(path) && !isNamed) {
          return undefined;
        }
        const configured = configuredFile({ path, from, aliases, places });
        if (configured?.isFound === true || isRelative(path)) {
          return configured?.file;
        }
        const given = importedFile({
          path,
          from,
          aliases: nearest,
          places,
        });
        const inPackage = placeInPackage({ path, from, packages, places });
        if (given !== undefined && configured === undefined) {
          count({ path, from, isFound: given.isFound });
        }
        if (given?.isFound === true) {
          return given.file;
        }
        if (inPackage !== undefined) {
          return inPackage;
        }
        return configured === undefined ? given?.file : configured.file;
      }

      const usesByName = new Map<string, Set<string>>();
      const inside = files.filter(
        (file) =>
          isCodeFile(file) && pathIn({ folder, path: file })?.includes("/")
      );
      const components = componentsIn({
        files: inside,
        folder,
        isNuxt: isOfNuxt({ folder, uses: used.has("nuxt"), files }),
        nuxtFolders: nuxtFoldersIn(repository),
      });
      // A page of MDX adds what it imports to a thing that has code, and is no thing by itself.
      const withCode = new Set(inside.map(nameAt));
      const pages = files.filter(
        (file) =>
          !isCodeFile(file) &&
          canImport(file) &&
          pathIn({ folder, path: file })?.includes("/") === true &&
          withCode.has(nameAt(file))
      );
      for (const file of [...inside, ...pages]) {
        const name = nameAt(file);
        if (name === undefined) {
          continue;
        }
        const uses = usesByName.get(name) ?? new Set();
        usesByName.set(name, uses);
        if (isUnderTests(pathIn({ folder, path: file }) ?? "")) {
          continue;
        }
        const { aliases, missing } = aliasesIn(posix.dirname(file));
        const nearest = nearestFirst({ told, from: file });
        const text = read(file);
        const imported = used.has("nuxt")
          ? namedComponentsIn({ file, text })
          : [];
        for (const tag of [...tagsIn({ file, text }), ...imported]) {
          const other = nameAt(componentFor({ tag, components }) ?? "");
          if (other !== undefined && other !== name) {
            uses.add(other);
          }
        }
        for (const path of importsIn({ file, text })) {
          if (path === NUXT_COMPONENTS && used.has("nuxt")) {
            continue;
          }
          const place = placeOf({ path, from: file, aliases, nearest });
          if (place === undefined) {
            // The tool that shows a page of MDX has aliases of its own, as `@theme`.
            if (isCodeFile(file) && isAlias({ path, from: file })) {
              const [alias = ""] = path.split("/");
              const imports = unknown.get(alias) ?? [];
              unknown.set(alias, [...imports, { path, from: file }]);
              for (const config of missing) {
                lacking.add(config);
              }
            }
            continue;
          }
          // `db.ts` beside the folder `db` is what `../db` imports, and is no thing.
          const isBeside =
            isModule(place) && !pathIn({ folder, path: place })?.includes("/");
          const other = isBeside ? undefined : nameAt(place);
          if (other !== undefined && other !== name) {
            uses.add(other);
          }
        }
      }
      if (unknown.size > 0) {
        throw new Error(unknownProblem({ unknown, missing: lacking, isThere }));
      }
      const problem = lostProblem({ tally, own });
      if (problem !== undefined) {
        throw new Error(problem);
      }
      return [...usesByName].map(([name, uses]) => ({
        name,
        uses: [...uses].filter((other) => usesByName.has(other)),
      }));
    },
  };
}
