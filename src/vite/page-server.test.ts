import { spawnSync } from "node:child_process";
import { once } from "node:events";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { request as httpRequest } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import type { InlineConfig, ViteDevServer } from "vite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { buildPage, servePage } from "./page-server.ts";

/**
 * Vite prepares a page's packages once a server listens, and does not wait for that when it closes.
 * No page is opened here, and the work would go on in a folder that is gone by then.
 */
vi.mock(import("vite"), async (importOriginal) => {
  const vite = await importOriginal();
  return {
    ...vite,
    createServer: (config = {}) =>
      vite.createServer(
        vite.mergeConfig(config, {
          plugins: [
            {
              name: "no-preparing",
              enforce: "post",
              config(all: InlineConfig) {
                all.optimizeDeps = { noDiscovery: true };
              },
            },
          ],
        })
      ),
  };
});

let root: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "yagram-")));
  spawnSync("git", ["init", "--quiet"], { cwd: root });
});

afterEach(() => {
  rmSync(root, { recursive: true });
});

function write({ file, text }: { file: string; text: string }) {
  mkdirSync(join(root, file, ".."), { recursive: true });
  writeFileSync(join(root, file), text);
}

const CONFIG = `export default { title: "One", codebase: { sections: [{ kind: "places", title: "All", places: [{ path: "map/map.config.mjs", description: "" }] }] } };`;

/** What a page is told from when it connects, until it hears `word`. */
function hear({ server, word }: { server: ViteDevServer; word: string }) {
  const [address = ""] = server.resolvedUrls?.local ?? [];
  const url = `${address.replace("http", "ws")}?token=${server.config.webSocketToken}`;
  const socket = new WebSocket(url, "vite-hmr");
  const heard = new Promise<string>((resolve) => {
    socket.addEventListener("message", ({ data }) => {
      if (String(data).includes(word)) {
        socket.close();
        resolve(String(data));
      }
    });
  });
  const opened = new Promise((resolve) => {
    socket.addEventListener("open", resolve);
  });
  return { heard, opened };
}

describe("buildPage", () => {
  it("finds its files at the address of its folder without a slash, unless it is one file", async () => {
    write({
      file: "map/map.config.mjs",
      text: 'export default { title: "Map", codebase: { sections: [{ kind: "facts", title: "Limits", facts: [{ value: "3", description: "tries" }] }] } };',
    });
    async function pageOf(isSingleFile: boolean) {
      const folder = join(root, "map");
      const outDir = join(root, isSingleFile ? "one" : "many");
      await buildPage({ folder, outDir, isSingleFile });
      return readFileSync(join(outDir, "index.html"), "utf8");
    }
    const page = await pageOf(false);
    // The charset has to stand in the first letters, and this before what may not be found.
    expect(page).toMatch(/<meta charset="utf-8">\s*<script>addEventListener/);
    expect(page.indexOf("replaceState")).toBeLessThan(
      page.indexOf('src="./assets/')
    );
    expect(await pageOf(true)).not.toContain("querySelectorAll(files)");
  }, 60_000);
});

it("says so when it is to build into a file", async () => {
  write({
    file: "map/map.config.mjs",
    text: 'export default { title: "Map", codebase: { sections: [{ kind: "facts", title: "Limits", facts: [{ value: "3", description: "tries" }] }] } };',
  });
  write({ file: "page.html", text: "" });
  await expect(
    buildPage({ folder: join(root, "map"), outDir: join(root, "page.html") })
  ).rejects.toThrow("is a file, and the page needs a folder");
});

describe("servePage", () => {
  it("builds the look with the plugins the config names", async () => {
    write({
      file: "map/map.config.mjs",
      text: CONFIG.replace(
        'title: "One",',
        'title: "One", theme: "theme.css", plugins: [{ name: "shout", transform: (code, id) => id.endsWith("map/theme.css") ? code.replace("@shout", ".loud") : undefined, enforce: "pre" }],'
      ),
    });
    write({ file: "map/theme.css", text: "@shout { color: red; }" });
    const server = await servePage({ folder: join(root, "map"), port: 0 });
    try {
      const theme = join(root, "map/theme.css");
      const drawn = await server.transformRequest(`/@fs${theme}`);
      expect(drawn?.code).toContain(".loud");
    } finally {
      await server.close();
    }
  });

  it("lets no other site read the page or show it in a frame", async () => {
    write({ file: "map/map.config.mjs", text: CONFIG });
    const server = await servePage({ folder: join(root, "map"), port: 0 });
    try {
      const { headers } = await fetch(server.resolvedUrls?.local[0] ?? "", {
        // Vite itself trusts every site on this computer.
        headers: { Origin: "http://localhost:9999" },
      });
      expect(headers.get("access-control-allow-origin")).toBeNull();
      const framedBy = headers.get("content-security-policy");
      // An address with a name is one on this computer, and no scheme or star stands for any site.
      const [name, ...allowed] = framedBy?.split(" ") ?? [];
      expect(name).toBe("frame-ancestors");
      expect(allowed).toContain("'self'");
      expect(
        allowed.filter(
          (each) =>
            !/^(?:'self'|vscode-\w+:|http:\/\/(?:localhost|127\.0\.0\.1):\*)$/.test(
              each
            )
        )
      ).toEqual([]);
    } finally {
      await server.close();
    }
  });

  it("is there for this computer alone, and under its own names", async () => {
    write({ file: "map/map.config.mjs", text: CONFIG });
    const server = await servePage({ folder: join(root, "map"), port: 0 });
    try {
      const { address, port } = z
        .object({ address: z.string(), port: z.number() })
        .parse(server.httpServer?.address());
      expect(["127.0.0.1", "::1"]).toContain(address);
      const request = httpRequest({
        host: address,
        port,
        // A website can have its own name lead to this computer, and read what answers to it.
        headers: { host: "evil.example" },
      }).end();
      const [response] = z
        .tuple([z.object({ statusCode: z.number() })])
        .parse(await once(request, "response"));
      expect(response.statusCode).toBe(403);
      request.destroy();
    } finally {
      await server.close();
    }
  });

  it("serves no file from outside the repository and the package", async () => {
    write({ file: "map/map.config.mjs", text: CONFIG });
    const beside = `${root}-beside.txt`;
    writeFileSync(beside, "Nobody's business");
    const server = await servePage({ folder: join(root, "map"), port: 0 });
    try {
      const address = server.resolvedUrls?.local[0] ?? "";
      const own = await fetch(
        new URL(`/@fs${join(root, "map/map.config.mjs")}`, address)
      );
      expect(own.status).toBe(200);
      const other = await fetch(new URL(`/@fs${beside}`, address));
      expect(other.status).toBe(403);
      expect(await other.text()).not.toContain("Nobody's business");
    } finally {
      await server.close();
      rmSync(beside);
    }
  });

  it("tells what is wrong with the map to a page that connects after it failed", async () => {
    write({ file: "map/map.config.mjs", text: CONFIG });
    const server = await servePage({ folder: join(root, "map"), port: 0 });
    try {
      // Vite keeps an error for later while nobody is connected, and only then.
      const other = hear({ server, word: "yagram:never" });
      await other.opened;
      write({
        file: "map/map.config.mjs",
        text: CONFIG.replace('One"', "One"),
      });
      await expect(server.transformRequest("virtual:yagram")).rejects.toThrow();
      const { heard } = hear({ server, word: '"type":"error"' });
      expect(await heard).toContain("map.config.mjs");
    } finally {
      await server.close();
    }
  });

  it("tells the other pages of a change while one waits for its answer", async () => {
    write({ file: "map/map.config.mjs", text: CONFIG });
    // It also keeps what it is told, which is to have what the page shows as changed.
    write({
      file: "agent.mjs",
      text: 'import { readFileSync, writeFileSync } from "node:fs"; writeFileSync("told", readFileSync(0)); setTimeout(() => {}, 5000);',
    });
    for (const args of [
      ["add", "map/map.config.mjs"],
      ["-c", "user.name=a", "-c", "user.email=a@example.com", "commit", "-qmA"],
    ]) {
      expect(spawnSync("git", args, { cwd: root }).status).toBe(0);
    }
    const server = await servePage({
      folder: join(root, "map"),
      port: 0,
      compareWith: "HEAD",
      agent: `${process.execPath} ${join(root, "agent.mjs")}`,
    });
    try {
      const page = await server.transformRequest("virtual:yagram");
      const token = /"token":\s*"([^"]+)"/.exec(page?.code ?? "")?.[1] ?? "";
      const { heard, opened } = hear({ server, word: "yagram:changed" });
      await opened;
      const [address = ""] = server.resolvedUrls?.local ?? [];
      const stop = new AbortController();
      await fetch(`${address}__yagram`, {
        method: "POST",
        headers: { origin: new URL(address).origin, "x-yagram-token": token },
        body: JSON.stringify({ question: "Why?", at: "#" }),
        signal: stop.signal,
      });
      // The agent is a program of its own, which a busy computer is slow to start. The
      // question has read the map by then, so no half of a change can end it.
      await vi.waitFor(
        () =>
          expect(readFileSync(join(root, "told"), "utf8")).toContain(
            "What the branch changed"
          ),
        { timeout: 40_000 }
      );
      write({ file: "map/map.config.mjs", text: CONFIG.replace("One", "Two") });
      expect(await heard).toContain("custom");
      // Vite asks no plugin before it sends this one, after a `tsconfig.json` changed.
      const next = hear({ server, word: "yagram:changed" });
      await next.opened;
      server.environments.client.hot.send({ type: "full-reload" });
      expect(await next.heard).toContain("custom");
      stop.abort();
    } finally {
      await server.close();
    }
  }, 60_000);

  it("goes on following files that git replaced, the map's and the look's", async () => {
    const files = ["map/map.config.mjs", "map/theme.css"];
    write({
      file: "map/map.config.mjs",
      text: CONFIG.replace(
        'title: "One",',
        'title: "One", theme: "theme.css",'
      ),
    });
    write({ file: "map/theme.css", text: ":root { color: red; }" });
    const server = await servePage({ folder: join(root, "map"), port: 0 });
    const told: string[] = [];
    server.watcher.on("change", (file) => told.push(file));
    try {
      await server.transformRequest("virtual:yagram");
      await server.transformRequest(`/@fs${join(root, "map/theme.css")}`);
      for (const file of files) {
        const path = join(root, file);
        const text = readFileSync(path, "utf8");
        // As `git switch` does. The disk can give the new file the number of the old one.
        for (const time of [1, 2, 3, 4]) {
          await setTimeout(300);
          told.length = 0;
          rmSync(path);
          writeFileSync(path, `${text}/* ${time} */`);
          await vi.waitFor(() => expect(told).toContain(path), {
            timeout: 5000,
          });
        }
        // As a switch to a branch without the file does, and one back.
        rmSync(path);
        await setTimeout(700);
        for (const time of [5, 6]) {
          told.length = 0;
          writeFileSync(path, `${text}/* ${time} */`);
          await vi.waitFor(() => expect(told).toContain(path), {
            timeout: 5000,
          });
          await setTimeout(500);
        }
      }
    } finally {
      await server.close();
    }
  }, 60_000);

  it.each([
    ["is gone for a while", 1000],
    ["is replaced at once", 0],
  ])(
    "shows the new look when a file the map reads %s",
    async (_, gone) => {
      const file = "map/components.js";
      const text = (word: string) =>
        `export const components = { a: "${word}" };`;
      // As a source that reads all code does.
      const source =
        "{ find: ({ files, read }) => { files.map(read); return [{ name: 'one' }]; } }";
      write({
        file: "map/map.config.mjs",
        text: `export default { title: "One", components: "components.js", codebase: { sections: [{ kind: "catalog", id: "all", title: "All", noun: "file", source: ${source}, show: { as: "table", columns: ["Name", "Text"] }, descriptions: { one: "One." } }] } };`,
      });
      write({ file, text: text("first") });
      const server = await servePage({ folder: join(root, "map"), port: 0 });
      const address = `/@fs${join(root, file)}`;
      try {
        expect(
          (await server.transformRequest("virtual:yagram"))?.code
        ).toBeDefined();
        await setTimeout(300);
        for (const word of ["second", "third"]) {
          await server.transformRequest(address);
          rmSync(join(root, file));
          await setTimeout(gone);
          write({ file, text: text(word) });
          await vi.waitFor(
            async () =>
              expect((await server.transformRequest(address))?.code).toContain(
                word
              ),
            { timeout: 5000 }
          );
        }
      } finally {
        await server.close();
      }
    },
    60_000
  );

  it("reloads the page for a file beside one that the map reads and is shown by", async () => {
    write({
      file: "map/map.config.mjs",
      text: `export default { title: "One", codebase: { sections: [{ kind: "facts", title: "All", facts: [{ value: "1", description: "word", proof: [{ file: "main.js", from: 'words.js' }] }] }] } };`,
    });
    write({
      file: "main.js",
      text: 'import "virtual:yagram";\nimport "./words.js";',
    });
    write({ file: "words.js", text: "export const words = 1;" });
    const server = await servePage({ folder: join(root, "map"), port: 0 });
    try {
      for (const file of ["main.js", "words.js"]) {
        await server.transformRequest(`/@fs${join(root, file)}`);
      }
      await server.transformRequest("virtual:yagram");
      const { opened, heard } = hear({ server, word: "full-reload" });
      await opened;
      await setTimeout(300);
      write({ file: "words.js", text: "export const words = 2;" });
      expect(await heard).toContain("full-reload");
    } finally {
      await server.close();
    }
  }, 10_000);

  describe("a change that no watched file tells of", () => {
    const places = (path: string) => CONFIG.replace("map/map.config.mjs", path);

    function run(...args: string[]) {
      const who = ["-c", "user.name=a", "-c", "user.email=a@example.com"];
      const { status, stderr } = spawnSync("git", [...who, ...args], {
        cwd: root,
        encoding: "utf8",
      });
      expect(status, stderr).toBe(0);
    }

    /** The server, with a page that has its map and listens. */
    async function openPage(compareWith?: string) {
      const folder = join(root, "map");
      const server = await servePage({ folder, port: 0, compareWith });
      const page = hear({ server, word: "full-reload" });
      await page.opened;
      const given = await server.transformRequest("virtual:yagram");
      return { server, page, given: given?.code };
    }

    it("is noticed when a folder that the map only names is renamed", async () => {
      write({ file: "docs/plans/one.md", text: "" });
      write({ file: "map/map.config.mjs", text: places("docs/plans") });
      const { server, page } = await openPage();
      try {
        renameSync(join(root, "docs/plans"), join(root, "docs/ideas"));
        await page.heard;
        await expect(server.transformRequest("virtual:yagram")).rejects.toThrow(
          "docs/plans, which is gone"
        );
      } finally {
        await server.close();
      }
    }, 30_000);

    it("is noticed when a file changed before it was watched", async () => {
      write({ file: "map/map.config.mjs", text: CONFIG });
      const { server, page } = await openPage();
      try {
        server.watcher.unwatch(join(root, "map/map.config.mjs"));
        write({
          file: "map/map.config.mjs",
          text: CONFIG.replace("One", "Two"),
        });
        await page.heard;
        const now = await server.transformRequest("virtual:yagram");
        expect(now?.code).toContain("Two");
      } finally {
        await server.close();
      }
    }, 30_000);

    it("is noticed when the commit moves that the map is compared with", async () => {
      write({ file: "map/map.config.mjs", text: CONFIG });
      run("add", "map/map.config.mjs");
      run("commit", "--quiet", "--no-verify", "-m", "one");
      write({ file: "map/map.config.mjs", text: CONFIG.replace("All", "Any") });
      const { server, page, given } = await openPage("HEAD");
      try {
        run("add", "map/map.config.mjs");
        run("commit", "--quiet", "--no-verify", "-m", "two");
        await page.heard;
        const now = await server.transformRequest("virtual:yagram");
        expect(now?.code).not.toBe(given);
      } finally {
        await server.close();
      }
    }, 30_000);

    it("is told to a page that was still loading then", async () => {
      write({ file: "map/map.config.mjs", text: CONFIG });
      const { server, page } = await openPage();
      const opens = async (data?: { at: number }) => {
        const [address = ""] = server.resolvedUrls?.local ?? [];
        const socket = new WebSocket(
          `${address.replace("http", "ws")}?token=${server.config.webSocketToken}`,
          "vite-hmr"
        );
        const told: string[] = [];
        socket.addEventListener("message", ({ data }) => told.push(`${data}`));
        await once(socket, "open");
        socket.send(
          JSON.stringify({
            type: "custom",
            event: "yagram:opened",
            data,
          })
        );
        await setTimeout(500);
        socket.close();
        return told.join();
      };
      try {
        write({ file: "map/map.config.mjs", text: CONFIG.replace("A", "B") });
        await page.heard;
        expect(await opens({ at: 0 })).toContain("yagram:changed");
        // A busy disk can tell of one change twice.
        await setTimeout(1000);
        expect(await opens({ at: Date.now() })).not.toContain("yagram:changed");
        expect(await opens()).not.toContain("yagram:changed");
      } finally {
        await server.close();
      }
    }, 30_000);

    it("is told to every page when one that is opened anew finds it", async () => {
      write({ file: "docs/plans/one.md", text: "" });
      write({ file: "map/map.config.mjs", text: places("docs/plans") });
      const { server, page } = await openPage();
      try {
        rmSync(join(root, "docs"), { recursive: true });
        const [address = ""] = server.resolvedUrls?.local ?? [];
        await fetch(address, { headers: { accept: "text/html" } });
        const start = Date.now();
        await expect(
          server.transformRequest("virtual:yagram")
        ).rejects.toThrow();
        await page.heard;
        expect(Date.now() - start).toBeLessThan(1000);
      } finally {
        await server.close();
      }
    }, 30_000);

    it("is noticed when it is undone before the next look", async () => {
      write({ file: "docs/plans/one.md", text: "" });
      write({ file: "map/map.config.mjs", text: places("docs/plans") });
      const { server, page } = await openPage();
      try {
        // Until it has looked at the map as it is now.
        await setTimeout(6000);
        renameSync(join(root, "docs/plans"), join(root, "docs/ideas"));
        await fetch(server.resolvedUrls?.local[0] ?? "", {
          headers: { accept: "text/html" },
        });
        await expect(
          server.transformRequest("virtual:yagram")
        ).rejects.toThrow();
        await page.heard;
        // As a page does that is loaded again.
        await expect(
          server.transformRequest("virtual:yagram")
        ).rejects.toThrow();
        const next = hear({ server, word: "full-reload" });
        await next.opened;
        renameSync(join(root, "docs/ideas"), join(root, "docs/plans"));
        await next.heard;
        const now = await server.transformRequest("virtual:yagram");
        expect(now?.code).toContain("docs/plans");
      } finally {
        await server.close();
      }
    }, 30_000);

    it("is noticed when a file is written that the theme already imports", async () => {
      write({
        file: "map/map.config.mjs",
        text: CONFIG.replace("{ title", '{ theme: "theme.css", title'),
      });
      write({ file: "map/theme.css", text: '@import "./colors.css";' });
      const { server, page } = await openPage();
      const address = `${server.resolvedUrls?.local[0]}@fs${join(root, "map/theme.css")}`;
      const load = () => fetch(address, { headers: { accept: "text/css" } });
      try {
        await server.transformRequest("virtual:yagram/look");
        expect((await load()).status).toBe(500);
        // A look that finds it still missing.
        await setTimeout(4000);
        write({ file: "map/colors.css", text: ":root { --map-accent: red; }" });
        await page.heard;
        expect(await (await load()).text()).toContain("--map-accent: red");

        // And at once: a second one, there before anybody has looked for it.
        for (const name of ["more", "most"]) {
          const again = hear({ server, word: "full-reload" });
          await again.opened;
          const text = `@import "./colors.css"; @import "./${name}.css";`;
          write({ file: "map/theme.css", text });
          await setTimeout(500);
          expect((await load()).status).toBe(500);
          write({ file: `map/${name}.css`, text: `:root { --${name}: 1; }` });
          await again.heard;
          expect(await (await load()).text()).toContain(`--${name}: 1`);
        }
      } finally {
        await server.close();
      }
    }, 60_000);

    it("does not load the page again and again for a map that differs each time", async () => {
      write({
        file: "map/map.config.mjs",
        text: CONFIG.replace('"One"', "process.hrtime().join()"),
      });
      // So that the config is older than the page's reading of it.
      await setTimeout(500);
      const { server, page, given } = await openPage();
      try {
        const [address = ""] = server.resolvedUrls?.local ?? [];
        await fetch(address, { headers: { accept: "text/html" } });
        const now = await server.transformRequest("virtual:yagram");
        expect(now?.code).not.toBe(given);
        const first = await Promise.race([page.heard, setTimeout(4000, "")]);
        expect(first).toBe("");
      } finally {
        await server.close();
      }
    }, 30_000);

    it("is noticed after another HTML page was written, of which only its readers are told", async () => {
      write({ file: "docs/plans/one.md", text: "" });
      write({ file: "map/map.config.mjs", text: places("docs/plans") });
      const { server, page } = await openPage();
      try {
        server.environments.client.hot.send({
          type: "full-reload",
          path: "/coverage/index.html",
        });
        await page.heard;
        const next = hear({ server, word: "full-reload" });
        await next.opened;
        renameSync(join(root, "docs/plans"), join(root, "docs/ideas"));
        await next.heard;
      } finally {
        await server.close();
      }
    }, 30_000);

    it("is told once to a page that has no map", async () => {
      write({ file: "docs/plans/one.md", text: "" });
      write({ file: "map/map.config.mjs", text: places("docs/plans") });
      const { server, page } = await openPage();
      const reloads: string[] = [];
      try {
        const [address = ""] = server.resolvedUrls?.local ?? [];
        const socket = new WebSocket(
          `${address.replace("http", "ws")}?token=${server.config.webSocketToken}`,
          "vite-hmr"
        );
        socket.addEventListener("message", ({ data }) => {
          if (String(data).includes("full-reload")) {
            reloads.push(String(data));
          }
        });
        await once(socket, "open");
        renameSync(join(root, "docs/plans"), join(root, "docs/ideas"));
        await page.heard;
        await setTimeout(8000);
        socket.close();
        expect(reloads).toHaveLength(1);
      } finally {
        await server.close();
      }
    }, 30_000);

    it("does not load the page again for a file that says nothing to the map", async () => {
      write({ file: "map/map.config.mjs", text: CONFIG });
      const { server, page } = await openPage();
      try {
        write({ file: "src/new.ts", text: "" });
        const first = await Promise.race([page.heard, setTimeout(6000, "")]);
        expect(first).toBe("");
      } finally {
        await server.close();
      }
    }, 30_000);
  });

  it("keeps the packages of two maps of one repository apart", async () => {
    write({ file: "package.json", text: "{}" });
    write({ file: "node_modules/a/package.json", text: "{}" });
    write({ file: "one/map.config.mjs", text: CONFIG });
    write({ file: "two/map.config.mjs", text: CONFIG });
    const servers = await Promise.all(
      ["one", "two"].map((name) =>
        servePage({ folder: join(root, name), port: 0 })
      )
    );
    try {
      const [one, two] = servers.map(({ config }) => config.cacheDir);
      expect(one).toContain("node_modules/.cache/yagram/");
      expect(two).not.toBe(one);
    } finally {
      await Promise.all(servers.map((server) => server.close()));
    }
  });

  it.each([
    [
      "an install says so",
      "app/node_modules/.package-lock.json",
      '{ "version": "2" }',
    ],
    [
      "one is another without a word",
      "app/node_modules/one/package.json",
      '{ "version": "2" }',
    ],
  ])(
    "makes the packages anew once %s, at the next start and in this one",
    async (_, file, text) => {
      write({ file: "map/map.config.mjs", text: CONFIG });
      write({
        file: "app/package.json",
        text: '{ "dependencies": { "one": "*" } }',
      });
      write({
        file: "app/node_modules/one/package.json",
        text: '{ "version": "1" }',
      });
      const serve = () => servePage({ folder: join(root, "map"), port: 0 });
      // Vite compares the names of its plugins with those that it kept.
      const namesOf = ({ config }: Awaited<ReturnType<typeof serve>>) =>
        config.plugins.map(({ name }) => name).join();
      const first = await serve();
      const before = namesOf(first);
      await first.close();
      const second = await serve();
      try {
        expect(namesOf(second)).toBe(before);
        write({ file, text });
        await vi.waitFor(() => expect(namesOf(second)).not.toBe(before), 5000);
      } finally {
        await second.close();
      }
      // What this one made since can hold packages from where they were before.
      const third = await serve();
      const after = namesOf(third);
      await third.close();
      expect([before, namesOf(second)]).not.toContain(after);
    },
    60_000
  );

  it("says why it cannot serve from a folder that `git clone` named after an address", async () => {
    write({ file: "My%20Shop/map/map.config.mjs", text: CONFIG });
    const served = servePage({ folder: join(root, "My%20Shop/map"), port: 0 });
    await expect(served).rejects.toThrow('has a "%" in it');
  });

  it("gives the page the icon and title that the config names by now", async () => {
    const withIcon = (icon: string) =>
      CONFIG.replace('title: "One",', `title: "Of ${icon}", icon: "${icon}",`);
    write({ file: "map/one.svg", text: "<svg/>" });
    write({ file: "map/map.config.mjs", text: withIcon("one.svg") });
    const server = await servePage({ folder: join(root, "map"), port: 0 });
    const [address = ""] = server.resolvedUrls?.local ?? [];
    const open = async () => {
      const response = await fetch(address, {
        headers: { accept: "text/html" },
      });
      return `${response.status} ${await response.text()}`;
    };
    try {
      expect(await open()).toMatch(/^200[\s\S]*Of one\.svg[\s\S]*image\/svg/);
      rmSync(join(root, "map/one.svg"));
      expect(await open()).toMatch(/^200/);
      await expect(server.transformRequest("virtual:yagram")).rejects.toThrow(
        "icon names one.svg"
      );
      write({ file: "map/two.png", text: "" });
      write({ file: "map/map.config.mjs", text: withIcon("two.png") });
      expect(await open()).toMatch(/^200[\s\S]*Of two\.png[\s\S]*image\/png/);
      write({ file: "map/map.config.mjs", text: "export default {" });
      expect(await open()).toMatch(/^200[\s\S]*Of two\.png/);
      write({ file: "map/two.webp", text: "" });
      write({ file: "map/map.config.mjs", text: withIcon("two.webp") });
      expect(await open()).toMatch(/^200/);
      await expect(server.transformRequest("virtual:yagram")).rejects.toThrow(
        "SVG, PNG or ICO"
      );
    } finally {
      await server.close();
    }
  }, 60_000);

  it("forgets what was wrong as soon as it is corrected, also where no HTML goes through Vite", async () => {
    write({ file: "map/map.config.mjs", text: CONFIG });
    const server = await servePage({ folder: join(root, "map"), port: 0 });
    let timesTold = 0;
    server.watcher.on("change", () => {
      timesTold += 1;
    });
    async function change(text: string) {
      timesTold = 0;
      write({ file: "map/map.config.mjs", text });
      await vi.waitFor(() => expect(timesTold).toBeGreaterThan(0), 10_000);
      await setTimeout(400);
    }
    try {
      await server.transformRequest("virtual:yagram");
      await change("export default {");
      await expect(server.transformRequest("virtual:yagram")).rejects.toThrow();
      await change(CONFIG);
      // What a page is told as it connects.
      const { heard } = hear({ server, word: '"type"' });
      expect(await heard).toContain("connected");
      const told: string[] = [];
      const socket = new WebSocket(
        `${(server.resolvedUrls?.local[0] ?? "").replace("http", "ws")}?token=${server.config.webSocketToken}`,
        "vite-hmr"
      );
      socket.addEventListener("message", ({ data }) => told.push(String(data)));
      await vi.waitFor(() => expect(told).not.toEqual([]), 10_000);
      await setTimeout(500);
      socket.close();
      expect(told.join()).not.toContain('"error"');
    } finally {
      await server.close();
    }
  }, 60_000);

  it.each([
    ["is not written to its end", "export const title = ;", "map/tour.mjs"],
    ["fails", 'throw new Error("no");', "map/tour.mjs"],
    [
      "reads a file that is wrong",
      'export const title = "Two"; export const told = [{ id: "all", noun: "rule", source: { find: ({ read }) => { throw new Error(read("rules.txt")); } } }];',
      "rules.txt",
    ],
  ])(
    "follows a new file that %s before the map was ever read with it",
    async (_, text, corrected) => {
      write({ file: "map/map.config.mjs", text: CONFIG });
      const server = await servePage({ folder: join(root, "map"), port: 0 });
      const told: string[] = [];
      server.watcher.on("change", (file) => told.push(file));
      try {
        await server.transformRequest("virtual:yagram");
        write({ file: "rules.txt", text: "wrong" });
        write({ file: "map/tour.mjs", text });
        write({
          file: "map/map.config.mjs",
          text: `import * as tour from "./tour.mjs"; ${CONFIG.replace('title: "One",', "title: tour.title, told: tour.told,")}`,
        });
        await vi.waitFor(() => expect(told).not.toEqual([]), 10_000);
        await expect(
          server.transformRequest("virtual:yagram")
        ).rejects.toThrow();
        await setTimeout(500);
        told.length = 0;
        write({ file: corrected, text: 'export const title = "Two";' });
        await vi.waitFor(
          () => expect(told).toContain(join(root, corrected)),
          10_000
        );
      } finally {
        await server.close();
      }
    },
    60_000
  );

  it("reads the map again when it was corrected while an older one was read", async () => {
    const file = "map/map.config.mjs";
    const config = (descriptions: string) => `
      const source = { find: () => [{ name: "one" }] };
      const show = { as: "table", columns: ["Name", "Text"] };
      export default { title: "One", codebase: { sections: [{ kind: "catalog", id: "all", title: "All", noun: "file", source, show, descriptions: ${descriptions} }] } };`;
    // Its reading begins, and ends once the file `go` is there.
    const slowAndWrong = `
      import { existsSync, writeFileSync } from "node:fs";
      writeFileSync(${JSON.stringify(join(root, "begun"))}, "");
      while (!existsSync(${JSON.stringify(join(root, "go"))})) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      ${config("{}")}`;
    write({ file, text: config('{ one: "Before." }') });
    const server = await servePage({ folder: join(root, "map"), port: 0 });
    let timesTold = 0;
    server.watcher.on("change", () => {
      timesTold += 1;
    });
    async function change(text: string) {
      timesTold = 0;
      write({ file, text });
      await vi.waitFor(() => expect(timesTold).toBeGreaterThan(0), 10_000);
      await setTimeout(400);
    }
    try {
      await server.transformRequest("virtual:yagram");
      await change(slowAndWrong);
      const reading = server.transformRequest("virtual:yagram");
      await vi.waitFor(() => readFileSync(join(root, "begun")), 10_000);
      await change(config('{ one: "After." }'));
      write({ file: "go", text: "" });
      expect((await reading)?.code).toContain("After.");
      // One that stays wrong is still told.
      await change(config("{}"));
      await expect(server.transformRequest("virtual:yagram")).rejects.toThrow(
        "differ"
      );
    } finally {
      await server.close();
    }
  }, 60_000);

  it("draws with components that were made for the repository's own app", async () => {
    write({
      file: "map/map.config.mjs",
      text: 'export default { title: "One", components: "./components.ts", codebase: { sections: [{ kind: "places", title: "All", places: [{ path: "src/cn.ts", description: "" }] }] } };',
    });
    write({
      file: "tsconfig.json",
      text: '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
    });
    write({ file: "src/cn.ts", text: "export const cn = String;" });
    write({
      file: "map/components.ts",
      text: 'import { cn } from "@/cn";\nexport const components = { cn };',
    });
    const server = await servePage({ folder: join(root, "map"), port: 0 });
    try {
      const file = join(root, "map/components.ts");
      const drawn = await server.transformRequest(`/@fs${file}`);
      expect(drawn?.code).toContain("/src/cn.ts");
      // Where the page gets what `process.env` is, before any component runs.
      const globals = await server.transformRequest("/@vite/env");
      expect(globals?.code).toContain('"process.env": {}');
    } finally {
      await server.close();
    }
  });

  it.each([
    ["hono/jsx", "react/jsx"],
    ["elements/component", "react/jsx"],
    ["@emotion/react", "@emotion/react/jsx"],
  ])(
    "draws components with React where the app's JSX is that of %s",
    async (library, expected) => {
      write({
        file: "map/map.config.mjs",
        text: 'export default { title: "One", components: "./components.tsx", codebase: { sections: [] } };',
      });
      write({
        file: "tsconfig.json",
        text: `{ "compilerOptions": { "jsx": "react-jsx", "jsxImportSource": "${library}" } }`,
      });
      write({
        file: "map/components.tsx",
        text: "export const components = { Card: () => <b>One</b> };",
      });
      write({ file: "node_modules/elements/package.json", text: "{}" });
      write({
        file: "node_modules/@emotion/react/package.json",
        text: '{ "peerDependencies": { "react": ">=16" } }',
      });
      for (const runtime of ["jsx-runtime", "jsx-dev-runtime"]) {
        write({
          file: `node_modules/@emotion/react/${runtime}/index.js`,
          text: "export const jsxDEV = 1, jsx = 1;",
        });
      }
      const server = await servePage({ folder: join(root, "map"), port: 0 });
      try {
        const file = join(root, "map/components.tsx");
        const drawn = await server.transformRequest(`/@fs${file}`);
        const [, from] = /from "([^"]*jsx[^"]*)"/.exec(drawn?.code ?? "") ?? [];
        expect(from?.replaceAll("_", "/")).toContain(expected);
      } finally {
        await server.close();
      }
    }
  );
});
