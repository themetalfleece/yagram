/** The `yagram` command. `--help` lists what it does. */
import { existsSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { claimText } from "../changes/claims-to-reread.ts";
import { loadChanges, rereadSince } from "../changes/load-changes.ts";
import { readStory, storyComment } from "../changes/story.ts";
import { changesInBrief, changesToMarkdown } from "../changes/to-markdown.ts";
import { mapPathsOf, reviewSince } from "../check/review.ts";
import { findRoot, sparseFilesIn, submodulesIn } from "../code/repository.ts";
import { DEFAULT_FOLDER, type LoadedMap, loadMap } from "../config/load-map.ts";
import type { MapChanges } from "../config/page-map.types.ts";
import { buildPage, servePage } from "../vite/page-server.ts";
import type { PageOptions } from "../vite/plugin.ts";
import { compilerAdvice, isStarter, startMap } from "./init.ts";
import { otherVersionBeside, versionIn } from "./installed.ts";
import { runCommand } from "./run-command.ts";
import {
  checkSkill,
  hasSkill,
  installSkill,
  locateSkill,
  skillFoldersOf,
} from "./skill.ts";
import { writeIndex } from "./write-index.ts";

/** How many sentences without code are listed at once. */
const MOST_PLACES = 20;

const HELP = `yagram <command> [folder]

  init    Start a map in the folder, and install the agent skill
  check   Fail when the map and the code differ
  due     List what changed in the code since the map was last read against it, and the sentences
          whose code that was. Fail when it was over a month ago
  dev     Serve the page, following changes (--port <number>). It has a field for questions, which
          your own agent answers from the code
  build   Build the page (--out <folder>, --single-file)
  diff    Print what changed in the map and in the structure of the code since the branch left
          --compare <branch>. --brief is for a comment on a pull request, and links to the page at
          --page <address>
  story   Hold what your agent tells of a branch to the code of both versions (--compare <branch>,
          --story <file>), and print it for the pull request's description
  index   Write which file uses which, in any language, from what its indexer found (--scip <file>,
          once for each)
  skill   Install or update the agent skill (--to <skills folder>)

--agent <command> names what answers questions: claude, codex, or a command that reads a prompt and
prints a reply. YAGRAM_AGENT does too. Without either it is the first of the two installed.
--compare <branch> opens dev and build on what changed since the branch left it. With --story <file>,
dev, build and diff show its workflows too. The file can be a pull request's description.

The folder holds map.config.ts. It is ${DEFAULT_FOLDER} unless named. --version prints the version.`;

/** The options each command reads. Another would do nothing without a word. */
const OPTIONS: Record<string, string[]> = {
  init: [],
  check: [],
  due: [],
  dev: ["port", "agent", "compare", "story"],
  build: ["out", "single-file", "compare", "story"],
  diff: ["compare", "story", "brief", "page"],
  story: ["compare", "story"],
  index: ["scip"],
  skill: ["to"],
};

/** The most folders that a line names. */
const MOST_NAMED = 5;

/** The folders that files are in, no deeper than this. */
function foldersOf({ files, depth }: { files: string[]; depth: number }) {
  return [
    ...new Set(
      files.map(
        (file) =>
          file.split("/").slice(0, -1).slice(0, depth).join("/") || "the root"
      )
    ),
  ];
}

/** How many files there are, and the folders they are in: `12 files in docs, packages/api`. */
function filesIn(files: string[]): string {
  const near = foldersOf({ files, depth: 2 });
  const folders =
    near.length > MOST_NAMED ? foldersOf({ files, depth: 1 }) : near;
  const named = folders.slice(0, MOST_NAMED).join(", ");
  const more =
    folders.length > MOST_NAMED
      ? ` and ${folders.length - MOST_NAMED} more folders`
      : "";
  return `${files.length} ${files.length === 1 ? "file" : "files"} in ${named}${more}`;
}

async function check(folder: string): Promise<void> {
  const loaded = await loadMap(folder);
  const problems = [
    ...loaded.problems,
    ...skillFoldersOf(loaded.config).flatMap((skills) =>
      checkSkill({ root: findRoot(folder), folder: skills })
    ),
  ];
  for (const submodule of submodulesIn(loaded.root)) {
    console.log(`Not on the map: what is in the submodule ${submodule}.`);
  }
  const leftOut = sparseFilesIn(loaded.root);
  if (leftOut.length > 0) {
    console.log(
      `Not on the map: what your sparse checkout leaves out, ${filesIn(leftOut)}. The map can differ from the one of the whole repository.`
    );
  }
  for (const problem of problems) {
    console.error(problem);
  }
  if (problems.length > 0) {
    // An older skill is a problem too, and says itself what to do.
    if (loaded.problems.length > 0) {
      console.error("The map and the code differ. See the yagram skill.");
    }
    process.exitCode = 1;
    return;
  }
  if (isStarter(loaded.config)) {
    console.error(
      "The map is still the one that `yagram init` starts, with boxes that stand for nothing of yours. Have your agent write it with /yagram ($yagram in Codex), or describe your own system in its files."
    );
    process.exitCode = 1;
    return;
  }
  console.log("The map matches the code.");
}

/** The sentences and the flows to read again, as lines to print. */
async function linesToReread({
  loaded,
  base,
}: {
  loaded: LoadedMap;
  base: MapChanges["base"];
}): Promise<string[]> {
  try {
    const { claims, reread } = await rereadSince({ loaded, base });
    const flows = reread.map(
      ({ title, because }) => `- ${title} (${because.join(", ")})`
    );
    return [
      ...(claims.length === 0
        ? []
        : [
            "\nRead these again. Their code changed and they did not:",
            ...claims.map(claimText),
          ]),
      ...(flows.length === 0
        ? []
        : ["\nRead these flows again. What they tell of changed:", ...flows]),
    ];
  } catch (error) {
    // The list of files is still of use without the map as it was.
    console.error(error instanceof Error ? error.message : error);
    return [];
  }
}

/** How many sentences no change of the code would name, and where the first of them are. */
function printUnproven({ claims }: LoadedMap): void {
  const said = claims.filter(({ needsProof }) => needsProof);
  const unproven = said.filter(({ namesCode }) => !namesCode);
  if (unproven.length === 0) {
    return;
  }
  const places = unproven.slice(0, MOST_PLACES).map(({ place }) => place);
  const others = unproven.length - places.length;
  console.log(
    `\n${unproven.length} of ${said.length} steps, boxes and facts name no code, so nothing here says when they go stale. Give them \`proof\`:`
  );
  console.log(places.map((place) => `- ${place}`).join("\n"));
  if (others > 0) {
    console.log(`- and ${others} more`);
  }
}

/** What to read the map against. Exits with 1 when it is time to, so a scheduled run tells. */
async function due(folder: string): Promise<void> {
  const loaded = await loadMap(folder);
  const { reviewed } = loaded.config;
  if (loaded.problems.length > 0) {
    console.log(
      "The map and the code differ, so this may leave some out. Run `yagram check` first.\n"
    );
  }
  if (reviewed === undefined) {
    throw new Error(
      'map.config.ts has no `reviewed`: the day its sentences were last read against the code, such as `reviewed: "2026-12-31"`.'
    );
  }
  const { revision, files, isOld, isUncommitted } = reviewSince({
    root: realpathSync(loaded.root),
    folder: realpathSync(folder),
    mapPaths: mapPathsOf(loaded),
    reviewed,
    skills: skillFoldersOf(loaded.config),
    now: new Date(),
  });
  if (isUncommitted || revision === undefined) {
    console.log(
      `No commit has ${reviewed} as the map's \`reviewed\` yet. Commit it, and this lists what changes after.`
    );
    printUnproven(loaded);
    return;
  }
  if (files.length > 0) {
    console.log(`Changed since the map was read on ${reviewed}:`);
    console.log(files.join("\n"));
  }
  // Also when no code changed since: a branch that is merged later brings what was written before that.
  const toReread = await linesToReread({
    loaded,
    base: { name: reviewed, revision },
  });
  const hasChanged = files.length > 0 || toReread.length > 0;
  if (!hasChanged) {
    console.log(`Nothing changed since the map was read on ${reviewed}.`);
  } else if (files.length === 0) {
    console.log(`Only the map changed since it was read on ${reviewed}.`);
  }
  if (toReread.length > 0) {
    console.log(toReread.join("\n"));
  }
  printUnproven(loaded);
  if (isOld && hasChanged) {
    console.error(
      "That is over a month ago. Ask your agent for `/yagram update`."
    );
    process.exitCode = 1;
  }
}

function init(named: string | undefined): void {
  const folder = resolve(named ?? DEFAULT_FOLDER);
  const root = findRoot(process.cwd());
  const files = startMap({ root, folder });
  console.log(`Wrote ${files.join(", ")}.`);
  const advice = compilerAdvice({ root, folder });
  if (advice !== undefined) {
    console.log(advice);
  }
  console.log(
    `Next: describe your system in map.config.ts, then run \`${[`${runCommand(process.cwd())} dev`, named !== undefined && /\s/.test(named) ? `"${named}"` : named].filter(Boolean).join(" ")}\`. Your agent can do it: ask it for /yagram, or $yagram in Codex.`
  );
}

async function diff({
  folder,
  compareWith,
  storyFile,
  isBrief,
  page,
}: PageOptions & {
  folder: string;
  isBrief: boolean;
  page: string | undefined;
}): Promise<void> {
  if (compareWith === undefined) {
    throw new Error("Name what to compare with: --compare main");
  }
  if (page !== undefined && !isBrief) {
    throw new Error("--page is for --brief, which links to it.");
  }
  const loaded = await loadMap(folder);
  const changes = await loadChanges({ loaded, base: compareWith, storyFile });
  // Also beside the list, which may go to a file.
  for (const problem of loaded.problems) {
    console.error(problem);
  }
  const { problems } = loaded;
  process.stdout.write(
    isBrief
      ? changesInBrief({ changes, problems, page })
      : changesToMarkdown({ changes, problems })
  );
}

/** Holds a story to the code, and prints the comment that a description takes, or what is wrong. */
async function story({
  folder,
  compareWith,
  storyFile,
}: PageOptions & { folder: string }): Promise<void> {
  if (compareWith === undefined || storyFile === undefined) {
    throw new Error(
      "Name what to compare with and the story: --compare main --story story.json"
    );
  }
  const told = readStory(storyFile);
  const changes = await loadChanges({
    loaded: await loadMap(folder),
    base: compareWith,
    storyFile,
  });
  const problems = changes.story?.problems ?? [];
  if ("problem" in told || problems.length > 0) {
    for (const problem of problems) {
      console.error(problem);
    }
    process.exitCode = 1;
    return;
  }
  console.log(storyComment(told.story));
}

function portOf(named: string): number {
  const port = Number(named);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`--port takes a number from 1 to 65535, not "${named}".`);
  }
  return port;
}

function version(): string {
  return versionIn(resolve(import.meta.dirname, "../.."));
}

async function dev({
  folder,
  port,
  ...options
}: PageOptions & {
  folder: string;
  port: string | undefined;
  agent: string | undefined;
}): Promise<void> {
  const server = await servePage({
    ...options,
    folder,
    port: port === undefined ? undefined : portOf(port),
  });
  console.log(`The map is at ${server.resolvedUrls?.local.join(" and ")}`);
}

async function skill({
  folder,
  to,
}: {
  folder: string;
  to: string | undefined;
}): Promise<void> {
  const { root, folders } = await locateSkill(folder);
  // One that a formatter only wrapped anew is left, since the check takes it too.
  const old = (to === undefined ? folders : [resolve(to)]).filter(
    (skills) => !hasSkill({ root, folder: skills })
  );
  if (old.length === 0) {
    console.log(`The skill is the one of yagram ${version()} already.`);
    return;
  }
  const files = old.map((skills) => installSkill({ root, folder: skills }));
  console.log(
    `Wrote ${files.join(", ")}. Ask your agent for /yagram, or $yagram in Codex, to start a map or to bring it up to date.`
  );
}

/** Whether something goes on after the command, as a server does, or is not for this one to end. */
let staysOpen = false;

async function run(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
      port: { type: "string" },
      agent: { type: "string" },
      compare: { type: "string" },
      story: { type: "string" },
      brief: { type: "boolean" },
      page: { type: "string" },
      out: { type: "string" },
      "single-file": { type: "boolean" },
      to: { type: "string" },
      scip: { type: "string", multiple: true },
    },
  });
  // A script's variable that is not set would otherwise stand for some folder or branch.
  const [empty] =
    Object.entries(values).find(([, value]) => [value].flat().includes("")) ??
    [];
  if (empty !== undefined) {
    throw new Error(`--${empty} is given nothing.`);
  }
  if (values.version === true) {
    console.log(version());
    return;
  }
  const [command, named, ...others] = positionals;
  if (others.length > 0) {
    throw new Error(
      `yagram takes one folder, and was given ${others.length + 1}. Put one with spaces in quotes.`
    );
  }
  const folder = resolve(named ?? DEFAULT_FOLDER);
  const options: PageOptions = {
    compareWith: values.compare,
    storyFile: values.story === undefined ? undefined : resolve(values.story),
  };

  const isHelp = values.help === true || ["help"].includes(command ?? "help");
  if (isHelp || command === undefined) {
    console.log(HELP);
    return;
  }
  const unused = Object.keys(values).find(
    (option) =>
      Object.hasOwn(OPTIONS, command) &&
      OPTIONS[command]?.includes(option) === false
  );
  if (unused !== undefined) {
    throw new Error(`yagram ${command} has no --${unused}. See yagram --help.`);
  }
  if (values.story !== undefined && values.compare === undefined) {
    throw new Error(
      "--story tells what changed, so name what to compare with too: --compare main"
    );
  }
  if (command === "init") {
    init(named);
    return;
  }
  const other = otherVersionBeside({ folder, version: version() });
  if (other !== undefined) {
    // It reads the same arguments, and runs in place of this one.
    await import(pathToFileURL(other).href);
    staysOpen = true;
    return;
  }
  if (command === "check") {
    await check(folder);
    return;
  }
  if (command === "due") {
    await due(folder);
    return;
  }
  if (command === "dev") {
    await dev({ ...options, folder, port: values.port, agent: values.agent });
    staysOpen = true;
    return;
  }
  if (command === "build") {
    const built = await buildPage({
      ...options,
      folder,
      outDir: values.out === undefined ? undefined : resolve(values.out),
      isSingleFile: values["single-file"],
    });
    console.log(`Built ${built}.`);
    return;
  }
  if (command === "diff") {
    await diff({
      ...options,
      folder,
      isBrief: values.brief === true,
      page: values.page,
    });
    return;
  }
  if (command === "story") {
    await story({ ...options, folder });
    return;
  }
  if (command === "index") {
    console.log(await writeIndex({ folder, scip: values.scip ?? [] }));
    return;
  }
  if (command === "skill") {
    // Without a name it is installed before there is a map. A name that is mistyped is no such case.
    if (named !== undefined && !existsSync(folder)) {
      throw new Error(`There is no folder ${folder}.`);
    }
    await skill({ folder, to: values.to });
    return;
  }
  throw new Error(`There is no command "${command}".\n\n${HELP}`);
}

// Whoever reads may stop early, as `head` does. What is left to print then has nowhere to go.
for (const stream of [process.stdout, process.stderr]) {
  stream.on("error", (error: NodeJS.ErrnoException) => {
    if (error.code !== "EPIPE") {
      throw error;
    }
  });
}

try {
  await run();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}

// Code that the config imports can leave a timer or a connection open, which would keep it running.
if (!staysOpen) {
  await Promise.all(
    [process.stdout, process.stderr].map(
      (stream) => new Promise((done) => stream.write("", done))
    )
  );
  process.exit();
}
