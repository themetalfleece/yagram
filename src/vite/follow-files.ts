/** Keeps the dev server watching the files that git or an editor removes and writes anew. */
import { type Stats, statSync } from "node:fs";
import { normalizePath, type ViteDevServer } from "vite";

/** Until a file is written to its end, in milliseconds. */
const QUIET = 100;

/** Between two looks for files that are gone, in milliseconds. */
const LOOK_AGAIN = 200;

/** What a reading gives, or why it could not be done. */
export function attempt(read: () => string): string {
  try {
    return read();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/** The file of a module, without what its name says beside that. */
export function fileOfModule(id: string): string {
  return id.replace(/\?.*$/, "");
}

/** What the disk says of a file, or nothing when it is gone or cannot be read. */
export function statOf(file: string): Stats | undefined {
  try {
    return statSync(file);
  } catch {
    return undefined;
  }
}

/** When a file was last written. */
function writtenAt(file: string): number | undefined {
  return statOf(file)?.mtimeMs;
}

/** Whether the server was closed. To add a file to its watcher would open that again. */
export function isClosed(watcher: ViteDevServer["watcher"]): boolean {
  return "closed" in watcher && watcher.closed === true;
}

/**
 * The map's files are outside of Vite's root, so each is watched by itself, and two things end that.
 * A file that replaces one can get the number the disk had for it, and Vite takes it for the one it
 * watches already. And of one that is gone, Vite never hears that it is back. So a file that changed
 * is watched anew, and one that is gone is looked for.
 */
export function followReplacedFiles({
  watcher,
  config: { root },
}: Pick<ViteDevServer, "watcher" | "config">) {
  const waiting = new Map<string, NodeJS.Timeout>();
  /** When each file was written that Vite last heard of. */
  const heard = new Map<string, number | undefined>();
  const gone = new Set<string>();
  let looking: NodeJS.Timeout | undefined;

  /** Vite watches the folders in its root, which tell of a new file by themselves. */
  function isInRoot(file: string) {
    return normalizePath(file).startsWith(`${normalizePath(root)}/`);
  }

  function wait({ file, next }: { file: string; next: () => void }) {
    clearTimeout(waiting.get(file));
    waiting.set(file, setTimeout(next, QUIET).unref());
  }

  function lookFor(file: string) {
    gone.add(file);
    looking ??= setInterval(lookForGone, LOOK_AGAIN).unref();
  }

  /** Tells Vite of what was written while nobody watched. */
  function tellWhatWasMissed(file: string) {
    waiting.delete(file);
    if (isClosed(watcher)) {
      return;
    }
    const written = writtenAt(file);
    if (written === undefined) {
      lookFor(file);
    } else if (written !== heard.get(file)) {
      watcher.emit("change", file);
    }
  }

  function watchAnew(file: string) {
    waiting.delete(file);
    if (isClosed(watcher)) {
      return;
    }
    // It went before it was watched anew, so nothing else tells of it.
    if (writtenAt(file) === undefined) {
      lookFor(file);
      return;
    }
    watcher.unwatch(file);
    watcher.add(file);
    wait({ file, next: () => tellWhatWasMissed(file) });
  }

  function lookForGone() {
    for (const file of gone) {
      if (writtenAt(file) !== undefined) {
        gone.delete(file);
        heard.delete(file);
        watchAnew(file);
      }
    }
    if (gone.size === 0 || isClosed(watcher)) {
      clearInterval(looking);
      looking = undefined;
    }
  }

  watcher.on("change", (file) => {
    if (isInRoot(file)) {
      return;
    }
    heard.set(file, writtenAt(file));
    wait({ file, next: () => watchAnew(file) });
  });
  watcher.on("unlink", (file) => {
    if (!isInRoot(file)) {
      lookFor(file);
    }
  });
}
