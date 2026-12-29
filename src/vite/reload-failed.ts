import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { stripVTControlCharacters } from "node:util";
import type { ErrorPayload } from "vite";
import { findRoot, git } from "../code/repository.ts";
import { attempt, fileOfModule, statOf } from "./follow-files.ts";

/** What a package manager writes last, in a folder whose own time an update leaves as it was. */
const INSTALLED = [".modules.yaml", ".package-lock.json", ".yarn-integrity"];

/** What an installation touches: what is written last, and the folders that packages are put in. */
function installedIn(folder: string): string[] {
  let names: string[] = [];
  try {
    names = readdirSync(folder);
  } catch {
    // Nothing is installed.
  }
  return [
    folder,
    ...[...INSTALLED, ...names.filter((name) => /^@|^\.bun$/.test(name))].map(
      (name) => join(folder, name)
    ),
  ];
}

/** How many files are followed in folders that git does not list, those nearest to the top first. */
const MOST_UNLISTED = 20_000;

/** How often a file may change for nothing before it has to wait for the next try. */
const FREE_TRIES = 3;

/** The longest such a file waits, in milliseconds. */
const LONGEST_WAIT = 60_000;

/** After this long without a change, a file no longer has to wait, in milliseconds. */
const FORGIVEN_AFTER = 10_000;

/** Files by what is told of them: one file, or a folder whose files count as one. */
type Entries = Map<string, string[]>;

/** The files in a folder, those nearest to it first, without packages and what git keeps. */
function filesUnder({ folder, most }: { folder: string; most: number }) {
  const files: string[] = [];
  const folders = [folder];
  for (const each of folders) {
    if (files.length >= most) {
      break;
    }
    try {
      for (const entry of readdirSync(each, { withFileTypes: true })) {
        // One folder alone can hold more than there is room for.
        if (files.length >= most) {
          break;
        }
        const path = join(each, entry.name);
        if (entry.name === "node_modules") {
          files.push(...installedIn(path));
        } else if (!entry.isDirectory()) {
          files.push(path);
        } else if (entry.name !== ".git") {
          folders.push(path);
        }
      }
    } catch {
      // It is gone by now, or not ours to read.
    }
  }
  return files;
}

/** The folders of other repositories in this one, of which git lists nothing but their names. */
function submodulesOf(folder: string): string[] {
  const file = join(folder, ".gitmodules");
  const text = existsSync(file)
    ? attempt(() => readFileSync(file, "utf8"))
    : "";
  return [...text.matchAll(/^\s*path\s*=\s*(.+?)\s*$/gm)].map(
    ([, path = ""]) => path
  );
}

/** Every file of a repository, and what git ignores in it. Outside of any, the folder's own files. */
function entriesIn(folder: string): Entries {
  const all = ["ls-files", "--others", "--exclude-standard", "-z"];
  let listed: string[];
  try {
    listed = [
      [...all, "--cached"],
      [...all, "--ignored", "--directory"],
    ].flatMap((args) => git({ folder, args }).split("\0").filter(Boolean));
  } catch {
    const files = filesUnder({ folder, most: MOST_UNLISTED });
    return new Map(files.map((file) => [file, [file]]));
  }
  const submodules = submodulesOf(folder);
  const paths = [...listed, ...submodules];
  function isUnlisted(path: string): boolean {
    return (
      (path.endsWith("/") && !path.endsWith("node_modules/")) ||
      submodules.includes(path)
    );
  }
  let left = MOST_UNLISTED;
  let foldersLeft = paths.filter(isUnlisted).length;
  return new Map(
    paths.map((path) => {
      const place = join(folder, path);
      if (path.endsWith("node_modules/")) {
        return [place, installedIn(place)];
      }
      if (!isUnlisted(path)) {
        return [place, [place]];
      }
      // What a small folder does not need is there for the ones after it.
      const files = filesUnder({
        folder: place,
        most: Math.ceil(left / foldersLeft),
      });
      left = Math.max(0, left - files.length);
      foldersLeft -= 1;
      return [place, files];
    })
  );
}

/** An error's words without colours, and without what a module's name says beside its file. */
function wordsOf(message: string): string {
  return stripVTControlCharacters(message).replace(/\?[\w=&.-]+/g, "");
}

/** How the files of an entry are on the disk: which there are, and when each was last touched. */
function stateOf(files: string[]): string {
  return files
    .map((file) => [file, statOf(file)?.ctimeMs])
    .filter(([, at]) => at !== undefined)
    .join("\0");
}

type PageError = ErrorPayload["err"];

/** An error that pages were told of, and its words. */
type Told = { error: PageError; words: string };

/**
 * Has pages that show an error in the map's theme or components load again once it is gone. Vite does not
 * say which files a module needs that failed, and watches none that it never found. So the server tries
 * the theme and the components itself: when pages are told of an error, once more shortly after, and then
 * whenever any file is not as it was. One try is made at a time, and pages are left alone as long as it
 * finds what they show. An error that it can't find is of something else, and is not followed.
 */
export function reloadFailed({
  mapFolder,
  rootOf,
  isOfLook,
  findErrors,
  onChange,
  showAgain,
}: {
  mapFolder: string;
  /** The root of what the map describes, unless no config could be read yet. */
  rootOf: () => string | undefined;
  /** Whether the module that failed is known as one that the theme or the components need. */
  isOfLook: (id: string | undefined) => boolean;
  /** Makes the theme and the components once more, and gives what is wrong with them by now. */
  findErrors: () => Promise<string[]>;
  onChange: () => void;
  /** Tells every page of an error once more. */
  showAgain: (error: PageError) => void;
}): {
  /** Takes an error that pages are told of. */
  note: (error: PageError) => Promise<void>;
  /** To be called when all pages load again. */
  forget: () => void;
  /** To be called when Vite changes something in the pages, which takes any error off them. */
  noteUpdate: () => void;
  look: () => Promise<void>;
} {
  let failed:
    | {
        /** What the pages show, which is the last they were told. */
        shown: Told;
        /** All that was wrong at the last try. */
        errors: string[];
        /** How the files were before that try. */
        states: Map<string, string>;
      }
    | undefined;
  /** What pages were told and no try has looked for yet. */
  let waiting: Told[] = [];
  let isTrying = false;
  /** Counts the times all pages loaded again, after which an error from before says nothing. */
  let turn = 0;
  /** Whether a page may lack the error: it was changed, or connected after it was told. */
  let isMissing = false;
  /** Why pages were last told to load again: the words that were gone, and what had changed. */
  let last: { words: string; changed: string[]; at: number } | undefined;
  /** What changed while the error stayed, such as a log that is written to each time it is shown. */
  const idle = new Map<string, { count: number; at: number }>();

  function statesNow(errors: PageError[]): Map<string, string> {
    const own = attempt(() => findRoot(mapFolder));
    const first = existsSync(own) ? own : mapFolder;
    const root = rootOf();
    const entries = new Map([
      ...entriesIn(first),
      ...(root === undefined || root === first ? [] : entriesIn(root)),
    ]);
    for (const { id } of errors) {
      if (id !== undefined) {
        const file = fileOfModule(id);
        entries.set(file, [file]);
      }
    }
    return new Map(
      [...entries].map(([entry, files]) => [entry, stateOf(files)])
    );
  }

  function noteIdle(changed: string[]) {
    for (const entry of changed) {
      const count = (idle.get(entry)?.count ?? 0) + 1;
      idle.set(entry, { count, at: Date.now() });
    }
  }

  /** Has a file that did not change for a while count as any other again. */
  function forgive(changed: string[]) {
    const now = Date.now();
    for (const [entry, { at }] of idle) {
      if (!changed.includes(entry) && now - at > FORGIVEN_AFTER) {
        idle.delete(entry);
      }
    }
  }

  function hasToWait(entry: string): boolean {
    const { count, at } = idle.get(entry) ?? { count: 0, at: 0 };
    const wait = Math.min(LONGEST_WAIT, 1000 * 2 ** count);
    return count >= FREE_TRIES && Date.now() - at < wait;
  }

  /** What is wrong by now, unless pages were told to load again meanwhile. */
  async function find(): Promise<string[] | undefined> {
    const before = turn;
    try {
      const errors = await findErrors();
      return turn === before ? errors.map(wordsOf) : undefined;
    } catch {
      // The server ends or starts again, and the next look tells more.
      return undefined;
    }
  }

  function forget() {
    turn += 1;
    waiting = [];
    failed = undefined;
    isMissing = false;
  }

  function reload({ words, changed }: { words: string; changed: string[] }) {
    last = { words, changed, at: Date.now() };
    forget();
    onChange();
  }

  /** Whether pages were told to load again for these words just now, and met them once more. */
  function isBack(words: string): boolean {
    return last?.words === words && Date.now() - last.at < FORGIVEN_AFTER;
  }

  /** Looks for what pages were told since the last try. */
  async function follow(told: Told[]) {
    const known = told.filter(({ error: { id } }) => isOfLook(id));
    const states = statesNow(told.map(({ error }) => error));
    const errors = await find();
    if (errors === undefined) {
      return;
    }
    // A file that a style imports is known only once the style was made.
    const shown = told.findLast(
      (each) =>
        errors.includes(each.words) ||
        known.includes(each) ||
        isOfLook(each.error.id)
    );
    if (shown === undefined) {
      return;
    }
    const { words } = shown;
    const isFound = errors.includes(words);
    if (!(isFound || isBack(words))) {
      reload({ words, changed: [] });
      return;
    }
    if (isFound || errors.length > 0) {
      if (isBack(words)) {
        noteIdle(last?.changed ?? []);
      }
      failed = { shown, errors, states };
      isMissing = true;
    }
  }

  /** Looks for the error that pages show once more, where there is a reason to. */
  async function tryAgain() {
    if (failed === undefined) {
      forgive([]);
      return;
    }
    const { shown, errors: before, states: statesBefore } = failed;
    const states = statesNow([shown.error]);
    const changed = [
      ...new Set([...statesBefore.keys(), ...states.keys()]),
    ].filter((entry) => statesBefore.get(entry) !== states.get(entry));
    forgive(changed);
    if (!isMissing && changed.every(hasToWait)) {
      return;
    }
    const wasMissing = isMissing;
    isMissing = false;
    const errors = await find();
    if (errors === undefined) {
      return;
    }
    // What pages show in other words than the server's is there as long as those are.
    const isSame =
      !before.includes(shown.words) &&
      errors.toSorted().join("\n") === before.toSorted().join("\n");
    if (!(isSame || errors.includes(shown.words))) {
      reload({ words: shown.words, changed });
      return;
    }
    noteIdle(changed);
    failed = { shown, errors, states };
    if (wasMissing) {
      showAgain(shown.error);
    }
  }

  /** Makes one try after the other, until nothing is left that pages were told meanwhile. */
  async function work(first?: () => Promise<void>) {
    if (isTrying) {
      return;
    }
    isTrying = true;
    try {
      await first?.();
      while (waiting.length > 0) {
        const unknown: Told[] = [];
        for (const told of waiting) {
          if (failed?.errors.includes(told.words) === true) {
            failed.shown = told;
          } else {
            unknown.push(told);
          }
        }
        waiting = [];
        if (unknown.length > 0) {
          await follow(unknown);
        }
      }
    } finally {
      isTrying = false;
    }
  }

  return {
    async note(error) {
      const words = wordsOf(error.message);
      // Each open page is told, and of one error alone the server need not look twice.
      waiting = waiting.filter((told) => told.words !== words);
      waiting.push({ error, words });
      await work();
    },
    forget,
    noteUpdate() {
      isMissing = true;
    },
    look: () => work(tryAgain),
  };
}
