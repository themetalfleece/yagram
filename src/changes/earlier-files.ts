/** An earlier version of a repository's files as git holds them, without a copy of all of them. */
import { existsSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { git, sparseFilesOf } from "../code/repository.ts";
import type { Repository } from "../sources/source.types.ts";
import { plainSettings } from "./snapshot.ts";

/** What became of a file. One that moved can have changed too. */
export type FileChange = {
  /** What it is called now, or was at last. */
  path: string;
  /** What it was called before, when that is another name. */
  was: string | undefined;
  change: "added" | "changed" | "moved" | "removed";
};

/** What the paths of a map's root start with in git, which names files from its own. */
function prefixOf({ top, root }: { top: string; root: string }): string {
  const path = relative(top, root).split(sep).join("/");
  return path === "" ? "" : `${path}/`;
}

/** The files under a prefix, by their paths after it. */
function under({ paths, prefix }: { paths: string[]; prefix: string }) {
  return paths
    .filter((path) => path.startsWith(prefix))
    .map((path) => path.slice(prefix.length));
}

/** The repository at `root` as a commit has it. Each file is read when it is asked for. */
export function repositoryAt({
  top,
  root,
  revision,
}: {
  /** The git repository's root, as git names it. */
  top: string;
  /** The root of what the map describes, in it. */
  root: string;
  revision: string;
}): Repository {
  const prefix = prefixOf({ top, root });
  const listed = git({
    folder: top,
    args: ["ls-tree", "-r", "-z", "--full-tree", revision],
  })
    .split("\0")
    // A submodule is no file, and neither is a link.
    .filter((line) => line.startsWith("100"))
    .map((line) => line.slice(line.indexOf("\t") + 1));
  const left = sparseFilesOf({ root: top, files: listed });
  const files = under({
    paths: listed.filter((file) => !left.has(file)),
    prefix,
  });
  const known = new Set(files);
  const texts = new Map<string, string>();
  return {
    root,
    files: files.toSorted(),
    read(file) {
      const before = texts.get(file);
      if (before !== undefined) {
        return before;
      }
      if (!known.has(file)) {
        throw new Error(`${file} is not at ${revision}.`);
      }
      const text = git({
        folder: top,
        args: ["cat-file", "blob", `${revision}:${prefix}${file}`],
      })
        .replace(/^\uFEFF/, "")
        .replaceAll("\r\n", "\n");
      texts.set(file, text);
      return text;
    },
  };
}

/** The changes that git names, each with a letter and a path, or two paths where it moved. */
function parseChanges(text: string): FileChange[] {
  const parts = text.split("\0");
  const changes: FileChange[] = [];
  for (let index = 0; index < parts.length; ) {
    const letter = parts[index]?.[0];
    const first = parts[index + 1];
    const second = parts[index + 2];
    if (letter === undefined || first === undefined) {
      break;
    }
    if (letter === "R" && second !== undefined) {
      changes.push({ path: second, was: first, change: "moved" });
      index += 3;
      continue;
    }
    if (letter === "A" || letter === "D") {
      const change = letter === "A" ? "added" : "removed";
      changes.push({ path: first, was: undefined, change });
    } else {
      changes.push({ path: first, was: undefined, change: "changed" });
    }
    index += 2;
  }
  return changes;
}

/** What became of each file at `root` since a commit, also of one that is not committed yet. */
export function changedFiles({
  top,
  root,
  revision,
}: {
  top: string;
  root: string;
  revision: string;
}): FileChange[] {
  const prefix = prefixOf({ top, root });
  const tracked = parseChanges(
    git({
      folder: top,
      args: [
        // Without it git may write its index anew, which is the reader's.
        "--no-optional-locks",
        ...plainSettings(top),
        ...["diff", "--name-status", "-z", "--find-renames", "--no-ext-diff"],
        ...["--no-relative", "--ignore-submodules", revision, "--"],
      ],
    })
  );
  const untracked = git({
    folder: top,
    args: ["ls-files", "--others", "--exclude-standard", "-z"],
  })
    .split("\0")
    .filter((path) => path !== "" && existsSync(join(top, path)))
    .map((path): FileChange => ({ path, was: undefined, change: "added" }));
  return [...tracked, ...untracked].flatMap((each): FileChange[] => {
    const [path] = under({ paths: [each.path], prefix });
    const [was] = under({ paths: [each.was ?? each.path], prefix });
    if (path === undefined) {
      // It moved out of what the map describes, or was never in it.
      return was === undefined || each.was === undefined
        ? []
        : [{ path: was, was: undefined, change: "removed" }];
    }
    if (each.change === "moved" && was === undefined) {
      return [{ path, was: undefined, change: "added" }];
    }
    return [
      {
        path,
        was: each.was === undefined ? undefined : was,
        change: each.change,
      },
    ];
  });
}
