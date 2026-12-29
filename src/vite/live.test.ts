import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { request as httpRequest } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build, createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isFromPage } from "./live.ts";
import { pagePlugin, yagram } from "./plugin.ts";

const ANSWER = { question: "Why?", conclusion: "So.", panels: [] };

let root: string;
let server: ViteDevServer;
let port: number;
let token: string;

/** Sends a request with the headers a test wants, also those `fetch` sets by itself. */
function send({
  body,
  headers = {},
  method = "POST",
}: {
  body: unknown;
  headers?: Record<string, string | undefined>;
  method?: string;
}): Promise<{ status: number | undefined; text: string }> {
  const all = {
    host: `localhost:${port}`,
    origin: `http://localhost:${port}`,
    "x-yagram-token": token,
    ...headers,
  };
  const given = Object.fromEntries(
    Object.entries(all).flatMap(([name, value]) =>
      value === undefined ? [] : [[name, value]]
    )
  );
  return new Promise((resolve, reject) => {
    const request = httpRequest(
      { port, host: "127.0.0.1", path: "/__yagram", method, headers: given },
      (response) => {
        let text = "";
        response.setEncoding("utf8").on("data", (chunk: string) => {
          text += chunk;
        });
        response.on("end", () =>
          resolve({ status: response.statusCode, text })
        );
      }
    );
    request.on("error", reject);
    request.end(JSON.stringify(body));
  });
}

beforeAll(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "yagram-")));
  spawnSync("git", ["init", "--quiet"], { cwd: root });
  writeFileSync(
    join(root, "map.config.mjs"),
    'export default { title: "One", codebase: { sections: [{ kind: "places", title: "All", places: [{ path: "map.config.mjs", description: "" }] }] } };'
  );
  const agent = join(root, "agent.mjs");
  writeFileSync(
    agent,
    `let prompt = "";
process.stdin.on("data", (text) => { prompt += text; }).on("end", () =>
  setTimeout(() => console.log(${JSON.stringify(JSON.stringify(ANSWER))}), prompt.includes("Slowly?") ? 2500 : 0));`
  );
  server = await createServer({
    root,
    configFile: false,
    logLevel: "silent",
    optimizeDeps: { noDiscovery: true },
    server: { host: "127.0.0.1", port: 0, ws: false },
    plugins: [yagram({ folder: root, agent: `${process.execPath} ${agent}` })],
  });
  await server.listen();
  const address = server.httpServer?.address();
  if (typeof address !== "object" || address === null) {
    throw new Error("The server listens");
  }
  port = address.port;
  const page = await server.transformRequest("virtual:yagram");
  token = /"token":\s*"([^"]+)"/.exec(page?.code ?? "")?.[1] ?? "";
});

afterAll(async () => {
  await server.close();
  rmSync(root, { recursive: true });
});

const ASK = { question: "Why?", at: "#flow/order" };

describe("the served page's requests", () => {
  it.each<[string, Record<string, string | undefined>]>([
    ["another site's", { origin: "https://example.com" }],
    ["one without an origin", { origin: undefined }],
    ["one without the token", { "x-yagram-token": undefined }],
    ["one with another token", { "x-yagram-token": "guess" }],
    [
      "one through a name that leads here",
      { host: "evil.example", origin: "http://evil.example" },
    ],
  ])("refuses %s", async (_, headers) => {
    expect((await send({ body: ASK, headers })).status).toBe(403);
  });

  it("knows a name that leads here by itself, and does not leave it to Vite", () => {
    function isTaken(host: string): boolean {
      const headers = { host, origin: `http://${host}`, "x-yagram-token": "a" };
      return isFromPage({ sender: "127.0.0.1", headers, token: "a" });
    }
    expect(isTaken("localhost:4180")).toBe(true);
    expect(isTaken("evil.example")).toBe(false);
    expect(isTaken("localhost.evil.example:4180")).toBe(false);
  });

  it("refuses a request it does not know", async () => {
    for (const body of [
      { action: "run" },
      { ...ASK, extra: 1 },
      { ...ASK, at: "https://example.com" },
      { ...ASK, current: { question: "Why?" } },
    ]) {
      expect((await send({ body })).status).toBe(400);
    }
    expect((await send({ body: ASK, method: "PUT" })).status).toBe(403);
  });

  it("answers, and writes nothing", async () => {
    expect(token).not.toBe("");
    const before = readdirSync(root);
    const { text } = await send({ body: { ...ASK, current: ANSWER } });
    expect(JSON.parse(text.trim().split("\n").at(-1) ?? "")).toMatchObject({
      answer: { ...ANSWER, problems: [], draft: ANSWER },
      isStale: false,
    });
    expect(readdirSync(root)).toEqual(before);
  });

  it("is never silent for long while an agent thinks", async () => {
    const { text } = await send({ body: { ...ASK, question: "Slowly?" } });
    expect(text).toContain("\n\n");
    expect(text).toContain('"conclusion":"So."');
  });

  it("opens no file in your editor for another website", async () => {
    const address = `http://127.0.0.1:${port}/__open-in-editor`;
    const statusFor = (site: string) =>
      new Promise((resolve, reject) => {
        httpRequest(address, { headers: { "sec-fetch-site": site } })
          .on("response", (response) => {
            response.resume();
            resolve(response.statusCode);
          })
          .on("error", reject)
          .end();
      });
    expect(await statusFor("cross-site")).toBe(403);
    expect(await statusFor("same-site")).toBe(403);
    // Vite's own answer to a request that names no file.
    expect(await statusFor("same-origin")).toBe(500);
  });

  it("belongs to this computer, whatever a request says of itself", () => {
    const headers = {
      host: "localhost:1",
      origin: "http://localhost:1",
      "x-yagram-token": "token",
    };
    const from = (sender: string | undefined) =>
      isFromPage({ sender, headers, token: "token" });
    expect(["127.0.0.1", "::1", "::ffff:127.0.0.1"].map(from)).toEqual([
      true,
      true,
      true,
    ]);
    expect(["192.168.1.5", "::ffff:10.0.0.1", undefined].map(from)).toEqual([
      false,
      false,
      false,
    ]);
  });

  it("answers one question at a time, and is free again after", async () => {
    const body = { ...ASK, question: "How?" };
    const replies = await Promise.all([send({ body }), send({ body })]);
    expect(replies.map(({ status }) => status).toSorted()).toEqual([200, 400]);
    expect((await send({ body })).status).toBe(200);
  });
});

describe("the served page", () => {
  it("finds a file that was made after it was named, once it is opened again", async () => {
    const folder = join(root, "named");
    mkdirSync(folder);
    writeFileSync(
      join(folder, "map.config.mjs"),
      readFileSync(join(root, "map.config.mjs"), "utf8")
        .replace('title: "One"', 'title: "One", theme: "look.css"')
        .replace('path: "map', 'path: "named/map')
    );
    const page = await createServer({
      root: join(root, "elsewhere"),
      configFile: false,
      logLevel: "silent",
      optimizeDeps: { noDiscovery: true },
      server: { middlewareMode: true, ws: false },
      plugins: [yagram({ folder })],
    });
    const open = async () => {
      await page.transformIndexHtml("/", "<html></html>");
      return page.transformRequest("virtual:yagram/look");
    };
    try {
      await expect(open()).rejects.toThrow("look.css");
      writeFileSync(join(folder, "look.css"), "");
      expect((await open())?.code).toContain("look.css");
    } finally {
      await page.close();
    }
  });

  it("leaves nothing to ask in a build that has a server for a while, as Astro's does", async () => {
    // The very same plugin.
    const plugin = pagePlugin({ folder: root });
    const shared = { configFile: false, logLevel: "silent" } as const;
    const page = await createServer({
      ...shared,
      root,
      optimizeDeps: { noDiscovery: true },
      server: { middlewareMode: true, ws: false },
      plugins: [plugin],
    });
    const served = await page.transformRequest("virtual:yagram");
    await page.close();
    expect(served?.code).toContain("token");
    const entry = join(root, "entry.js");
    writeFileSync(
      entry,
      'import * as map from "virtual:yagram"; console.log(map);'
    );
    const built = await build({
      ...shared,
      root,
      build: { write: false, rolldownOptions: { input: entry } },
      plugins: [plugin],
    });
    const code = JSON.stringify(built);
    expect(code).toContain("One");
    expect(code).not.toContain("token");
  });
});
