import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { openRepository } from "../code/repository.ts";

/** What says which versions of its packages a folder is to have, and what an install writes of them. */
const LOCKFILES = [
  "package-lock.json",
  "npm-shrinkwrap.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
  "node_modules/.package-lock.json",
  "node_modules/.pnpm/lock.yaml",
  "node_modules/.yarn-state.yml",
  "node_modules/.yarn-integrity",
  ".pnp.cjs",
];

/** How long an answer holds: Vite asks many times at a start. */
const HOLDS_FOR = 1000;

function foldersUp(folder: string): string[] {
  const above = dirname(folder);
  return above === folder ? [folder] : [folder, ...foldersUp(above)];
}

/** Nothing for a file that is not there, or that somebody else has for themselves. */
function readOrNothing(file: string): string | undefined {
  try {
    return readFileSync(file, "latin1");
  } catch {
    return undefined;
  }
}

/** The names of the packages that a `package.json` asks for. */
function namesIn(text: string | undefined): string[] {
  try {
    const { dependencies, devDependencies } = JSON.parse(text ?? "{}");
    return Object.keys({ ...dependencies, ...devDependencies });
  } catch {
    return [];
  }
}

/** Which package a folder gets by a name: where it is, and its `package.json`, which has its version. */
function packageFor({
  name,
  folder,
}: {
  name: string;
  folder: string;
}): string | undefined {
  for (const each of foldersUp(folder)) {
    const own = join(each, "node_modules", name);
    const text = readOrNothing(join(own, "package.json"));
    if (text !== undefined) {
      return `${realpathSync(own)}\n${text}`;
    }
  }
  return undefined;
}

/**
 * A short text that is another one once an install changed a package that the map's own components may
 * import. It is of what is there, since a lockfile can come with a branch before its packages do, and
 * not every install writes one.
 */
function installedNow({
  folder,
  root,
}: {
  folder: string;
  root: string;
}): string {
  const ofRepository = openRepository(root)
    .files.filter((file) => basename(file) === "package.json")
    .map((file) => dirname(join(root, file)));
  const hash = createHash("sha256");
  for (const each of new Set([...foldersUp(folder), ...ofRepository.sort()])) {
    const names = namesIn(readOrNothing(join(each, "package.json")));
    const found = [
      ...LOCKFILES.map((name) => readOrNothing(join(each, name))),
      ...names.map((name) => packageFor({ name, folder: each })),
    ];
    hash.update(`${each}\n${found.join("\n")}\n`);
  }
  return hash.digest("hex").slice(0, 8);
}

/** `installedNow` for one map, as it is whenever it is asked for. */
export function installedPackages(map: {
  folder: string;
  root: string;
}): () => string {
  let known = "";
  let time = Number.NEGATIVE_INFINITY;
  return () => {
    if (performance.now() - time > HOLDS_FOR) {
      known = installedNow(map);
      time = performance.now();
    }
    return known;
  };
}
