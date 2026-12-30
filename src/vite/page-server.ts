/** Serves and builds the page. Its source is in this package, and a map's folder holds no HTML. */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import {
  build,
  createServer,
  type InlineConfig,
  type Plugin,
  type ViteDevServer,
} from "vite";
import {
  type LoadedMap,
  loadConfig,
  loadMap,
  refuseUnservable,
} from "../config/load-map.ts";
import { installedPackages } from "./installed-packages.ts";
import { licenses } from "./licenses.ts";
import { type PageOptions, pagePlugin } from "./plugin.ts";
import { singleFile } from "./single-file.ts";

/** `dist/vite` and `src/vite` are both two folders into the package. */
const PACKAGE = resolve(import.meta.dirname, "../..");
const PAGE = join(PACKAGE, "src/page");

const DEFAULT_PORT = 4180;

const ICON_TYPES = new Map([
  [".svg", "image/svg+xml"],
  [".png", "image/png"],
  [".ico", "image/x-icon"],
]);

type Head = Pick<LoadedMap, "folder" | "config">;

function iconAddress({ folder, config }: Head): string {
  const file = join(folder, config.icon ?? "");
  const type = ICON_TYPES.get(extname(file));
  // The check says what is wrong with an icon, and the page is to open for that.
  return type === undefined || !existsSync(file)
    ? "data:,"
    : `data:${type};base64,${readFileSync(file).toString("base64")}`;
}

/** Puts the map's title, description, language and icon in the page's head. */
function pageHead(loaded: LoadedMap): Plugin {
  let head: Head = loaded;
  return {
    name: "yagram-head",
    async transformIndexHtml(html, { server }) {
      if (server !== undefined) {
        // The config may have changed since the server started. While it cannot be read, the page keeps
        // the head it had, and the map tells why.
        const { folder } = loaded;
        head = await loadConfig(folder).then(
          ({ config }) => ({ folder, config }),
          () => head
        );
      }
      const { title, description, language } = head.config;
      return {
        html: html.replace(
          'lang="en"',
          () => `lang="${escapeText(language ?? "en")}"`
        ),
        tags: [
          { tag: "title", children: escapeText(title), injectTo: "head" },
          {
            tag: "meta",
            attrs: { name: "description", content: description ?? title },
            injectTo: "head",
          },
          {
            tag: "link",
            attrs: { rel: "icon", href: iconAddress(head) },
            injectTo: "head",
          },
        ],
      };
    },
  };
}

/**
 * Some hosts serve the page of a folder at the address without a slash at its end, where the names of
 * its files are looked for beside the folder. When one is not there, all are asked for again in it.
 */
const ASK_IN_FOLDER = `addEventListener("error", ({ target }) => {
  const files = '[src^="./assets/"], [href^="./assets/"]';
  const { pathname, search, hash } = location;
  if (!target.matches?.(files) || /(\\/|\\.html?)$/.test(pathname)) return;
  history.replaceState(history.state, "", pathname + "/" + search + hash);
  for (const element of document.querySelectorAll(files)) {
    const again = document.createElement(element.localName);
    for (const { name, value } of element.attributes) again.setAttribute(name, value);
    element.replaceWith(again);
  }
}, true);`;

const CHARSET = '<meta charset="utf-8">';

/** Has the built page find its files under an address without a slash at its end. */
function findsItsFiles(): Plugin {
  return {
    name: "yagram-finds-its-files",
    // Browsers look for the charset in the first letters of a page alone, so that stays before it.
    transformIndexHtml: (html) =>
      html.replace(
        CHARSET,
        () => `${CHARSET}\n<script>${ASK_IN_FOLDER}</script>`
      ),
  };
}

function escapeText(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
}

/** The nearest `node_modules` from the map's folder up to the root, which git ignores already. */
function packagesOf({
  folder,
  root,
}: {
  folder: string;
  root: string;
}): string {
  const own = join(folder, "node_modules");
  for (let each = folder; each !== dirname(each); each = dirname(each)) {
    const packages = join(each, "node_modules");
    if (existsSync(packages)) {
      return packages;
    }
    if (each === root) {
      break;
    }
  }
  return own;
}

function pageConfig({
  loaded,
  options,
}: {
  loaded: LoadedMap;
  options: PageOptions & { agent?: string | undefined };
}): InlineConfig {
  const { folder, root } = loaded;
  return {
    configFile: false,
    // Where the plugin's one React is found: the package's own, also for the repository's components.
    root: PAGE,
    // Relative, so the page works at a domain's root and under a folder of one.
    base: "./",
    // One for each map: two servers would take away the packages that the other made ready.
    cacheDir: join(
      packagesOf({ folder, root }),
      ".cache/yagram",
      createHash("sha256")
        .update(relative(root, folder))
        .digest("hex")
        .slice(0, 8)
    ),
    plugins: [
      pagePlugin({ ...options, folder, isOwnServer: true }),
      pageHead(loaded),
      loaded.config.plugins,
    ],
    resolve: {
      // Those import by the names their `tsconfig.json` gives, such as `@/lib`. A build knows them anyway.
      tsconfigPaths: true,
    },
    // Vite would look for a PostCSS config up to the root of a workspace, and put this package's own
    // styles through what the repository's app has. A plugin of the map's config can name one.
    css: { postcss: {} },
    oxc: { jsx: { runtime: "automatic" } },
    build: {
      // The page is one file, read from this computer or once.
      chunkSizeWarningLimit: 1000,
      rolldownOptions: {
        output: { comments: { legal: true } },
        // The repository's components may say "use client", which means nothing on a page without a server.
        onwarn(warning, warn) {
          if (warning.code !== "MODULE_LEVEL_DIRECTIVE") {
            warn(warning);
          }
        },
      },
    },
  };
}

/** How the built page says what made it, which `index.html` of this package has. */
const MADE_BY = '<meta name="generator" content="yagram"';

/** Whether a folder holds a page that is not of a map, such as the app of the package it is in. */
function hasOtherPage(folder: string): boolean {
  const page = join(folder, "index.html");
  return existsSync(page) && !readFileSync(page, "utf8").includes(MADE_BY);
}

/** Whether a folder holds an earlier page and nothing else, such as what a package builds there. */
function hasOnlyPage(folder: string): boolean {
  return (
    existsSync(join(folder, "index.html")) &&
    readdirSync(folder).every((name) => /^(?:index\.html|assets)$/.test(name))
  );
}

/**
 * Builds the page into its folder, or into `outDir`, and returns where that is. As a single file
 * it opens without a server, so it can be sent to someone.
 */
export async function buildPage({
  folder,
  outDir,
  isSingleFile = false,
  ...options
}: PageOptions & {
  folder: string;
  outDir?: string | undefined;
  isSingleFile?: boolean | undefined;
}): Promise<string> {
  // Reading the map has Vite take this for development, as a shell can say, and the page would get that
  // build of React.
  process.env.NODE_ENV = "production";
  const loaded = await loadMap(folder);
  const config = pageConfig({ loaded, options });
  const target =
    outDir ?? resolve(loaded.folder, loaded.config.outDir ?? "dist");
  if (statSync(target, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(
      `${target} is a file, and the page needs a folder. Name one with --out, or as \`outDir\` in map.config.ts.`
    );
  }
  const isNamed = outDir !== undefined || loaded.config.outDir !== undefined;
  if (!isNamed && hasOtherPage(target)) {
    throw new Error(
      `${target} holds a page that yagram did not build, and the map's would replace it. Name another folder for the map: \`outDir\` in map.config.ts, or --out.`
    );
  }
  await build({
    ...config,
    build: {
      ...config.build,
      outDir: target,
      // A `dist` beside a map at the root is the repository's, and may be another page's.
      emptyOutDir:
        target === join(loaded.folder, "dist") &&
        loaded.folder !== loaded.root &&
        !hasOtherPage(target) &&
        hasOnlyPage(target),
    },
    plugins: [
      config.plugins,
      licenses(),
      isSingleFile ? singleFile() : findsItsFiles(),
    ],
  });
  return target;
}

/**
 * What may show the served page in a frame: pages of this computer and an editor's preview. In a
 * frame of any other website, someone could be led to ask what they do not see.
 */
const FRAMED_BY =
  "'self' http://localhost:* http://127.0.0.1:* vscode-webview: vscode-file:";

/** Serves the page, which follows changes to the map and the code. */
export async function servePage({
  folder,
  port,
  ...options
}: PageOptions & {
  folder: string;
  port: number | undefined;
  /** The command that answers questions, in place of the one that is found. */
  agent?: string | undefined;
}): Promise<ViteDevServer> {
  const loaded = await loadMap(folder);
  refuseUnservable(loaded.folder);
  const config = pageConfig({ loaded, options });
  const installed = installedPackages(loaded);
  const atStart = installed();
  let sinceChange = "";
  const server = await createServer({
    ...config,
    plugins: [
      config.plugins,
      // Vite makes the packages anew when a lockfile over its root changes, or the name of a plugin. Its
      // root is this package, which can be installed apart from what the map's components import. It
      // keeps the name with what it made, also hours after the start. After an install it goes on with
      // where it first found each package, which pnpm leaves there, so no later start may take that over.
      {
        get name() {
          if (sinceChange === "" && installed() !== atStart) {
            sinceChange = `-until-${Date.now()}`;
          }
          return `yagram-packages-${atStart}${sinceChange}`;
        },
      },
    ],
    // A component made for a framework may read it, such as a link of Next.js. A build has it empty too.
    define: { "process.env": "{}" },
    server: {
      port: port ?? DEFAULT_PORT,
      strictPort: port !== undefined,
      // Another site on this computer has no business reading the repository through it.
      cors: false,
      headers: { "Content-Security-Policy": `frame-ancestors ${FRAMED_BY}` },
      fs: { allow: [PACKAGE, loaded.root] },
      // Vite reads what it needs for such a file at the first one. In the middle of an install that is not
      // there, and Node remembers so for as long as it runs.
      warmup: { clientFiles: ["./components/MapPage/MapPage.module.css"] },
    },
  });
  try {
    return await server.listen();
  } catch (error) {
    // Left open, it would keep the command from ending when the port is taken.
    await server.close();
    throw error;
  }
}
