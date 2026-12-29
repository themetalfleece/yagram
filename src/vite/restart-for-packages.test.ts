import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer, type ViteDevServer } from "vite";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PAGE_PACKAGES } from "./plugin.ts";
import { restartForPackages } from "./restart-for-packages.ts";

let folder: string;
let server: ViteDevServer;
let isHeld = false;
let metadata: { optimized: Record<string, object>; discovered: object };

/** Puts a package in a folder's `node_modules`. */
function install(name: string, inside = "") {
  const target = join(folder, inside, "node_modules", name);
  mkdirSync(target, { recursive: true });
  writeFileSync(join(target, "package.json"), "{}");
}

beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), "yagram-packages-"));
  for (const name of ["react", "react-dom", "scheduler"]) {
    install(name);
  }
  install("clsx", "yagram");
  writeFileSync(join(folder, "page.js"), "");
  writeFileSync(join(folder, "one.js"), "");
  writeFileSync(join(folder, "made.js"), "");
  const file = join(folder, "made.js");
  metadata = {
    optimized: {
      page: { id: "page", src: join(folder, "page.js"), file },
      one: { id: "one", src: join(folder, "one.js"), file },
    },
    discovered: {},
  };
  isHeld = false;
  server = await createServer({
    root: folder,
    configFile: false,
    logLevel: "silent",
    optimizeDeps: { noDiscovery: true },
    server: { port: 0, host: "127.0.0.1", ws: false },
    plugins: [
      {
        name: "refuses",
        configureServer(made) {
          restartForPackages({
            server: made,
            prepared: ["page"],
            isHeld: () => isHeld,
            pageFolder: join(folder, "yagram"),
          });
          made.middlewares.use("/refused", (_request, response) => {
            response.statusCode = 504;
            response.end();
          });
          made.middlewares.use("/other", (_request, response) => {
            response.end();
          });
        },
      },
    ],
  });
  await server.listen();
  // Vite's own would set out to make the package.
  Object.defineProperty(server.environments.client, "depsOptimizer", {
    value: {
      metadata,
      initState: "initialized",
      close: () => undefined,
    },
  });
});

afterEach(async () => {
  await server.close();
  rmSync(folder, { recursive: true, force: true });
});

async function ask(path: string, headers = {}) {
  const { port } = server.config.server;
  const address = server.httpServer?.address();
  const listening = typeof address === "object" ? address?.port : port;
  await fetch(`http://127.0.0.1:${listening}${path}`, { headers });
}

it("starts anew when a page was refused a package and one is gone", async () => {
  const restart = vi.spyOn(server, "restart").mockResolvedValue();
  rmSync(join(folder, "one.js"));
  await ask("/refused");
  await vi.waitFor(() => expect(restart).toHaveBeenCalledWith(true), 5000);
});

it("does nothing when all are there, or no page was refused one", async () => {
  const restart = vi.spyOn(server, "restart").mockResolvedValue();
  await ask("/refused");
  await new Promise((resolve) => setTimeout(resolve, 1300));
  rmSync(join(folder, "one.js"));
  await ask("/other");
  await new Promise((resolve) => setTimeout(resolve, 2300));
  expect(restart).not.toHaveBeenCalled();
});

it("waits while a page waits for an answer", async () => {
  const restart = vi.spyOn(server, "restart").mockResolvedValue();
  isHeld = true;
  rmSync(join(folder, "one.js"));
  await ask("/refused");
  await new Promise((resolve) => setTimeout(resolve, 2500));
  expect(restart).not.toHaveBeenCalled();
  isHeld = false;
  await vi.waitFor(() => expect(restart).toHaveBeenCalledTimes(1), 5000);
});

it("waits for what the page needs, wherever an install puts it", async () => {
  const restart = vi.spyOn(server, "restart").mockResolvedValue();
  rmSync(join(folder, "one.js"));
  rmSync(join(folder, "yagram/node_modules"), { recursive: true });
  await ask("/refused");
  await new Promise((resolve) => setTimeout(resolve, 2500));
  expect(restart).not.toHaveBeenCalled();
  install("clsx");
  await vi.waitFor(() => expect(restart).toHaveBeenCalledTimes(1), 5000);
});

it("starts anew when an install took what Vite had made", async () => {
  const restart = vi.spyOn(server, "restart").mockResolvedValue();
  rmSync(join(folder, "made.js"));
  await ask("/refused");
  await vi.waitFor(() => expect(restart).toHaveBeenCalledWith(true), 5000);
  // It did not help, and a page that asks again and again is to wait.
  await ask("/refused");
  await new Promise((resolve) => setTimeout(resolve, 2500));
  expect(restart).toHaveBeenCalledTimes(1);
});

it("starts anew when Vite failed at the first packages, and not before", async () => {
  const restart = vi.spyOn(server, "restart").mockResolvedValue();
  const { optimized } = metadata;
  Object.assign(metadata, { optimized: {}, discovered: optimized });
  await ask("/refused");
  await new Promise((resolve) => setTimeout(resolve, 2500));
  expect(restart).not.toHaveBeenCalled();
  metadata.discovered = {};
  await vi.waitFor(() => expect(restart).toHaveBeenCalledTimes(1), 5000);
});

it("starts anew when a page is opened and Vite kept a list without what every page needs", async () => {
  const restart = vi.spyOn(server, "restart").mockResolvedValue();
  const { page: _page, ...others } = metadata.optimized;
  metadata.optimized = others;
  await ask("/other", { "Sec-Fetch-Dest": "document" });
  await vi.waitFor(() => expect(restart).toHaveBeenCalledWith(true), 5000);
});

it("goes on, and starts anew, when Vite leaves its failure to nobody", async () => {
  const restart = vi.spyOn(server, "restart").mockResolvedValue();
  const before = process.listeners("unhandledRejection");
  const handle = before.find(({ name }) => name === "handleFailure");
  expect(handle).toBeDefined();
  // Vite's list says for ever that it is at work.
  Object.assign(metadata, { optimized: {}, discovered: metadata.optimized });
  handle?.(new Error("Could not resolve './cjs/react.js'"), Promise.resolve());
  await vi.waitFor(() => expect(restart).toHaveBeenCalledTimes(1), 5000);
  await server.close();
  expect(process.listeners("unhandledRejection")).not.toContain(handle);
});

it("knows every package that the page imports", () => {
  const page = join(import.meta.dirname, "../page");
  const imported = readdirSync(page, { recursive: true, encoding: "utf8" })
    .filter((file) => /(?<!\.test)\.tsx?$/.test(file))
    .flatMap((file) => [
      ...readFileSync(join(page, file), "utf8").matchAll(
        /^(?:import|export|\}) (?!type )(?:[^"\n]*from )?"(?![.#]|virtual:)([^"]+)"/gm
      ),
    ])
    .map(([, name]) => name);
  const jsx = ["react/jsx-dev-runtime", "react/jsx-runtime"];
  expect([...new Set([...imported, ...jsx])].sort()).toEqual(
    [...PAGE_PACKAGES].sort()
  );
});
