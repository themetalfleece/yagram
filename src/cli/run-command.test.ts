import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { runCommand } from "./run-command.ts";

it.each([
  { file: "package-lock.json", text: "{}", command: "npx yagram" },
  { file: "pnpm-lock.yaml", text: "", command: "pnpm exec yagram" },
  { file: "yarn.lock", text: "", command: "yarn yagram" },
  { file: "package.json", text: '{ "name": "pnpm" }', command: "npx yagram" },
  {
    file: "package.json",
    text: '{ "packageManager": "pnpm@12.31.0" }',
    command: "pnpm exec yagram",
  },
  {
    // As `pnpm init` writes it, before anything is installed.
    file: "package.json",
    text: `{ "devEngines": {
      "packageManager": { "name": "pnpm", "version": "^12.31.0", "onFail": "download" }
    } }`,
    command: "pnpm exec yagram",
  },
  {
    file: "package.json",
    text: '{ "packageManager": "npm@11.21.3" }',
    command: "npx yagram",
    left: "pnpm-lock.yaml",
  },
])("says $command beside $file with $text", ({ file, text, command, left }) => {
  const root = mkdtempSync(join(tmpdir(), "yagram-"));
  try {
    const folder = join(root, "docs/system-map");
    mkdirSync(folder, { recursive: true });
    mkdirSync(join(root, ".git"));
    writeFileSync(join(root, file), text);
    if (left !== undefined) {
      writeFileSync(join(root, left), "");
    }
    expect(runCommand(root)).toBe(command);
    expect(runCommand(folder)).toBe(command);
  } finally {
    rmSync(root, { recursive: true });
  }
});
