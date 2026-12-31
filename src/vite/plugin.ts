/** Gives the page its map, theme and components as virtual modules, made afresh as it is built. */
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  type Connect,
  type DevEnvironment,
  type HotPayload,
  normalizePath,
  type Plugin,
  type ViteDevServer,
} from "vite";
import { type Agent, findAgent } from "../ask/agent.ts";
import { loadChanges } from "../changes/load-changes.ts";
import { CHANGES_ADDRESS } from "../config/addresses.ts";
import { DEFAULT_FOLDER, type LoadedMap, loadMap } from "../config/load-map.ts";
import type { PageMap } from "../config/page-map.types.ts";
import { fileOfModule, followReplacedFiles } from "./follow-files.ts";
import { type LiveServer, newToken, serveLive } from "./live.ts";
import {
  hasNewSource,
  lookAgain,
  type Reading,
  repositoryState,
} from "./look-again.ts";
import { reactJsxFor } from "./react-jsx.ts";
import { reloadFailed } from "./reload-failed.ts";
import { resolveAfresh } from "./resolve-afresh.ts";
import { restartForPackages } from "./restart-for-packages.ts";
import { tailwindAfresh } from "./tailwind-afresh.ts";

const MAP = "virtual:yagram";
const LOOK = "virtual:yagram/look";
/** The zero byte keeps other plugins from looking for files of these names. */
const RESOLVED = new Map([MAP, LOOK].map((name) => [name, `\0${name}`]));
const MODULE_IDS = new Set(RESOLVED.values());

/** What the page imports that is no module yet. */
const PREPARED = [
  "react",
  "react/jsx-dev-runtime",
  "react/jsx-runtime",
  "react-dom",
];
/**
 * All that this package's own page imports. Vite finds the last two by itself where the files of the
 * page are there, and in the middle of an install they may not be. From the folder of a page of one's
 * own, `clsx` may be nowhere to find.
 */
export const PAGE_PACKAGES = [...PREPARED, "react-dom/client", "clsx"];

/**
 * Lightning CSS's number for `light-dark()`, which a build is to leave as it is. Rewritten for older
 * browsers, it would no longer follow a `color-scheme` that a script sets.
 */
const LIGHT_DARK = 1_048_576;

/** What a page shows beside its map. */
export type PageOptions = {
  /** A branch or commit to show the changes since. */
  compareWith?: string | undefined;
  /** A file with what an agent tells of those changes, or a pull request's description with it. */
  storyFile?: string | undefined;
};

/** What the plugin adds while it serves. A build has nothing to ask. */
type ServeOptions = {
  /** The command that answers questions, in place of the one that is found. */
  agent?: string | undefined;
};

/** What pages hear in place of a reload while one of them waits. */
const CHANGED = "yagram:changed";

/** How long pages take to load again after a change was heard of, in milliseconds. */
const RELOAD_TIME = 1500;

/** Where Vite opens a file in your editor, for whoever asks. */
const EDITOR_PATH = "/__open-in-editor";

/** Lets only the page itself go on. A browser says which site a request comes from. */
const refuseOtherSites: Connect.NextHandleFunction = (
  request,
  response,
  next
) => {
  const site = request.headers["sec-fetch-site"];
  if (site === undefined || site === "same-origin" || site === "none") {
    next();
    return;
  }
  response.statusCode = 403;
  response.end();
};

/** Has the map and its look made again for the next page that asks. */
function forgetMap(moduleGraph: DevEnvironment["moduleGraph"]): void {
  for (const id of MODULE_IDS) {
    const module = moduleGraph.getModuleById(id);
    if (module !== undefined) {
      moduleGraph.invalidateModule(module);
    }
  }
}

/**
 * Whether what failed belongs to the map's theme or components, unless that can't be told. The map itself
 * is read again by `lookAgain`, and Vite sees to the rest of a page of one's own, which would lose what
 * was typed in it.
 */
function isOfLook({
  id,
  moduleGraph,
}: {
  id: string | undefined;
  moduleGraph: DevEnvironment["moduleGraph"];
}): boolean | undefined {
  if (MODULE_IDS.has(id ?? "")) {
    return false;
  }
  // One file can be several modules, such as a style that is also imported as text.
  const modules = moduleGraph.getModulesByFile(fileOfModule(id ?? ""));
  if (modules === undefined || modules.size === 0) {
    // A file that a style imports is no module of its own, whichever style that is.
    return undefined;
  }
  const seen = new Set(modules);
  for (const { importers } of seen) {
    for (const importer of importers) {
      seen.add(importer);
    }
  }
  return [...seen].some((each) => each.id === RESOLVED.get(LOOK));
}

const STYLE = /\.(?:css|less|pcss|postcss|sass|scss|styl|stylus)(?:\?|$)/;

/** Whether Vite only says that it makes its packages anew, after which it has pages load again. */
function isOfNewPackages(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    /^ERR_(?:OUTDATED_OPTIMIZED_DEP|OPTIMIZE_DEPS_PROCESSING_ERROR)$/.test(
      String(error.code)
    )
  );
}

/** The map as a module. Its `<` are escaped, so no text of it can read as HTML in a page. */
function mapModule(map: PageMap): string {
  return `export const map = ${JSON.stringify(map).replaceAll("<", "\\u003c")};`;
}

/**
 * What every version of Vite takes for a plugin. The type of one version refuses that of another,
 * and a page of one's own can have an older one.
 */
type PluginOfAnyVite = Pick<Plugin, "name">;

/**
 * Builds a map into a page of your own, with your own Vite config. `folder` holds the map's config, and
 * is `docs/system-map` when left out.
 */
export function yagram(
  options: PageOptions & ServeOptions & { folder?: string | undefined } = {}
): PluginOfAnyVite {
  return pagePlugin(options);
}

/** What `yagram` makes, for this package's own page too. In a config of your own, use `yagram`. */
export function pagePlugin({
  folder = DEFAULT_FOLDER,
  compareWith,
  storyFile,
  agent: agentName,
  isOwnServer = false,
}: PageOptions &
  ServeOptions & {
    folder?: string | undefined;
    /** Whether the server is that of `yagram dev`, and no one else's to start anew. */
    isOwnServer?: boolean | undefined;
  }): Plugin {
  const mapFolder = resolve(folder);
  const token = newToken();
  let agent: Agent | undefined;
  let live: LiveServer | undefined;
  /** What the map was made from, as Vite writes the paths. */
  const mapFiles = new Set<string>();
  /** Why the map could not be read when a page last asked for it. */
  let failure: Error | undefined;

  /** How many changes to files were heard of. */
  let changeCount = 0;
  let lastHeardAt = 0;
  /** When pages were last told to change. One that was loading then did not hear of it. */
  let lastToldAt = 0;
  /** When all pages were last told to load again. */
  let lastReloadAt = 0;
  let devServer: ViteDevServer | undefined;
  /** Whether it is a build, also one that has a server for a while, as Astro's does. */
  let isBuild = false;
  /** Has Vite look anew for each file that a style imports. */
  let forgetPlaces: () => void = () => undefined;
  /** How many modules are being made for pages. */
  let loadingCount = 0;
  /** What the pages were last given, or told to come for. */
  let lastReading: Reading | undefined;
  let failed: ReturnType<typeof reloadFailed> | undefined;
  /** The open pages that hear of a change while one of them waits. */
  const listening = new WeakSet<object>();
  /** The root of what the map describes, once a config was read. */
  let root: string | undefined;

  function stateNow(): string {
    return repositoryState({ root, mapFolder, compareWith });
  }

  /** Whether a file is drawn by the map alone, and not by the app whose page it is in. */
  function isOfMap(file = ""): boolean {
    return isOwnServer
      ? !file.includes("/node_modules/")
      : normalizePath(file).startsWith(`${normalizePath(mapFolder)}/`);
  }

  function hasMoved(reading: Reading): boolean {
    return reading.state !== stateNow() || hasNewSource(reading);
  }

  /** The module of the look: the map's theme and components. */
  function lookModule({ config: { theme, components } }: LoadedMap): string {
    return [
      theme === undefined
        ? ""
        : `import ${JSON.stringify(join(mapFolder, theme))};`,
      components === undefined
        ? "export const components = {};"
        : `export { components } from ${JSON.stringify(join(mapFolder, components))};`,
    ].join("\n");
  }

  /** The module of the map, or an error that says what is wrong with it. */
  async function mapModuleOf(loaded: LoadedMap): Promise<string> {
    const { problems } = loaded;
    if (problems.length > 0) {
      throw new Error(`The map and the code differ.\n${problems.join("\n")}`);
    }
    const served =
      isBuild || devServer === undefined
        ? undefined
        : { token, agent: agent?.name };
    const map = { ...loaded.map, live: served };
    if (compareWith === undefined) {
      return mapModule(map);
    }
    const changes = await loadChanges({
      loaded,
      base: compareWith,
      storyFile,
    });
    return mapModule({ ...map, changes, opensOn: CHANGES_ADDRESS });
  }

  /** Reads the map. `watch` is given each file it reads. */
  async function load({
    sources = new Set(),
    watch,
  }: {
    sources?: Set<string>;
    watch?: ((file: string) => void) | undefined;
  }): Promise<LoadedMap> {
    // The dev server makes the map again when a file it came from changes, or one that it failed on.
    const loaded = await loadMap(mapFolder, sources).finally(() => {
      for (const source of sources) {
        watch?.(source);
        mapFiles.add(normalizePath(source));
      }
    });
    root = loaded.root;
    return loaded;
  }

  /** The module of the map, or why there is none, and what that was made from. */
  async function readMap(
    watch?: (file: string) => void
  ): Promise<{ reading: Reading; made: string | undefined; error?: unknown }> {
    const startedAt = Date.now();
    const stateBefore = stateNow();
    const sources = new Set<string>(
      storyFile === undefined ? [] : [resolve(storyFile)]
    );
    function noted(outcome: string): Reading {
      return {
        outcome,
        startedAt,
        sources,
        gone: new Set([...sources].filter((file) => !existsSync(file))),
        state: stateNow() === stateBefore ? stateBefore : undefined,
      };
    }
    try {
      const loaded = await load({ sources, watch });
      const made = await mapModuleOf(loaded);
      return {
        reading: noted(`${lookModule(loaded)}\n${made}`),
        made,
      };
    } catch (error) {
      return { reading: noted(String(error)), made: undefined, error };
    }
  }

  /** What is wrong by now with the theme and components, and with what they import. */
  async function findLookErrors(server: ViteDevServer): Promise<string[]> {
    const { client } = server.environments;
    await forgetMisses(server);
    forgetMap(client.moduleGraph);
    const errors: string[] = [];
    const urls = new Set([LOOK]);
    for (const url of urls) {
      const known = await client.moduleGraph.getModuleByUrl(url);
      // A package's file is made once, unless it failed.
      if (known?.file?.includes("/node_modules/") === false) {
        client.moduleGraph.invalidateModule(known);
      }
      try {
        await client.transformRequest(url);
      } catch (error) {
        if (!isOfNewPackages(error)) {
          errors.push(error instanceof Error ? error.message : String(error));
        }
      }
      if (STYLE.test(url)) {
        // It is whole by now. What Vite calls its imports is each file it was made from, such as all
        // that Tailwind looks for classes in.
        continue;
      }
      const made = await client.moduleGraph.getModuleByUrl(url);
      for (const { url: next } of made?.importedModules ?? []) {
        urls.add(next);
      }
    }
    return errors;
  }

  /** Vite remembers each file it did not find, until one is told of. It does not watch the map's folder. */
  async function forgetMisses({ environments }: ViteDevServer): Promise<void> {
    forgetPlaces();
    await environments.client.pluginContainer.watchChange(mapFolder, {
      event: "create",
    });
  }

  /** Has every page load again, or tells the one that waits for an answer that there is something new. */
  function reloadPages({ environments: { client } }: ViteDevServer) {
    lastHeardAt = Date.now();
    failure = undefined;
    // Styles too: those that Tailwind makes hold what it found in the files there were.
    client.moduleGraph.invalidateAll();
    client.hot.send({ type: "full-reload" });
  }

  /** The map's module for a page. */
  async function givenMap(watch: (file: string) => void): Promise<string> {
    const { reading, made, error } = await readMap(watch);
    const before = lastReading;
    lastReading = reading;
    // One page was opened anew, and found what no page was told of. The others still have the old map.
    if (
      before !== undefined &&
      before.outcome !== reading.outcome &&
      lastReloadAt < before.startedAt &&
      devServer !== undefined &&
      hasMoved(before)
    ) {
      reloadPages(devServer);
    }
    if (made === undefined) {
      throw error;
    }
    return made;
  }

  /**
   * Makes a module, once more when that failed and a file has changed since it began. The page has the
   * newer map by then, and Vite would lay the older one's error over it.
   */
  async function latest(make: () => Promise<string>): Promise<string> {
    const countBefore = changeCount;
    try {
      return await make();
    } catch (error) {
      if (changeCount !== countBefore) {
        return await latest(make);
      }
      throw error;
    }
  }

  /**
   * Hears what pages are told, and holds the reloads that ask no plugin first, such as the one after a
   * `tsconfig.json` changes.
   */
  function followMessages({
    server: {
      ws,
      environments: {
        client: { hot, moduleGraph },
      },
    },
    failed: { note, forget, noteUpdate },
  }: {
    server: ViteDevServer;
    failed: ReturnType<typeof reloadFailed>;
  }) {
    const { send } = hot;
    hot.send = (message: HotPayload | string, data?: unknown) => {
      if (typeof message === "string") {
        send(message, data);
        return;
      }
      if (
        message.type === "error" &&
        isOfLook({ id: message.err.id, moduleGraph }) !== false
      ) {
        void note(message.err);
      }
      if (message.type === "update") {
        noteUpdate();
      }
      // Of an HTML file that was written, Vite tells only the pages that show it.
      if (
        message.type === "full-reload" &&
        message.path?.endsWith(".html") !== true
      ) {
        lastReloadAt = Date.now();
        lastToldAt = lastReloadAt;
        forget();
        // So a page that has the map by now has had it read anew, which `lastReading` tells.
        forgetMap(moduleGraph);
      }
      if (message.type === "full-reload" && live?.holdsPage() === true) {
        send(CHANGED);
        // A page of one's own whose map failed to load has nothing that hears that. None of them waits.
        for (const page of ws.clients) {
          if (!listening.has(page)) {
            page.send(message);
          }
        }
        return;
      }
      send(message);
    };
  }

  return {
    name: "yagram",
    config: ({ css }) => ({
      // Vite reads the page from this package, and looks there for no package to make a module of.
      optimizeDeps: { include: isOwnServer ? PAGE_PACKAGES : PREPARED },
      // One React, that of the project the page is in, and not this package's own beside it.
      resolve: { dedupe: ["react", "react-dom"] },
      css: {
        lightningcss: {
          exclude: (css?.lightningcss?.exclude ?? 0) | LIGHT_DARK,
        },
      },
    }),
    configResolved(config) {
      isBuild = config.command === "build";
      forgetPlaces = resolveAfresh(config);
      tailwindAfresh(config);
    },
    resolveId: {
      // Vite would find the file of another library's JSX first.
      order: "pre",
      handler(id, importer) {
        const jsx =
          importer !== undefined && isOfMap(importer)
            ? reactJsxFor({ id, importer })
            : undefined;
        if (jsx !== undefined) {
          return this.resolve(jsx, importer, { skipSelf: true });
        }
        return RESOLVED.get(id);
      },
    },
    configureServer(server) {
      // The Vite of a page of one's own, which is not held to the version this package is made with.
      if (!("environments" in server)) {
        throw new Error(
          "yagram's plugin needs Vite 6 or newer to serve the map."
        );
      }
      server.middlewares.use(EDITOR_PATH, refuseOtherSites);
      // Vite takes the base of a page of one's own off only after this.
      const { base } = server.config;
      if (base.startsWith("/") && base !== "/") {
        server.middlewares.use(
          `${base.replace(/\/$/, "")}${EDITOR_PATH}`,
          refuseOtherSites
        );
      }
      devServer = server;
      agent = findAgent(agentName);
      live = serveLive({
        server,
        folder: mapFolder,
        agent,
        compareWith,
        token,
      });
      followReplacedFiles(server);
      if (isOwnServer) {
        restartForPackages({
          server,
          prepared: PAGE_PACKAGES,
          isHeld: () => live?.holdsPage() === true,
        });
      }
      failed = reloadFailed({
        mapFolder,
        rootOf: () => root,
        findErrors: () => findLookErrors(server),
        isOfLook: (id) =>
          isOfLook({
            id,
            moduleGraph: server.environments.client.moduleGraph,
          }) === true,
        onChange: () => reloadPages(server),
        showAgain: (err) =>
          server.environments.client.hot.send({ type: "error", err }),
      });
      lookAgain({
        server,
        lastReading: () => lastReading,
        hasMoved,
        isQuiet: () =>
          loadingCount === 0 && Date.now() - lastHeardAt > RELOAD_TIME,
        read: async () => (await readMap()).reading,
        onRead(reading) {
          const before = lastReading;
          lastReading = reading;
          // Had one asked for the map since they were last told to, that would have been read later.
          const doPagesHaveMap =
            before !== undefined && lastReloadAt <= before.startedAt;
          if (doPagesHaveMap && before.outcome !== reading.outcome) {
            reloadPages(server);
          }
        },
        lookAfterFailed: failed.look,
      });
      followMessages({ server, failed });
      server.environments.client.hot.on("yagram:opened", (opened, page) => {
        listening.add(page);
        // A clock that was set back would have the page load again until it has caught up.
        if (lastToldAt > opened?.at && lastToldAt <= Date.now()) {
          // It loads again by itself, unless a question that was asked meanwhile is being answered.
          page.send(CHANGED);
        }
      });

      // Vite tells an error to the pages that are connected. One that opens beside them connects after
      // its map has failed, and would stay empty.
      server.environments.client.hot.on("vite:client:connect", (_, page) => {
        if (failure !== undefined) {
          const { message, stack = "" } = failure;
          page.send({
            type: "error",
            err: { message, stack, plugin: "yagram" },
          });
        }
      });
    },
    // An agent takes minutes, and the page that waits for it would forget it as it reloads. Any other
    // page reloads by itself.
    hotUpdate({ type, file, modules }) {
      changeCount += 1;
      if (mapFiles.has(file) || modules.length > 0) {
        lastHeardAt = Date.now();
        lastToldAt = lastHeardAt;
      }
      // Reading the map again tells whether it is still wrong. A page can connect before that.
      failure = undefined;
      const { moduleGraph } = this.environment;
      // Vite counts what the map was read from as its imports. An app's own code that has the map in it
      // would go in a circle then, where Vite reloads no page. `mapFiles` tells of those instead.
      const read = moduleGraph.getModuleById(RESOLVED.get(MAP) ?? "");
      if (read !== undefined) {
        for (const source of read.importedModules) {
          source.importers.delete(read);
        }
      }
      // Of a file that went or came back, Vite forgets only the modules that this returns.
      for (const module of moduleGraph.getModulesByFile(file) ?? []) {
        moduleGraph.invalidateModule(module);
        // Made again, one that imports a file which is gone says so. As it was, the page would be empty.
        for (const importer of type === "delete" ? module.importers : []) {
          moduleGraph.invalidateModule(importer);
        }
      }
      const isHeld = live?.holdsPage() === true;
      const isClient = this.environment.name === "client";
      if (!isHeld && !(isClient && mapFiles.has(file))) {
        return;
      }
      // Vite by itself finds a circle and does nothing when the map lists the page's own code.
      if (isClient) {
        this.environment.hot.send({ type: "full-reload" });
      }
      return [];
    },
    // A new file is no change to one the map was made from, so opening the page reads afresh.
    async transformIndexHtml(_, { server }) {
      failure = undefined;
      if (server !== undefined) {
        await forgetMisses(server);
        forgetMap(server.environments.client.moduleGraph);
      }
    },
    async load(id) {
      if (id !== RESOLVED.get(MAP) && id !== RESOLVED.get(LOOK)) {
        return;
      }
      loadingCount += 1;
      try {
        return await latest(() =>
          id === RESOLVED.get(MAP)
            ? givenMap((file) => this.addWatchFile(file))
            : // The map's module watches the same files. Watched here too, they would count as imports of
              // the look, and be tried with it.
              load({}).then(lookModule)
        );
      } catch (error) {
        failure = error instanceof Error ? error : new Error(String(error));
        throw failure;
      } finally {
        loadingCount -= 1;
      }
    },
  };
}
