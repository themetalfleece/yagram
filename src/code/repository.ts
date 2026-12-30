import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Repository } from "../sources/source.types.ts";

/**
 * What git sets for a hook. Kept, it would have git take the hook's repository or index for the
 * one of the folder that is asked about.
 */
const HOOK_VARIABLES = [
  "GIT_COMMON_DIR",
  "GIT_DIR",
  "GIT_INDEX_FILE",
  "GIT_PREFIX",
  "GIT_WORK_TREE",
];

function ownEnvironment(): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !HOOK_VARIABLES.includes(name)
    )
  );
}

/** Git itself is not there, as in a small image of Docker. */
class NoGitError extends Error {
  constructor() {
    super(
      "yagram asks git which files there are, and there is no git here. Install it first."
    );
  }
}

/** Runs git in a folder and returns what it prints. */
export function git({
  folder,
  args,
  environment,
  input,
  isEmptyFine = false,
}: {
  folder: string;
  args: string[];
  /** Set beside the variables of this process. */
  environment?: Record<string, string> | undefined;
  /** What git reads, where it takes more names than a command can have. */
  input?: string | undefined;
  /** Whether it ends with 1 where it only found nothing, as a search does. */
  isEmptyFine?: boolean | undefined;
}): string {
  const { status, stdout, stderr, error } = spawnSync("git", args, {
    cwd: folder,
    encoding: "utf8",
    input,
    env: { ...ownEnvironment(), ...environment },
    maxBuffer: 256 * 1024 * 1024,
  });
  if (!existsSync(folder)) {
    throw new Error(`There is no folder ${folder}.`);
  }
  if (error !== undefined && "code" in error && error.code === "ENOENT") {
    throw new NoGitError();
  }
  // It may say on the side which file it could not open.
  const isEmpty = isEmptyFine && status === 1;
  if (error !== undefined || !(status === 0 || isEmpty)) {
    throw new Error(
      `git ${args[0]} failed in ${folder}: ${error?.message ?? stderr}`
    );
  }
  return stdout;
}

/** The root of the git repository a folder is in. */
export function findRoot(folder: string): string {
  try {
    // On Windows git writes it with slashes, unlike every other path here.
    return resolve(
      git({ folder, args: ["rev-parse", "--show-toplevel"] }).trim()
    );
  } catch (error) {
    if (error instanceof NoGitError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    // The folder is another user's, as in a container of a CI. Git says what to do about it.
    const advice = message.includes("safe.directory")
      ? "git refuses to say."
      : "finds no repository. Run `git init` first.";
    throw new Error(
      `yagram asks git which files there are, and ${advice} ${message}`
    );
  }
}

/** Whether git leaves a file out, so that no clone has it. One it already tracks is not left out. */
export function isIgnored({
  root,
  file,
}: {
  root: string;
  file: string;
}): boolean {
  try {
    git({ folder: root, args: ["check-ignore", "--quiet", "--", file] });
    return true;
  } catch {
    // It fails for a file that is not ignored, and for one behind a link or outside the repository.
    return false;
  }
}

/** A repository, which notes the files read of it for the dev server to watch. */
export type OpenRepository = Repository & { readFiles: Set<string> };

/**
 * Opens the working tree at `root`, a git repository or a folder of one: every file git does not
 * ignore, untracked ones included.
 */
export function openRepository(root: string): OpenRepository {
  const listed = git({
    folder: root,
    args: ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
  });
  return repositoryOf({ root, files: listed.split("\0") });
}

/** The lines at `root` that hold the address of an API, found by git, which reads faster than we do. */
export function apiAddressesIn(root: string): { file: string; text: string }[] {
  const found = git({
    folder: root,
    args: [
      "grep",
      ...["--untracked", "-z", "-I", "-o", "-E"],
      // Settings of the reader's own would put more in a line, or refuse the search.
      ...["--no-recurse-submodules", "--no-line-number", "--no-column"],
      ...["--no-color", "--no-full-name"],
      `https?://(${[
        "[A-Za-z0-9.-]*(api|hooks)[A-Za-z0-9-]*\\.[A-Za-z0-9.-]+",
        // Those whose host does not say that it is an API's.
        "slack\\.com/api",
        "challenges\\.cloudflare\\.com/turnstile",
        "(www\\.)?(google\\.com|recaptcha\\.net)/recaptcha/(api|enterprise)",
        "js\\.hcaptcha\\.com",
        "hcaptcha\\.com/siteverify",
      ].join("|")})`,
      ...["--", ".", ":(exclude,icase)*.md", ":(exclude,icase)*.mdx"],
    ],
    isEmptyFine: true,
  });
  return found.split("\n").flatMap((line) => {
    const [file, text] = line.split("\0");
    return file === undefined || text === undefined ? [] : [{ file, text }];
  });
}

/** The submodules at `root`. Git names each as if it were a file, and none of what is in it. */
export function submodulesIn(root: string): string[] {
  return git({ folder: root, args: ["ls-files", "--stage", "-z"] })
    .split("\0")
    .filter((line) => line.startsWith("160000 "))
    .map((line) => line.slice(line.indexOf("\t") + 1));
}

/** The files at `root` that a sparse checkout leaves out: git has them, and the disk does not. */
export function sparseFilesIn(root: string): string[] {
  return git({ folder: root, args: ["ls-files", "-t", "-z"] })
    .split("\0")
    .flatMap((line) => (line.startsWith("S ") ? [line.slice(2)] : []))
    .filter((file) => !existsSync(join(root, file)));
}

/**
 * Which files of another revision a sparse checkout leaves out: those it leaves out of this one, and
 * by its rules also those that have since moved or gone.
 */
export function sparseFilesOf({
  root,
  files,
}: {
  root: string;
  files: string[];
}): Set<string> {
  const left = new Set(sparseFilesIn(root));
  try {
    // Git still answers by the rules of one that was turned off.
    const isOn = git({
      folder: root,
      args: ["config", "--type=bool", "--get", "core.sparseCheckout"],
    });
    if (isOn.trim() !== "true") {
      return left;
    }
    const kept = new Set(
      git({
        folder: root,
        args: ["sparse-checkout", "check-rules", "-z"],
        input: files.map((file) => `${file}\0`).join(""),
      }).split("\0")
    );
    for (const file of files) {
      if (!(kept.has(file) || existsSync(join(root, file)))) {
        left.add(file);
      }
    }
  } catch {
    // It is no sparse checkout, or an older git, which can't tell its rules.
  }
  return left;
}

/** Whether a sparse checkout leaves out a file, or all of a folder. */
export function isLeftOut({
  root,
  file,
}: {
  root: string;
  file: string;
}): boolean {
  try {
    return sparseFilesIn(root).some(
      (left) => left === file || left.startsWith(`${file}/`)
    );
  } catch {
    // The files of another revision are in a folder that is no repository.
    return false;
  }
}

/** Why a file that the map names is not among the files of the repository. */
export function whyMissing({
  file,
  repository: { root, files },
}: {
  file: string;
  repository: Repository;
}): string {
  // Of what git lists, only a folder it does not look into can be the start of another path.
  const folder = files
    .map((listed) => listed.replace(/\/$/, ""))
    .find((listed) => file.startsWith(`${listed}/`));
  if (folder !== undefined) {
    return `but ${folder} is a submodule, another repository or a link, and yagram reads no files in those.`;
  }
  return isLeftOut({ root, file })
    ? "which your sparse checkout leaves out. Add it with `git sparse-checkout add`."
    : "which is gone, or which git ignores.";
}

/** The repository at `root` that holds these files. */
export function repositoryOf({
  root,
  files: named,
}: {
  root: string;
  files: string[];
}): OpenRepository {
  const texts = new Map<string, string>();
  const readFiles = new Set<string>();
  // A file deleted and not yet staged is still listed.
  const files = named.filter(
    (file) => file !== "" && existsSync(join(root, file))
  );

  return {
    root,
    // Git lists what is untracked first, and the map's order is not to change with a commit.
    files: [...new Set(files)].toSorted(),
    readFiles,
    read(file) {
      const known = texts.get(file);
      if (known !== undefined) {
        return known;
      }
      const path = join(root, file);
      if (statSync(path).isDirectory()) {
        throw new Error(
          `${file} is a folder, and the map names it where a file goes.`
        );
      }
      // An editor's mark at the start and the ends of lines, which git may write for the system it
      // is on, are no part of what a file says.
      const text = readFileSync(path, "utf8")
        .replace(/^\uFEFF/, "")
        .replaceAll("\r\n", "\n");
      texts.set(file, text);
      readFiles.add(file);
      return text;
    },
  };
}

/**
 * The repository as a source is given it, with nothing but files that can be read. Git also lists
 * other repositories inside this one, and links to folders, whose names can end as a file's does.
 */
export function withoutFolders(repository: Repository): Repository {
  const { root, files } = repository;
  return {
    ...repository,
    files: files.filter(
      (file) =>
        statSync(join(root, file), {
          throwIfNoEntry: false,
        })?.isDirectory() !== true
    ),
  };
}
