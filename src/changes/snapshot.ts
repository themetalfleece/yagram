/** An earlier version of a repository, in a folder of its own for as long as it is read. */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { devNull, tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, sep } from "node:path";
import { setImmediate } from "node:timers/promises";
import { git, sparseFilesOf } from "../code/repository.ts";

const SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

export type Snapshot = {
  /** The folder with the files. */
  root: string;
  /** Every file of the commit, from the root. */
  files: string[];
};

/**
 * The commit a branch left `base` at, which is what a pull request is compared with, so that what
 * `base` gained since is no change of the branch.
 */
export function forkPoint({
  root,
  base,
}: {
  root: string;
  base: string;
}): string {
  // A name that starts with a hyphen would be read as an option.
  if (base.startsWith("-")) {
    throw new Error(`${base} is no commit.`);
  }
  try {
    return git({ folder: root, args: ["merge-base", base, "HEAD"] }).trim();
  } catch (error) {
    throw new Error(
      `${base} is no commit here, or shares no history with this branch. Check the name, and in a shallow clone fetch more. ${error instanceof Error ? error.message : ""}`.trim()
    );
  }
}

/**
 * Lets modules in the snapshot find the packages that are installed beside the real ones: in each
 * folder with a manifest, and in those from the map's up to the root.
 */
function linkPackages({
  root,
  snapshot,
  folder,
  files,
}: {
  root: string;
  snapshot: string;
  folder: string;
  files: string[];
}): void {
  const path = relative(root, folder);
  if (path.startsWith("..") || isAbsolute(path)) {
    throw new Error(`${folder} is not in ${root}.`);
  }
  const names = path.split(sep);
  const folders = new Set([
    ".",
    ...names.map((_, index) => join(...names.slice(0, index + 1))),
    ...files
      .filter((file) => basename(file) === "package.json")
      .map((file) => dirname(file)),
  ]);
  for (const each of folders) {
    const installed = join(root, each, "node_modules");
    const link = join(snapshot, each, "node_modules");
    if (existsSync(installed) && !existsSync(link)) {
      mkdirSync(dirname(link), { recursive: true });
      symlinkSync(installed, link, "junction");
    }
  }
}

/**
 * Settings for git to write files as they are stored, and to compare them so. A hook or a filter of the user's, such as
 * Git LFS, could change something, download or fail.
 */
export function plainSettings(root: string): string[] {
  const names = git({
    folder: root,
    args: ["config", "--null", "--name-only", "--list"],
  }).split("\0");
  const filters = new Set(
    names.flatMap((name) => /^filter\..+(?=\.)/.exec(name)?.[0] ?? [])
  );
  return [
    `core.hooksPath=${devNull}`,
    ...[...filters].flatMap((filter) => [
      `${filter}.clean=`,
      `${filter}.smudge=`,
      `${filter}.process=`,
      `${filter}.required=false`,
    ]),
  ].flatMap((setting) => ["-c", setting]);
}

/**
 * Writes the files of `revision` to a temporary folder, gives it to `use`, and deletes it. It has
 * an index of its own, so the repository's index and working tree stay as they are.
 */
export async function withSnapshot<Result>({
  root,
  revision,
  folder,
  use,
}: {
  /** The git repository's root. */
  root: string;
  revision: string;
  /** The map's folder, whose packages the snapshot needs. */
  folder: string;
  use: (snapshot: Snapshot) => Promise<Result>;
}): Promise<Result> {
  const temporary = realpathSync(mkdtempSync(join(tmpdir(), "yagram-")));
  const snapshot = join(temporary, "files");
  const environment = { GIT_INDEX_FILE: join(temporary, "index") };
  function clear() {
    // It unlinks the packages and does not follow the links.
    rmSync(temporary, { recursive: true, force: true });
  }
  function handleSignal(signal: NodeJS.Signals) {
    clear();
    process.off(signal, handleSignal);
    process.kill(process.pid, signal);
  }
  for (const signal of SIGNALS) {
    process.on(signal, handleSignal);
  }
  try {
    mkdirSync(snapshot);
    const settings = plainSettings(root);
    git({
      folder: root,
      args: [...settings, "read-tree", revision],
      environment,
    });
    // What a sparse checkout leaves out of the working tree is not in the snapshot either. Without the
    // mark git would write it, and in a clone that lacks it fetch each file by itself.
    const held = git({ folder: root, args: ["ls-files", "-z"], environment })
      .split("\0")
      .filter(Boolean);
    const left = sparseFilesOf({ root, files: held });
    git({
      folder: root,
      args: [...settings, "update-index", "--skip-worktree", "-z", "--stdin"],
      environment,
      input: held
        .filter((file) => left.has(file))
        .map((file) => `${file}\0`)
        .join(""),
    });
    git({
      folder: root,
      args: [
        ...settings,
        "checkout-index",
        "--all",
        `--prefix=${snapshot}${sep}`,
      ],
      environment,
    });
    const files = held.filter((file) => !left.has(file));
    linkPackages({ root, snapshot, folder, files });
    return await use({ root: snapshot, files });
  } finally {
    // A signal that came while a map was read is told only once Node looks for it, and would be lost with
    // its handler. The first turn can be the one that is under way.
    await setImmediate();
    await setImmediate();
    for (const signal of SIGNALS) {
      process.off(signal, handleSignal);
    }
    clear();
  }
}
