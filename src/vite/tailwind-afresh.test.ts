import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Plugin, resolveConfig } from "vite";
import { expect, it, vi } from "vitest";
import { tailwindAfresh } from "./tailwind-afresh.ts";

/** The function of a plugin called as Tailwind's, once yagram has wrapped it. */
async function wrapped({
  make,
  isAlone,
  watched = vi.fn(),
}: {
  make: (
    this: { addWatchFile: (file: string) => void },
    code: string,
    name: string
  ) => Promise<string>;
  /** Whether the plugin gives its function without what that is for. */
  isAlone: boolean;
  /** What is told of each file that a style is made from. */
  watched?: (file: string) => void;
}): Promise<(code: string, id: string) => Promise<unknown>> {
  const plugin: Plugin = {
    name: "@tailwindcss/vite:generate:serve",
    transform: isAlone ? make : { handler: make },
  };
  const { plugins } = await resolveConfig(
    { configFile: false, plugins: [plugin] },
    "serve"
  );
  const config = await resolveConfig({ configFile: false }, "serve");
  tailwindAfresh({ ...config, plugins });
  const { transform } = plugin;
  const ask = typeof transform === "object" ? transform.handler : transform;
  return (code, id) =>
    Promise.resolve(
      Reflect.apply(ask ?? vi.fn(), { addWatchFile: watched }, [code, id])
    );
}

/** Asks a plugin for a style, which it makes or fails on, and gives the names it was asked under. */
async function namesAsked({
  id,
  isAlone,
}: {
  id: string;
  isAlone: boolean;
}): Promise<string[]> {
  const make = vi.fn(async (code: string, _: string) => {
    if (code === "wrong") {
      throw new Error("No such class.");
    }
    return code;
  });
  const ask = await wrapped({ make, isAlone });
  for (const code of ["right", "wrong", "wrong", "right", "right"]) {
    const asked = ask(code, id);
    await (code === "wrong"
      ? expect(asked).rejects.toThrow("No such class.")
      : expect(asked).resolves.toBe(code));
  }
  return make.mock.calls.map(([, name]) => name);
}

it.each([true, false])(
  "asks Tailwind under a new name for what it failed on, %s",
  async (isAlone) => {
    expect(await namesAsked({ id: "/a.css", isAlone })).toEqual([
      "/a.css",
      "/a.css",
      "/a.css?again=1",
      "/a.css?again=2",
      "/a.css?again=2",
    ]);
    // What the end says of a style in a page stays there.
    const names = await namesAsked({ id: "/a.html?x&index=0.css", isAlone });
    expect(names.at(-1)).toBe("/a.html?again=2&x&index=0.css");
  }
);

it.each(["\0virtual:one", `data:text/css,${"a".repeat(5000)}`])(
  "hands on a module whose name can be no file's, %#",
  async (id) => {
    const ask = await wrapped({ make: async (code) => code, isAlone: true });
    expect(await ask("one", id)).toBe("one");
    expect(await ask("two", id)).toBe("two");
  }
);

it("has Tailwind make a style once at a time, also after one that failed", async () => {
  const events: string[] = [];
  const make = async (code: string) => {
    events.push(`${code} starts`);
    await new Promise((done) => setTimeout(done, 5));
    events.push(`${code} ends`);
    if (code === "one") {
      throw new Error("No such class.");
    }
    return code;
  };
  const ask = await wrapped({ make, isAlone: true });
  const [one, two] = await Promise.allSettled([
    ask("one", "/a.css"),
    ask("two", "/a.css"),
  ]);
  expect([one?.status, two?.status]).toEqual(["rejected", "fulfilled"]);
  expect(events).toEqual(["one starts", "one ends", "two starts", "two ends"]);
});

it("asks under a new name for text that was read before its file was written", async () => {
  const folder = mkdtempSync(join(tmpdir(), "yagram-"));
  try {
    const file = join(folder, "a.css");
    writeFileSync(file, "new");
    const make = vi.fn(async (code: string, _: string) => code);
    const ask = await wrapped({ make, isAlone: true });
    await ask("old", file);
    await ask("new", file);
    await ask("new", file);
    // A later time says that Tailwind will read it itself.
    utimesSync(file, 4_000_000_000, 4_000_000_000);
    await ask("newer", file);
    expect(make.mock.calls.map(([, name]) => name)).toEqual([
      file,
      `${file}?again=1`,
      `${file}?again=1`,
      `${file}?again=1`,
    ]);
  } finally {
    rmSync(folder, { recursive: true });
  }
});

it("asks under a new name when a file of the style is put back with its older time", async () => {
  const folder = mkdtempSync(join(tmpdir(), "yagram-"));
  try {
    const file = join(folder, "a.css");
    const imported = join(folder, "b.css");
    writeFileSync(file, "a");
    writeFileSync(imported, "b");
    const watched = vi.fn();
    const make = vi.fn(async function (
      this: { addWatchFile: (file: string) => void },
      code: string,
      _: string
    ) {
      this.addWatchFile(imported);
      return code;
    });
    const ask = await wrapped({ make, isAlone: true, watched });
    await ask("a", file);
    await ask("a", file);
    utimesSync(imported, 2, 2);
    await ask("a", file);
    await ask("a", file);
    utimesSync(file, 2, 2);
    await ask("a", file);
    expect(make.mock.calls.map(([, name]) => name.slice(file.length))).toEqual([
      "",
      "",
      "?again=1",
      "?again=1",
      "?again=2",
    ]);
    expect(watched).toHaveBeenCalledTimes(5);
  } finally {
    rmSync(folder, { recursive: true });
  }
});
