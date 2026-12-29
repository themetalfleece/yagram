import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveConfig } from "vite";
import { expect, it, vi } from "vitest";
import { resolveAfresh } from "./resolve-afresh.ts";

it("finds a style that has moved to another place of its name", async () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "yagram-")));
  try {
    const theme = join(root, "theme.scss");
    const before = join(root, "_colors.scss");
    const after = join(root, "colors/_index.scss");
    writeFileSync(before, "");
    const config = await resolveConfig({ configFile: false, root }, "serve");
    resolveAfresh(config);
    const resolve = config.createResolver({
      extensions: [".scss"],
      tryIndex: true,
      tryPrefix: "_",
      preferRelative: true,
    });
    expect(await resolve("./colors", theme)).toBe(before);
    mkdirSync(join(root, "colors"));
    renameSync(before, after);
    await vi.waitFor(
      async () => expect(await resolve("./colors", theme)).toBe(after),
      5000
    );
  } finally {
    rmSync(root, { recursive: true });
  }
});

it("finds a style at once that was missing, when it is told to look anew", async () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "yagram-")));
  try {
    const config = await resolveConfig({ configFile: false, root }, "serve");
    const forget = resolveAfresh(config);
    const resolve = config.createResolver({
      extensions: [".css"],
      preferRelative: true,
    });
    const theme = join(root, "theme.css");
    expect(await resolve("./part.css", theme)).toBeUndefined();
    writeFileSync(join(root, "part.css"), "");
    forget();
    expect(await resolve("./part.css", theme)).toBe(join(root, "part.css"));
  } finally {
    rmSync(root, { recursive: true });
  }
});
