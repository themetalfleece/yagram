import { existsSync, realpathSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import {
  basename,
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from "node:path";
import { pathToFileURL } from "node:url";
import { type Plugin, runnerImport } from "vite";
import { z } from "zod";
import type { MapVersion } from "../changes/compare-maps.ts";
import type { Snapshot } from "../changes/snapshot.ts";
import { checkOutsideServices, servicesIn } from "../check/outside-services.ts";
import type { Claim, TextNow } from "../code/claims.ts";
import {
  describeMap,
  type ItemsById,
  parsedFilesOf,
} from "../code/describe-map.ts";
import { loadGrammars } from "../code/lists/grammars.ts";
import {
  apiAddressesIn,
  findRoot,
  openRepository,
  repositoryOf,
  withoutFolders,
} from "../code/repository.ts";
import { configSchema } from "./config-schema.ts";
import { withFreshPackages } from "./fresh-packages.ts";
import type { MapConfig } from "./map.types.ts";
import type { PageMap } from "./page-map.types.ts";

const CONFIG_NAMES = ["ts", "mts", "js", "mjs"].map(
  (extension) => `map.config.${extension}`
);

/** Where a map lives when no folder is named. */
export const DEFAULT_FOLDER = "docs/system-map";

/** A config that has the shape of one. Its own object is kept, functions and all. */
const moduleSchema = z.object({
  default: z.custom<MapConfig>().superRefine((config, context) => {
    for (const issue of configSchema.safeParse(config).error?.issues ?? []) {
      context.addIssue({ ...issue });
    }
  }),
});

export type LoadedMap = {
  /** The folder of the config, which its paths start from. */
  folder: string;
  /** The root of what it describes: the repository, or the config's `root`. */
  root: string;
  config: MapConfig;
  map: PageMap;
  /** What its sources found, by catalog or list. */
  items: ItemsById;
  /** What it says, with the code that bears it out. */
  claims: Claim[];
  textNow: TextNow;
  problems: string[];
  /** The files that are the map: the config, what it imports, and the files of its look. */
  ownFiles: string[];
};

/** The config file of a folder, if it has one. */
export function configIn(folder: string): string | undefined {
  return CONFIG_NAMES.map((name) => join(folder, name)).find((file) =>
    existsSync(file)
  );
}

/** Whether a folder has a map. */
export function hasConfig(folder: string): boolean {
  return configIn(folder) !== undefined;
}

/** Refuses a path that Vite takes for an address, whose end it cuts off at such a character. */
export function refuseUnreadable(path: string): void {
  refuseCharacter({ path, character: /[#?]/ });
}

/** Refuses a path whose files a browser would ask for under another name. Reading and building work. */
export function refuseUnservable(path: string): void {
  refuseCharacter({ path, character: /%/ });
}

function refuseCharacter({
  path,
  character,
}: {
  path: string;
  character: RegExp;
}): void {
  const [found] = character.exec(path) ?? [];
  if (found !== undefined) {
    throw new Error(
      `${path} has a "${found}" in it, and Vite, which reads and shows the map, can't read files there. Rename that folder, or move the repository.`
    );
  }
}

/**
 * The config file of a folder, or an error that says what to do. The folder is the real one, which
 * git names too, so that a path through a link is not taken for another place.
 */
function findConfig(folder: string): string {
  const found = configIn(folder);
  if (found === undefined) {
    if (existsSync(folder) && !statSync(folder).isDirectory()) {
      throw new Error(
        `${folder} is a file. Name the folder of the map, which is ${dirname(folder)} if this is its config.`
      );
    }
    const isHere = hasConfig(process.cwd());
    throw new Error(
      `No map.config.ts in ${folder}. ${isHere ? "The folder you are in has one: name it, as in `yagram check .`." : "Run it from the repository's root, name the map's folder, or start a map with `yagram init`."}`
    );
  }
  const real = realpathSync(folder);
  refuseUnreadable(real);
  return join(real, basename(found));
}

/**
 * Gives a config the yagram that reads it. The one it would find by itself may be of another
 * version, or not be there: in this package's own repository an earlier commit has no build.
 */
function ownPackage(): Plugin {
  const own = createRequire(import.meta.url);
  return {
    name: "yagram-own-package",
    enforce: "pre",
    resolveId(name) {
      if (name !== "yagram" && !name.startsWith("yagram/")) {
        return null;
      }
      try {
        return { id: pathToFileURL(own.resolve(name)).href, external: true };
      } catch {
        // It has no such module, which the import itself says best.
        return null;
      }
    },
  };
}

/**
 * Takes a map's `flows.ts` for `./flows.js`, also when there is a `flows.js` beside it: a compiler
 * that was run over the map leaves one, and it stays as it was.
 */
function sourceFirst(): Plugin {
  return {
    name: "yagram-source-first",
    enforce: "pre",
    resolveId(name, importer) {
      if (importer === undefined || !/^\.\.?\//.test(name)) {
        return null;
      }
      const by = importer.replace(/\?.*$/, "");
      if (!/\.[mc]?tsx?$/.test(by)) {
        return null;
      }
      const path = join(dirname(by), name);
      const stem = path.replace(/\.jsx?$/, "");
      const sources = [
        path.replace(/\.([mc])js$/, ".$1ts"),
        `${stem}.ts`,
        `${stem}.tsx`,
      ].filter((source) => source !== path);
      return sources.find((file) => existsSync(file)) ?? null;
    },
  };
}

/** Notes each file that is read as a module, before anything can be wrong with it. */
function noteModules(sources: Set<string>): Plugin {
  return {
    name: "yagram:note-modules",
    enforce: "pre",
    load(id) {
      const file = id.replace(/\?.*$/, "");
      if (isAbsolute(file) && existsSync(file)) {
        sources.add(resolve(file));
      }
    },
  };
}

/** Reads a map's config alone, with the modules it imports, which it adds to `sources`. */
export async function loadConfig(
  folder: string,
  sources = new Set<string>()
): Promise<{ file: string; config: MapConfig; dependencies: string[] }> {
  const file = findConfig(resolve(folder));
  const { module, dependencies } = await withFreshPackages({
    note: (read) => sources.add(read),
    read: () =>
      runnerImport(file, {
        root: dirname(file),
        logLevel: "error",
        plugins: [noteModules(sources), ownPackage(), sourceFirst()],
      }),
  }).catch((error: unknown) => {
    throw new Error(
      `${file} cannot be read. ${error instanceof Error ? error.message : error}`
    );
  });
  const parsed = moduleSchema.safeParse(module);
  if (!parsed.success) {
    throw new Error(
      `${file} must export defineMap({ title, ... }) as its default, and that is not as expected:\n${z.prettifyError(parsed.error)}`
    );
  }
  return { file, config: parsed.data.default, dependencies };
}

/** Reads the map of an earlier version, whatever the check would say of it. */
export async function loadSnapshotMap({
  folder,
  snapshot,
}: {
  folder: string;
  snapshot: Snapshot;
}): Promise<MapVersion & { problems: string[] }> {
  const { file, config } = await loadConfig(folder);
  const root = resolve(dirname(file), config.root ?? snapshot.root);
  const prefix = relative(snapshot.root, root).split(sep).join("/");
  const files =
    prefix === ""
      ? snapshot.files
      : snapshot.files
          .filter((path) => path.startsWith(`${prefix}/`))
          .map((path) => path.slice(prefix.length + 1));
  await loadGrammars(parsedFilesOf(config));
  return describeMap({
    config,
    repository: repositoryOf({ root, files }),
  });
}

/**
 * Reads a map's config and the repository it is in, afresh each time. Every file it reads is added to
 * `sources`, also when it fails, since the mistake is in one of them.
 */
export async function loadMap(
  folder: string,
  sources = new Set<string>()
): Promise<LoadedMap> {
  const { file, config, dependencies } = await loadConfig(folder, sources);
  const mapFolder = dirname(file);
  const written = [
    file,
    ...dependencies.map((dependency) => resolve(mapFolder, dependency)),
  ];
  for (const module of written) {
    sources.add(module);
  }
  const root =
    config.root === undefined
      ? findRoot(mapFolder)
      : resolve(mapFolder, config.root);
  const repository = openRepository(root);
  await loadGrammars(parsedFilesOf(config));
  function describe() {
    try {
      const described = describeMap({ config, repository });
      const outside =
        config.system === undefined
          ? []
          : checkOutsideServices({
              system: config.system,
              services: servicesIn({
                repository: withoutFolders(repository),
                addresses: apiAddressesIn(root),
              }),
            });
      return {
        ...described,
        problems: [...described.problems, ...outside],
      };
    } finally {
      for (const read of repository.readFiles) {
        sources.add(join(root, read));
      }
    }
  }
  const { map, items, claims, textNow, problems } = describe();
  const missing = (["icon", "theme", "components"] as const).flatMap(
    (field) => {
      const named = config[field];
      return named === undefined || existsSync(join(mapFolder, named))
        ? []
        : [
            `${field} names ${named}, and there is no such file beside the config.`,
          ];
    }
  );

  const look = [config.icon, config.theme, config.components]
    .filter((named) => named !== undefined)
    .map((named) => join(mapFolder, named));

  return {
    folder: mapFolder,
    root,
    config,
    map,
    items,
    claims,
    textNow,
    problems: [...problems, ...missing],
    ownFiles: [...written, ...look],
  };
}
