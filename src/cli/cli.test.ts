import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { devNull, tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import template from "#template/map.config.ts";
import { mapPathsOf, reviewSince } from "../check/review.ts";
import { describeMap } from "../code/describe-map.ts";
import { loadConfig, loadMap } from "../config/load-map.ts";
import { exampleRepository } from "../testing/example.ts";
import { buildPage } from "../vite/page-server.ts";
import { compilerAdvice, startMap } from "./init.ts";
import { otherVersionBeside } from "./installed.ts";
import {
  checkSkill,
  findSkillFolders,
  installSkill,
  locateSkill,
} from "./skill.ts";

let root: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "yagram-")));
  spawnSync("git", ["init", "--quiet"], { cwd: root });
});

afterEach(() => {
  rmSync(root, { recursive: true });
});

describe("reviewSince", () => {
  const folder = "docs/map";
  const config = `${folder}/map.config.ts`;

  /** The day of the next commits. */
  let today = "2026-02-01";
  beforeEach(() => {
    today = "2026-02-01";
  });

  function run(...args: string[]) {
    const who = ["-c", "user.name=a", "-c", "user.email=a@example.com"];
    const { status, stderr } = spawnSync("git", [...who, ...args], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, GIT_COMMITTER_DATE: `${today}T12:00:00+02:00` },
    });
    expect(status, stderr).toBe(0);
  }
  function commit({ file, text = "" }: { file: string; text?: string }) {
    mkdirSync(join(root, file, ".."), { recursive: true });
    writeFileSync(join(root, file), text);
    run("add", file);
    run("commit", "--quiet", "--no-verify", "--allow-empty", "-m", file);
  }
  function since({ now, of = "." }: { now: string; of?: string }) {
    return reviewSince({
      root: join(root, of),
      folder: join(root, folder),
      mapPaths: of === "." ? [folder] : [],
      reviewed: "2026-02-01",
      skills: ["./.agents/skills/"],
      now: new Date(now),
    });
  }

  it("lists what changed outside the map since it was read, and is due after a month", () => {
    commit({ file: "src/old.ts" });
    commit({ file: config, text: 'reviewed: "2026-02-01"' });
    expect(since({ now: "2027-01-01" })).toMatchObject({
      files: [],
      isOld: true,
    });

    commit({ file: "src/new é.ts" });
    commit({ file: `${folder}/tour.ts` });
    commit({ file: config, text: 'reviewed: "2026-02-01", title' });
    const files = ["src/new é.ts"];
    expect(since({ now: "2026-02-20" })).toMatchObject({ files, isOld: false });
    expect(since({ now: "2026-03-20" })).toMatchObject({ files, isOld: true });
  });

  it("leaves out only the map's own files where its folder holds anything else", () => {
    const map = join(root, folder);
    const own = ["map.config.ts", "flows.ts", "../../src/list.ts"];
    function pathsWith(...told: string[]) {
      const proofs = told.map((file) => ({
        file,
        from: "",
        text: "",
        shown: "",
        lines: 0,
      }));
      const claim = { id: "a", place: "a", address: undefined, text: "a" };
      return mapPathsOf({
        root,
        folder: map,
        ownFiles: own.map((file) => join(map, file)),
        claims: [
          {
            ...claim,
            needsProof: true,
            namesCode: true,
            missesCode: false,
            proofs,
          },
        ],
      });
    }
    function write(file: string) {
      mkdirSync(join(map, file, ".."), { recursive: true });
      writeFileSync(join(map, file), "");
    }

    for (const file of ["package.json", "map.test.tsx", ".gitignore", ...own]) {
      write(file);
    }
    write("fonts/theme.css");
    write("map-changes/index.html");
    write("README.md");
    expect(pathsWith("src/old.ts", config)).toEqual([folder]);
    expect(pathsWith(`${folder}/README.md`)).toEqual([
      config,
      `${folder}/flows.ts`,
    ]);

    // Also when no sentence tells of it yet.
    write("openapi.json");
    expect(pathsWith()).toEqual([config, `${folder}/flows.ts`]);
    expect(pathsWith(`${folder}/flows.ts`)).toEqual([config]);
    const atRoot = { root, folder: root, claims: [] };
    const ownFiles = [join(root, "a.ts")];
    expect(mapPathsOf({ ...atRoot, ownFiles })).toEqual(["a.ts"]);
  });

  it("asks for the whole history in a clone without it", () => {
    commit({ file: config, text: 'reviewed: "2026-02-01"' });
    commit({ file: "src/new.ts" });
    run("clone", "--quiet", "--depth", "1", `file://${root}`, "shallow");
    const clone = join(root, "shallow");
    expect(() =>
      reviewSince({
        root: clone,
        folder: join(clone, folder),
        mapPaths: [folder],
        reviewed: "2026-02-01",
        now: new Date("2026-02-02"),
      })
    ).toThrow("fetch-depth: 0");
  });

  it("says that it can't know while no commit has the date", () => {
    commit({ file: "src/old.ts" });
    mkdirSync(join(root, folder), { recursive: true });
    writeFileSync(join(root, config), 'reviewed: "2026-02-01"');
    expect(since({ now: "2026-03-20" }).isUncommitted).toBe(true);
    commit({ file: config, text: 'reviewed: "2026-02-01"' });
    expect(since({ now: "2026-03-20" }).isUncommitted).toBe(false);
  });

  it("lists what nobody committed yet, but for what git ignores", () => {
    commit({ file: "src/changed.ts" });
    commit({ file: ".gitignore", text: "*.log" });
    commit({ file: config, text: 'reviewed: "2026-02-01"' });
    const skill = ".agents/skills/yagram/SKILL.md";
    mkdirSync(join(root, skill, ".."), { recursive: true });
    for (const file of ["src/changed.ts", "src/new.ts", "a.log", skill]) {
      writeFileSync(join(root, file), "7");
    }
    writeFileSync(join(root, folder, "tour.ts"), "");
    expect(since({ now: "2026-02-02" }).files).toEqual([
      "src/changed.ts",
      "src/new.ts",
    ]);
  });

  it("still knows when the map was read after its folder moved", () => {
    commit({ file: config, text: 'title: "Shop",\nreviewed: "2026-02-01"' });
    commit({ file: "src/new.ts" });
    mkdirSync(join(root, "map"));
    run("mv", config, "map/map.config.mts");
    run("commit", "--quiet", "--no-verify", "-m", "move");
    const { files } = reviewSince({
      root,
      folder: join(root, "map"),
      mapPaths: [],
      reviewed: "2026-02-01",
      now: new Date("2026-02-02"),
    });
    expect(files).toContain("src/new.ts");
  });

  it("lists what was committed before the review and merged after it", () => {
    commit({ file: "src/old.ts" });
    run("branch", "-M", "main");
    run("switch", "--quiet", "-c", "feature");
    commit({ file: "src/feature.ts" });
    run("switch", "--quiet", "main");
    commit({ file: config, text: 'reviewed: "2026-02-01"' });
    run("merge", "--quiet", "--no-ff", "--no-edit", "feature");
    expect(since({ now: "2026-02-02" }).files).toEqual(["src/feature.ts"]);
  });

  it("counts from the review again when a later one is taken back", () => {
    commit({ file: config, text: 'reviewed: "2026-02-01"' });
    commit({ file: "src/new.ts" });
    commit({ file: config, text: 'reviewed: "2026-02-20"' });
    commit({ file: config, text: 'reviewed: "2026-02-01"' });
    expect(since({ now: "2026-02-21" }).files).toEqual(["src/new.ts"]);
  });

  it("lists what others did before a review was squashed onto it", () => {
    commit({ file: config, text: 'reviewed: "2026-01-01"' });
    commit({ file: "src/read.ts" });
    today = "2026-02-02";
    commit({ file: "src/others.ts" });
    today = "2026-02-03";
    commit({ file: config, text: 'reviewed: "2026-02-01"' });
    expect(since({ now: "2026-02-04" }).files).toEqual(["src/others.ts"]);
  });

  it("counts from a review that was merged late when nothing came between", () => {
    commit({ file: config, text: 'reviewed: "2026-01-01"' });
    today = "2026-02-03";
    commit({ file: config, text: 'reviewed: "2026-02-01"' });
    commit({ file: "src/new.ts" });
    expect(since({ now: "2026-02-04" }).files).toEqual(["src/new.ts"]);
  });

  it("lists what came between the writing of a map and its first commit", () => {
    commit({ file: "src/old.ts" });
    today = "2026-02-02";
    commit({ file: "src/others.ts" });
    commit({ file: config, text: 'reviewed: "2026-02-01"' });
    commit({ file: "src/new.ts" });
    expect(since({ now: "2026-02-04" }).files).toEqual([
      "src/new.ts",
      "src/others.ts",
    ]);
  });

  it("knows a review whose date was written while a merge was resolved", () => {
    commit({ file: config, text: 'reviewed: "2026-01-01"' });
    run("branch", "-M", "main");
    run("switch", "--quiet", "-c", "feature");
    commit({ file: "src/feature.ts" });
    run("switch", "--quiet", "main");
    run("merge", "--quiet", "--no-ff", "--no-commit", "feature");
    commit({ file: config, text: 'reviewed: "2026-02-01"' });
    commit({ file: "src/later.ts" });
    expect(since({ now: "2026-02-02" }).files).toEqual(["src/later.ts"]);
  });

  it("lists only what is in the folder the map describes", () => {
    commit({ file: config, text: 'reviewed: "2026-02-01"' });
    commit({ file: "apps/shop/x.ts" });
    commit({ file: "apps/blog/x.ts" });
    expect(since({ now: "2026-02-02", of: "apps/shop" }).files).toEqual([
      "x.ts",
    ]);
  });

  it("has nothing to list before the first commit, and refuses a day to come", () => {
    mkdirSync(join(root, folder), { recursive: true });
    expect(since({ now: "2026-05-01" })).toMatchObject({
      files: [],
      isOld: false,
    });
    expect(() => since({ now: "2025-02-01" })).toThrow("has not come yet");
  });
});

describe("startMap", () => {
  it("writes a map and the skill, and never over a map that is there", () => {
    const folder = join(root, "docs/map");
    expect(startMap({ root, folder }).toSorted()).toEqual([
      ".agents/skills/yagram/SKILL.md",
      ".claude/skills/yagram/SKILL.md",
      "docs/map/.gitignore",
      "docs/map/flows.ts",
      "docs/map/map.config.ts",
      "docs/map/system.ts",
    ]);
    expect(readFileSync(join(folder, "map.config.ts"), "utf8")).toContain(
      'skills: [".agents/skills", ".claude/skills"]'
    );
    expect(readFileSync(join(folder, "map.config.ts"), "utf8")).toMatch(
      /reviewed: "\d{4}-\d{2}-\d{2}"/
    );
    expect(readFileSync(join(folder, ".gitignore"), "utf8")).toBe(
      "dist/\nnode_modules/\n"
    );
    expect(() => startMap({ root, folder })).toThrow("already has");
    // It is right about its own two boxes, and says nothing of the repository.
    const { status, stderr } = spawnSync(
      process.execPath,
      [join(import.meta.dirname, "cli.ts"), "check", folder],
      { cwd: root, encoding: "utf8" }
    );
    expect(stderr).toContain("still the one that `yagram init` starts");
    expect(status).toBe(1);
  });

  it("starts none where Vite can't read it, and says why", async () => {
    const odd = join(root, "c#", "shop");
    mkdirSync(odd, { recursive: true });
    const map = join(odd, "docs");
    expect(() => startMap({ root: odd, folder: map })).toThrow('has a "#"');
    expect(existsSync(map)).toBe(false);
    writeFileSync(join(odd, "map.config.ts"), "");
    await expect(loadConfig(odd)).rejects.toThrow("Rename that folder");
  });

  it.each([
    [
      "a module",
      '{ "name": "plans", "type": "module" }',
      "export const DAYS =",
    ],
    ["none", '{ "name": "plans" }', "exports.DAYS ="],
  ])(
    "reads a package of the repository anew that is %s",
    async (_, manifest, start) => {
      const plans = join(root, "plans");
      mkdirSync(plans);
      mkdirSync(join(root, "node_modules"));
      symlinkSync(plans, join(root, "node_modules/plans"));
      writeFileSync(join(plans, "package.json"), manifest);
      const entry = start.startsWith("export ")
        ? 'export * from "./days.js";'
        : 'exports.DAYS = require("./days.js").DAYS;';
      writeFileSync(join(plans, "index.js"), entry);
      writeFileSync(
        join(root, "map.config.mjs"),
        'import { DAYS } from "plans"; export default { title: DAYS + " days", reviewed: "2026-01-01" };'
      );
      for (const days of [1, 14]) {
        writeFileSync(join(plans, "days.js"), `${start} ${days};`);
        const sources = new Set<string>();
        const { config } = await loadConfig(root, sources);
        expect(config.title).toBe(`${days} days`);
        expect([...sources]).toContain(join(plans, "days.js"));
      }
      writeFileSync(join(plans, "index.js"), "");
      await expect(loadConfig(root)).rejects.toThrow("'DAYS'");
    }
  );

  it("starts no second map beside a config of another ending", () => {
    writeFileSync(join(root, "map.config.mjs"), "");
    expect(() => startMap({ root, folder: root })).toThrow("already has a map");
    expect(existsSync(join(root, "flows.ts"))).toBe(false);
  });

  it.each<[string, string | undefined, string[]]>([
    ["no config", undefined, []],
    [
      "one with an exclude",
      '{ // "include": []\n"compilerOptions": { "outDir": "dist" }, "exclude": ["test"] }',
      ['Add "docs/system-map" to the exclude'],
    ],
    [
      "one without, whose own exclude would let its output in",
      '{ "compilerOptions": { "outDir": "./build/" } }',
      ['Add "docs/system-map"', 'name "build" in it too'],
    ],
    ["one that includes another folder", '{ "include": ["src/**/*"] }', []],
    [
      "one that includes all",
      '{ "include": ["./**/*.ts"], "exclude": ["node_modules", "**/*.test.ts"] }',
      ['Add "docs/system-map"'],
    ],
    [
      "one that leaves the map out",
      '{ "include": ["**/*.ts"], "exclude": ["./docs"] }',
      [],
    ],
    ["one that names its files", '{ "files": ["src/index.ts"] }', []],
    ["one that only checks", '{ "compilerOptions": { "noEmit": true } }', []],
  ])("knows a compiler that would build the map too: %s", (_, text, parts) => {
    if (text !== undefined) {
      writeFileSync(join(root, "tsconfig.json"), text);
    }
    const advice = compilerAdvice({
      root,
      folder: join(root, "docs/system-map"),
    });
    expect(advice === undefined).toBe(parts.length === 0);
    for (const part of parts) {
      expect(advice).toContain(part);
    }
  });

  it("starts from a map with nothing wrong in it", () => {
    expect(
      describeMap({
        config: template,
        repository: exampleRepository({}),
      }).problems
    ).toEqual([]);
  });
});

it("says so when there is no git", () => {
  const { status, stderr } = spawnSync(
    process.execPath,
    [join(import.meta.dirname, "cli.ts"), "init"],
    { cwd: root, encoding: "utf8", env: { PATH: root } }
  );
  expect(stderr).toContain("there is no git here. Install it first.");
  expect(stderr).not.toContain("git init");
  expect(status).toBe(1);
});

it("passes on what git says of a folder that is another user's", () => {
  const { stderr } = spawnSync(
    process.execPath,
    [join(import.meta.dirname, "cli.ts"), "init"],
    {
      cwd: root,
      encoding: "utf8",
      env: {
        ...process.env,
        GIT_TEST_ASSUME_DIFFERENT_OWNER: "1",
        // Settings of the computer can trust every folder, as those of GitHub's runners do.
        GIT_CONFIG_GLOBAL: devNull,
        GIT_CONFIG_SYSTEM: devNull,
      },
    }
  );
  expect(stderr).toContain("safe.directory");
  expect(stderr).not.toContain("git init");
});

it("says so when a file is named where the map's folder goes", () => {
  const { status, stderr } = spawnSync(
    process.execPath,
    [join(import.meta.dirname, "cli.ts"), "check", "map.config.ts"],
    {
      cwd: import.meta.dirname.replace(/src.cli$/, "template"),
      encoding: "utf8",
    }
  );
  expect(stderr).toContain("map.config.ts is a file. Name the folder");
  expect(status).toBe(1);
});

it("ends though code that the config imports would keep it running", () => {
  writeFileSync(
    join(root, "map.config.mjs"),
    'setInterval(() => {}, 1000);\nexport default { title: "A" };'
  );
  const { signal, stderr } = spawnSync(
    process.execPath,
    [join(import.meta.dirname, "cli.ts"), "check", "."],
    { cwd: root, encoding: "utf8", timeout: 20_000 }
  );
  expect(signal).toBeNull();
  expect(stderr).toContain("The map shows nothing");
}, 30_000);

describe("the skill", () => {
  it("is not installed for a map whose folder is mistyped", () => {
    const { status, stderr } = spawnSync(
      process.execPath,
      [join(import.meta.dirname, "cli.ts"), "skill", "docs/sytem-map"],
      { cwd: root, encoding: "utf8" }
    );
    expect(stderr).toContain("There is no folder");
    expect(status).toBe(1);
    expect(existsSync(join(root, ".agents"))).toBe(false);
  });

  it("goes where every agent finds it, once when one folder links to the other", () => {
    const both = [".agents/skills", ".claude/skills"];
    expect(findSkillFolders(root)).toEqual(both);
    mkdirSync(join(root, ".agents/skills"), { recursive: true });
    expect(findSkillFolders(root)).toEqual(both);
    mkdirSync(join(root, ".claude"));
    symlinkSync("../.agents/skills", join(root, ".claude/skills"));
    expect(findSkillFolders(root)).toEqual([".agents/skills"]);
  });

  it("goes where the map's config says, from the git root even when the map's root is a folder", async () => {
    const map = join(root, "projects/one/map");
    mkdirSync(map, { recursive: true });
    writeFileSync(
      join(map, "map.config.mjs"),
      'export default { title: "One", root: "..", skills: "tools/skills" };'
    );
    expect(await locateSkill(map)).toEqual({ root, folders: ["tools/skills"] });
  });

  it("asks for no copy that git ignores, and keeps one's own up to date", async () => {
    writeFileSync(join(root, ".gitignore"), ".claude/\n");
    const map = join(root, "map");
    const written = startMap({ root, folder: map });
    expect(written).toContain(".claude/skills/yagram/SKILL.md");
    expect(readFileSync(join(map, "map.config.ts"), "utf8")).toContain(
      'skills: [".agents/skills"]'
    );
    expect(await locateSkill(map)).toEqual({
      root,
      folders: [".agents/skills", ".claude/skills"],
    });
    expect(checkSkill({ root, folder: ".claude/skills" })).toEqual([
      expect.stringContaining("git ignores .claude/skills/yagram/SKILL.md"),
    ]);
  });

  it("fails `check` when it is of another version", () => {
    mkdirSync(join(root, "map"));
    writeFileSync(
      join(root, "map/map.config.mjs"),
      'export default { title: "One", skills: ".agents/skills", codebase: { sections: [{ kind: "facts", title: "Limits", facts: [{ value: "3", description: "tries" }] }] } };'
    );
    const file = join(root, installSkill({ root, folder: ".agents/skills" }));
    const check = () =>
      spawnSync(
        process.execPath,
        [join(import.meta.dirname, "cli.ts"), "check", "map"],
        { cwd: root, encoding: "utf8" }
      );
    expect(check()).toMatchObject({ status: 0, stderr: "" });
    writeFileSync(file, "An earlier version");
    const { status, stderr } = check();
    expect(stderr).toContain(".agents/skills/yagram");
    expect(status).toBe(1);
  }, 30_000);

  it("is stale until it is this version's", () => {
    const folder = ".agents/skills";
    expect(checkSkill({ root, folder })).toHaveLength(1);
    const file = join(root, installSkill({ root, folder }));
    expect(checkSkill({ root, folder })).toEqual([]);

    const shipped = readFileSync(file, "utf8");
    writeFileSync(file, shipped.replaceAll("\n", "\r\n"));
    expect(checkSkill({ root, folder })).toEqual([]);
    // As a formatter of Markdown may leave it.
    writeFileSync(file, shipped.replaceAll('"', "'").replaceAll("- ", "* "));
    expect(checkSkill({ root, folder })).toEqual([]);
    expect(installSkill({ root, folder: join(root, "a/b") })).toBe(
      "a/b/yagram/SKILL.md"
    );

    // The files it names count as it does, also one that an earlier version did not have.
    writeFileSync(file, shipped);
    for (const [, name = ""] of shipped.matchAll(/\]\((\w+\.md)\)/g)) {
      const beside = join(file, "..", name);
      const text = readFileSync(beside, "utf8");
      rmSync(beside);
      expect(checkSkill({ root, folder })).toHaveLength(1);
      writeFileSync(beside, text);
      expect(checkSkill({ root, folder })).toEqual([]);
    }

    // What marks code and headings is a part of what it says.
    writeFileSync(file, shipped.replace("## ", "# "));
    expect(checkSkill({ root, folder })).toHaveLength(1);
    writeFileSync(file, "An earlier version");
    expect(checkSkill({ root, folder })).toHaveLength(1);
    installSkill({ root, folder });
    expect(checkSkill({ root, folder })).toEqual([]);
  });
});

describe("loadMap", () => {
  it("reads the config, what it imports and the code afresh each time", async () => {
    writeFileSync(
      join(root, "title.ts"),
      'export const TITLE: string = "One";'
    );
    writeFileSync(join(root, "kept.md"), "");
    writeFileSync(
      join(root, "map.config.ts"),
      `import { TITLE } from "./title.ts";
export default {
  title: TITLE,
  codebase: { sections: [{ kind: "places", title: "All", places: [{ path: "kept.md", description: "" }] }] },
};`
    );
    const sources = new Set<string>();
    const first = await loadMap(root, sources);
    expect(first.map.title).toBe("One");
    expect(first.problems).toEqual([]);
    expect([...sources]).toContain(join(root, "title.ts"));

    writeFileSync(join(root, "title.ts"), 'export const TITLE = "Two";');
    rmSync(join(root, "kept.md"));
    const second = await loadMap(root);
    expect(second.map.title).toBe("Two");
    expect(second.problems).toEqual([
      "The map names the place kept.md, which is gone, or which git ignores.",
    ]);
  });

  it("holds a diagram to a list in another language than the map's", async () => {
    const config = `export default { title: "One", codebase: { sections: [{
  kind: "diagram", id: "states", title: "States", diagram: {
    kind: "graph", label: "", arrows: [], nodes: { open: { title: "Open" } },
    matches: { file: "./state.rb", list: "STATES" },
  },
}] } };`;
    writeFileSync(join(root, "map.config.mjs"), config);
    writeFileSync(join(root, "state.rb"), "STATES = %w[open paid].freeze\n");
    const { problems } = await loadMap(root);
    expect(problems).toEqual([
      'The diagram states lacks "paid", which STATES has.',
    ]);
  });

  it.each(["./title.js", "./title"])(
    "reads %s from its source, and not from what a compiler left beside it",
    async (name) => {
      writeFileSync(join(root, "title.ts"), 'export const TITLE = "Now";');
      writeFileSync(join(root, "title.js"), 'export const TITLE = "Before";');
      writeFileSync(
        join(root, "map.config.ts"),
        `import { TITLE } from "${name}"; export default { title: TITLE };`
      );
      expect((await loadMap(root)).map.title).toBe("Now");
    }
  );

  it("says what to do without a config, and with one that is none", async () => {
    await expect(loadMap(root)).rejects.toThrow("yagram init");
    writeFileSync(join(root, "map.config.mjs"), "export default {};");
    await expect(loadMap(root)).rejects.toThrow("defineMap");
    expect(existsSync(join(root, "node_modules"))).toBe(false);
  });

  it.each<[string, string, string]>([
    ["a syntax error", "export default {", "map.config.mjs cannot be read"],
    ["a package that is not installed", 'import "not-there";', "not-there"],
    [
      "a section of no kind",
      'export default { title: "One", codebase: { sections: [{ kind: "list" }] } };',
      "default.codebase.sections[0].kind",
    ],
    [
      "a path that starts with a slash",
      'export default { title: "One", codebase: { sections: [{ kind: "facts", title: "", facts: [{ value: "", description: "", proof: [{ file: "/src/a.ts" }] }] }] } };',
      "with no `/` before it",
    ],
    [
      "a box without its details",
      'export default { title: "One", system: { label: "", nodes: { app: { title: "App", summary: [] } }, connections: [], flows: [] } };',
      "default.system.nodes.app.details",
    ],
    [
      "a step whose boxes are no list",
      'export default { title: "One", system: { label: "", nodes: {}, connections: [], flows: [{ title: "", flows: [{ id: "a", title: "", startedBy: "", cases: [], steps: [{ text: "", boxes: "app" }] }] }] } };',
      "steps[0].boxes",
    ],
    [
      "a source that is not done at once",
      'export default { title: "One", told: [{ id: "rules", noun: "rule", source: { async find() { return []; } } }] };',
      "must return a list",
    ],
    [
      "a root that is gone",
      'export default { title: "One", root: "gone" };',
      "There is no folder",
    ],
    [
      "a source that fails",
      'export default { title: "One", told: [{ id: "rules", noun: "rule", source: { find() { throw new Error("No file"); } } }] };',
      "The source of the map's rules failed. No file",
    ],
    [
      "a source that finds no objects",
      'export default { title: "One", told: [{ id: "rules", noun: "rule", source: { find: () => ["a"] } }] };',
      "must be an object with a name",
    ],
    [
      "a workspace that lacks its lists",
      'export default { title: "One", codebase: { sections: [{ kind: "workspaces", title: "A", source: { find: () => [{ path: "a" }] } }] } };',
      "lists of imports",
    ],
    [
      "a misspelled setting",
      'export default { title: "One", codebase: { sections: [{ kind: "diagram", id: "a", title: "A", diagram: { kind: "graph", label: "", arrows: [], nodes: {}, match: { file: "a", list: "b" } } }] } };',
      '"match"',
    ],
    [
      "a text in place of a list, deep in it",
      'export default { title: "One", codebase: { sections: [{ kind: "diagram", id: "a", title: "A", diagram: { kind: "graph", label: "", arrows: [], nodes: { b: { title: "B", details: "Text." } } } }] } };',
      "nodes.b.details",
    ],
  ])("says where and what is wrong with %s", async (_, config, said) => {
    writeFileSync(join(root, "map.config.mjs"), config);
    await expect(loadMap(root)).rejects.toThrow(said);
  });
});

describe("otherVersionBeside", () => {
  it("finds the version a map was installed with, when it is another one", () => {
    const folder = join(root, "docs/system-map");
    const installed = join(folder, "node_modules/yagram");
    const command = join(installed, "dist/cli/cli.js");
    expect(otherVersionBeside({ folder, version: "1.0.0" })).toBeUndefined();
    mkdirSync(join(installed, "dist/cli"), { recursive: true });
    writeFileSync(join(installed, "package.json"), '{ "version": "1.0.0" }');
    writeFileSync(command, 'console.log("Run by 1.0.0");');
    expect(otherVersionBeside({ folder, version: "1.0.0" })).toBeUndefined();
    expect(otherVersionBeside({ folder, version: "1.1.0" })).toBe(command);

    const { stdout } = spawnSync(
      process.execPath,
      [join(import.meta.dirname, "cli.ts"), "check"],
      { cwd: root, encoding: "utf8" }
    );
    expect(stdout).toBe("Run by 1.0.0\n");
  });
});

it("says what a map cannot have of a submodule", () => {
  function run(folder: string, ...args: string[]) {
    const who = ["-c", "user.name=a", "-c", "user.email=a@example.com"];
    const files = ["-c", "protocol.file.allow=always"];
    const { status, stderr } = spawnSync("git", [...who, ...files, ...args], {
      cwd: folder,
      encoding: "utf8",
    });
    expect(status, stderr).toBe(0);
  }
  const library = join(root, "library");
  const site = join(root, "site");
  mkdirSync(library);
  mkdirSync(join(site, "map"), { recursive: true });
  run(library, "init", "--quiet");
  writeFileSync(join(library, "limits.py"), "LIMIT = 3\n");
  run(library, "add", "limits.py");
  run(library, "commit", "--quiet", "--no-verify", "-m", "one");
  run(site, "init", "--quiet");
  run(site, "submodule", "--quiet", "add", library, "libs/limits");
  function check(proof: string) {
    writeFileSync(
      join(site, "map/map.config.mjs"),
      `export default { title: "One", codebase: { sections: [{ kind: "facts", title: "Limits", facts: [{ value: "3", description: "tries"${proof} }] }] } };`
    );
    return spawnSync(
      process.execPath,
      [join(import.meta.dirname, "cli.ts"), "check", "map"],
      { cwd: site, encoding: "utf8" }
    );
  }

  const { status, stdout } = check("");
  expect(status).toBe(0);
  expect(stdout).toBe(
    "Not on the map: what is in the submodule libs/limits.\nThe map matches the code.\n"
  );
  expect(
    check(', proof: [{ file: "libs/limits/limits.py", from: "LIMIT" }]').stderr
  ).toContain(
    "libs/limits/limits.py, but libs/limits is a submodule, another repository or a link, and yagram reads no files in those."
  );
  expect(check(', proof: [{ file: "libs/limits" }]').stderr).toContain(
    "libs/limits is a folder"
  );
});

it("says what a sparse checkout leaves off the map", () => {
  const map = join(root, "map");
  mkdirSync(map, { recursive: true });
  mkdirSync(join(root, "services/mail"), { recursive: true });
  writeFileSync(join(root, "services/mail/send.py"), "TRIES = 3\n");
  function git(...args: string[]) {
    expect(spawnSync("git", args, { cwd: root }).status).toBe(0);
  }
  git("add", "services/mail/send.py");
  git("update-index", "--skip-worktree", "services/mail/send.py");
  function check(proof: string) {
    writeFileSync(
      join(map, "map.config.mjs"),
      `export default { title: "One", codebase: { sections: [{ kind: "facts", title: "Limits", facts: [{ value: "3", description: "tries"${proof} }] }] } };`
    );
    const { stdout, stderr } = spawnSync(
      process.execPath,
      [join(import.meta.dirname, "cli.ts"), "check", "map"],
      { cwd: root, encoding: "utf8" }
    );
    return stdout + stderr;
  }
  const proof = ', proof: [{ file: "services/mail/send.py", from: "TRIES" }]';
  // Marked alone, the file is still there to be read.
  expect(check(proof)).toBe("The map matches the code.\n");

  rmSync(join(root, "services"), { recursive: true });
  expect(check("")).toBe(
    "Not on the map: what your sparse checkout leaves out, 1 file in services/mail. The map can differ from the one of the whole repository.\nThe map matches the code.\n"
  );
  expect(check(proof)).toContain(
    "services/mail/send.py, which your sparse checkout leaves out. Add it with `git sparse-checkout add`."
  );
});

describe("due", () => {
  it("names the sentences whose code changed, and those that name none", async () => {
    const map = join(root, "map");
    const job = join(root, "retry.py");
    function write(text: string) {
      const fact = `{ value: "3", description: "tries", proof: [{ file: "retry.py", from: "def retry" }] }`;
      writeFileSync(
        join(map, "map.config.mjs"),
        `export default { title: "One", reviewed: "2026-02-01", codebase: { sections: [{ kind: "facts", title: "Limits", facts: [${fact}, { value: "1", description: "${text}" }] }] } };`
      );
    }
    function git(...args: string[]) {
      const who = ["-c", "user.name=a", "-c", "user.email=a@example.com"];
      spawnSync("git", [...who, ...args], { cwd: root });
    }
    function printed(): string {
      const { stdout, stderr } = spawnSync(
        process.execPath,
        [join(import.meta.dirname, "cli.ts"), "due", "map"],
        { cwd: root, encoding: "utf8" }
      );
      expect(stderr).not.toContain("Error");
      return stdout;
    }
    mkdirSync(map);
    write("queue");
    writeFileSync(
      job,
      "def retry():\n    return 3\n\n\ndef other():\n    pass\n"
    );
    expect(printed()).toContain("No commit has 2026-02-01");
    git("add", "map/map.config.mjs", "retry.py");
    git("commit", "--quiet", "--no-verify", "-m", "start");
    expect(printed()).toContain(
      "1 of 2 steps, boxes and facts name no code, so nothing here says when they go stale. Give them `proof`:\n- Limits"
    );

    writeFileSync(
      job,
      "def retry():\n    return 3\n\n\ndef other():\n    go()\n"
    );
    expect(printed()).not.toContain("Read these again");
    writeFileSync(job, "def retry():\n    return 4\n");
    expect(printed()).toContain(
      'Read these again. Their code changed and they did not:\n- Limits: "3: tries" (retry.py)'
    );

    // So that a job that runs it now and then fails, once that is over a month ago.
    const { status, stderr } = spawnSync(
      process.execPath,
      [join(import.meta.dirname, "cli.ts"), "due", "map"],
      { cwd: root, encoding: "utf8" }
    );
    expect(stderr).toContain("over a month ago");
    expect(status).toBe(1);

    // As with `yagram due map | head`, which stops reading before all is printed.
    const command = spawn(
      process.execPath,
      [join(import.meta.dirname, "cli.ts"), "due", "map"],
      { cwd: root, stdio: ["ignore", "pipe", "pipe"] }
    );
    command.stdout.destroy();
    let complaint = "";
    command.stderr.on("data", (text) => {
      complaint += String(text);
    });
    await once(command, "close");
    expect(complaint).not.toContain("EPIPE");
  }, 30_000);

  it.each([
    [false, "docs/map"],
    [true, "docs/map"],
    // Into the folder it was in, which holds more than the map.
    [true, "map/of"],
    [false, "map"],
  ])(
    "follows a map that moved, with its old folder kept: %s, from map to %s",
    (isKept, moved) => {
      function run(...args: string[]) {
        const who = ["-c", "user.name=a", "-c", "user.email=a@example.com"];
        spawnSync("git", [...who, ...args], { cwd: root });
      }
      function commit() {
        run("add", "--all");
        run("commit", "--quiet", "--no-verify", "-m", "one");
      }
      mkdirSync(join(root, "map"));
      mkdirSync(join(root, "docs"));
      const fact = `{ value: "3", description: "tries", proof: [{ file: "retry.py", from: "def retry" }] }`;
      writeFileSync(
        join(root, "map/map.config.mjs"),
        `import "plug";\nimport { facts } from "./facts.mjs";\nexport default { title: "One", reviewed: "2026-02-01", codebase: { sections: [{ kind: "facts", title: "Limits", facts }] } };`
      );
      writeFileSync(
        join(root, "map/facts.mjs"),
        `export const facts = [${fact}];`
      );
      if (isKept) {
        writeFileSync(join(root, "map/notes.md"), "Of something else.");
      }
      // A package of the map alone, which git does not have.
      writeFileSync(join(root, ".gitignore"), "node_modules\n");
      mkdirSync(join(root, "map/node_modules/plug"), { recursive: true });
      writeFileSync(join(root, "map/node_modules/plug/index.js"), "export {};");
      writeFileSync(
        join(root, "map/node_modules/plug/package.json"),
        '{"name":"plug","type":"module","main":"index.js"}'
      );
      writeFileSync(join(root, "retry.py"), "def retry():\n    return 3\n");
      commit();
      writeFileSync(join(root, "retry.py"), "def retry():\n    return 4\n");
      commit();
      if (moved !== "map") {
        mkdirSync(join(root, moved));
        renameSync(
          join(root, "map/node_modules"),
          join(root, moved, "node_modules")
        );
        for (const file of ["map.config.mjs", "facts.mjs"]) {
          run("mv", `map/${file}`, `${moved}/${file}`);
        }
        commit();
      }
      if (isKept) {
        writeFileSync(join(root, "map/notes.md"), "Changed.");
      }
      const { stdout, stderr } = spawnSync(
        process.execPath,
        [join(import.meta.dirname, "cli.ts"), "due", moved],
        { cwd: root, encoding: "utf8" }
      );
      expect(stderr).not.toContain("Error");
      expect(stdout).toContain(
        `Changed since the map was read on 2026-02-01:\n${isKept ? "map/notes.md\n" : ""}retry.py\n`
      );
      expect(stdout).toContain('- Limits: "3: tries" (retry.py)');
      expect(stdout).not.toContain("facts.mjs");
    }
  );

  it.each([
    ["the code changed on the branch it was merged into", true, false],
    ["its own branch changed the code after it", false, false],
    ["the map did not load in between", false, true],
  ])(
    "names a sentence that a merge brought when %s",
    (_, isOnMain, isBroken) => {
      function run(...args: string[]) {
        const who = ["-c", "user.name=a", "-c", "user.email=a@example.com"];
        spawnSync("git", [...who, ...args], { cwd: root });
      }
      function commit({ file, text }: { file: string; text: string }) {
        writeFileSync(join(root, file), text);
        run("add", file);
        run("commit", "--quiet", "--no-verify", "-m", "one");
      }
      function mapOf(...facts: string[]) {
        const sections = `[{ kind: "facts", title: "Limits", facts: [${facts.join(", ")}] }]`;
        return {
          file: "map/map.config.mjs",
          text: `export default { title: "One", reviewed: "2026-02-01", codebase: { sections: ${sections} } };`,
        };
      }
      const old = '{ value: "1", description: "queue" }';
      const added =
        '{ value: "3", description: "tries", proof: [{ file: "retry.py", from: "def retry" }] }';
      const changed = {
        file: "retry.py",
        text: "def retry():\n    return 5\n",
      };
      mkdirSync(join(root, "map"));
      commit({ file: "retry.py", text: "def retry():\n    return 3\n" });
      commit(mapOf(old));
      run("branch", "-M", "main");
      run("switch", "--quiet", "-c", "feature");
      commit(mapOf(old, added));
      if (!isOnMain) {
        commit(changed);
      }
      if (isBroken) {
        const { file, text } = mapOf(old, added);
        commit({ file, text: `import "./gone.mjs"; ${text}` });
        commit(mapOf(old, added));
      }
      run("switch", "--quiet", "main");
      commit(isOnMain ? changed : { file: "other.py", text: "a = 1\n" });
      run("merge", "--quiet", "--no-ff", "--no-edit", "feature");
      const { stdout } = spawnSync(
        process.execPath,
        [join(import.meta.dirname, "cli.ts"), "due", "map"],
        { cwd: root, encoding: "utf8" }
      );
      expect(stdout).toContain('- Limits: "3: tries" (retry.py)');
    },
    30_000
  );

  it("names a sentence written after the review on a branch that was merged with nothing else on main", () => {
    function run(...args: string[]) {
      const who = ["-c", "user.name=a", "-c", "user.email=a@example.com"];
      spawnSync("git", [...who, ...args], { cwd: root });
    }
    function commit({ file, text }: { file: string; text: string }) {
      writeFileSync(join(root, file), text);
      run("add", file);
      run("commit", "--quiet", "--no-verify", "-m", "one");
    }
    function mapOf({ reviewed, facts }: { reviewed: string; facts: string }) {
      return {
        file: "map/map.config.mjs",
        text: `export default { title: "One", reviewed: "${reviewed}", codebase: { sections: [{ kind: "facts", title: "Limits", facts: [${facts}] }] } };`,
      };
    }
    const old = '{ value: "1", description: "queue" }';
    const added =
      '{ value: "3", description: "tries", proof: [{ file: "retry.py", from: "def retry" }] }';
    mkdirSync(join(root, "map"));
    commit({ file: "retry.py", text: "def retry():\n    return 3\n" });
    commit(mapOf({ reviewed: "2026-01-01", facts: old }));
    run("branch", "-M", "main");
    run("switch", "--quiet", "-c", "read");
    commit(mapOf({ reviewed: "2026-02-01", facts: old }));
    commit(mapOf({ reviewed: "2026-02-01", facts: `${old}, ${added}` }));
    run("switch", "--quiet", "main");
    run("merge", "--quiet", "--no-ff", "--no-edit", "read");
    commit({ file: "retry.py", text: "def retry():\n    return 5\n" });
    const { stdout } = spawnSync(
      process.execPath,
      [join(import.meta.dirname, "cli.ts"), "due", "map"],
      { cwd: root, encoding: "utf8" }
    );
    expect(stdout).toContain('- Limits: "3: tries" (retry.py)');
  }, 30_000);

  it.each([
    ["a sentence written before the review", true],
    ["nothing to read again", false],
  ])(
    "is due after a month when only a later merge brought %s",
    (_, isStale) => {
      function run(...args: string[]) {
        const who = ["-c", "user.name=a", "-c", "user.email=a@example.com"];
        spawnSync("git", [...who, ...args], { cwd: root });
      }
      function commit({ file, text }: { file: string; text: string }) {
        writeFileSync(join(root, file), text);
        run("add", file);
        run("commit", "--quiet", "--no-verify", "-m", "one");
      }
      const retry = (times: number) => ({
        file: "retry.py",
        text: `def retry():\n    return ${times}\n`,
      });
      const mapOf = (reviewed: string, description: string) => ({
        file: "map/map.config.mjs",
        text: `export default {\n  reviewed: "${reviewed}",\n  title: "One",\n  intro: "",\n\n\n  codebase: { sections: [{ kind: "facts", title: "Limits", facts: [{ value: "3", description: "${description}", proof: [{ file: "retry.py", from: "def retry" }] }] }] },\n};`,
      });
      mkdirSync(join(root, "map"));
      commit(retry(3));
      commit(mapOf("2026-01-01", "tries"));
      run("branch", "-M", "main");
      run("switch", "--quiet", "-c", "words");
      commit(mapOf("2026-01-01", "tries in all"));
      run("switch", "--quiet", "main");
      if (isStale) {
        commit(retry(5));
      }
      commit(mapOf("2026-02-01", "tries"));
      run("merge", "--quiet", "--no-ff", "--no-edit", "words");
      const { stdout, status } = spawnSync(
        process.execPath,
        [join(import.meta.dirname, "cli.ts"), "due", "map"],
        { cwd: root, encoding: "utf8" }
      );
      if (isStale) {
        expect(stdout).toContain("Only the map changed since it was read");
        expect(stdout).toContain('- Limits: "3: tries in all" (retry.py)');
      } else {
        expect(stdout).toContain("Nothing changed since the map was read");
      }
      expect(status).toBe(isStale ? 1 : 0);
    },
    30_000
  );

  it("names a flow when something it tells of changed, also one written since", () => {
    const rules = join(root, "rules.txt");
    const source =
      '{ find: ({ read }) => [{ name: "One", text: read("rules.txt") }] }';
    function write(...titles: string[]) {
      const flows = titles.map(
        (title, index) =>
          `{ id: "flow-${index}", title: "${title}", startedBy: "", tells: { rules: ["One"] }, cases: [], steps: [{ text: "Pays.", boxes: ["app"] }] }`
      );
      writeFileSync(
        join(root, "map/map.config.mjs"),
        `export default { title: "One", reviewed: "2026-02-01", told: [{ id: "rules", noun: "rule", source: ${source} }], system: { label: "", nodes: { app: { title: "App", kind: "service", summary: [], details: [] } }, connections: [], flows: [{ title: "Buying", flows: [${flows.join(", ")}] }] } };`
      );
    }
    function commit() {
      const who = ["-c", "user.name=a", "-c", "user.email=a@example.com"];
      for (const args of [
        ["add", "map/map.config.mjs", "rules.txt"],
        ["commit", "--quiet", "--no-verify", "-m", "one"],
      ]) {
        spawnSync("git", [...who, ...args], { cwd: root });
      }
    }
    function printed(): string {
      return spawnSync(
        process.execPath,
        [join(import.meta.dirname, "cli.ts"), "due", "map"],
        { cwd: root, encoding: "utf8" }
      ).stdout;
    }
    mkdirSync(join(root, "map"));
    write("A buyer pays", "A buyer leaves");
    writeFileSync(rules, "Within a day.\n");
    commit();
    // One is written with the rule as it is now, and another gets new words for it.
    writeFileSync(rules, "Within a week.\n");
    write("A buyer pays", "A buyer goes", "A buyer returns");
    commit();
    const again = "Read these flows again. What they tell of changed:\n";
    expect(printed()).toContain(`${again}- A buyer pays (One)\n`);
    expect(printed()).not.toContain("A buyer goes (One)");
    writeFileSync(rules, "Within a month.\n");
    commit();
    expect(printed()).toContain(
      `${again}- A buyer pays (One)\n- A buyer goes (One)\n- A buyer returns (One)\n`
    );
  }, 30_000);

  it("names a sentence written since the map was read, once its code changes after it", () => {
    const map = join(root, "map");
    const job = join(root, "retry.py");
    const proof = `proof: [{ file: "retry.py", from: "def wait" }]`;
    function write(...facts: string[]) {
      writeFileSync(
        join(map, "map.config.mjs"),
        `export default { title: "One", reviewed: "2026-02-01", codebase: { sections: [{ kind: "facts", title: "Limits", facts: [${facts.join(", ")}] }] } };`
      );
    }
    function commit() {
      const who = ["-c", "user.name=a", "-c", "user.email=a@example.com"];
      const files = ["map/map.config.mjs", "retry.py"];
      spawnSync("git", [...who, "add", ...files], { cwd: root });
      spawnSync(
        "git",
        [...who, "commit", "--quiet", "--no-verify", "-m", "one"],
        { cwd: root }
      );
    }
    function printed(): string {
      return spawnSync(
        process.execPath,
        [join(import.meta.dirname, "cli.ts"), "due", "map"],
        { cwd: root, encoding: "utf8" }
      ).stdout;
    }
    mkdirSync(map);
    const old = '{ value: "3", description: "tries" }';
    write(old);
    writeFileSync(job, "def wait():\n    return 24\n");
    commit();
    // The code changes with the sentence that is written of it.
    const added = `{ value: "36", description: "hours", ${proof} }`;
    writeFileSync(job, "def wait():\n    return 36\n");
    write(old, added);
    expect(printed()).not.toContain("Read these again");
    commit();
    expect(printed()).not.toContain("Read these again");
    // An older sentence is given its code.
    const proven = `{ value: "3", description: "tries", ${proof} }`;
    write(proven, added);
    commit();
    write(proven, added, '{ value: "1", description: "queue" }');
    commit();
    expect(printed()).not.toContain("Read these again");
    writeFileSync(job, "def wait():\n    return 48\n");
    expect(printed()).toContain('- Limits: "36: hours" (retry.py)');
    expect(printed()).toContain('- Limits: "3: tries" (retry.py)');
    commit();
    expect(printed()).toContain('- Limits: "36: hours" (retry.py)');
  }, 60_000);

  it("counts each proof and each told name from the commit that brought it", () => {
    const map = join(root, "map");
    function write({ proofs, tells }: { proofs: string[]; tells: string[] }) {
      const proof = proofs.map(
        (file) => `{ file: "${file}", from: "def run" }`
      );
      const found = ["a", "b"].map(
        (name) => `{ name: "${name}", text: read("${name}.py") }`
      );
      writeFileSync(
        join(map, "map.config.mjs"),
        `export default { title: "One", reviewed: "2026-02-01", told: [{ id: "jobs", noun: "job", source: { find: ({ read }) => [${found.join(", ")}] } }], system: { label: "", nodes: { app: { title: "App", kind: "service", summary: [], details: [] } }, connections: [], flows: [{ title: "Buying", flows: [{ id: "pay", title: "A buyer pays", startedBy: "", tells: { jobs: ${JSON.stringify(tells)} }, cases: [], steps: [{ text: "Pays.", boxes: ["app"], proof: [${proof.join(", ")}] }] }] }] } };`
      );
    }
    function code(name: string, value: number) {
      writeFileSync(
        join(root, `${name}.py`),
        `def run():\n    return ${value}\n`
      );
    }
    function commit() {
      const who = ["-c", "user.name=a", "-c", "user.email=a@example.com"];
      const files = ["map/map.config.mjs", "a.py", "b.py"];
      spawnSync("git", [...who, "add", ...files], { cwd: root });
      spawnSync(
        "git",
        [...who, "commit", "--quiet", "--no-verify", "-m", "one"],
        { cwd: root }
      );
    }
    function printed(): string {
      return spawnSync(
        process.execPath,
        [join(import.meta.dirname, "cli.ts"), "due", "map"],
        { cwd: root, encoding: "utf8" }
      ).stdout;
    }
    mkdirSync(map);
    code("a", 1);
    code("b", 1);
    write({ proofs: [], tells: [] });
    commit();
    write({ proofs: ["a.py"], tells: ["a"] });
    commit();
    code("a", 2);
    code("b", 2);
    commit();
    // What comes with the code as it is now says nothing of how that was before.
    write({ proofs: ["a.py", "b.py"], tells: ["a", "b"] });
    commit();
    expect(printed()).toContain('"Pays." (a.py)');
    expect(printed()).toContain("- A buyer pays (a)\n");
    code("b", 3);
    expect(printed()).toContain('"Pays." (a.py, b.py)');
    expect(printed()).toContain("- A buyer pays (a, b)\n");
  }, 60_000);

  it.each([
    ["on one line of commits", false, false],
    ["with other work on the map after it", false, true],
    ["on a branch that was merged", true, false],
  ])(
    "names what was committed before the code it tells of, %s",
    (_, isMerged, isMapLater) => {
      function run(...args: string[]) {
        const who = ["-c", "user.name=a", "-c", "user.email=a@example.com"];
        spawnSync("git", [...who, ...args], { cwd: root });
      }
      function commit({ file, text }: { file: string; text: string }) {
        writeFileSync(join(root, file), text);
        run("add", file);
        run("commit", "--quiet", "--no-verify", "-m", "one");
      }
      function mapOf({
        title,
        isWritten,
      }: {
        title: string;
        isWritten: boolean;
      }) {
        const source =
          '{ find: ({ files, read }) => files.filter((file) => file.startsWith("refund")).map((file) => ({ name: "refund", text: read(file) })) }';
        const step = `{ text: "Pays back.", boxes: ["app"], proof: [{ file: "refund.py", from: "def limit" }] }`;
        const flow = `{ id: "refund", title: "A buyer returns", startedBy: "", tells: { jobs: ["refund"] }, cases: [], steps: [${step}] }`;
        return {
          file: "map/map.config.mjs",
          text: `export default { title: "${title}", reviewed: "2026-02-01", told: [{ id: "jobs", noun: "job", source: ${source} }], system: { label: "", nodes: { app: { title: "App", kind: "service", summary: [], details: [] } }, connections: [], flows: [{ title: "Buying", flows: [${isWritten ? flow : ""}] }] } };`,
        };
      }
      function codeOf(days: number) {
        return {
          file: "refund.py",
          text: `def limit():\n    return ${days}\n`,
        };
      }
      mkdirSync(join(root, "map"));
      commit(mapOf({ title: "One", isWritten: false }));
      run("branch", "-M", "main");
      run("switch", "--quiet", "-c", "feature");
      commit(mapOf({ title: "One", isWritten: true }));
      commit(codeOf(3));
      if (isMerged) {
        run("switch", "--quiet", "main");
        commit({ file: "other.py", text: "a = 1\n" });
        run("merge", "--quiet", "--no-ff", "--no-edit", "feature");
      }
      commit(codeOf(30));
      if (isMapLater) {
        commit(mapOf({ title: "Two", isWritten: true }));
      }
      const { stdout } = spawnSync(
        process.execPath,
        [join(import.meta.dirname, "cli.ts"), "due", "map"],
        { cwd: root, encoding: "utf8" }
      );
      expect(stdout).toContain('"Pays back." (refund.py)');
      expect(stdout).toContain("- A buyer returns (refund)\n");
    },
    30_000
  );

  it.each([
    ["moved under another name", "b.py", "attempts"],
    ["went with its proof", undefined, undefined],
  ])(
    "names a sentence that got its proof after the review when that code %s",
    (_, file, name) => {
      function commit(files: Record<string, string>) {
        const who = ["-c", "user.name=a", "-c", "user.email=a@example.com"];
        for (const [path, text] of Object.entries(files)) {
          writeFileSync(join(root, path), text);
          spawnSync("git", ["add", path], { cwd: root });
        }
        spawnSync(
          "git",
          [...who, "commit", "--quiet", "--no-verify", "-m", "one"],
          { cwd: root }
        );
      }
      function mapWith({
        proof,
        reviewed,
      }: {
        proof: string;
        reviewed: string;
      }) {
        return {
          "map/map.config.mjs": `export default { title: "One", reviewed: "${reviewed}", codebase: { sections: [{ kind: "facts", title: "Limits", facts: [{ value: "3", description: "tries", proof: [${proof}] }] }] } };`,
        };
      }
      const reviewed = new Date().toLocaleDateString("sv");
      const kept = '{ file: "keep.py" }';
      const now =
        file === undefined ? kept : `{ file: "${file}", from: "def ${name}" }`;
      mkdirSync(join(root, "map"));
      commit({
        "keep.py": "a = 1\n",
        "a.py": "def retry():\n    return 3\n",
        ...mapWith({ proof: "", reviewed }),
      });
      commit(
        mapWith({
          proof: `${kept}, { file: "a.py", from: "def retry" }`,
          reviewed,
        })
      );
      commit({
        "a.py": "",
        "b.py": "def attempts():\n    return 5\n",
        ...mapWith({ proof: now, reviewed }),
      });
      for (const command of [["due"], ["diff", "--compare", "HEAD^1"]]) {
        const { stdout } = spawnSync(
          process.execPath,
          [join(import.meta.dirname, "cli.ts"), ...command, "map"],
          { cwd: root, encoding: "utf8" }
        );
        expect(stdout).toMatch(/"3: tries" \(`?[ab]\.py/);
      }
    },
    30_000
  );

  it("names a sentence whose code went with its proof after another branch was merged", () => {
    function git(...args: string[]) {
      const who = ["-c", "user.name=a", "-c", "user.email=a@example.com"];
      spawnSync("git", [...who, ...args], { cwd: root });
    }
    function commit(files: Record<string, string>) {
      for (const [path, text] of Object.entries(files)) {
        writeFileSync(join(root, path), text);
        git("add", path);
      }
      git("commit", "--quiet", "--no-verify", "-m", "one");
    }
    const reviewed = new Date().toLocaleDateString("sv");
    /** Apart enough for git to merge a change to each. */
    function mapWith({ intro, proof }: { intro: string; proof: string }) {
      return {
        "map/map.config.mjs": `export default {\n  title: "One",\n  reviewed: "${reviewed}",\n  intro: "${intro}",\n\n\n\n\n  codebase: { sections: [{ kind: "facts", title: "Limits", facts: [{\n    value: "3",\n    description: "tries",\n    proof: [{ file: "a.py" }${proof}],\n  }] }] },\n};\n`,
      };
    }
    const added = ', { file: "b.py", from: "def refund" }';
    const refund = "def refund():\n    return 3\n";
    mkdirSync(join(root, "map"));
    commit({
      "a.py": "a = 1\n",
      "b.py": refund,
      ...mapWith({ intro: "One.", proof: "" }),
    });
    git("branch", "proof");
    git("branch", "words");
    git("switch", "--quiet", "proof");
    commit(mapWith({ intro: "One.", proof: added }));
    git("switch", "--quiet", "words");
    commit(mapWith({ intro: "Two.", proof: "" }));
    // Git lists the side it merges into first when both are as old.
    git("merge", "--quiet", "--no-edit", "proof");
    commit({ "b.py": "", ...mapWith({ intro: "Two.", proof: "" }) });
    const { stdout } = spawnSync(
      process.execPath,
      [join(import.meta.dirname, "cli.ts"), "due", "map"],
      { cwd: root, encoding: "utf8" }
    );
    expect(stdout).toContain('"3: tries" (b.py');
  }, 30_000);

  it("names a flow that came to tell of something after the review, which has another name since", () => {
    function commit(files: Record<string, string>) {
      const who = ["-c", "user.name=a", "-c", "user.email=a@example.com"];
      for (const [path, text] of Object.entries(files)) {
        writeFileSync(join(root, path), text);
        spawnSync("git", ["add", path], { cwd: root });
      }
      const args = [...who, "commit", "--quiet", "--no-verify", "-m", "one"];
      spawnSync("git", args, { cwd: root });
    }
    const reviewed = new Date().toLocaleDateString("sv");
    function mapWith({ tells, title }: { tells: string[]; title: string }) {
      return {
        "map/map.config.mjs": `export default { title: "${title}", reviewed: "${reviewed}",
          told: [{ id: "jobs", noun: "job", source: { find: ({ read }) => read("jobs.txt").split("\\n").map((line) => ({ name: line[0], text: line.slice(1) })) } }],
          system: { label: "All", nodes: { app: { kind: "service", title: "App", summary: [], details: [] } }, connections: [], flows: [{ title: "Buying", flows: [
            { id: "pay", title: "Pay", startedBy: "A buyer", cases: [], steps: [{ text: "Pays.", boxes: ["app"] }], tells: { jobs: ${JSON.stringify(tells)} } }] }] } };`,
      };
    }
    mkdirSync(join(root, "map"));
    commit({ "jobs.txt": "a9\nb1", ...mapWith({ tells: ["a"], title: "1" }) });
    commit(mapWith({ tells: ["a", "b"], title: "1" }));
    commit({ "jobs.txt": "a9\nb2" });
    // Another change to the map, with the code as it is by now, tells nothing of what came before.
    commit(mapWith({ tells: ["a", "b"], title: "2" }));
    commit({
      "jobs.txt": "a9\nc2",
      ...mapWith({ tells: ["a", "c"], title: "2" }),
    });
    const { stdout } = spawnSync(
      process.execPath,
      [join(import.meta.dirname, "cli.ts"), "due", "map"],
      { cwd: root, encoding: "utf8" }
    );
    expect(stdout).toContain("- Pay (c)");
  }, 30_000);

  it.each<
    [
      string,
      { jobs: string; pay: string[]; more?: string[]; remark?: string }[],
      string | undefined,
    ]
  >([
    [
      "has the number of another thing since",
      [
        { jobs: "19\n21", pay: ["2"] },
        { jobs: "15\n29\n31", pay: ["3"] },
        { jobs: "15\n29\n31", pay: ["2", "3"] },
        { jobs: "15\n28\n31", pay: ["2", "3"] },
      ],
      "- Pay (2)",
    ],
    [
      "had another number for a while",
      [
        { jobs: "19\n21", pay: ["1"] },
        { jobs: "19\n21", pay: ["2"] },
        { jobs: "15\n29\n32", pay: ["3"] },
        { jobs: "19\n22", pay: ["2"] },
      ],
      "- Pay (2)",
    ],
    [
      "is gone, and whose number something new has",
      [
        { jobs: "19", pay: ["1"] },
        { jobs: "19\n21", pay: ["1", "2"] },
        { jobs: "19\n27", pay: ["1", "2"] },
      ],
      "- Pay (2)",
    ],
    [
      "was made anew, with the old one under a new name",
      [
        { jobs: "a9\nb1", pay: [] },
        { jobs: "a9\nb1", pay: ["b"] },
        { jobs: "a9\nb2\nc1", pay: ["b"] },
      ],
      "- Pay (b)",
    ],
    [
      "changed before others were put between, one name to a line",
      [
        { jobs: "19\n28", pay: ["1", "2"] },
        { jobs: "19\n28\n37", pay: ["1", "2", "3"] },
        { jobs: "19\n28\n36", pay: ["1", "2", "3"] },
        { jobs: "19\n25\n38\n46", pay: ["1", "2", "3", "4"] },
      ],
      "- Pay (2, 4)",
    ],
    [
      "has another number, and the last one is told of on one line",
      [
        { jobs: "19\n28\n37\n46", pay: [] },
        { jobs: "19\n28\n37\n46", pay: ["3"] },
        { jobs: "19\n28\n35\n47\n56", pay: ["3"], more: ["5"] },
      ],
      "- Pay (3)",
    ],
    [
      "was replaced, on a line with a remark behind the name",
      [
        { jobs: "a1", pay: ["a"], remark: " // First." },
        { jobs: "a1\nb2", pay: ["a", "b"], remark: " // First." },
        { jobs: "a1\nc3", pay: ["a", "c"], remark: " // First." },
      ],
      "- Pay (c)",
    ],
    [
      "was put in a remark, which takes no line away",
      [
        { jobs: "a1\nb5", pay: ["a"], more: ["b"] },
        { jobs: "a1\nb5", pay: ["a", "b"], more: ["b"] },
        { jobs: "a1\nb6", pay: ["a", "b"], more: ["b"] },
        { jobs: "a1\nb6", pay: ["a"], more: ["b"], remark: '\n/*\n"b",\n*/' },
      ],
      "- Pay (b)",
    ],
    [
      "only moved",
      [
        { jobs: "19\n21", pay: ["2"] },
        { jobs: "15\n29\n31", pay: ["3"] },
        { jobs: "15\n29\n31", pay: ["2", "3"] },
      ],
      undefined,
    ],
  ])(
    "follows a thing told of that %s",
    (_, versions, named) => {
      const reviewed = new Date().toLocaleDateString("sv");
      mkdirSync(join(root, "map"));
      for (const { jobs, pay, more = [], remark = "" } of versions) {
        const names = pay.map((name) => `\n"${name}",${remark}`).join("");
        const files = {
          "jobs.txt": jobs,
          "map/map.config.mjs": `export default { title: "One", reviewed: "${reviewed}",
          told: [{ id: "jobs", noun: "job", source: { find: ({ read }) => read("jobs.txt").split("\\n").map((line) => ({ name: line[0], text: line.slice(1) })) } }],
          system: { label: "All", nodes: { app: { kind: "service", title: "App", summary: [], details: [] } }, connections: [], flows: [{ title: "Buying", flows: [
            { id: "pay", title: "Pay", startedBy: "A buyer", cases: [], steps: [{ text: "Pays.", boxes: ["app"] }], tells: { jobs: [${names}
] } },
            { id: "more", title: "More", startedBy: "A buyer", cases: [], steps: [{ text: "Looks.", boxes: ["app"] }], tells: { jobs: ${JSON.stringify(more)} } }] }] } };`,
        };
        for (const [path, text] of Object.entries(files)) {
          writeFileSync(join(root, path), text);
          spawnSync("git", ["add", path], { cwd: root });
        }
        const who = ["-c", "user.name=a", "-c", "user.email=a@example.com"];
        const args = [...who, "commit", "--quiet", "--no-verify", "-m", "one"];
        spawnSync("git", args, { cwd: root });
      }
      const { stdout } = spawnSync(
        process.execPath,
        [join(import.meta.dirname, "cli.ts"), "due", "map"],
        { cwd: root, encoding: "utf8" }
      );
      if (named === undefined) {
        expect(stdout).not.toContain("- Pay (");
      } else {
        expect(stdout).toContain(named);
      }
    },
    30_000
  );

  it.each([
    ["in two commits", ["a", "b"], []],
    ["after other work on the map", ["ab"], ["One more"]],
  ])(
    "still names a sentence whose proof followed its code %s",
    (_, mended, others) => {
      function commit(files: Record<string, string>) {
        const who = ["-c", "user.name=a", "-c", "user.email=a@example.com"];
        for (const [file, text] of Object.entries(files)) {
          writeFileSync(join(root, file), text);
          spawnSync("git", ["add", file], { cwd: root });
        }
        spawnSync(
          "git",
          [...who, "commit", "--quiet", "--no-verify", "-m", "one"],
          { cwd: root }
        );
      }
      function mapOf({ names, title }: { names: string[]; title: string }) {
        const facts = names.map(
          (name, index) =>
            `{ value: "${index}", description: "tries", proof: [{ file: "a.py", from: "def ${name}(" }] }`
        );
        // A box can show its code, with no proof beside it.
        const nodes = names.map(
          (name, index) =>
            `b${index}: { kind: "service", title: "B${index}", summary: ["tries"], details: [], code: { file: "a.py", from: "def ${name}(" } }`
        );
        return {
          "map/map.config.mjs": `export default { title: "${title}", reviewed: "2026-02-01", system: { label: "All", nodes: { ${nodes.join(", ")} }, connections: [], flows: [] }, codebase: { sections: [{ kind: "facts", title: "Limits", facts: [${facts.join(", ")}] }] } };`,
        };
      }
      function codeOf({ names, value }: { names: string[]; value: number }) {
        const routines = names.map(
          (name) => `def ${name}():\n    return ${value}\n`
        );
        return { "a.py": routines.join("\n") };
      }
      const old = ["a_old", "b_old"];
      const names = [...old];
      mkdirSync(join(root, "map"));
      commit({
        ...codeOf({ names, value: 3 }),
        ...mapOf({ names: [], title: "One" }),
      });
      commit(mapOf({ names, title: "One" }));
      // The code changes with its name, and the map follows later.
      commit(codeOf({ names: ["a_new", "b_new"], value: 30 }));
      let title = "One";
      for (const other of others) {
        title = other;
        commit(mapOf({ names, title }));
      }
      for (const letters of mended) {
        for (const letter of letters) {
          names[letter === "a" ? 0 : 1] = `${letter}_new`;
        }
        commit(mapOf({ names, title }));
      }
      const { stdout } = spawnSync(
        process.execPath,
        [join(import.meta.dirname, "cli.ts"), "due", "map"],
        { cwd: root, encoding: "utf8" }
      );
      expect(stdout).toContain('"0: tries" (a.py)');
      expect(stdout).toContain('"1: tries" (a.py)');
      expect(stdout).toContain('The box B0: "tries" (a.py)');
      expect(stdout).toContain('The box B1: "tries" (a.py)');
    },
    30_000
  );

  it("reads a commit whose map does not load once, and not for every sentence", () => {
    function commit({ file, text }: { file: string; text: string }) {
      const who = ["-c", "user.name=a", "-c", "user.email=a@example.com"];
      writeFileSync(join(root, file), text);
      spawnSync("git", ["add", file], { cwd: root });
      spawnSync(
        "git",
        [...who, "commit", "--quiet", "--no-verify", "-m", "one"],
        { cwd: root }
      );
    }
    function mapOf({ count, before = "" }: { count: number; before?: string }) {
      const facts = Array.from(
        { length: count },
        (_, index) =>
          `{ value: "${index}", description: "tries", proof: [{ file: "a.py", from: "def run" }] }`
      );
      return {
        file: "map/map.config.mjs",
        text: `${before}export default { title: "One", reviewed: "2026-02-01", codebase: { sections: [{ kind: "facts", title: "Limits", facts: [${facts.join(", ")}] }] } };`,
      };
    }
    mkdirSync(join(root, "map"));
    commit({ file: "a.py", text: "def run():\n    return 1\n" });
    commit(mapOf({ count: 1 }));
    commit(mapOf({ count: 9 }));
    commit(mapOf({ count: 9, before: 'import "./gone.mjs"; ' }));
    commit(mapOf({ count: 9 }));
    commit({ file: "a.py", text: "def run():\n    return 2\n" });
    const trace = join(root, "trace.txt");
    const { stdout } = spawnSync(
      process.execPath,
      [join(import.meta.dirname, "cli.ts"), "due", "map"],
      { cwd: root, encoding: "utf8", env: { ...process.env, GIT_TRACE: trace } }
    );
    expect(stdout).toContain('"8: tries" (a.py)');
    const snapshots = readFileSync(trace, "utf8").match(
      /built-in: git read-tree/g
    );
    // Of the four commits with a map, each at most once.
    expect(snapshots?.length).toBeLessThanOrEqual(4);
  }, 30_000);
});

describe("diff", () => {
  it("compares with the commit that is named", () => {
    function commit(value: string) {
      mkdirSync(join(root, "map"), { recursive: true });
      writeFileSync(
        join(root, "map/map.config.mjs"),
        `export default { title: "One", codebase: { sections: [{ kind: "facts", title: "Limits", facts: [{ value: "${value}", description: "tries" }] }] } };`
      );
      const who = ["-c", "user.name=a", "-c", "user.email=a@example.com"];
      spawnSync("git", [...who, "add", "map/map.config.mjs"], { cwd: root });
      spawnSync(
        "git",
        [...who, "commit", "--quiet", "--no-verify", "-m", value],
        { cwd: root }
      );
    }
    function against(revision: string): string {
      return spawnSync(
        process.execPath,
        [
          ...[join(import.meta.dirname, "cli.ts"), "diff", "map"],
          ...["--compare", revision],
        ],
        { cwd: root, encoding: "utf8" }
      ).stdout;
    }
    commit("3");
    commit("5");
    expect(against("HEAD~1")).toContain("Limits");
    expect(against("HEAD")).not.toContain("Limits");
  }, 30_000);
});

describe("story", () => {
  it("prints a comment that diff reads, or what is wrong", () => {
    function run(...args: string[]) {
      const who = ["-c", "user.name=a", "-c", "user.email=a@example.com"];
      spawnSync("git", [...who, ...args], { cwd: root });
    }
    function yagram(...args: string[]) {
      return spawnSync(
        process.execPath,
        [join(import.meta.dirname, "cli.ts"), ...args],
        { cwd: root, encoding: "utf8" }
      );
    }
    function write(from: string) {
      const diagram = {
        kind: "graph",
        label: "One",
        nodes: {
          one: { title: "One", code: { file: "a.ts", from } },
          two: { title: "Two" },
        },
        arrows: [{ from: "one", to: "two" }],
      };
      const flow = { id: "one", title: "It runs", after: { diagram } };
      writeFileSync(
        join(root, "story.json"),
        JSON.stringify({ summary: "It runs now.", flows: [flow] })
      );
    }
    mkdirSync(join(root, "map"));
    writeFileSync(
      join(root, "map/map.config.mjs"),
      'export default { title: "One", codebase: { sections: [{ kind: "places", title: "All", places: [{ path: "map", description: "The map" }] }] } };'
    );
    run("add", ".");
    run("commit", "--quiet", "--no-verify", "-m", "One");
    writeFileSync(join(root, "a.ts"), "export function go() {}");
    const compared = ["map", "--compare", "HEAD", "--story"];

    write("function stop()");
    const wrong = yagram("story", ...compared, "story.json");
    expect(wrong.status).toBe(1);
    expect(wrong.stdout).toBe("");
    expect(wrong.stderr).toContain("function stop()");

    write("function go()");
    const { status, stdout } = yagram("story", ...compared, "story.json");
    expect(status).toBe(0);
    writeFileSync(join(root, "body.md"), `Hello\n\n${stdout}`);
    const page = "https://example.com/a";
    const brief = yagram(
      ...["diff", ...compared, "body.md"],
      ...["--brief", "--page", page]
    );
    expect(brief.stdout).toContain(`[It runs](${page}#changes/one)`);
    expect(yagram("diff", "map", "--story", "body.md").stderr).toContain(
      "--compare main"
    );
  }, 30_000);
});

describe("dev", () => {
  it("ends when its port is taken", async () => {
    startMap({ root, folder: join(root, "docs/system-map") });
    const taken = createServer().listen(0, "localhost");
    await once(taken, "listening");
    const { port } = z.object({ port: z.number() }).parse(taken.address());
    const { status, stderr, error } = spawnSync(
      process.execPath,
      [join(import.meta.dirname, "cli.ts"), "dev", "--port", String(port)],
      { cwd: root, encoding: "utf8", timeout: 20_000 }
    );
    taken.close();
    expect(stderr).toContain("already in use");
    // It ended by itself, and not because the time was up.
    expect(error).toBeUndefined();
    expect(status).toBe(1);
  }, 30_000);
});

describe("buildPage", () => {
  function writeConfig(rest: string) {
    writeFileSync(join(root, "kept.md"), "");
    mkdirSync(join(root, "map"), { recursive: true });
    writeFileSync(
      join(root, "map/map.config.mjs"),
      `export default { title: "One", ${rest} codebase: { sections: [{ kind: "places", title: "All", places: [{ path: "./kept.md", description: "" }] }] } };`
    );
  }

  it("deletes nothing of the reader's, wherever the page goes", async () => {
    const alias = `{ "@": ${JSON.stringify(join(root, "map"))} }`;
    writeConfig(
      `outDir: "..", theme: "theme.css", plugins: [{ name: "own", config: () => ({ resolve: { alias: ${alias} } }) }],`
    );
    writeFileSync(join(root, "map/theme.css"), '@import "./own.css";');
    // As a theme brings in the project's stylesheet, which brings in its fonts.
    writeFileSync(
      join(root, "map/own.css"),
      '@import "@/fonts.css";\n@import "./theme.css";\n@import "mixed/theme.css";'
    );
    writeFileSync(join(root, "map/fonts.css"), '@import "@fonts/nice";');
    const font = join(root, "node_modules/@fonts/nice");
    mkdirSync(font, { recursive: true });
    writeFileSync(
      join(font, "package.json"),
      '{ "name": "@fonts/nice", "version": "1.2.3", "license": "OFL-1.1", "style": "index.css" }'
    );
    writeFileSync(join(font, "index.css"), "");
    writeFileSync(join(font, "LICENSE"), "Copyright of the font");
    // One whose stylesheet is where its exports say.
    const mixed = join(root, "node_modules/mixed");
    mkdirSync(join(mixed, "dist"), { recursive: true });
    writeFileSync(
      join(mixed, "package.json"),
      '{ "name": "mixed", "version": "2.0.0", "license": "MIT", "exports": { "./theme.css": { "style": "./dist/a.css" } } }'
    );
    writeFileSync(join(mixed, "dist/a.css"), "");
    writeFileSync(join(root, "mine.txt"), "");
    await buildPage({ folder: join(root, "map") });
    expect(existsSync(join(root, "index.html"))).toBe(true);
    expect(existsSync(join(root, "mine.txt"))).toBe(true);
    expect(existsSync(join(root, "map/map.config.mjs"))).toBe(true);
    // The license of what the page is made with goes where the page goes.
    const texts = readFileSync(join(root, "assets/licenses.md"), "utf8");
    expect(texts).toContain("## react-dom");
    expect(texts).toContain("## mixed 2.0.0 (MIT)");
    expect(texts).toContain(
      "## @fonts/nice 1.2.3 (OFL-1.1)\n\nCopyright of the font"
    );
  }, 30_000);

  it("leaves the repository's own dist alone when the map is at its root", async () => {
    writeFileSync(join(root, "kept.md"), "");
    writeFileSync(
      join(root, "map.config.mjs"),
      'export default { title: "One", codebase: { sections: [{ kind: "places", title: "All", places: [{ path: "kept.md", description: "" }] }] } };'
    );
    mkdirSync(join(root, "dist"));
    writeFileSync(join(root, "dist/server.js"), "");
    const link = join(root, "link");
    symlinkSync(root, link);
    await buildPage({ folder: root });
    await buildPage({ folder: link });
    expect(existsSync(join(root, "dist/server.js"))).toBe(true);
    expect(existsSync(join(root, "dist/index.html"))).toBe(true);
  }, 30_000);

  it("leaves what a package has built beside a map in its folder", async () => {
    writeConfig("");
    mkdirSync(join(root, "map/dist"));
    writeFileSync(join(root, "map/dist/server.js"), "");
    const target = await buildPage({ folder: join(root, "map") });
    expect(existsSync(join(target, "server.js"))).toBe(true);
    expect(existsSync(join(target, "index.html"))).toBe(true);
  }, 30_000);

  it("does not replace the page of an app in whose folder the map is", async () => {
    writeConfig("");
    mkdirSync(join(root, "map/dist"));
    const page = join(root, "map/dist/index.html");
    writeFileSync(page, "<title>My app</title>");
    const folder = join(root, "map");
    await expect(buildPage({ folder })).rejects.toThrow("did not build");
    expect(readFileSync(page, "utf8")).toContain("My app");
    const outDir = join(root, "map/other");
    expect(await buildPage({ folder, outDir })).toBe(outDir);
    // Named, it is built there, and what else the other page is made of stays.
    const script = join(root, "map/dist/assets/app.js");
    mkdirSync(join(root, "map/dist/assets"));
    writeFileSync(script, "");
    await buildPage({ folder, outDir: join(root, "map/dist") });
    expect(existsSync(script)).toBe(true);
  }, 30_000);

  it("empties the map's own dist, and holds React as it is for readers", async () => {
    writeConfig("");
    mkdirSync(join(root, "map/dist/assets"), { recursive: true });
    const earlier = '<meta name="generator" content="yagram">';
    writeFileSync(join(root, "map/dist/index.html"), earlier);
    writeFileSync(join(root, "map/dist/assets/old.js"), "");
    vi.stubEnv("NODE_ENV", undefined);
    try {
      const folder = join(root, "map");
      const target = await buildPage({ folder, isSingleFile: true });
      const page = readFileSync(join(target, "index.html"), "utf8");
      expect(page).not.toContain("two children with the same key");
      expect(page).toContain("@license React");
      // Only a page on the reader's own computer can ask an agent.
      expect(page).not.toMatch(/\btoken"?:\s*["'`]/);
      expect(page).toContain("## react-dom");
      expect(existsSync(join(target, "assets"))).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  }, 30_000);
});
