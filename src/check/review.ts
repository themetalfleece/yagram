/** Whether it is time to read the map's sentences against the code again. */
import { basename, join, posix, relative, sep } from "node:path";
import { earlierPaths } from "../changes/map-moves.ts";
import { git } from "../code/repository.ts";
import { configIn, type LoadedMap } from "../config/load-map.ts";

/** How long a map goes before it is to be read again. */
const REVIEW_DAYS = 30;

const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

export type Review = {
  /** The commit the map was last read at, when there is one. */
  revision: string | undefined;
  /** What was changed since, committed or not, from `root`, but for the map itself. */
  files: string[];
  /** The map was read long enough ago to be read again, when something changed since. */
  isOld: boolean;
  /** No commit has the date yet, so git can't say what changed since. */
  isUncommitted: boolean;
};

/**
 * The commit that wrote the day of the review into the config, the first of them: a later one can
 * only have taken a newer day back. What it holds is what was read, so work that was committed
 * earlier and merged later still counts as new. None before it is committed.
 */
function writtenIn({
  folder,
  reviewed,
}: {
  folder: string;
  reviewed: string;
}): string | undefined {
  const config = basename(configIn(folder) ?? "");
  if (config === "") {
    return;
  }

  function find(...options: string[]): string | undefined {
    const found = git({
      folder,
      args: [
        // A map that moved was not read for it.
        ...["log", "--follow", "--format=%H", `-S${reviewed}`],
        // A reader's git can be set to say who signed it, before the format, or to leave out what
        // the first commit has.
        ...["--no-show-signature", "--root", ...options],
        ...["--", config],
      ],
    });
    return found.trim().split("\n").at(-1) || undefined;
  }

  // Git looks into no merge unless told to, and the date can be written while one is resolved.
  return find() ?? find("-m");
}

/**
 * The commit to count from. A squash or a rebase puts a review on top of what others did after its
 * day, which nobody read for it. Then it is the last commit of that day, so what the review came with
 * is listed once more. What was there by then counts as read, also when the review's branch did not
 * have it: git no longer knows. So the skill takes the main branch in before a review and its merge.
 */
function reviewCommit({
  folder,
  reviewed,
}: {
  folder: string;
  reviewed: string;
}): string | undefined {
  const written = writtenIn({ folder, reviewed });
  if (written === undefined) {
    return;
  }
  function log(...options: string[]): string[] {
    const args = ["log", "--first-parent", "--no-show-signature"];
    return git({ folder, args: [...args, ...options, written ?? ""] })
      .trim()
      .split("\n");
  }
  const [, parent] = log("-2", "--format=%H");
  const [at = ""] = log("-1", "--format=%cI");
  const [zone = "Z"] = /(?:Z|[+-]\d\d:\d\d)$/.exec(at) ?? [];
  const [last = ""] = log(
    "-1",
    "--format=%H",
    `--before=${reviewed}T23:59:59${zone}`
  );
  return last === "" || last === parent ? written : last;
}

function hasCommits(folder: string): boolean {
  return (
    git({ folder, args: ["rev-list", "--all", "--max-count=1"] }).trim() !== ""
  );
}

/** What stands beside a map in a folder of its own: settings, tests, styles, pictures, a lockfile, a
 * comparison that was built where the README says. */
const BESIDE_A_MAP =
  /(?:^|\/)(?:\.[^/]+|map-changes\/.*|README\.md|connections\.txt|(?:package|package-lock|tsconfig[^/]*|turbo|biome)\.jsonc?|[^/]*\.(?:css|svg|png|ico|woff2|d\.ts|lock|lockb)|[^/]*\.(?:config|test|spec)\.\w+|pnpm-(?:lock|workspace)\.yaml)$/i;

/**
 * What a review leaves out, from the root: the map's folder. Where that holds anything else, such as
 * the documents or the app it stands in, only the map's own files, so that no change there is lost.
 */
export function mapPathsOf({
  folder,
  root,
  claims,
  ownFiles,
}: Pick<LoadedMap, "folder" | "root" | "claims" | "ownFiles">): string[] {
  const inFolder = ownFiles.filter((file) => file.startsWith(folder + sep));
  const told = new Set(
    claims.flatMap(({ proofs }) => proofs.map(({ file }) => join(root, file)))
  );
  const own = new Set(inFolder);
  const beside = git({
    folder,
    args: ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
  })
    .split("\0")
    .filter((path) => path !== "" && !own.has(join(folder, path)));
  const isShared =
    folder === root ||
    beside.some(
      (path) => !BESIDE_A_MAP.test(path) || told.has(join(folder, path))
    );
  const paths = isShared
    ? inFolder.filter((file) => !told.has(file))
    : [folder];
  return paths.map((path) => relative(root, path).split(sep).join("/"));
}

/** What changed under `root` since the map in `folder` was last read against the code. */
export function reviewSince({
  root,
  folder,
  mapPaths,
  reviewed,
  skills = [],
  now,
}: {
  /** The folder the map describes, in a git repository. */
  root: string;
  folder: string;
  /** What of the map to leave out, from `root`. */
  mapPaths: string[];
  /** A date, such as `2026-12-31`. */
  reviewed: string;
  /** The folders this package's skill is copied to, from the git repository's root. */
  skills?: string[] | undefined;
  now: Date;
}): Review {
  const days = (now.getTime() - Date.parse(reviewed)) / DAY_MILLISECONDS;
  // Somewhere on earth it is already tomorrow.
  if (days < -1) {
    throw new Error(`\`reviewed\` is ${reviewed}, which has not come yet.`);
  }
  const isShallow = git({
    folder,
    args: ["rev-parse", "--is-shallow-repository"],
  });
  if (isShallow.trim() === "true") {
    throw new Error(
      "This clone lacks the history that says what changed. Fetch all of it: in GitHub Actions, give actions/checkout `fetch-depth: 0`."
    );
  }
  const base = hasCommits(folder)
    ? reviewCommit({ folder, reviewed })
    : undefined;
  if (base === undefined) {
    return {
      revision: undefined,
      files: [],
      isOld: false,
      isUncommitted: true,
    };
  }
  const where = [
    ...["--", "."],
    ...[...mapPaths, ...earlierPaths({ root, folder, mapPaths })].map(
      (path) => `:(exclude,literal)${path}`
    ),
    // An update of the package writes them, and they say nothing of the code.
    ...skills.map(
      (skillFolder) =>
        `:(top,exclude,literal)${posix.join(skillFolder, "yagram")}`
    ),
  ];
  // As the files are now, so that work nobody committed yet counts too.
  const changed = git({
    folder: root,
    args: [
      ...["diff", "--name-only", "--no-renames", "--relative", "-z"],
      ...[base, ...where],
    ],
  });
  const untracked = git({
    folder: root,
    args: ["ls-files", "--others", "--exclude-standard", "-z", ...where],
  });
  const names = `${changed}${untracked}`.split("\0").filter(Boolean);
  const files = [...new Set(names)].toSorted();
  return {
    revision: base,
    files,
    isOld: days > REVIEW_DAYS,
    isUncommitted: false,
  };
}
