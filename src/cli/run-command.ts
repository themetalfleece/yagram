import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const COMMANDS = new Map([
  ["npm", "npx yagram"],
  ["pnpm", "pnpm exec yagram"],
  ["yarn", "yarn yagram"],
]);

/** What a package manager leaves in a repository. */
const LOCKFILES = [
  { file: "pnpm-lock.yaml", manager: "pnpm" },
  { file: "pnpm-workspace.yaml", manager: "pnpm" },
  { file: "yarn.lock", manager: "yarn" },
  { file: "package-lock.json", manager: "npm" },
];

/** The package manager that a `package.json` names, which refuses to run beside another. */
function namedIn(manifest: string): string | undefined {
  return existsSync(manifest)
    ? /"packageManager"\s*:\s*(?:"|\{[^{}]*"name"\s*:\s*")(\w+)/.exec(
        readFileSync(manifest, "utf8")
      )?.[1]
    : undefined;
}

/**
 * How to run yagram in a folder. A project that `pnpm init` made names pnpm as its package manager,
 * and `npx` refuses to run anything there.
 */
export function runCommand(folder: string): string {
  const manager =
    namedIn(join(folder, "package.json")) ??
    LOCKFILES.find(({ file }) => existsSync(join(folder, file)))?.manager;
  const command = COMMANDS.get(manager ?? "");
  if (command !== undefined) {
    return command;
  }
  const parent = dirname(folder);
  return parent === folder || existsSync(join(folder, ".git"))
    ? "npx yagram"
    : runCommand(parent);
}
