/** Notices a change that nobody told the dev server of, while a page is open. */
import type { ViteDevServer } from "vite";
import { forkPoint } from "../changes/snapshot.ts";
import { findRoot, git } from "../code/repository.ts";
import { attempt, isClosed, statOf } from "./follow-files.ts";

/** The least time between two looks, in milliseconds. */
const PAUSE = 1500;

/** How many times as long as a look took the next one waits, so that it never keeps a computer busy. */
const REST = 15;

/** A disk's clock can be this much behind, in milliseconds. */
const CLOCK_TOLERANCE = 50;

/** What a reading of the map came to. */
export type Reading = {
  /** The page's modules as text, or why there are none. */
  outcome: string;
  startedAt: number;
  /** Every file it read. */
  sources: ReadonlySet<string>;
  /** Those of them that were not there. */
  gone: ReadonlySet<string>;
  /** The `repositoryState` it was made in, unless that changed meanwhile. */
  state: string | undefined;
};

/** Every file that git knows or does not ignore. One that is deleted is listed a second time. */
function filesIn(folder: string): string {
  return attempt(() =>
    git({
      folder,
      args: [
        ...["ls-files", "--cached", "--others", "--deleted"],
        ...["--exclude-standard", "-z"],
      ],
    })
  );
}

/** What a map depends on beside the text of the files it reads. */
export function repositoryState({
  root: known,
  mapFolder,
  compareWith,
}: {
  /** The root of what the map describes, unless no config could be read yet. */
  root: string | undefined;
  mapFolder: string;
  compareWith: string | undefined;
}): string {
  const root = known ?? attempt(() => findRoot(mapFolder));
  const isInside = `${mapFolder}/`.startsWith(`${root}/`);
  return [
    root,
    filesIn(root),
    isInside ? "" : filesIn(mapFolder),
    compareWith === undefined
      ? ""
      : attempt(() =>
          forkPoint({ root: findRoot(mapFolder), base: compareWith })
        ),
  ].join("\n");
}

/** Whether a file is gone, is back, or was written after a reading of the map began. */
export function hasNewSource({ sources, gone, startedAt }: Reading): boolean {
  return [...sources].some((file) => {
    // A file that takes the place of another keeps the time it was written, and not this one.
    const at = statOf(file)?.ctimeMs;
    return at === undefined
      ? !gone.has(file)
      : gone.has(file) || at >= startedAt - CLOCK_TOLERANCE;
  });
}

/**
 * A watcher tells of most changes at once. Some it cannot tell of: a folder that the map only names is
 * gone, a branch it is compared with moves, or a file changes before anybody watches it. So this looks
 * every few seconds. Only where something is not as it was when the pages' map was read does it read
 * the map again, and pages are told of another outcome once.
 */
export function lookAgain({
  server,
  lastReading,
  hasMoved,
  isQuiet,
  read,
  onRead,
  lookAfterFailed,
}: {
  server: ViteDevServer;
  /** What the pages have. */
  lastReading: () => Reading | undefined;
  /** Whether anything a reading depends on is no longer as it found it. */
  hasMoved: (reading: Reading) => boolean;
  /** Whether no change was heard of just now, for which pages may still be loading. */
  isQuiet: () => boolean;
  read: () => Promise<Reading>;
  /** Takes what the map is by now, of which pages may have another outcome. */
  onRead: (reading: Reading) => void;
  /** Looks after what failed beside the map, such as its theme. */
  lookAfterFailed: () => Promise<void>;
}): void {
  // As Vite restarts, it gives this server the parts of the new one, which has a look of its own.
  const { watcher } = server;

  async function look() {
    const reading = lastReading();
    if (reading === undefined || !isQuiet() || server.ws.clients.size === 0) {
      return;
    }
    if (!hasMoved(reading)) {
      await lookAfterFailed();
      return;
    }
    const now = await read();
    if (lastReading() !== reading || !isQuiet() || isClosed(watcher)) {
      return;
    }
    onRead(now);
    await lookAfterFailed();
  }

  function schedule({ pause, lastTook }: { pause: number; lastTook: number }) {
    setTimeout(async () => {
      if (isClosed(watcher)) {
        return;
      }
      const start = performance.now();
      await look();
      const took = performance.now() - start;
      // One look alone is slow when the computer has something else to do for a moment.
      const usual = Math.min(took, lastTook);
      schedule({ pause: Math.max(PAUSE, usual * REST), lastTook: took });
    }, pause).unref();
  }

  schedule({ pause: PAUSE, lastTook: 0 });
}
