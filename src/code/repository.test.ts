import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { repositoryOf, withoutFolders } from "./repository.ts";

describe("repositoryOf", () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "yagram-repository-"));
  });
  afterEach(() => {
    rmSync(root, { recursive: true });
  });

  it("reads a file alike however git or an editor wrote it", () => {
    writeFileSync(join(root, "unix"), "one\ntwo\n");
    writeFileSync(join(root, "windows"), "\uFEFFone\r\ntwo\r\n");
    const { read } = repositoryOf({ root, files: ["unix", "windows"] });
    expect(read("windows")).toBe(read("unix"));
  });

  it("lists the files that are there in one order", () => {
    writeFileSync(join(root, "a"), "");
    writeFileSync(join(root, "b"), "");
    expect(repositoryOf({ root, files: ["b", "gone", "a", ""] }).files).toEqual(
      ["a", "b"]
    );
  });

  it("gives a source no folder that is named like a file", () => {
    // As git lists another repository inside this one.
    mkdirSync(join(root, "three.js"));
    writeFileSync(join(root, "a.js"), "");
    const repository = repositoryOf({ root, files: ["a.js", "three.js"] });
    expect(repository.files).toEqual(["a.js", "three.js"]);
    expect(withoutFolders(repository).files).toEqual(["a.js"]);
  });
});
