import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { findRoot, isIgnored, isLeftOut } from "../code/repository.ts";
import { DEFAULT_FOLDER, hasConfig, loadConfig } from "../config/load-map.ts";
import type { MapConfig } from "../config/map.types.ts";
import { runCommand } from "./run-command.ts";

const SHIPPED = resolve(import.meta.dirname, "../../skills");

/** The file an agent opens, which names the others beside it where they are due. */
const NAME = "yagram/SKILL.md";

/** All files of the skill, that one first. */
const FILES = [
  NAME,
  ...readdirSync(join(SHIPPED, "yagram"))
    .map((name) => `yagram/${name}`)
    .filter((name) => name !== NAME)
    .toSorted(),
];

/** The folder most agents read skills from, and Claude Code's, which reads no other. */
const SHARED = ".agents/skills";
const CLAUDE = ".claude/skills";

/** Where a repository's skills go so that every agent finds them, once when one links to the other. */
export function findSkillFolders(root: string): string[] {
  const [shared, claude] = [SHARED, CLAUDE].map((folder) =>
    existsSync(join(root, folder)) ? realpathSync(join(root, folder)) : folder
  );
  return shared === claude ? [SHARED] : [SHARED, CLAUDE];
}

/**
 * The ones of these folders that others get too. A copy that git ignores serves whoever installed it
 * alone, so no config can ask for it: the check would fail in every clone.
 */
export function sharedFolders({
  root,
  folders,
}: {
  root: string;
  folders: string[];
}): string[] {
  return folders.filter(
    (folder) => !isIgnored({ root, file: join(folder, NAME) })
  );
}

/** The folders a config names in its `skills`. */
export function skillFoldersOf({ skills = [] }: MapConfig): string[] {
  return typeof skills === "string" ? [skills] : skills;
}

/**
 * Where the skill of a map goes: the git repository, and the folders its config names, or else the
 * ones every agent finds.
 */
export async function locateSkill(
  mapFolder: string
): Promise<{ root: string; folders: string[] }> {
  if (!hasConfig(mapFolder)) {
    const root = findRoot(process.cwd());
    return { root, folders: findSkillFolders(root) };
  }
  const { config } = await loadConfig(mapFolder);
  const root = findRoot(mapFolder);
  const named = skillFoldersOf(config);
  const usual = findSkillFolders(root);
  const shared = sharedFolders({ root, folders: usual });
  // A copy of one's own is no matter of the config, and is brought up to date all the same.
  const own = usual.filter(
    (folder) => !shared.includes(folder) && existsSync(join(root, folder, NAME))
  );
  return {
    root,
    folders: named.length > 0 ? [...new Set([...named, ...own])] : usual,
  };
}

/** Installs this version's skill, over an earlier one, and returns where its main file is. */
export function installSkill({
  root,
  folder,
}: {
  root: string;
  folder: string;
}): string {
  for (const name of FILES) {
    const file = resolve(root, folder, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, readFileSync(join(SHIPPED, name)));
  }
  return relative(root, resolve(root, folder, NAME));
}

/**
 * A text without what a repository's formatter writes in its own way: spaces, quotes, commas,
 * bullets and the lines of a table.
 */
function wordsOf(text: string): string {
  return text.replace(/[^\p{Letter}\p{Number}#./:=@$]+/gu, "");
}

/** Whether the skill in a folder is this version's, all of it, however a formatter wrapped it. */
export function hasSkill({
  root,
  folder,
}: {
  root: string;
  folder: string;
}): boolean {
  return FILES.every((name) => {
    const file = resolve(root, folder, name);
    return (
      existsSync(file) &&
      wordsOf(readFileSync(file, "utf8")) ===
        wordsOf(readFileSync(join(SHIPPED, name), "utf8"))
    );
  });
}

/** What is wrong with the skill in a folder that the config names. */
export function checkSkill({
  root,
  folder,
}: {
  root: string;
  folder: string;
}): string[] {
  if (sharedFolders({ root, folders: [folder] }).length === 0) {
    return [
      `The config's skills name ${folder}, and git ignores ${join(folder, NAME)}, so nobody else gets it. Take the folder out of skills, or have git keep it.`,
    ];
  }
  return hasSkill({ root, folder }) ||
    isLeftOut({ root, file: join(folder, NAME) })
    ? []
    : [
        `${join(folder, NAME)} is not this version's skill. Run \`${runCommand(process.cwd())} skill\`, naming the map's folder when it is not ${DEFAULT_FOLDER}.`,
      ];
}
