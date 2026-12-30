/**
 * Installs the packed package in empty repositories, with npm and with pnpm, and does there what a
 * new user does. The tests run from the source, so they see neither a file that is not published nor
 * a type that only this repository's own settings can read. Takes a packed file, or packs one.
 */
import { execFile, execFileSync, spawn } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { type Browser, chromium, type Page } from "playwright-core";
import { z } from "zod";

const start = promisify(execFile);

const ROOT = resolve(import.meta.dirname, "..");
const MAP = "docs/system-map";

const manifestSchema = z.object({
  version: z.string(),
  exports: z.record(z.string(), z.unknown()),
  devDependencies: z.object({
    typescript: z.string(),
    "@types/react-dom": z.string(),
  }),
});
const {
  version,
  exports: exported,
  devDependencies,
} = manifestSchema.parse(
  JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"))
);

const failureSchema = z.object({ stdout: z.string(), stderr: z.string() });

/** Settings such as an app has, which typecheck the map along with it. */
const APP_SETTINGS = {
  compilerOptions: {
    jsx: "react-jsx",
    lib: ["ESNext", "DOM", "DOM.Iterable"],
    module: "ESNext",
    moduleResolution: "Bundler",
    noEmit: true,
    skipLibCheck: true,
    strict: true,
    types: [],
  },
  include: ["docs"],
};

/** What `docs/reference.md` says a page of one's own needs. */
const PAGE_SETTINGS = {
  compilerOptions: {
    ...APP_SETTINGS.compilerOptions,
    allowImportingTsExtensions: true,
    lib: ["ES2023", "DOM", "DOM.Iterable"],
    types: ["vite/client", "yagram/virtual"],
  },
  include: ["own"],
};
const OWN_CONFIG = `import { defineConfig } from "vite";
import { yagram } from "yagram/vite";

export default defineConfig({ plugins: [yagram()] });
`;
const OWN_PAGE = `import { createRoot } from "react-dom/client";
import { map } from "virtual:yagram";
import { components } from "virtual:yagram/look";
import { MapPage } from "yagram/page";
import "yagram/theme.css";

const root = document.querySelector("#root");
if (root !== null) {
  createRoot(root).render(<MapPage map={map} components={components} />);
}
`;
const OWN_HTML = `<!doctype html>
<title>Ours</title>
<style>button { background: rgb(249, 249, 249) } body { text-align: center }</style>
<h2>Beside <a href="#ours">the map</a></h2>
<div id="root"></div>
<script type="module" src="./page.tsx"></script>
`;
/** The earliest React that such a page can have, and not the one this package has for itself. */
const OWN_REACT = "19.2.0";
/** Prints how Vite serves the page to a browser, which takes no React but a module of it. */
const SERVE_OWN = `import { createServer } from "vite";
import { yagram } from "yagram/vite";

const server = await createServer({
  configFile: false,
  plugins: [yagram()],
  server: { middlewareMode: true, ws: false },
});
const page = "/node_modules/yagram/src/page/components/MapPage/MapPage.hooks.ts";
console.log((await server.transformRequest(page))?.code);
await server.close();
`;

const MANAGERS = [
  { name: "npm", add: ["install", "--save-dev", "--save-exact"], run: "npx" },
  { name: "pnpm", add: ["add", "--save-dev", "--save-exact"], run: "pnpm" },
];

function expectThat(isTrue: boolean, otherwise: string): void {
  if (!isTrue) {
    throw new Error(otherwise);
  }
}

function pack(folder: string): string {
  execFileSync("pnpm", ["pack", "--pack-destination", folder], {
    cwd: ROOT,
    stdio: ["ignore", "ignore", "inherit"],
  });
  const [file] = readdirSync(folder).filter((name) => name.endsWith(".tgz"));
  if (file === undefined) {
    throw new Error("Nothing was packed.");
  }
  return join(folder, file);
}

/** Whether a command succeeds, and all it prints. */
async function outcomeOf({
  command,
  args,
  folder,
}: {
  command: string;
  args: string[];
  folder: string;
}): Promise<{ isDone: boolean; printed: string }> {
  try {
    const { stdout } = await start(command, args, { cwd: folder });
    return { isDone: true, printed: stdout };
  } catch (error) {
    const { stdout, stderr } = failureSchema.parse(error);
    return { isDone: false, printed: `${stdout}${stderr}` };
  }
}

/** Takes a question, and never gets to its answer. */
const SLOW_AGENT = "setTimeout(() => undefined, 600_000);\n";

/** Whether the page is loaded anew within a few seconds of the map being edited. */
async function isReloadedOnEdit({
  page,
  flows,
}: {
  page: Page;
  flows: string;
}): Promise<boolean> {
  const reloaded = page.waitForEvent("load", { timeout: 4000 }).then(
    () => true,
    () => false
  );
  appendFileSync(flows, "// Edited.\n");
  return await reloaded;
}

/** Saves the theme while a page still loads, which has asked for its style by then but not run it. */
async function isThemeFollowed({
  browser,
  address,
  theme,
}: {
  browser: Browser;
  address: string;
  theme: string;
}): Promise<boolean> {
  const page = await browser.newPage();
  await page.route(
    /react-dom_client\.js/,
    async (route) => {
      const response = await route.fetch();
      await new Promise((resolve) => setTimeout(resolve, 1500));
      writeFileSync(theme, ":root { --map-accent: rgb(1, 2, 3); }\n");
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.fulfill({ response });
    },
    { times: 1 }
  );
  await page.goto(address, { waitUntil: "commit" });
  const isShown = await page
    .waitForFunction(
      () =>
        document.querySelector("h1") !== null &&
        getComputedStyle(document.documentElement).getPropertyValue(
          "--map-accent"
        ) === "rgb(1, 2, 3)",
      undefined,
      { timeout: 15_000 }
    )
    .then(
      () => true,
      () => false
    );
  await page.close();
  return isShown;
}

/**
 * Asks on the page as it is served from the installed package, whose modules Vite serves in another
 * way than those of this repository, and edits the map meanwhile.
 */
async function tryAsking({
  name,
  folder,
}: {
  name: string;
  folder: string;
}): Promise<void> {
  const args = ["node_modules/yagram/bin/yagram.js", "dev"];
  const browser = await chromium.launch({ channel: "chrome" });
  const server = spawn(
    process.execPath,
    [...args, "--agent", `"${process.execPath}" own/agent.mjs`],
    { cwd: folder, stdio: ["ignore", "pipe", "inherit"] }
  );
  try {
    let printed = "";
    for await (const text of server.stdout) {
      printed += String(text);
      if (printed.includes("The map is at")) {
        break;
      }
    }
    const [address = ""] = /http:\/\/\S+/.exec(printed) ?? [];
    const flows = join(folder, MAP, "flows.ts");
    const theme = join(folder, MAP, "theme.css");
    const config = join(folder, MAP, "map.config.ts");
    writeFileSync(theme, "");
    writeFileSync(
      config,
      readFileSync(config, "utf8").replace(
        "defineMap({",
        'defineMap({\n  theme: "theme.css",'
      )
    );
    const page = await browser.newPage();
    const failed: string[] = [];
    page.on("requestfailed", (request) => {
      failed.push(`${request.url()}: ${request.failure()?.errorText ?? ""}`);
    });
    await page.goto(address);
    await page.waitForSelector("#question").catch((error: unknown) => {
      throw new Error(`${name}: the page is empty. ${failed.join("\n")}`, {
        cause: error,
      });
    });
    expectThat(
      await isReloadedOnEdit({ page, flows }),
      `${name}: the page does not follow an edit of the map.`
    );
    // Before the question: while one is answered, the server tells pages of changes in another way.
    expectThat(
      await isThemeFollowed({ browser, address, theme }),
      `${name}: a page that was loading does not follow an edit of the theme.`
    );
    await page.fill("#question", "Why?");
    await page.press("#question", "Enter");
    await page.waitForSelector("#stop");
    const isReloaded = await isReloadedOnEdit({ page, flows });
    expectThat(
      !isReloaded && (await page.isVisible("#stop")),
      `${name}: an edit of the map takes away the question that is being answered.`
    );
  } finally {
    server.kill();
    await browser.close();
  }
}

/** Opens a built page in a browser, and fails with its errors when no map shows. */
async function expectShown({
  built,
  otherwise,
  restyled,
}: {
  /** The folder of its `index.html`. */
  built: string;
  otherwise: string;
  /** What to say when the map loses its look in a page of one's own, or changes what is beside it. */
  restyled?: string;
}): Promise<void> {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => errors.push(message));
    await page.route("http://built.test/**", (route) =>
      route.fulfill({
        path: join(built, new URL(route.request().url()).pathname),
      })
    );
    await page.goto("http://built.test/index.html");
    await page.waitForSelector("h1", { timeout: 5000 }).catch(() => {
      throw new Error(`${otherwise} ${errors.join("\n")}`);
    });
    if (restyled === undefined) {
      return;
    }
    const look = () =>
      page.evaluate(() => {
        const styleOf = (selector: string) =>
          getComputedStyle(document.querySelector(selector) ?? document.body);
        return [
          ...["h1", "body > h2", "body"].map((name) => styleOf(name).margin),
          ...[styleOf("body").backgroundColor, styleOf("body").color],
          ...[styleOf("body").fontSize, styleOf("h2 > a").color],
          styleOf(":root").colorScheme,
          styleOf("header").textAlign,
          styleOf("header").backgroundColor,
          styleOf('[data-appearance="primary"]').backgroundColor,
        ].join("; ");
      });
    // The browser's own look, but for the map. The map's own colors, as the page is light or dark.
    const margins = "0px; 19.92px 0px; 8px";
    const inLight = "rgba(0, 0, 0, 0); rgb(0, 0, 0); 16px; rgb(0, 0, 238)";
    const inDark =
      "rgba(0, 0, 0, 0); rgb(255, 255, 255); 16px; rgb(158, 158, 255)";
    await page.emulateMedia({ colorScheme: "dark" });
    const light = await look();
    expectThat(
      light ===
        `${margins}; ${inLight}; normal; start; rgb(242, 245, 249); rgb(29, 95, 196)`,
      `${restyled} ${light}`
    );
    await page.evaluate(() => {
      document.documentElement.style.colorScheme = "dark";
    });
    const dark = await look();
    expectThat(
      dark ===
        `${margins}; ${inDark}; dark; start; rgb(28, 31, 38); rgb(134, 180, 255)`,
      `${restyled} ${dark}`
    );
  } finally {
    await browser.close();
  }
}

async function tryWith({
  manager,
  packed,
  folder,
}: {
  manager: (typeof MANAGERS)[number];
  packed: string;
  folder: string;
}): Promise<void> {
  async function run(command: string, ...args: string[]): Promise<string> {
    const { isDone, printed } = await outcomeOf({ command, args, folder });
    expectThat(
      isDone,
      `${manager.name}: ${command} ${args.join(" ")} failed.\n${printed}`
    );
    return printed;
  }
  const installed = (...args: string[]) =>
    run(manager.run, ...(manager.run === "pnpm" ? ["exec"] : []), ...args);
  const write = (file: string, text: string) =>
    writeFileSync(join(folder, file), text);

  mkdirSync(join(folder, "own"), { recursive: true });
  await run("git", "init", "--quiet");
  write(".gitignore", "node_modules\n");
  write("package.json", '{ "name": "a-shop", "private": true }\n');
  write("tsconfig.json", JSON.stringify(APP_SETTINGS));
  write("tsconfig.page.json", JSON.stringify(PAGE_SETTINGS));
  write("own/page.tsx", OWN_PAGE);
  write("own/index.html", OWN_HTML);
  write("own/serve.mjs", SERVE_OWN);
  write("own/vite.config.ts", OWN_CONFIG);
  write("own/agent.mjs", SLOW_AGENT);
  await run(
    manager.name,
    ...manager.add,
    packed,
    `typescript@${devDependencies.typescript}`,
    `@types/react-dom@${devDependencies["@types/react-dom"]}`,
    "@types/react",
    `react@${OWN_REACT}`,
    `react-dom@${OWN_REACT}`,
    "vite"
  );

  expectThat(
    (await installed("yagram", "--version")).trim() === version,
    `${manager.name}: --version is not ${version}.`
  );
  await installed("yagram", "skill");
  await installed("yagram", "init");
  const started = await outcomeOf({
    command: process.execPath,
    args: ["node_modules/yagram/bin/yagram.js", "check"],
    folder,
  });
  expectThat(
    !started.isDone && started.printed.includes("yagram init"),
    `${manager.name}: check passes a map that nobody has written.`
  );
  // Written, as far as the check can tell.
  const system = join(folder, MAP, "system.ts");
  write(
    join(MAP, "system.ts"),
    readFileSync(system, "utf8").replace(
      "Replace this box with the parts of your own system.",
      "Holds what the shop sells."
    )
  );
  await installed("yagram", "check");
  await installed("yagram", "build");
  expectThat(
    existsSync(join(folder, MAP, "dist/index.html")),
    `${manager.name}: build wrote no page.`
  );
  await installed("yagram", "build", "--single-file", "--out", "one");
  expectThat(
    readdirSync(join(folder, "one")).join() === "index.html",
    `${manager.name}: --single-file wrote more than one file.`
  );
  await installed("tsc", "-p", ".");
  await installed("tsc", "-p", "tsconfig.page.json");
  expectThat(
    (await run(process.execPath, "own/serve.mjs")).includes("/deps/react.js"),
    `${manager.name}: a page of one's own gets a React that no browser reads.`
  );
  await installed("vite", "build", "own", "--config", "own/vite.config.ts");
  await expectShown({
    built: join(folder, "own/dist"),
    otherwise: `${manager.name}: a page of one's own is empty.`,
    restyled: `${manager.name}: the map in a page of one's own has the wrong look, or gives it to what is beside it.`,
  });

  await tryAsking({ name: manager.name, folder });

  // A map that differs from the code must fail, or the check is worth nothing.
  const config = join(folder, MAP, "flows.ts");
  writeFileSync(
    config,
    readFileSync(config, "utf8").replace('boxes: ["app"]', 'boxes: ["gone"]')
  );
  const yagram = "node_modules/yagram/bin/yagram.js";
  const check = await outcomeOf({
    command: process.execPath,
    args: [yagram, "check"],
    folder,
  });
  expectThat(
    !check.isDone && check.printed.includes("gone"),
    `${manager.name}: check passes a flow with a box that is gone.`
  );
  // An empty name must not stand for a folder, whose files a build would write over.
  const empty = await outcomeOf({
    command: process.execPath,
    args: [yagram, "build", "--out", ""],
    folder,
  });
  expectThat(
    !empty.isDone && empty.printed.includes("--out"),
    `${manager.name}: build takes an --out without a name.`
  );
  console.log(
    `${manager.name}: installs, starts a map, checks and builds it, and keeps a question.`
  );
}

/**
 * What an app can have of React: a version the page can't use, or one it could without the
 * `react-dom` that goes with it, as an app for the terminal has. A manager may give either to the page.
 */
const OLDER_APPS = [
  { called: "older", react: ["react@19.1.0", "react-dom@19.1.0"] },
  { called: "no-dom", react: ["react@19.2.0"] },
];
/** The last TypeScript with the settings below, which apps of some years ago were started with. */
const OLDER_TYPESCRIPT = "5.9.3";
const OLDER_SETTINGS = {
  compilerOptions: {
    ...APP_SETTINGS.compilerOptions,
    module: "ESNext",
    moduleResolution: "node",
    target: "ES2022",
  },
  include: ["**/*.ts"],
};
const SOURCES = readdirSync(join(ROOT, "src/sources"))
  .map((file) => file.replace(/\.ts$/, ""))
  .filter((name) => `./sources/${name}` in exported);
const ALL_ENTRIES = [
  ...SOURCES.map(
    (name) => `export * as ${name} from "yagram/sources/${name}";`
  ),
  'export { yagram } from "yagram/vite";',
  "",
].join("\n");

/** As apps with Tailwind have, in the form that Next.js takes and Vite does not. */
const APP_POSTCSS = 'export default { plugins: ["@tailwindcss/postcss"] };\n';

/** Whether an app with an older React and TypeScript shows the map, and still typechecks with it. */
async function tryInOlderApp({
  manager: { name, add },
  react,
  packed,
  folder,
}: {
  manager: (typeof MANAGERS)[number];
  react: string[];
  packed: string;
  folder: string;
}): Promise<void> {
  mkdirSync(folder);
  writeFileSync(
    join(folder, "package.json"),
    '{ "private": true, "workspaces": ["apps/*"] }\n'
  );
  writeFileSync(
    join(folder, "pnpm-workspace.yaml"),
    "ignoreWorkspaceRootCheck: true\n"
  );
  writeFileSync(join(folder, "postcss.config.mjs"), APP_POSTCSS);
  writeFileSync(join(folder, "tsconfig.json"), JSON.stringify(OLDER_SETTINGS));
  writeFileSync(join(folder, "entries.ts"), ALL_ENTRIES);
  const yagram = "node_modules/yagram/bin/yagram.js";
  const commands: [string, ...string[]][] = [
    ["git", "init", "--quiet"],
    [name, ...add, ...react, `typescript@${OLDER_TYPESCRIPT}`],
    [name, ...add, packed],
    [process.execPath, yagram, "init"],
    [process.execPath, "node_modules/typescript/bin/tsc", "-p", "."],
    [process.execPath, yagram, "build", "--single-file", "--out", "one"],
  ];
  for (const [command, ...args] of commands) {
    const { isDone, printed } = await outcomeOf({ command, args, folder });
    expectThat(isDone, `${name}: ${command} ${args.join(" ")}: ${printed}`);
  }
  await expectShown({
    built: join(folder, "one"),
    otherwise: `${name}: beside ${react.join(" and ")} the page is empty.`,
  });
  console.log(
    `${name}: shows the map beside ${react.join(" and ")}, and typechecks.`
  );
}

const folder = realpathSync(mkdtempSync(join(tmpdir(), "yagram-try-")));
try {
  const [given] = process.argv.slice(2);
  const packed = given === undefined ? pack(folder) : resolve(given);
  // All of them end before their folders go, also when one fails.
  const outcomes = await Promise.allSettled(
    MANAGERS.flatMap((manager) => [
      tryWith({ manager, packed, folder: join(folder, manager.name) }),
      ...OLDER_APPS.map(({ called, react }) =>
        tryInOlderApp({
          manager,
          react,
          packed,
          folder: join(folder, `${manager.name}-${called}`),
        })
      ),
    ])
  );
  for (const outcome of outcomes) {
    if (outcome.status === "rejected") {
      console.error(
        outcome.reason instanceof Error
          ? outcome.reason.message
          : outcome.reason
      );
      process.exitCode = 1;
    }
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  rmSync(folder, { recursive: true, force: true });
}
