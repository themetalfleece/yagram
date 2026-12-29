/**
 * Raises the version, and writes what the release is made of into a folder: the two files that say
 * the version, and the release's notes, which are its section of the changelog and the commits since
 * the last one. Refuses a version the changelog says nothing of, and one released before that it says
 * more of now. Takes `patch`, `minor` or `major`, or `none` for the version that is there, as the
 * first one is. It commits and pushes nothing.
 */
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  copyFileSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";
import { escaped } from "../src/changes/to-markdown.ts";
import { refuseLatePoints, releaseSection } from "./changelog.ts";

const ROOT = resolve(import.meta.dirname, "..");
const MANIFEST = join(ROOT, "package.json");
const CHANGELOG = join(ROOT, "CHANGELOG.md");

const argumentsSchema = z.tuple([
  z.enum(["patch", "minor", "major", "none"]),
  z.string(),
]);

function git(...options: string[]): string {
  return execFileSync("git", options, { cwd: ROOT, encoding: "utf8" }).trim();
}

const given = argumentsSchema.safeParse(process.argv.slice(2));
if (!given.success) {
  throw new Error(
    "Say what to raise, and where to: node scripts/prepare-release.ts <patch|minor|major|none> <folder>"
  );
}
const [raised, folder] = given.data;

if (raised !== "none") {
  execFileSync("npm", ["version", raised, "--no-git-tag-version"], {
    cwd: ROOT,
    stdio: ["ignore", "ignore", "inherit"],
  });
}
const { version } = z
  .object({ version: z.string() })
  .parse(JSON.parse(readFileSync(MANIFEST, "utf8")));

const tags = git("tag", "--list", "v*").split("\n");
if (tags.includes(`v${version}`)) {
  throw new Error(`There is a tag v${version} already. Raise the version.`);
}

const [last = ""] = git(
  "tag",
  "--list",
  "v*",
  "--merged=HEAD",
  "--sort=-v:refname"
).split("\n");
const written = readFileSync(CHANGELOG, "utf8");
if (last !== "") {
  const released = git("show", `${last}:CHANGELOG.md`);
  refuseLatePoints({ changelog: written, released });
}
const { changelog, section } = releaseSection({ changelog: written, version });
writeFileSync(CHANGELOG, changelog);

const commits = git(
  "log",
  "--no-merges",
  "--format=%h %s",
  ...(last === "" ? [] : [`${last}..HEAD`])
);
if (commits === "") {
  throw new Error(`Nothing has been committed since ${last}.`);
}

/** Its words as they are, naming nobody. A number of a pull request still leads there. */
function lineOf(commit: string): string {
  const [revision, ...words] = commit.split(" ");
  const subject = escaped(words.join(" ")).replaceAll("#\u200b", "#");
  return `- ${subject} (${revision})`;
}

const list = commits.split("\n").map(lineOf).join("\n");
const notes = `${section}\n\n## Commits\n\n${list}`;

mkdirSync(folder, { recursive: true });
copyFileSync(MANIFEST, join(folder, "package.json"));
copyFileSync(CHANGELOG, join(folder, "CHANGELOG.md"));
writeFileSync(join(folder, "notes.md"), `${notes}\n`);
if (process.env.GITHUB_OUTPUT !== undefined) {
  appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\n`);
}
console.log(`${version}:\n\n${notes}`);
