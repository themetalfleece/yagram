import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { withoutComments } from "../code/comments.ts";
import { hasConfig, refuseUnreadable } from "../config/load-map.ts";
import type { MapConfig } from "../config/map.types.ts";
import { findSkillFolders, installSkill, sharedFolders } from "./skill.ts";

const TEMPLATE = resolve(import.meta.dirname, "../../template");

/** What the starter says of its one box, and no map that somebody wrote. */
const PLACEHOLDER = "Replace this box with the parts of your own system.";

/** Whether a map is still the one that is started here. */
export function isStarter({ system }: MapConfig): boolean {
  return Object.values(system?.nodes ?? {}).some(({ details = [] }) =>
    details.includes(PLACEHOLDER)
  );
}

/** The paths a config of TypeScript lists under a name, or nothing when it has no such list. */
function pathsIn({
  text,
  name,
}: {
  text: string;
  name: string;
}): string[] | undefined {
  const list = new RegExp(`"${name}"\\s*:\\s*\\[([^\\]]*)\\]`).exec(text)?.[1];
  return list
    ?.matchAll(/"([^"]*)"/g)
    .map(([, path = ""]) => path.replace(/^(?:\.\/)+/, ""))
    .toArray();
}

/** Whether a path of such a list takes in a folder: itself, one over it, or any by a pattern. */
function isReaching({
  path,
  folder,
}: {
  path: string;
  folder: string;
}): boolean {
  const [fixed = ""] = path.split("*");
  const start = fixed.replace(/\/$/, "");
  return start === "" || start === "." || `${folder}/`.startsWith(`${start}/`);
}

/**
 * What to do about a config of TypeScript at the root that compiles every file there is, and writes
 * what it makes. One more folder of sources then moves all that it writes.
 */
export function compilerAdvice({
  root,
  folder,
}: {
  root: string;
  folder: string;
}): string | undefined {
  const path = join(root, "tsconfig.json");
  const text = existsSync(path)
    ? withoutComments({
        text: readFileSync(path, "utf8"),
        hasHashComments: false,
      })
    : "";
  const map = relative(root, folder).split(sep).join("/");
  const reaches = (path: string) => isReaching({ path, folder: map });
  const included =
    pathsIn({ text, name: "include" }) ??
    (pathsIn({ text, name: "files" }) === undefined ? ["**/*"] : []);
  const excluded = pathsIn({ text, name: "exclude" });
  if (
    text === "" ||
    /"noEmit"\s*:\s*true/.test(text) ||
    !included.some(reaches) ||
    excluded?.some((path) => !path.startsWith("*") && reaches(path)) === true
  ) {
    return undefined;
  }
  const advice = `tsc compiles the map's files too by your tsconfig.json, and may write your build to other folders. Add "${map}" to the exclude of the config you build with.`;
  if (excluded !== undefined) {
    return advice;
  }
  const [, output] = /"outDir"\s*:\s*"(?:\.\/)?([^"]+?)\/?"/.exec(text) ?? [];
  const built =
    output === undefined ? "the folder it builds to" : `"${output}"`;
  return `${advice} If that has none yet, name ${built} in it too: TypeScript leaves that out by itself only while there is no exclude.`;
}

/** Starts a map in `folder` and installs the skill. Returns the files it wrote, from the root, and of the skill the main one. */
export function startMap({
  root,
  folder,
}: {
  root: string;
  folder: string;
}): string[] {
  if (hasConfig(folder)) {
    throw new Error(
      `${folder} already has a map. To install its skill, run \`yagram skill\`.`
    );
  }
  if (existsSync(folder) && !statSync(folder).isDirectory()) {
    throw new Error(`${folder} is a file. Give the folder for the map.`);
  }
  refuseUnreadable(realpathSync(root));
  refuseUnreadable(folder);
  const names = readdirSync(TEMPLATE);
  const taken = names.filter((name) => existsSync(join(folder, name)));
  if (taken.length > 0) {
    throw new Error(`${folder} already has ${taken.join(", ")}.`);
  }

  const skills = findSkillFolders(root);
  const shared = sharedFolders({ root, folders: skills });
  mkdirSync(folder, { recursive: true });
  for (const name of names) {
    const text = readFileSync(join(TEMPLATE, name), "utf8");
    writeFileSync(
      join(folder, name),
      text
        .replace(
          '["SKILLS_FOLDERS"]',
          `[${shared.map((skillFolder) => `"${skillFolder}"`).join(", ")}]`
        )
        .replace("REVIEWED", new Date().toISOString().slice(0, 10))
    );
  }
  // npm leaves a `.gitignore` out of what it publishes, so the template cannot hold it.
  const ignore = join(folder, ".gitignore");
  const hasIgnore = existsSync(ignore);
  if (!hasIgnore) {
    writeFileSync(ignore, "dist/\nnode_modules/\n");
  }
  const written = [...names, ...(hasIgnore ? [] : [".gitignore"])];
  return [
    ...written.map((name) => relative(root, join(folder, name))),
    ...skills.map((skillFolder) => installSkill({ root, folder: skillFolder })),
  ];
}
