import { existsSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import type { ViteDevServer } from "vite";

/** How often the packages are looked at while a page waits for one. */
const LOOK_TIME = 1000;

/** How long to wait before another start for the same packages, since one may not help. */
const PAUSE = 10_000;
/** The same after some starts that did not, so that a folder nobody can write to is no endless loop. */
const LONG_PAUSE = 60_000;
/** How many starts have the short pause: an install can take a minute. */
const SHORT_PAUSES = 6;

/** The last starts of a server for the same packages, by where it keeps what Vite makes of them. */
const lastStarts = new Map<
  string,
  { gone: string; time: number; count: number }
>();

/** What a browser says it asks for when somebody opens a page, or a frame with one. */
const IS_OPENED = /^(?:document|iframe)$/;

/** What Vite answers for a package that it is to make anew. */
const IS_OUTDATED = 504;

/** The folder of a package that a module in a folder gets, as the disk is now: Node remembers what was. */
function packageFrom({
  name,
  folder,
}: {
  name: string;
  folder: string;
}): string | undefined {
  const own = join(folder, "node_modules", name);
  if (existsSync(join(own, "package.json"))) {
    return own;
  }
  const above = dirname(folder);
  return above === folder ? undefined : packageFrom({ name, folder: above });
}

/** Whether what the page cannot do without is there, which Vite would not find by itself later. */
function hasPagePackages(folder: string): boolean {
  const reactDom = packageFrom({ name: "react-dom", folder });
  if (
    reactDom === undefined ||
    !["clsx", "react"].every((name) => packageFrom({ name, folder }))
  ) {
    return false;
  }
  try {
    // With pnpm that is beside the folder which this one links to.
    const real = realpathSync(reactDom);
    return packageFrom({ name: "scheduler", folder: real }) !== undefined;
  } catch {
    // An install has just taken it away.
    return false;
  }
}

/**
 * Starts the server of `yagram dev` anew when something the page needs is not ready and will not be by
 * itself: one of the packages that every page takes, or any other that Vite made a module of. Vite
 * makes all packages in one go, so one that is gone, or half installed, has it fail at all of them. It
 * may then forget those of the page, and keeps that for the next start too. A page asks when it is
 * opened and when it is refused a package.
 */
export function restartForPackages({
  server,
  prepared,
  isHeld,
  pageFolder = import.meta.dirname,
}: {
  server: ViteDevServer;
  /** What every page imports, which Vite is told to make first. */
  prepared: readonly string[];
  /** Whether a page waits for an answer, which a restart would lose. */
  isHeld: () => boolean;
  /** Where the page's packages are looked for from. */
  pageFolder?: string | undefined;
}): void {
  let timer: NodeJS.Timeout | undefined;
  let isClosed = false;
  let hasFailed = false;

  /** The packages that are not ready, one to a line. Nothing while Vite is still at the first ones. */
  function goneNow(): string | undefined {
    const { depsOptimizer } = server.environments.client;
    if (depsOptimizer === undefined) {
      return "";
    }
    if (depsOptimizer.initState !== "initialized") {
      return undefined;
    }
    const { optimized, discovered } = depsOptimizer.metadata;
    const missing = prepared.filter((id) => optimized[id] === undefined);
    // What Vite failed at in the end stays in its list as if it were still at work.
    if (!hasFailed && missing.some((id) => discovered[id] !== undefined)) {
      return undefined;
    }
    // An install takes a package away, and what Vite made of it.
    const lost = Object.values(optimized)
      .filter(
        ({ src, file }) =>
          !existsSync(file) || (src !== undefined && !existsSync(src))
      )
      .map(({ id }) => id);
    return [...missing, ...lost].join("\n");
  }

  /** Whether the same packages had a start a moment ago. */
  function hasJustStarted(gone: string): boolean {
    const last = lastStarts.get(server.config.cacheDir);
    if (last?.gone !== gone) {
      return false;
    }
    const pause = last.count > SHORT_PAUSES ? LONG_PAUSE : PAUSE;
    return performance.now() - last.time < pause;
  }

  function start(gone: string) {
    const { cacheDir, logger } = server.config;
    const last = lastStarts.get(cacheDir);
    lastStarts.set(cacheDir, {
      gone,
      time: performance.now(),
      count: last?.gone === gone ? last.count + 1 : 1,
    });
    server.restart(true).catch((error: unknown) => {
      logger.error(String(error));
    });
  }

  function lookLater(before: string | undefined) {
    if (timer !== undefined || isClosed) {
      return;
    }
    timer = setTimeout(() => {
      timer = undefined;
      const gone = goneNow();
      if (isClosed || gone === "") {
        return;
      }
      // While packages are still being installed, others go and come back.
      const isSettled =
        gone !== undefined && gone === before && hasPagePackages(pageFolder);
      if (isSettled && !isHeld() && !hasJustStarted(gone)) {
        start(gone);
        return;
      }
      lookLater(gone);
    }, LOOK_TIME);
    timer.unref();
  }

  /** Vite leaves its failure at the first packages to nobody, which would end the command. */
  function handleFailure(error: unknown) {
    const words = error instanceof Error ? error.stack : undefined;
    server.config.logger.error(words ?? String(error));
    hasFailed = true;
    lookLater(undefined);
  }

  // One that never listens, since another plugin failed, is never closed either.
  server.httpServer?.once("listening", () => {
    process.on("unhandledRejection", handleFailure);
  });
  server.httpServer?.once("close", () => {
    isClosed = true;
    process.off("unhandledRejection", handleFailure);
  });
  server.middlewares.use((request, response, next) => {
    response.once("finish", () => {
      const asked = String(request.headers["sec-fetch-dest"]);
      if (IS_OPENED.test(asked) || response.statusCode === IS_OUTDATED) {
        lookLater(goneNow());
      }
    });
    next();
  });
}
