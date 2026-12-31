import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { StructureChanges } from "../config/page-map.types.ts";
import type { Repository } from "../sources/source.types.ts";
import {
  changedFiles,
  type FileChange,
  repositoryAt,
} from "./earlier-files.ts";
import { structureChanges } from "./structure.ts";

function repositoryOf(texts: Record<string, string>): Repository {
  return {
    root: "/example",
    files: Object.keys(texts).toSorted(),
    read(file) {
      const text = texts[file];
      if (text === undefined) {
        throw new Error(`${file} does not exist`);
      }
      return text;
    },
  };
}

function compare({
  before,
  after,
  moved = {},
}: {
  before: Record<string, string>;
  after: Record<string, string>;
  /** What a file was called before, by what it is called now. */
  moved?: Record<string, string>;
}): StructureChanges | undefined {
  const gone = new Set(Object.values(moved));
  const files = [
    ...new Set([...Object.keys(before), ...Object.keys(after)]),
  ].flatMap((path): FileChange[] => {
    const was = moved[path];
    if (was !== undefined) {
      return [{ path, was, change: "moved" }];
    }
    if (gone.has(path) || before[path] === after[path]) {
      return [];
    }
    if (before[path] === undefined) {
      return [{ path, was: undefined, change: "added" }];
    }
    const change = after[path] === undefined ? "removed" : "changed";
    return [{ path, was: undefined, change }];
  });
  return structureChanges({
    before: repositoryOf(before),
    after: repositoryOf(after),
    files,
    isLeftOut: (file) => file.startsWith("docs/system-map/"),
  });
}

/** The imports that came or went, as `from > to`. */
function arrowsOf(structure: StructureChanges | undefined) {
  const drawing = structure?.drawing;
  return Object.fromEntries(
    (drawing?.system.connections ?? []).map(({ from, to, path }) => [
      `${from} > ${to}`,
      drawing?.arrows[path],
    ])
  );
}

describe("structureChanges", () => {
  it("is nothing where only the text of files changed, or tests, documents and the map did", () => {
    expect(
      compare({
        before: { "src/a.ts": 'import "./b";', "src/b.ts": "" },
        after: {
          "src/a.ts": 'import "./b"; run();',
          "src/b.ts": "",
          "src/b.test.ts": 'import "./b";',
          "README.md": "Hello",
          "docs/system-map/flows.ts": "",
        },
      })
    ).toBeUndefined();
  });

  it("shows new and removed files, and the imports that came and went", () => {
    const structure = compare({
      before: {
        "src/a.ts": 'import "./old"; import "./kept";',
        "src/old.ts": "",
        "src/kept.ts": "",
      },
      after: {
        "src/a.ts": 'import "./new"; import "./kept";',
        "src/new.ts": 'import "./kept";',
        "src/kept.ts": "",
      },
    });
    expect(structure?.drawing.nodes).toEqual({
      "src/a.ts": "changed",
      "src/new.ts": "added",
      "src/old.ts": "removed",
    });
    expect(arrowsOf(structure)).toEqual({
      "src/a.ts > src/kept.ts": undefined,
      "src/a.ts > src/new.ts": "added",
      "src/a.ts > src/old.ts": "removed",
      "src/new.ts > src/kept.ts": "added",
    });
  });

  it("keeps the imports of a file that moved, and says what it was called", () => {
    const structure = compare({
      before: {
        "src/a.ts": 'import "./tool";',
        "src/tool.ts": 'import "./deep";',
        "src/deep.ts": "",
      },
      after: {
        "src/a.ts": 'import "./lib/tool";',
        "src/lib/tool.ts": 'import "../deep";',
        "src/deep.ts": "",
      },
      moved: { "src/lib/tool.ts": "src/tool.ts" },
    });
    expect(structure?.drawing.nodes).toEqual({ "src/lib/tool.ts": "changed" });
    expect(structure?.drawing.system.nodes["src/lib/tool.ts"]?.details).toEqual(
      ["Moved: `src/tool.ts` is `src/lib/tool.ts` now"]
    );
    expect(Object.values(arrowsOf(structure))).not.toContain("added");
  });

  it("reads Go, by the folders it imports", () => {
    const base = {
      "go.mod": "module example.com/shop\n",
      "store/store.go": "package store\n",
      "main.go": "package main\n",
    };
    const structure = compare({
      before: base,
      after: {
        ...base,
        "main.go": 'package main\n\nimport "example.com/shop/store"\n',
      },
    });
    expect(arrowsOf(structure)).toEqual({ "main.go > store/": "added" });
  });

  it("draws files of a language it reads no imports of", () => {
    const structure = compare({
      before: { "app/a.py": "" },
      after: { "app/a.py": "", "app/b.py": "import a" },
    });
    expect(structure?.drawing.nodes).toEqual({ "app/b.py": "added" });
  });

  it("draws folders where there are many files, new ones first", () => {
    const before = Object.fromEntries(
      Array.from({ length: 5 }, (_, index) => [`src/kept/${index}.ts`, ""])
    );
    const after = {
      ...Object.fromEntries(
        Object.keys(before).map((file) => [file, 'import "../fresh/0";'])
      ),
      ...Object.fromEntries(
        Array.from({ length: 12 }, (_, index) => [`src/fresh/${index}.ts`, ""])
      ),
      "src/kept/new.ts": "",
    };
    const structure = compare({ before, after });
    expect(structure?.drawing.nodes).toEqual({
      "src/fresh/": "added",
      "src/kept/": "changed",
    });
    expect(arrowsOf(structure)).toEqual({ "src/kept/ > src/fresh/": "added" });
    expect(structure?.drawing.system.nodes["src/kept/"]?.details[0]).toBe(
      "New: `src/kept/new.ts`"
    );
  });

  it("joins only as many folders as it must, those with the least in them first", () => {
    const after = Object.fromEntries([
      ...Array.from({ length: 10 }, (_, index) => [
        `src/busy/part${index}/a.ts`,
        "",
      ]),
      ...Array.from({ length: 6 }, (_, index) => [
        `src/calm/part${index}/a.ts`,
        "",
      ]),
    ]);
    const boxes = Object.keys(
      compare({ before: {}, after })?.drawing.nodes ?? {}
    );
    expect(boxes).toHaveLength(11);
    expect(boxes).toContain("src/calm/");
    expect(boxes).toContain("src/busy/part0/");
  });

  it("draws the busiest folders of a package's kind, and not all of them as one", () => {
    const after = Object.fromEntries(
      Array.from({ length: 20 }, (_, index) => [`packages/${index}/a.ts`, ""])
    );
    const structure = compare({
      before: {},
      after: { ...after, "packages/19/b.ts": "" },
    });
    const boxes = Object.keys(structure?.drawing.nodes ?? {});
    expect(boxes).toHaveLength(14);
    expect(boxes).toContain("packages/19/");
    expect(boxes).not.toContain("packages/");
    expect(structure?.notes[0]).toContain("6 more folders");
  });

  it("stays small enough to read for a very large branch, and says what it leaves out", () => {
    const after = Object.fromEntries(
      Array.from({ length: 40 }, (_, index) => [`part${index}/a.ts`, ""])
    );
    const structure = compare({ before: {}, after });
    expect(Object.keys(structure?.drawing.system.nodes ?? {})).toHaveLength(14);
    expect(structure?.notes[0]).toContain("26 more folders");
  });

  it("names the imports it cannot follow", () => {
    const structure = compare({
      before: {},
      after: { "src/a.ts": 'import "~/lost/b";' },
    });
    expect(structure?.notes[0]).toContain("`~`");
  });
});

describe("the earlier files", () => {
  let root: string;

  function git(...args: string[]): string {
    const { status, stdout, stderr } = spawnSync(
      "git",
      ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args],
      { cwd: root, encoding: "utf8" }
    );
    if (status !== 0) {
      throw new Error(stderr);
    }
    return stdout;
  }
  function write(file: string, text: string) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), "yagram-")));
    git("init", "--quiet", "--initial-branch=main");
  });
  afterEach(() => {
    rmSync(root, { recursive: true });
  });

  it("tells what became of each file, with those not committed, and leaves the index as it is", () => {
    const long = Array.from({ length: 30 }, (_, line) => `line ${line}`);
    write("app/moved é.ts", long.join("\n"));
    write("app/gone.ts", "gone");
    write("app/same.ts", "\uFEFFone\r\ntwo\r\n");
    write("beside.ts", "");
    git("add", ".");
    git("commit", "--quiet", "--message", "One");
    renameSync(join(root, "app/moved é.ts"), join(root, "app/now.ts"));
    git("add", ".");
    rmSync(join(root, "app/gone.ts"));
    write("app/fresh.ts", "");
    write("other.ts", "");
    const status = git("status", "--porcelain");

    const place = { top: root, root: join(root, "app"), revision: "HEAD" };
    expect(
      changedFiles(place).toSorted((first, second) =>
        first.path < second.path ? -1 : 1
      )
    ).toEqual([
      { path: "fresh.ts", was: undefined, change: "added" },
      { path: "gone.ts", was: undefined, change: "removed" },
      { path: "now.ts", was: "moved é.ts", change: "moved" },
    ]);
    const earlier = repositoryAt(place);
    expect(earlier.files).toEqual(["gone.ts", "moved é.ts", "same.ts"]);
    expect(earlier.read("same.ts")).toBe("one\ntwo\n");
    expect(() => earlier.read("now.ts")).toThrow("now.ts is not at HEAD");
    expect(git("status", "--porcelain")).toBe(status);
  });
});
