import { posix } from "node:path";
import { z } from "zod";
import { withoutComments } from "../code/comments.ts";
import { folderPath, pathIn } from "./folder-path.ts";
import type { Repository } from "./source.types.ts";

/**
 * What an import can start with that stands for a place, such as `@/` for `src/`. What follows it in
 * the import stands between `before` and `after`.
 */
export type Alias = {
  /** Empty for a folder whose own names imports can start with. */
  start: string;
  before: string;
  /** What comes after the name: `/src` for `packages/ui/src`. */
  after: string;
  /** Whether it stands for one module alone and not for what is under it. */
  isWhole: boolean;
  /** The folder whose modules alone have it, when a config over that folder refers to its config. */
  within?: string | undefined;
  /** The folder of the config that a module has it by. */
  by?: string | undefined;
};

/** The aliases some configs set, and the configs they extend that git does not have. */
type Found = { aliases: Alias[]; missing: string[] };

const NOTHING: Found = { aliases: [], missing: [] };

const configSchema = z.object({
  extends: z.union([z.string(), z.array(z.string())]).optional(),
  references: z.array(z.object({ path: z.string() })).optional(),
  compilerOptions: z
    .object({
      baseUrl: z.string().optional(),
      paths: z.record(z.string(), z.array(z.string())).optional(),
    })
    .optional(),
});

/** The last holds what the others of a repository with many projects extend. */
const NAMES = ["tsconfig.json", "jsconfig.json", "tsconfig.base.json"];

/** How many configs may name one another, so that a circle ends. */
const MOST_IN_A_ROW = 5;

type Reading = { file: string; repository: Repository };

/** The config in a file, which may hold comments and commas at the end of a list. */
function readConfig({ file, repository }: Reading) {
  const text = withoutComments({
    text: repository.read(file),
    hasHashComments: false,
  }).replace(/,(?=\s*[}\]])/g, "");
  try {
    return configSchema.safeParse(JSON.parse(text)).data;
  } catch {
    return undefined;
  }
}

/** An alias as configs write it: `@/*` for `./src/*`, or `@lib` for one module. */
export function aliasOf({
  alias: written,
  target,
}: {
  alias: string;
  target: string;
}): Alias[] {
  // One can add the ending of the files, or their index: `./src/*.ts`.
  const alias = written.replace(/\*\.\w+$/, "*");
  const isWhole = !alias.endsWith("*");
  const [before = "", after] = target.split("*");
  // A star on one side alone is for no place.
  return isWhole === (after !== undefined)
    ? []
    : [
        {
          start: alias.replace(/\*$/, ""),
          before,
          after: (after ?? "").replace(/(?:\/index)?(?:\.d)?\.\w+$/, ""),
          isWhole,
        },
      ];
}

function allOf(found: Found[]): Found {
  return {
    aliases: found.flatMap(({ aliases }) => aliases),
    missing: found.flatMap(({ missing }) => missing),
  };
}

/** The file a config names another by: `../base`, or a folder with one. */
function configAt({
  path,
  files,
}: {
  path: string;
  files: string[];
}): string | undefined {
  return [path, `${path}.json`, posix.join(path, "tsconfig.json")].find(
    (file) => files.includes(file)
  );
}

/** A path in a config, which can be from the folder of the config that is read first. */
function placeFrom({
  folder,
  path,
  start,
}: {
  folder: string;
  path: string;
  start: string;
}): string {
  const inStart = /^\$\{configDir\}(.*)$/.exec(path)?.[1];
  return inStart === undefined
    ? posix.join(folder, path)
    : posix.join(start, inStart);
}

/** What a config says of imports, with places from the repository's root. */
type Options = {
  baseUrl: string | undefined;
  /** The aliases as written, and the folder of the config that has them. */
  paths: { in: string; aliases: Record<string, string[]> } | undefined;
  missing: string[];
};

/** A config's own options over those of the ones it extends, of which the last one counts most. */
function optionsOf({
  file,
  repository,
  depth,
  start,
}: Reading & {
  depth: number;
  /** The folder of the config that is read first. */
  start: string;
}): Options {
  const config =
    depth > MOST_IN_A_ROW ? undefined : readConfig({ file, repository });
  const folder = posix.dirname(file);
  const extended = [config?.extends ?? []]
    .flat()
    .filter((path) => path.startsWith("."))
    .map((path): Options => {
      const named = posix.join(folder, path);
      const other = configAt({ path: named, files: repository.files });
      return other === undefined
        ? { baseUrl: undefined, paths: undefined, missing: [named] }
        : optionsOf({ file: other, repository, depth: depth + 1, start });
    });
  const { baseUrl, paths } = config?.compilerOptions ?? {};
  const own: Options = {
    baseUrl:
      baseUrl === undefined
        ? undefined
        : placeFrom({ folder, path: baseUrl, start }),
    paths: paths === undefined ? undefined : { in: folder, aliases: paths },
    missing: [],
  };
  const all = [...extended, own];
  return {
    baseUrl: all.findLast((each) => each.baseUrl !== undefined)?.baseUrl,
    paths: all.findLast((each) => each.paths !== undefined)?.paths,
    missing: all.flatMap(({ missing }) => missing),
  };
}

/** What a config that is referred to says, which holds for its own folder. */
function aliasesWithin({
  folder,
  found: { aliases, missing },
}: {
  folder: string;
  found: Found;
}): Found {
  return {
    aliases: aliases.map((alias) => ({
      ...alias,
      within: alias.within ?? folder,
    })),
    missing,
  };
}

/** The aliases of a config, and those of the ones it refers to, as one split by program does. */
function aliasesIn({
  file,
  repository,
  depth = 0,
}: Reading & { depth?: number }): Found {
  if (depth > MOST_IN_A_ROW) {
    return NOTHING;
  }
  const start = posix.dirname(file);
  const { baseUrl, paths, missing } = optionsOf({
    file,
    repository,
    depth,
    start,
  });
  const own = Object.entries(paths?.aliases ?? {}).flatMap(([alias, targets]) =>
    targets.flatMap((target) =>
      aliasOf({
        alias,
        target: placeFrom({
          folder: baseUrl ?? paths?.in ?? ".",
          path: target,
          start,
        }),
      })
    )
  );
  const names =
    baseUrl === undefined
      ? []
      : [{ start: "", before: `${baseUrl}/`, after: "", isWhole: false }];
  const { references = [] } = readConfig({ file, repository }) ?? {};
  const referred = references.map(({ path }) => {
    const named = posix.join(start, path);
    const other = configAt({ path: named, files: repository.files });
    return other === undefined
      ? { aliases: [], missing: [named] }
      : aliasesWithin({
          folder: posix.dirname(other),
          found: aliasesIn({ file: other, repository, depth: depth + 1 }),
        });
  });
  return allOf([
    {
      aliases: [...own, ...names].map((alias) => ({ ...alias, by: start })),
      missing: paths === undefined ? missing : [],
    },
    ...referred,
  ]);
}

const manifestSchema = z.object({
  name: z.string().optional(),
  imports: z.record(z.string(), z.unknown()).optional(),
  exports: z.unknown().optional(),
});

/** The places an import leads to, which can depend on who asks: `{ "default": "./src/*" }`. */
function placesIn(target: unknown): string[] {
  if (typeof target === "string") {
    return target.startsWith("./") ? [target] : [];
  }
  return typeof target === "object" && target !== null
    ? Object.values(target).flatMap(placesIn)
    : [];
}

function readManifest({ file, repository }: Reading) {
  try {
    return manifestSchema.safeParse(JSON.parse(repository.read(file))).data;
  } catch {
    // Whoever reads manifests says what is wrong with one.
    return undefined;
  }
}

/** Files that only declare types, which say less of where the code is than the code. */
const DECLARATIONS = /\.d\.[cm]?ts$/;

/** Aliases as a manifest writes them, with places from its folder. */
function aliasesFrom({
  file,
  entries,
}: {
  file: string;
  entries: [string, unknown][];
}): Alias[] {
  return entries.flatMap(([alias, target]) =>
    placesIn(target)
      .sort(
        (one, other) =>
          Number(DECLARATIONS.test(one)) - Number(DECLARATIONS.test(other))
      )
      .flatMap((place) =>
        aliasOf({ alias, target: posix.join(posix.dirname(file), place) })
      )
  );
}

/** The aliases a manifest sets for its own package, such as `#page/*`. */
function importsOf(reading: Reading): Alias[] {
  const { imports = {} } = readManifest(reading) ?? {};
  return aliasesFrom({ file: reading.file, entries: Object.entries(imports) });
}

/** What others import from a package by its `exports`: `@acme/ui/utils` for `./src/lib/utils.ts`. */
export function exportsOf(reading: Reading): Alias[] {
  const { name, exports } = readManifest(reading) ?? {};
  if (name === undefined || typeof exports !== "object" || exports === null) {
    return [];
  }
  const entries = Object.entries(exports)
    .filter(([path]) => path.startsWith("./"))
    .map(([path, target]): [string, unknown] => [
      `${name}${path.slice(1)}`,
      target,
    ]);
  return aliasesFrom({ file: reading.file, entries });
}

/** Aliases in the order to try them: `@/ui/` says more than `@/`. */
export function longestFirst(aliases: Alias[]): Alias[] {
  return aliases.toSorted(
    (first, second) => second.start.length - first.start.length
  );
}

/** Finds what the files over a folder say, from the nearest that says something. */
function nearest({
  names,
  files,
  read,
}: {
  names: string[];
  files: Set<string>;
  read: (file: string) => Found;
}): (folder: string) => Found {
  const known = new Map<string, Found>();

  /** What the files in a folder say, for the modules of any folder under it. */
  function readIn(folder: string): Found {
    const before = known.get(folder);
    if (before !== undefined) {
      return before;
    }
    const found = allOf(
      names
        .map((name) => posix.join(folder, name))
        .filter((file) => files.has(file))
        .map(read)
    );
    known.set(folder, found);
    return found;
  }

  return (from) => {
    for (let folder = from; ; folder = posix.dirname(folder)) {
      const { aliases, missing } = readIn(folder);
      const own = aliases.filter(
        ({ within }) =>
          within === undefined ||
          pathIn({ folder: folderPath(within), path: `${from}/` }) !== undefined
      );
      const isSilent = own.length + missing.length === 0;
      if (!isSilent || folder === ".") {
        return { aliases: own, missing };
      }
    }
  };
}

/**
 * Finds the aliases that imports in a folder can start with, the longest first: those of the nearest
 * `tsconfig.json` or `jsconfig.json` that sets some, and those of the nearest `package.json` that does.
 */
export function aliasesOf(repository: Repository): (folder: string) => Found {
  const files = new Set(repository.files);
  const ofConfigs = nearest({
    names: NAMES,
    files,
    read: (file) => aliasesIn({ file, repository }),
  });
  const ofPackages = nearest({
    names: ["package.json"],
    files,
    read: (file) => ({ aliases: importsOf({ file, repository }), missing: [] }),
  });
  const known = new Map<string, Found>();
  return (folder) => {
    const before = known.get(folder);
    if (before !== undefined) {
      return before;
    }
    const { aliases, missing } = allOf([ofConfigs(folder), ofPackages(folder)]);
    const found = { aliases: longestFirst(aliases), missing };
    known.set(folder, found);
    return found;
  };
}
